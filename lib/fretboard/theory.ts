// Music theory + instrument model for the Fretboard Scale Visualizer.
// Ported verbatim (logic-wise) from the original single-file index.html.

export const mod = (n: number, m: number) => ((n % m) + m) % m;

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const MAJ = [0, 2, 4, 5, 7, 9, 11];

/** "#" → "♯", trailing/accidental "b" → "♭"; B stays B, b3 → ♭3. */
export const sym = (s: string) => s.replace(/#/g, "♯").replace(/(?<=[A-G♯♭]|^)b/g, "♭");
const accStr = (a: number) => (a > 0 ? "#".repeat(a) : "b".repeat(-a));

export function parseDeg(d: string) {
  const m = d.match(/^([b#]*)(\d+)$/)!;
  const acc = (m[1].match(/#/g) || []).length - (m[1].match(/b/g) || []).length;
  const num = +m[2];
  return { num, acc, semis: mod(MAJ[(num - 1) % 7] + acc, 12) };
}

export interface ScaleDef {
  name: string;
  group: "Common" | "Modes" | "Other";
  degs: string;
}

export const SCALES: Record<string, ScaleDef> = {
  major:            { name: "Major (Ionian)",          group: "Common", degs: "1 2 3 4 5 6 7" },
  minor:            { name: "Natural Minor (Aeolian)", group: "Common", degs: "1 2 b3 4 5 b6 b7" },
  pentatonicMaj:    { name: "Major Pentatonic",        group: "Common", degs: "1 2 3 5 6" },
  pentatonicMin:    { name: "Minor Pentatonic",        group: "Common", degs: "1 b3 4 5 b7" },
  blues:            { name: "Blues",                   group: "Common", degs: "1 b3 4 b5 5 b7" },
  majorBlues:       { name: "Major Blues",             group: "Common", degs: "1 2 b3 3 5 6" },
  dorian:           { name: "Dorian",                  group: "Modes",  degs: "1 2 b3 4 5 6 b7" },
  phrygian:         { name: "Phrygian",                group: "Modes",  degs: "1 b2 b3 4 5 b6 b7" },
  lydian:           { name: "Lydian",                  group: "Modes",  degs: "1 2 3 #4 5 6 7" },
  mixolydian:       { name: "Mixolydian",              group: "Modes",  degs: "1 2 3 4 5 6 b7" },
  locrian:          { name: "Locrian",                 group: "Modes",  degs: "1 b2 b3 4 b5 b6 b7" },
  harmonicMinor:    { name: "Harmonic Minor",          group: "Other",  degs: "1 2 b3 4 5 b6 7" },
  melodicMinor:     { name: "Melodic Minor",           group: "Other",  degs: "1 2 b3 4 5 6 7" },
  phrygianDominant: { name: "Phrygian Dominant",       group: "Other",  degs: "1 b2 3 4 5 b6 b7" },
  wholeTone:        { name: "Whole Tone",              group: "Other",  degs: "1 2 3 #4 #5 b7" },
  diminished:       { name: "Diminished (Half-Whole)", group: "Other",  degs: "1 b2 b3 3 #4 5 6 b7" },
  diminishedWH:     { name: "Diminished (Whole-Half)", group: "Other",  degs: "1 2 b3 4 b5 b6 6 7" },
  chromatic:        { name: "Chromatic",               group: "Other",  degs: "1 b2 2 b3 3 4 #4 5 b6 6 b7 7" },
};

export const KEYS: string[][] = [["C"], ["C#", "Db"], ["D"], ["D#", "Eb"], ["E"], ["F"], ["F#", "Gb"], ["G"], ["G#", "Ab"], ["A"], ["A#", "Bb"], ["B"]];

export const INT_NAME: Record<string, string> = { "1": "R", b2: "m2", "2": "M2", "#2": "A2", b3: "m3", "3": "M3", "4": "P4", "#4": "A4", b5: "d5", "5": "P5", "#5": "A5", b6: "m6", "6": "M6", bb7: "d7", b7: "m7", "7": "M7" };
const CH_DEG: Record<number, string> = { 0: "R", 3: "♭3", 4: "3", 6: "♭5", 7: "5", 8: "♯5", 9: "♭♭7", 10: "♭7", 11: "7" };
const CH_INT: Record<number, string> = { 0: "R", 3: "m3", 4: "M3", 6: "d5", 7: "P5", 8: "A5", 9: "d7", 10: "m7", 11: "M7" };
const QUAL: Record<string, { s: string; up: boolean; rn: string }> = {
  "4,7": { s: "", up: true, rn: "" },             "3,7": { s: "m", up: false, rn: "" },
  "3,6": { s: "dim", up: false, rn: "°" },        "4,8": { s: "aug", up: true, rn: "+" },
  "4,7,11": { s: "maj7", up: true, rn: "maj7" },  "4,7,10": { s: "7", up: true, rn: "7" },
  "3,7,10": { s: "m7", up: false, rn: "7" },      "3,6,10": { s: "m7♭5", up: false, rn: "ø7" },
  "3,6,9": { s: "dim7", up: false, rn: "°7" },    "3,7,11": { s: "m(maj7)", up: false, rn: "(maj7)" },
  "4,8,11": { s: "maj7♯5", up: true, rn: "+maj7" },
};
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

export interface Note {
  deg: string;
  pc: number;
  semis: number;
  acc: number;
  name: string;
}

export function spell(rootName: string, degs: string[]): Note[] {
  const li = LETTERS.indexOf(rootName[0]);
  const rootPc = mod(LETTER_PC[li] + (rootName.includes("#") ? 1 : rootName.includes("b", 1) ? -1 : 0), 12);
  return degs.map((deg) => {
    const d = parseDeg(deg);
    const letter = (li + d.num - 1) % 7;
    const pc = mod(rootPc + d.semis, 12);
    const acc = mod(pc - LETTER_PC[letter] + 6, 12) - 6;
    return { deg, pc, semis: d.semis, acc, name: LETTERS[letter] + accStr(acc) };
  });
}

export type Spelling = "auto" | "sharp" | "flat";

export function chooseRoot(pc: number, degs: string[], pref: Spelling) {
  const names = KEYS[pc];
  if (names.length === 1) return names[0];
  if (pref === "sharp") return names[0];
  if (pref === "flat") return names[1];
  const score = (n: string) => spell(n, degs).reduce((s, x) => s + Math.abs(x.acc) + (Math.abs(x.acc) > 1 ? 4 : 0), 0);
  const a = score(names[0]), b = score(names[1]);
  if (a !== b) return a < b ? names[0] : names[1];
  return pc === 6 ? names[0] : names[1]; // ties: F#, but Db/Eb/Ab/Bb
}

export interface ChordTone {
  rel: number;
  deg: string;
  int: string;
}

export interface Chord {
  i: number;
  rn: string;
  name: string;
  tones: Note[];
  rel: number[];
  map: Map<number, ChordTone>;
  rootPc: number;
}

export function buildChord(notes: Note[], i: number, seventh: boolean): Chord {
  const idx = [i, i + 2, i + 4].concat(seventh ? [i + 6] : []).map((j) => j % 7);
  const tones = idx.map((j) => notes[j]);
  const rel = tones.map((t) => mod(t.pc - tones[0].pc, 12));
  const q = QUAL[rel.slice(1).join(",")] || { s: "?", up: true, rn: "?" };
  const acc = parseDeg(notes[i].deg).acc;
  const rn = (acc < 0 ? "♭" : acc > 0 ? "♯" : "") + (q.up ? ROMAN[i] : ROMAN[i].toLowerCase()) + q.rn;
  const map = new Map(tones.map((t, k) => [t.pc, { rel: rel[k], deg: CH_DEG[rel[k]] || "?", int: CH_INT[rel[k]] || "?" }]));
  return { i, rn, name: sym(tones[0].name) + q.s, tones, rel, map, rootPc: tones[0].pc };
}

// ═════════════════════════ Instruments ═════════════════════════
export interface Tuning {
  id: string;
  inst: string;
  label: string;
  notes: string;
}

export const TUNINGS: Tuning[] = [
  // The piano is modelled as one "string" from C3 with 36 "frets" (C3–C6), so scale/chord/MIDI logic works unchanged.
  { id: "piano",      inst: "Piano",           label: "Keyboard (C3–C6)",      notes: "C3" },
  { id: "standard",   inst: "Guitar",          label: "Standard",              notes: "E2 A2 D3 G3 B3 E4" },
  { id: "dropD",      inst: "Guitar",          label: "Drop D",                notes: "D2 A2 D3 G3 B3 E4" },
  { id: "halfDown",   inst: "Guitar",          label: "Half step down",        notes: "Eb2 Ab2 Db3 Gb3 Bb3 Eb4" },
  { id: "fullDown",   inst: "Guitar",          label: "Full step down",        notes: "D2 G2 C3 F3 A3 D4" },
  { id: "dropC",      inst: "Guitar",          label: "Drop C",                notes: "C2 G2 C3 F3 A3 D4" },
  { id: "DADGAD",     inst: "Guitar",          label: "DADGAD",                notes: "D2 A2 D3 G3 A3 D4" },
  { id: "openD",      inst: "Guitar",          label: "Open D",                notes: "D2 A2 D3 F#3 A3 D4" },
  { id: "openG",      inst: "Guitar",          label: "Open G",                notes: "D2 G2 D3 G3 B3 D4" },
  { id: "openE",      inst: "Guitar",          label: "Open E",                notes: "E2 B2 E3 G#3 B3 E4" },
  { id: "openA",      inst: "Guitar",          label: "Open A",                notes: "E2 A2 E3 A3 C#4 E4" },
  { id: "openC",      inst: "Guitar",          label: "Open C",                notes: "C2 G2 C3 G3 C4 E4" },
  { id: "bass4",      inst: "Bass",            label: "4-string",              notes: "E1 A1 D2 G2" },
  { id: "bass4DropD", inst: "Bass",            label: "4-string drop D",       notes: "D1 A1 D2 G2" },
  { id: "bass5",      inst: "Bass",            label: "5-string",              notes: "B0 E1 A1 D2 G2" },
  { id: "uke",        inst: "Ukulele",         label: "Standard (re-entrant)", notes: "G4 C4 E4 A4" },
];

export function noteToMidi(n: string) {
  const m = n.match(/^([A-G])([#b]?)(-?\d)$/)!;
  return LETTER_PC[LETTERS.indexOf(m[1])] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (+m[3] + 1) * 12;
}

export interface GString {
  name: string;
  midi: number;
}

// CAGED needs the top six strings tuned in standard intervals (4ths with a major 3rd G→B).
function cagedAString(strings: GString[]) {
  const n = strings.length;
  if (n < 6) return -1;
  const top = strings.slice(-6).map((s) => s.midi);
  const iv = top.slice(1).map((m, i) => m - top[i]).join(",");
  return iv === "5,5,5,4,5" ? n - 5 : -1;
}

export type CagedShape = "C" | "A" | "G" | "E" | "D";
export interface CagedWindow {
  s: CagedShape;
  a: number;
  b: number;
  color: string;
  row: number;
}

// Fret windows relative to the root's fret on the A string (rA).  Key of C (rA=3): C 0–3, A 2–5, G 4–8, E 7–10, D 9–13.
const CAGED: CagedWindow[] = [
  { s: "C", a: -3, b: 0,  color: "#ef4444", row: 0 },
  { s: "A", a: -1, b: 2,  color: "#f59e0b", row: 1 },
  { s: "G", a: 1,  b: 5,  color: "#22c55e", row: 0 },
  { s: "E", a: 4,  b: 7,  color: "#3b82f6", row: 1 },
  { s: "D", a: 6,  b: 10, color: "#a855f7", row: 2 },
];

export function cagedWindows(aMidi: number, rootPc: number, nFrets: number) {
  const rA = mod(rootPc - aMidi, 12);
  const out: CagedWindow[] = [];
  for (const sh of CAGED)
    for (const k of [-24, -12, 0, 12, 24]) {
      const a = rA + sh.a + k, b = rA + sh.b + k;
      if (b >= 0 && a <= nFrets) out.push({ ...sh, a: Math.max(0, a), b: Math.min(nFrets, b) });
    }
  return out;
}

// ═════════════════════════ State ═════════════════════════
export type Labels = "note" | "degree" | "interval" | "none";
export type Caged = "off" | "all" | CagedShape;

export interface FretState {
  tuning: string;
  key: number;
  scale: string;
  frets: number;
  labels: Labels;
  spell: Spelling;
  caged: Caged;
  chord: number;
  sev: boolean;
  lefty: boolean;
}

export const FRET_OPTIONS = [12, 15, 17, 21, 22, 24];
export const PIANO_KEYS = 36; // C3 → C6

export const DEFAULTS: FretState = { tuning: "standard", key: 0, scale: "major", frets: 22, labels: "note", spell: "auto", caged: "off", chord: -1, sev: false, lefty: false };

export function stateFromHash(hash: string): FretState {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const s: FretState = { ...DEFAULTS }; // anything not in the link falls back to defaults
  if (TUNINGS.some((t) => t.id === p.get("t"))) s.tuning = p.get("t")!;
  if (p.has("k") && +p.get("k")! >= 0 && +p.get("k")! < 12) s.key = +p.get("k")!;
  if (SCALES[p.get("s") ?? ""]) s.scale = p.get("s")!;
  if (FRET_OPTIONS.includes(+p.get("f")!)) s.frets = +p.get("f")!;
  if (["note", "degree", "interval", "none"].includes(p.get("l")!)) s.labels = p.get("l") as Labels;
  if (["auto", "sharp", "flat"].includes(p.get("sp")!)) s.spell = p.get("sp") as Spelling;
  if (["off", "all", "C", "A", "G", "E", "D"].includes(p.get("cg")!)) s.caged = p.get("cg") as Caged;
  if (p.has("c") && +p.get("c")! >= 0 && +p.get("c")! < 7) s.chord = +p.get("c")!;
  s.sev = p.get("7") === "1";
  s.lefty = p.get("lh") === "1";
  return s;
}

export function hashFromState(s: FretState) {
  const p = new URLSearchParams();
  const add = (k: string, v: string | number | boolean, d: string | number | boolean) => {
    if (v !== d) p.set(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
  };
  add("t", s.tuning, DEFAULTS.tuning); add("k", s.key, DEFAULTS.key); add("s", s.scale, DEFAULTS.scale);
  add("f", s.frets, DEFAULTS.frets); add("l", s.labels, DEFAULTS.labels); add("sp", s.spell, DEFAULTS.spell);
  add("cg", s.caged, DEFAULTS.caged); add("c", s.chord, DEFAULTS.chord); add("7", s.sev, DEFAULTS.sev); add("lh", s.lefty, DEFAULTS.lefty);
  return p.toString();
}

// ═════════════════════════ Model ═════════════════════════
export function buildModel(state: FretState) {
  const tuning = TUNINGS.find((t) => t.id === state.tuning) || TUNINGS[1];
  const isPiano = tuning.inst === "Piano";
  const strings: GString[] = tuning.notes.split(" ").map((n) => ({ name: sym(n.replace(/-?\d+$/, "")), midi: noteToMidi(n) }));
  const scale = SCALES[state.scale] ?? SCALES[DEFAULTS.scale];
  const degs = scale.degs.split(" ");
  const rootName = chooseRoot(state.key, degs, state.spell);
  const notes = spell(rootName, degs);
  const byPc = new Map(notes.map((n) => [n.pc, n]));
  const heptatonic = degs.length === 7 && new Set(degs.map((d) => parseDeg(d).num)).size === 7;
  const chord = heptatonic && state.chord >= 0 ? buildChord(notes, state.chord, state.sev) : null;
  const aIdx = isPiano ? -1 : cagedAString(strings);
  const cagedOn = aIdx >= 0 && state.caged !== "off";
  const nFrets = isPiano ? PIANO_KEYS : state.frets;
  const windows = cagedOn ? cagedWindows(strings[aIdx].midi, state.key, nFrets) : [];
  const focus = cagedOn && state.caged !== "all" ? windows.filter((w) => w.s === state.caged) : null;
  return { tuning, strings, scale, degs, rootName, rootPc: state.key, notes, byPc, heptatonic, chord, cagedAvail: aIdx >= 0, cagedOn, windows, focus, nFrets, isPiano };
}

export type Model = ReturnType<typeof buildModel>;

export const inFocus = (M: Model, f: number) => !M.focus || M.focus.some((w) => f >= w.a && f <= w.b);

/** Lowest playable pitch of `pc` on the neck, preferring the focused CAGED shape. */
export function lowestPos(M: Model, pc: number) {
  let best: number | null = null, bestFocus: number | null = null;
  for (const s of M.strings) {
    for (let f = 0; f <= M.nFrets; f++) {
      const m = s.midi + f;
      if (mod(m, 12) !== pc) continue;
      if (best == null || m < best) best = m;
      if (inFocus(M, f) && M.focus && (bestFocus == null || m < bestFocus)) bestFocus = m;
    }
  }
  return (bestFocus ?? best ?? 0) as number;
}
