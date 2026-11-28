// Playable chord voicings for any tuning (and inversions for piano).
import { type Chord, mod } from "./theory";

export interface Voicing {
  /** One entry per string, lowest string first: fret number, or null = muted. Empty for piano. */
  frets: (number | null)[];
  /** Sounding pitches, low to high. */
  midis: number[];
  /** First fret shown in the diagram (0 = nut). */
  base: number;
  label: string;
}

interface Cand { frets: (number | null)[]; score: number; minF: number }

/**
 * Root-position voicings for a chord on a fretted instrument.
 * Every sounding note is a chord tone, the lowest pitch is the root, all tones are present
 * (a 7th chord may drop its perfect 5th), the fretted notes fit in a 4-fret span with ≤4 fingers
 * (a barre counts as one), and mutes are only on the bass side plus at most one inside the grip.
 * Returns up to `max` voicings, one per neck position, low to high.
 */
export function frettedVoicings(open: number[], chord: Chord, nFrets: number, max = 8): Voicing[] {
  const nS = open.length;
  const tonePcs = new Set(chord.tones.map((t) => t.pc));
  const need = chord.tones.filter((t, k) => !(chord.tones.length === 4 && chord.rel[k] === 7)).map((t) => t.pc);
  const minSounding = nS >= 6 ? 4 : 3;
  const seen = new Map<string, Cand>();
  const cur: (number | null)[] = new Array(nS).fill(null);

  const evaluate = () => {
    let sounding = 0, interiorMutes = 0, opens = 0, started = false, pendingMutes = 0;
    const fretted: number[] = [];
    let lowMidi = Infinity, lowPc = -1;
    const pcs = new Set<number>();
    for (let s = 0; s < nS; s++) {
      const f = cur[s];
      if (f === null) { if (started) pendingMutes++; continue; }
      if (started && pendingMutes) { interiorMutes += pendingMutes; pendingMutes = 0; }
      started = true;
      sounding++;
      const m = open[s] + f;
      pcs.add(mod(m, 12));
      if (m < lowMidi) { lowMidi = m; lowPc = mod(m, 12); }
      if (f === 0) opens++; else fretted.push(f);
    }
    // Trailing mutes on the treble side are fine for one string, awkward beyond that.
    const trebleMutes = pendingMutes;
    if (sounding < minSounding || interiorMutes > 1 || trebleMutes > 1) return;
    if (lowPc !== chord.rootPc) return;
    if (!need.every((pc) => pcs.has(pc))) return;
    const minF = fretted.length ? Math.min(...fretted) : 0;
    const maxF = fretted.length ? Math.max(...fretted) : 0;
    if (maxF - minF > 3) return;
    const atMin = fretted.filter((f) => f === minF).length;
    const fingers = (atMin >= 2 ? 1 : atMin) + fretted.filter((f) => f > minF).length;
    if (fingers > 4) return;
    const score =
      sounding * 2 + opens * 0.6 - (maxF - minF) * 0.5 - fingers * 0.3 - interiorMutes * 2.5 - trebleMutes * 1.5 -
      minF * 0.05 - (opens && minF > 5 ? 2 : 0) + (pcs.size === tonePcs.size ? 1 : 0);
    const key = cur.join(",");
    const prev = seen.get(key);
    if (!prev || prev.score < score) seen.set(key, { frets: [...cur], score, minF });
  };

  for (let w = 0; w <= Math.max(0, nFrets - 3); w++) {
    const opts = open.map((o) => {
      const list: (number | null)[] = [null];
      if (tonePcs.has(mod(o, 12))) list.push(0);
      for (let f = Math.max(1, w); f <= Math.min(nFrets, w + 3); f++) if (tonePcs.has(mod(o + f, 12))) list.push(f);
      return list;
    });
    const dfs = (s: number) => {
      if (s === nS) return evaluate();
      for (const f of opts[s]) { cur[s] = f; dfs(s + 1); }
      cur[s] = null;
    };
    dfs(0);
  }

  // Best voicing per neck position (lowest fretted note), ordered up the neck.
  const byPos = new Map<number, Cand>();
  for (const c of seen.values()) {
    const pos = c.frets.every((f) => f === null || f <= 4) && c.frets.includes(0) ? 0 : c.minF;
    const b = byPos.get(pos);
    if (!b || b.score < c.score) byPos.set(pos, c);
  }
  return [...byPos.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(0, max)
    .map(([pos, c]) => {
      const fretted = c.frets.filter((f): f is number => f !== null && f > 0);
      const hi = fretted.length ? Math.max(...fretted) : 0;
      const base = hi <= 4 ? 0 : Math.min(...fretted);
      const midis = c.frets.flatMap((f, s) => (f === null ? [] : [open[s] + f])).sort((a, b) => a - b);
      return { frets: c.frets, midis, base, label: pos === 0 ? "Open" : `Fret ${pos}` };
    });
}

const INV = ["Root position", "1st inversion", "2nd inversion", "3rd inversion"];

/** Piano: close-position inversions around middle C, plus a spread (open) voicing. */
export function pianoVoicings(chord: Chord, lo = 48, hi = 84): Voicing[] {
  const n = chord.rel.length;
  const root = 48 + mod(chord.rootPc - 0, 12); // root in octave 3
  const tones = chord.rel.map((r) => root + r);
  const out: Voicing[] = [];
  for (let inv = 0; inv < n; inv++) {
    let notes = tones.slice(inv).concat(tones.slice(0, inv).map((m) => m + 12));
    while (notes[0] < 55) notes = notes.map((m) => m + 12); // keep around G3–G4
    while (notes[n - 1] > hi) notes = notes.map((m) => m - 12);
    out.push({ frets: [], midis: notes, base: 0, label: INV[inv] });
  }
  // Spread: root in the bass, the rest an octave+ above.
  const spread = [root, root + chord.rel[2 % n] , ...chord.rel.slice(1).map((r) => root + 12 + r)];
  const uniq = [...new Set(spread.filter((m) => m >= lo && m <= hi))].sort((a, b) => a - b);
  out.push({ frets: [], midis: uniq, base: 0, label: "Spread voicing" });
  return out;
}
