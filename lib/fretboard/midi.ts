// MIDI support for the Fretboard Visualizer, ported from the original index.html.
import { mod } from "./theory";

/** `start`/`dur` are seconds (for playback); `beat`/`beats` are the same span in quarter notes (for notation). */
export interface SongNote { track: number; ch: number; midi: number; vel: number; start: number; dur: number; beat: number; beats: number }
export interface SongTrack { name: string; count: number; drums: boolean }
export interface SongMeta { ts: { beats: number; beatType: number }; bpm: number }
export interface Song { name: string; tracks: SongTrack[]; notes: SongNote[]; meta: SongMeta }
/** A song note placed on the neck: `p` is the played pitch, `s` the string index (0 = lowest), `f` the fret. */
export interface MappedNote extends SongNote { p: number; s: number; f: number; id: number }

// ═════════════════════════ Parse ═════════════════════════
/** Standard MIDI File (format 0/1) → notes in seconds, honoring the tempo map. */
export function parseMidi(buf: ArrayBuffer): Omit<Song, "name"> {
  const d = new DataView(buf);
  let p = 0;
  const u8 = () => d.getUint8(p++);
  const str4 = () => String.fromCharCode(u8(), u8(), u8(), u8());
  const vlq = () => { let v = 0, b; do { b = u8(); v = v * 128 + (b & 0x7f); } while (b & 0x80); return v; };
  if (str4() !== "MThd") throw new Error("Not a MIDI file");
  const hlen = d.getUint32(p); p += 4;
  const ntrks = d.getUint16(p + 2), div = d.getUint16(p + 4);
  p += hlen;
  const tempos: { tick: number; mpq: number }[] = [];
  let ts: SongMeta["ts"] | null = null;
  const tracks: { name: string; notes: { ch: number; midi: number; vel: number; t0: number; t1: number }[] }[] = [];
  for (let t = 0; t < ntrks && p + 8 <= d.byteLength; t++) {
    const id = str4(), len = d.getUint32(p); p += 4;
    const end = Math.min(p + len, d.byteLength);
    if (id !== "MTrk") { p = end; t--; continue; }
    let tick = 0, run = 0, name = "";
    const open = new Map<number, { tick: number; vel: number }[]>(), notes: (typeof tracks)[number]["notes"] = [];
    while (p < end) {
      tick += vlq();
      let st = d.getUint8(p);
      if (st < 0x80) st = run; else { p++; if (st < 0xf0) run = st; }
      if (st === 0xff) {
        const type = u8(), l = vlq();
        if (type === 0x51 && l === 3) tempos.push({ tick, mpq: (d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2) });
        if (type === 0x58 && l >= 2 && !ts) ts = { beats: d.getUint8(p) || 4, beatType: 2 ** d.getUint8(p + 1) };
        if ((type === 0x03 || type === 0x04) && !name) { let s = ""; for (let i = 0; i < l; i++) s += String.fromCharCode(d.getUint8(p + i)); name = s.trim(); }
        p += l;
        if (type === 0x2f) break;
      } else if (st === 0xf0 || st === 0xf7) {
        p += vlq();
      } else {
        const type = st & 0xf0, ch = st & 0x0f;
        const a = u8(), b = type === 0xc0 || type === 0xd0 ? 0 : u8();
        const key = ch * 128 + a;
        if (type === 0x90 && b > 0) {
          if (!open.has(key)) open.set(key, []);
          open.get(key)!.push({ tick, vel: b });
        } else if (type === 0x80 || (type === 0x90 && b === 0)) {
          const on = open.get(key)?.shift();
          if (on) notes.push({ ch, midi: a, vel: on.vel, t0: on.tick, t1: tick });
        }
      }
    }
    open.forEach((q, key) => q.forEach((on) => notes.push({ ch: key >> 7, midi: key & 127, vel: on.vel, t0: on.tick, t1: tick })));
    p = end;
    tracks.push({ name, notes });
  }
  // ticks → seconds
  let toSec: (tk: number) => number;
  let toBeat: (tk: number) => number;
  const smpte = !!(div & 0x8000);
  if (smpte) {
    const fps = 256 - (div >> 8), tpf = div & 0xff;
    toSec = (tk) => tk / (fps * tpf);
    toBeat = (tk) => (tk / (fps * tpf)) * 2; // no musical grid in SMPTE files: assume 120 bpm
  } else {
    toBeat = (tk) => tk / div;
    tempos.sort((a, b) => a.tick - b.tick);
    const segs = [{ tick: 0, sec: 0, mpq: 500000 }];
    for (const tp of tempos) {
      const last = segs[segs.length - 1];
      const sec = last.sec + ((tp.tick - last.tick) * last.mpq) / 1e6 / div;
      if (tp.tick === last.tick) last.mpq = tp.mpq; else segs.push({ tick: tp.tick, sec, mpq: tp.mpq });
    }
    toSec = (tk) => {
      let lo = 0, hi = segs.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].tick <= tk) lo = m; else hi = m - 1; }
      const sg = segs[lo];
      return sg.sec + ((tk - sg.tick) * sg.mpq) / 1e6 / div;
    };
  }
  const all: SongNote[] = [];
  const meta = tracks.map((tr, i) => {
    for (const n of tr.notes) {
      const start = toSec(n.t0);
      all.push({
        track: i, ch: n.ch, midi: n.midi, vel: n.vel, start, dur: Math.max(0.05, toSec(n.t1) - start),
        beat: toBeat(n.t0), beats: Math.max(0.01, toBeat(n.t1) - toBeat(n.t0)),
      });
    }
    const drums = tr.notes.length > 0 && tr.notes.every((n) => n.ch === 9);
    return { name: tr.name || `Track ${i + 1}`, count: tr.notes.length, drums };
  });
  // Tempo in effect at the first note (used for the score's tempo mark).
  const firstTick = tracks.reduce((m, tr) => tr.notes.reduce((a, n) => Math.min(a, n.t0), m), Infinity);
  const tempoAt = [...tempos].sort((a, b) => a.tick - b.tick).filter((t) => t.tick <= firstTick).pop();
  const songMeta: SongMeta = { ts: ts ?? { beats: 4, beatType: 4 }, bpm: smpte ? 120 : Math.round(60e6 / (tempoAt?.mpq ?? 500000)) };
  // Format-0 files put every channel in one track: split them so the picker is still useful.
  if (meta.length === 1 && new Set(all.map((n) => n.ch)).size > 1) {
    const chans = [...new Set(all.map((n) => n.ch))].sort((a, b) => a - b);
    const idx = new Map(chans.map((c, i) => [c, i]));
    all.forEach((n) => (n.track = idx.get(n.ch)!));
    return {
      tracks: chans.map((c) => ({ name: c === 9 ? "Drums (ch 10)" : `Channel ${c + 1}`, count: all.filter((n) => n.ch === c).length, drums: c === 9 })),
      notes: all.sort((a, b) => a.start - b.start),
      meta: songMeta,
    };
  }
  return { tracks: meta, notes: all.sort((a, b) => a.start - b.start), meta: songMeta };
}

