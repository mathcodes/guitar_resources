// MIDI notes (already mapped to string/fret) → quantized bars → MusicXML with a staff and/or a TAB staff.
// Rendering is left to OpenSheetMusicDisplay, so this file is pure data and has no DOM dependency.
import type { MappedNote } from "./midi";

/** Divisions per quarter note: divisible by 16ths (12) and by eighth-note triplets (16). */
const U = 48;

export type Grid = "16th" | "8th" | "auto";
export type Show = "both" | "staff" | "tab";

export interface NotationInput {
  notes: MappedNote[];
  /** Open-string MIDI pitches in string order, index 0 = lowest line (same order the neck uses). */
  open: number[];
  inst: string;
  grid: Grid;
  show: Show;
  ts: { beats: number; beatType: number };
  bpm: number;
  /** Key signature: sharps positive, flats negative. */
  fifths: number;
  mode: "major" | "minor";
  title: string;
  subtitle: string;
}

export interface NotationResult {
  xml: string;
  bars: number;
  notes: number;
}

// ───────────────────────── model ─────────────────────────
interface Tone { p: number; s: number; f: number }
interface Piece {
  /** length in divisions */
  len: number;
  type: string;
  dots: number;
  trip: boolean;
  tuplet: "start" | "stop" | null;
  tones: Tone[]; // empty = rest
  tieStart: boolean;
  tieStop: boolean;
  wholeBar: boolean;
}
interface Seg { a: number; b: number; tones: Tone[] }

const STRAIGHT: [number, string, number, number][] = [
  // [length, type, dots, alignment base]
  [192, "whole", 0, 192], [144, "half", 1, 96], [96, "half", 0, 96], [72, "quarter", 1, 48],
  [48, "quarter", 0, 48], [36, "eighth", 1, 24], [24, "eighth", 0, 24], [12, "16th", 0, 12],
];

/** Split [x, y) into written note values that start on sensible subdivisions. */
function straightPieces(x: number, y: number): { len: number; type: string; dots: number }[] {
  const out: { len: number; type: string; dots: number }[] = [];
  while (x < y) {
    const rem = y - x;
    const hit = STRAIGHT.find(([len, , , base]) => len <= rem && x % base === 0);
    // Anything left over that the table can't express (shouldn't happen on a 12-division grid) becomes 16ths.
    const [len, type, dots] = hit ?? [12, "16th", 0];
    out.push({ len: Math.min(len, rem), type, dots });
    x += Math.min(len, rem);
  }
  return out;
}

/** Split [x, y) inside one triplet beat (positions 0/16/32/48 from the beat start). */
function tripPieces(x: number, y: number, beat: number): { len: number; type: string; dots: number; trip: boolean }[] {
  if (x === beat && y === beat + U) return [{ len: U, type: "quarter", dots: 0, trip: false }];
  const out: { len: number; type: string; dots: number; trip: boolean }[] = [];
  while (x < y) {
    const r = x - beat;
    if (y - x >= 32 && (r === 0 || r === 16)) { out.push({ len: 32, type: "quarter", dots: 0, trip: true }); x += 32; }
    else { out.push({ len: 16, type: "eighth", dots: 0, trip: true }); x += 16; }
  }
  return out;
}

// ───────────────────────── quantize ─────────────────────────
function pickTripletBeats(raw: number[], grid: Grid, barU: number): Set<number> {
  const trip = new Set<number>();
  if (grid !== "auto" || barU % U !== 0) return trip;
  const byBeat = new Map<number, number[]>();
  for (const r of raw) {
    const k = Math.floor(r / U + 1e-6);
    (byBeat.get(k) ?? byBeat.set(k, []).get(k)!).push(r / U - k);
  }
  for (const [k, fr] of byBeat) {
    const c16 = fr.reduce((a, f) => a + Math.min(...[0, 0.25, 0.5, 0.75, 1].map((g) => Math.abs(f - g))), 0);
    const c3 = fr.reduce((a, f) => a + Math.min(...[0, 1 / 3, 2 / 3, 1].map((g) => Math.abs(f - g))), 0);
    if (c3 + 0.015 * fr.length < c16 * 0.6) trip.add(k);
  }
  return trip;
}

function snap(r: number, trip: Set<number>, step: number): number {
  const k = Math.floor(r / U + 1e-6);
  if (trip.has(k)) {
    const base = k * U;
    return base + Math.round((r - base) / 16) * 16;
  }
  return Math.round(r / step) * step;
}

