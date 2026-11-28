// Music data for the circle of fifths. Index 0 = C at 12 o'clock, then clockwise by fifths.

export type ChordQuality = "maj" | "min" | "dim";

export interface KeyInfo {
  major: string; // label on the inner ring
  minor: string; // relative minor, middle ring
  dim: string; // leading-tone diminished (vii°), outer ring
  scale: string[]; // the 7 notes of the major scale
  signature: { count: number; type: "sharps" | "flats" | "none" };
  alt?: { major: string; scale: string[]; signature: { count: number; type: "sharps" | "flats" } };
}

export const KEYS: KeyInfo[] = [
  { major: "C", minor: "Am", dim: "B°", scale: ["C", "D", "E", "F", "G", "A", "B"], signature: { count: 0, type: "none" } },
  { major: "G", minor: "Em", dim: "F♯°", scale: ["G", "A", "B", "C", "D", "E", "F♯"], signature: { count: 1, type: "sharps" } },
  { major: "D", minor: "Bm", dim: "C♯°", scale: ["D", "E", "F♯", "G", "A", "B", "C♯"], signature: { count: 2, type: "sharps" } },
  { major: "A", minor: "F♯m", dim: "G♯°", scale: ["A", "B", "C♯", "D", "E", "F♯", "G♯"], signature: { count: 3, type: "sharps" } },
  { major: "E", minor: "C♯m", dim: "D♯°", scale: ["E", "F♯", "G♯", "A", "B", "C♯", "D♯"], signature: { count: 4, type: "sharps" } },
  { major: "B", minor: "G♯m", dim: "A♯°", scale: ["B", "C♯", "D♯", "E", "F♯", "G♯", "A♯"], signature: { count: 5, type: "sharps" } },
  {
    major: "G♭/F♯", minor: "E♭m/D♯m", dim: "F°/E♯°",
    scale: ["G♭", "A♭", "B♭", "C♭", "D♭", "E♭", "F"], signature: { count: 6, type: "flats" },
    alt: { major: "F♯", scale: ["F♯", "G♯", "A♯", "B", "C♯", "D♯", "E♯"], signature: { count: 6, type: "sharps" } },
  },
  { major: "D♭", minor: "B♭m", dim: "C°", scale: ["D♭", "E♭", "F", "G♭", "A♭", "B♭", "C"], signature: { count: 5, type: "flats" } },
  { major: "A♭", minor: "Fm", dim: "G°", scale: ["A♭", "B♭", "C", "D♭", "E♭", "F", "G"], signature: { count: 4, type: "flats" } },
  { major: "E♭", minor: "Cm", dim: "D°", scale: ["E♭", "F", "G", "A♭", "B♭", "C", "D"], signature: { count: 3, type: "flats" } },
  { major: "B♭", minor: "Gm", dim: "A°", scale: ["B♭", "C", "D", "E♭", "F", "G", "A"], signature: { count: 2, type: "flats" } },
  { major: "F", minor: "Dm", dim: "E°", scale: ["F", "G", "A", "B♭", "C", "D", "E"], signature: { count: 1, type: "flats" } },
];

export const SHARP_ORDER = ["F♯", "C♯", "G♯", "D♯", "A♯", "E♯", "B♯"];
export const FLAT_ORDER = ["B♭", "E♭", "A♭", "D♭", "G♭", "C♭", "F♭"];

export interface DiatonicChord {
  numeral: string;
  root: string;
  quality: ChordQuality;
  name: string;
  fn: "Tonic" | "Subdominant" | "Dominant";
}

const DEGREES: { numeral: string; quality: ChordQuality; fn: DiatonicChord["fn"] }[] = [
  { numeral: "I", quality: "maj", fn: "Tonic" },
  { numeral: "ii", quality: "min", fn: "Subdominant" },
  { numeral: "iii", quality: "min", fn: "Tonic" },
  { numeral: "IV", quality: "maj", fn: "Subdominant" },
  { numeral: "V", quality: "maj", fn: "Dominant" },
  { numeral: "vi", quality: "min", fn: "Tonic" },
  { numeral: "vii°", quality: "dim", fn: "Dominant" },
];

const SUFFIX: Record<ChordQuality, string> = { maj: "", min: "m", dim: "°" };

export function diatonicChords(scale: string[]): DiatonicChord[] {
  return DEGREES.map((d, i) => ({
    ...d,
    root: scale[i],
    name: scale[i] + SUFFIX[d.quality],
  }));
}

export const PROGRESSIONS: { name: string; degrees: number[] }[] = [
  { name: "I – IV – V – I", degrees: [0, 3, 4, 0] },
  { name: "I – V – vi – IV", degrees: [0, 4, 5, 3] },
  { name: "ii – V – I", degrees: [1, 4, 0] },
  { name: "I – vi – IV – V", degrees: [0, 5, 3, 4] },
  { name: "vi – IV – I – V", degrees: [5, 3, 0, 4] },
  { name: "I – IV – vii° – iii – vi – ii – V – I", degrees: [0, 3, 6, 2, 5, 1, 4, 0] },
];

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Pitch class (0–11) of a note name such as "F♯", "B♭" or "E♯". */
export function pitchClass(note: string): number {
  let pc = LETTER[note[0]];
  for (const ch of note.slice(1)) {
    if (ch === "♯" || ch === "#") pc += 1;
    if (ch === "♭" || ch === "b") pc -= 1;
  }
  return ((pc % 12) + 12) % 12;
}

export const TRIAD: Record<ChordQuality, number[]> = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6] };

export const mod12 = (n: number) => ((n % 12) + 12) % 12;