/** Public-domain sample: Beethoven, "Ode to Joy" (melody + bass), C major, 100 bpm. */
export function sampleSong(): Song {
  const q = 0.6;
  const N: Record<string, number> = { G2: 43, C3: 48, G3: 55, B3: 59, C4: 60, D4: 62, E4: 64, F4: 65, G4: 67 };
  const A = "E4 1|E4 1|F4 1|G4 1|G4 1|F4 1|E4 1|D4 1|C4 1|C4 1|D4 1|E4 1";
  const mel = [A + "|E4 1.5|D4 .5|D4 2", A + "|D4 1.5|C4 .5|C4 2",
    "D4 1|D4 1|E4 1|C4 1|D4 1|E4 .5|F4 .5|E4 1|C4 1|D4 1|E4 .5|F4 .5|E4 1|D4 1|C4 1|D4 1|G3 2",
    A + "|D4 1.5|C4 .5|C4 2"].join("|");
  const bass = "C3 4|G2 4|C3 4|G2 4|C3 4|G2 4|C3 4|G2 2|C3 2|G2 4|C3 4|G2 4|G2 4|C3 4|G2 4|C3 4|G2 2|C3 2";
  const notes: SongNote[] = [];
  const lay = (line: string, track: number, vel: number) => {
    let t = 0;
    line.split("|").forEach((tok) => {
      const [n, b] = tok.split(" ");
      notes.push({ track, ch: track, midi: N[n], vel, start: t * q, dur: +b * q * 0.95, beat: t, beats: +b * 0.95 });
      t += +b;
    });
  };
  lay(mel, 0, 100);
  lay(bass, 1, 80);
  return {
    name: "Ode to Joy (sample)",
    tracks: [
      { name: "Melody", count: notes.filter((n) => n.track === 0).length, drums: false },
      { name: "Bass", count: notes.filter((n) => n.track === 1).length, drums: false },
    ],
    notes: notes.sort((a, b) => a.start - b.start),
    meta: { ts: { beats: 4, beatType: 4 }, bpm: 100 },
  };
}