// ───────────────────────── build bars ─────────────────────────
function buildBars(inp: NotationInput): { bars: Piece[][]; barU: number; tripBeats: Set<number> } {
  const barU = Math.round((inp.ts.beats * 4 * U) / inp.ts.beatType);
  const step = inp.grid === "8th" ? 24 : 12;
  const sorted = [...inp.notes].sort((a, b) => a.beat - b.beat);
  const first = sorted.length ? sorted[0].beat * U : 0;
  // Start at the bar line before the first note, so a file that opens with silence doesn't begin with empty bars.
  const origin = Math.floor(first / barU + 1e-6) * barU;
  const raw = sorted.map((n) => n.beat * U - origin);
  const tripBeats = pickTripletBeats(raw, inp.grid, barU);

  // Group notes that land on the same snapped onset into chords.
  const events = new Map<number, { end: number; tones: Tone[] }>();
  sorted.forEach((n, i) => {
    const a = snap(raw[i], tripBeats, step);
    const b = Math.max(snap(raw[i] + n.beats * U, tripBeats, step), a + step);
    const e = events.get(a) ?? { end: b, tones: [] };
    if (!e.tones.some((t) => t.s === n.s)) e.tones.push({ p: n.p, s: n.s, f: n.f });
    e.end = Math.max(e.end, b);
    events.set(a, e);
  });
  const onsets = [...events.keys()].sort((a, b) => a - b);

  // One voice: a note lasts until it ends or the next onset. Short gaps are absorbed (legato) instead of drawing 16th rests.
  const segs: Seg[] = [];
  let cur = 0;
  onsets.forEach((a, i) => {
    const ev = events.get(a)!;
    const next = onsets[i + 1] ?? Infinity;
    let b = Math.min(ev.end, next);
    if (next !== Infinity && next - b <= 12) b = next;
    if (b <= a) b = a + step;
    if (a > cur) segs.push({ a: cur, b: a, tones: [] });
    segs.push({ a, b, tones: [...ev.tones].sort((x, y) => x.p - y.p) });
    cur = b;
  });
  const total = Math.max(barU, Math.ceil(cur / barU) * barU);
  if (cur < total) segs.push({ a: cur, b: total, tones: [] });

  const nBars = total / barU;
  const bars: Piece[][] = Array.from({ length: nBars }, () => []);

  for (const sg of segs) {
    // Cut at barlines, then at triplet-beat boundaries, then into written values.
    for (let x = sg.a; x < sg.b; ) {
      const bi = Math.floor(x / barU);
      const barEnd = (bi + 1) * barU;
      const stop = Math.min(sg.b, barEnd);
      const k = Math.floor(x / U);
      let cut = stop;
      if (tripBeats.has(k)) cut = Math.min(stop, (k + 1) * U);
      else for (let j = k + 1; j * U < stop; j++) if (tripBeats.has(j)) { cut = j * U; break; }

      const parts: { len: number; type: string; dots: number; trip: boolean }[] = tripBeats.has(k)
        ? tripPieces(x, cut, k * U)
        : straightPieces(x, cut).map((p) => ({ ...p, trip: false }));
      const rest = sg.tones.length === 0;
      const wholeBar = rest && parts.length === 1 && x === bi * barU && cut === barEnd;
      parts.forEach((p) => {
        bars[bi].push({
          len: p.len, type: p.type, dots: p.dots, trip: p.trip, tuplet: null, tones: sg.tones, wholeBar,
          // ties are fixed up below, once we know which pieces belong to the same note
          tieStart: false, tieStop: false,
        });
      });
      x = cut;
    }
  }

  // Ties: consecutive pieces that came from the same segment.
  let pi = 0;
  const flat = bars.flat();
  for (const sg of segs) {
    let n = 0, len = 0;
    while (len < sg.b - sg.a && pi + n < flat.length) len += flat[pi + n++].len;
    if (sg.tones.length) for (let i = 0; i < n; i++) { flat[pi + i].tieStart = i < n - 1; flat[pi + i].tieStop = i > 0; }
    pi += n;
  }
  // Tuplet brackets: first/last triplet piece of each beat.
  bars.forEach((bar) => {
    let pos = 0;
    let beat = -1, firstIdx = -1, lastIdx = -1;
    const flush = () => {
      if (firstIdx >= 0 && lastIdx >= 0) { bar[firstIdx].tuplet = "start"; bar[lastIdx].tuplet = "stop"; }
      firstIdx = lastIdx = -1;
    };
    bar.forEach((p, i) => {
      const k = Math.floor(pos / U);
      if (p.trip) {
        if (k !== beat) { flush(); beat = k; }
        if (firstIdx < 0) firstIdx = i;
        lastIdx = i;
      } else flush();
      pos += p.len;
    });
    flush();
  });
  return { bars, barU, tripBeats };
}

// ───────────────────────── MusicXML ─────────────────────────
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SHARP: [string, number][] = [["C", 0], ["C", 1], ["D", 0], ["D", 1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["G", 1], ["A", 0], ["A", 1], ["B", 0]];
const FLAT: [string, number][] = [["C", 0], ["D", -1], ["D", 0], ["E", -1], ["E", 0], ["F", 0], ["G", -1], ["G", 0], ["A", -1], ["A", 0], ["B", -1], ["B", 0]];

function pitchXml(p: number, flats: boolean) {
  const [step, alter] = (flats ? FLAT : SHARP)[((p % 12) + 12) % 12];
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${Math.floor(p / 12) - 1}</octave></pitch>`;
}

const MAJOR_FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
/** Key signature (sharps > 0, flats < 0) for a tonic pitch class and mode. */
export function fifthsFor(pc: number, scale: "major" | "minor") {
  return MAJOR_FIFTHS[scale === "minor" ? (pc + 3) % 12 : pc];
}

function clefXml(inst: string, tab: boolean, num: number | null) {
  const n = num ? ` number="${num}"` : "";
  if (tab) return `<clef${n}><sign>TAB</sign><line>5</line></clef>`;
  if (inst === "Bass") return `<clef${n}><sign>F</sign><line>4</line><clef-octave-change>-1</clef-octave-change></clef>`;
  if (inst === "Ukulele") return `<clef${n}><sign>G</sign><line>2</line></clef>`;
  return `<clef${n}><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>`;
}

function tabDetails(open: number[], num: number | null) {
  const lines = open
    .map((m, i) => {
      const [step, alter] = SHARP[((m % 12) + 12) % 12];
      return `<staff-tuning line="${i + 1}"><tuning-step>${step}</tuning-step>${alter ? `<tuning-alter>${alter}</tuning-alter>` : ""}<tuning-octave>${Math.floor(m / 12) - 1}</tuning-octave></staff-tuning>`;
    })
    .join("");
  return `<staff-details${num ? ` number="${num}"` : ""}><staff-lines>${open.length}</staff-lines>${lines}</staff-details>`;
}

function noteXml(pc: Piece, o: { flats: boolean; tab: boolean; staff: number | null; voice: number; strings: number }) {
  const staff = o.staff ? `<staff>${o.staff}</staff>` : "";
  const dots = "<dot/>".repeat(pc.dots);
  const tm = pc.trip ? "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>" : "";
  const tup = pc.tuplet ? `<tuplet type="${pc.tuplet}" bracket="yes"/>` : "";
  if (!pc.tones.length) {
    if (pc.wholeBar) return `<note><rest measure="yes"/><duration>${pc.len}</duration><voice>${o.voice}</voice>${staff}</note>`;
    return `<note><rest/><duration>${pc.len}</duration><voice>${o.voice}</voice><type>${pc.type}</type>${dots}${tm}${staff}${tup ? `<notations>${tup}</notations>` : ""}</note>`;
  }
  return pc.tones
    .map((t, i) => {
      const ties = (pc.tieStop ? '<tie type="stop"/>' : "") + (pc.tieStart ? '<tie type="start"/>' : "");
      const tied = (pc.tieStop ? '<tied type="stop"/>' : "") + (pc.tieStart ? '<tied type="start"/>' : "");
      // MusicXML numbers strings from the highest-pitched one (1) down.
      const tech = o.tab ? `<technical><string>${o.strings - t.s}</string><fret>${t.f}</fret></technical>` : "";
      const nots = tied + (i === 0 ? tup : "") + tech;
      return (
        `<note>${i > 0 ? "<chord/>" : ""}${pitchXml(t.p, o.flats)}<duration>${pc.len}</duration>${ties}` +
        `<voice>${o.voice}</voice><type>${pc.type}</type>${dots}${tm}${staff}${nots ? `<notations>${nots}</notations>` : ""}</note>`
      );
    })
    .join("");
}

export function buildNotation(inp: NotationInput): NotationResult {
  const { bars, barU } = buildBars(inp);
  const flats = inp.fifths < 0;
  const strings = inp.open.length;
  const both = inp.show === "both";
  const tabOnly = inp.show === "tab";

  const attrs =
    `<attributes><divisions>${U}</divisions><key><fifths>${inp.fifths}</fifths><mode>${inp.mode}</mode></key>` +
    `<time><beats>${inp.ts.beats}</beats><beat-type>${inp.ts.beatType}</beat-type></time>` +
    (both ? "<staves>2</staves>" + clefXml(inp.inst, false, 1) + clefXml(inp.inst, true, 2) + tabDetails(inp.open, 2)
      : tabOnly ? clefXml(inp.inst, true, null) + tabDetails(inp.open, null)
      : clefXml(inp.inst, false, null)) +
    "</attributes>";
  const tempo =
    `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${inp.bpm}</per-minute></metronome></direction-type><sound tempo="${inp.bpm}"/></direction>`;

  const measures = bars
    .map((bar, i) => {
      const staffNotes = bar.map((p) => noteXml(p, { flats, tab: false, staff: both ? 1 : null, voice: 1, strings })).join("");
      const tabNotes = bar.map((p) => noteXml(p, { flats, tab: true, staff: both ? 2 : null, voice: both ? 5 : 1, strings })).join("");
      const body = both ? `${staffNotes}<backup><duration>${barU}</duration></backup>${tabNotes}` : tabOnly ? tabNotes : staffNotes;
      return `<measure number="${i + 1}">${i === 0 ? attrs + tempo : ""}${body}</measure>`;
    })
    .join("");

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">` +
    `<score-partwise version="4.0"><work><work-title>${esc(inp.title)}</work-title></work>` +
    `<movement-title>${esc(inp.subtitle)}</movement-title>` +
    `<part-list><score-part id="P1"><part-name>${esc(inp.inst)}</part-name></score-part></part-list>` +
    `<part id="P1">${measures}</part></score-partwise>`;
  return { xml, bars: bars.length, notes: inp.notes.length };
}