// ═════════════════════════ Map to strings & frets ═════════════════════════
export interface Mapping { notes: MappedNote[]; dur: number; maxDur: number; folded: number; shift: number }

export function mapSong(song: Song, openStrings: number[], nF: number, transpose: number, track: string): Mapping {
  const open = openStrings;
  const sel = song.notes.filter((n) => (track === "all" ? !song.tracks[n.track].drums : n.track === +track));
  const lo = Math.min(...open), hi = Math.max(...open) + nF;
  // Shift the whole song by octaves to fit as many notes as possible; fold the rest.
  let shift = 0, best = -1;
  for (const k of [0, 12, -12, 24, -24, 36, -36]) {
    const c = sel.reduce((a, n) => a + (n.midi + transpose + k >= lo && n.midi + transpose + k <= hi ? 1 : 0), 0);
    if (c > best) { best = c; shift = k; }
  }
  let folded = 0;
  const out = sel
    .map((n) => {
      let p = n.midi + transpose + shift;
      if (p < lo || p > hi) { folded++; while (p < lo) p += 12; while (p > hi) p -= 12; }
      return { ...n, p, s: -1, f: -1, id: 0 };
    })
    .sort((a, b) => a.start - b.start || a.p - b.p);
  // Greedy fingering: stay near the current hand position, one note per string per chord.
  let hand = 5;
  const ringing = new Array(open.length).fill(-1);
  for (let i = 0; i < out.length; ) {
    let j = i;
    while (j < out.length && out[j].start - out[i].start < 0.03) j++;
    const used = new Set<number>(), frets: number[] = [];
    for (let k = i; k < j; k++) {
      const n = out[k];
      let pick: { s: number; f: number } | null = null, cost = Infinity;
      for (let s = 0; s < open.length; s++) {
        const f = n.p - open[s];
        if (f < 0 || f > nF) continue;
        let c = f === 0 ? 1.5 + hand * 0.15 : Math.abs(f - hand);
        if (used.has(s)) c += 50;
        if (ringing[s] > n.start + 0.02) c += 6;
        c += f * 0.02;
        if (c < cost) { cost = c; pick = { s, f }; }
      }
      if (!pick) continue;
      n.s = pick.s;
      n.f = pick.f;
      used.add(pick.s);
      ringing[pick.s] = n.start + n.dur;
      if (pick.f > 0) frets.push(pick.f);
    }
    if (frets.length) hand = 0.6 * hand + 0.4 * (frets.reduce((a, b) => a + b, 0) / frets.length);
    i = j;
  }
  const notes = out.filter((n) => n.s >= 0);
  notes.forEach((n, i) => (n.id = i));
  return {
    notes,
    dur: notes.reduce((m, n) => Math.max(m, n.start + n.dur), 0),
    maxDur: notes.reduce((m, n) => Math.max(m, n.dur), 0.12),
    folded,
    shift,
  };
}

/** Krumhansl–Schmuckler key estimate from duration-weighted pitch classes. */
export function detectKey(notes: MappedNote[]): { r: number; pc: number; scale: "major" | "minor" } | null {
  const h = new Array(12).fill(0);
  notes.forEach((n) => (h[mod(n.p, 12)] += Math.min(n.dur, 2)));
  const MAJP = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MINP = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (x: number[], y: number[]) => {
    const mx = x.reduce((a, b) => a + b) / 12, my = y.reduce((a, b) => a + b) / 12;
    let n = 0, dx = 0, dy = 0;
    for (let i = 0; i < 12; i++) { n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2; }
    return n / Math.sqrt(dx * dy || 1);
  };
  let best: { r: number; pc: number; scale: "major" | "minor" } = { r: -2, pc: 0, scale: "major" };
  for (let pc = 0; pc < 12; pc++)
    for (const [prof, scale] of [[MAJP, "major"], [MINP, "minor"]] as const) {
      const r = corr(h, h.map((_, i) => prof[mod(i - pc, 12)]));
      if (r > best.r) best = { r, pc, scale };
    }
  return best.r > -2 ? best : null;
}

export const fmtTime = (t: number) => {
  t = Math.max(0, t);
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
};
