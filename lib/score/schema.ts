// Score model shared by the OMR API route (what the vision model must return)
// and the client-side converters (MusicXML + MIDI are generated from this in code,
// so the model never has to write MusicXML by hand).
import { z } from "zod";

export const DURATIONS = ["whole", "half", "quarter", "eighth", "16th", "32nd"] as const;
export type Duration = (typeof DURATIONS)[number];

export const NoteSchema = z.object({
  pitches: z
    .array(z.string())
    .describe('Written pitches in scientific notation, e.g. "C4", "F#3", "Bb5" (middle C = C4). Empty array = rest. Several = a chord.'),
  dur: z.enum(DURATIONS).describe("Notated duration value"),
  dots: z.number().int().min(0).max(2).describe("Augmentation dots"),
  triplet: z.boolean().describe("True if this note is part of a triplet (3 in the time of 2)"),
  tie: z.boolean().describe("True if this note is tied to the next note of the same pitch"),
});

export const MeasureSchema = z.object({
  number: z.number().int().describe("Measure number as printed (or counted); pickup measure = 0"),
  notes: z.array(NoteSchema).describe("Notes and rests of the main (top) voice, in order"),
  timeSig: z
    .object({ beats: z.number().int(), beatType: z.number().int() })
    .nullable()
    .describe("Only when the time signature changes at this measure, otherwise null"),
  keyFifths: z.number().int().min(-7).max(7).nullable().describe("Only when the key changes here, otherwise null"),
  tempo: z.number().nullable().describe("Quarter-note BPM, only when a tempo mark appears here, otherwise null"),
});

export const PartSchema = z.object({
  name: z.string().describe('Part / staff name, e.g. "Guitar", "Piano RH", "Voice"'),
  instrument: z.string().describe('Instrument, e.g. "guitar", "piano", "bass", "voice", "flute"'),
  clef: z.enum(["treble", "bass", "treble8"]).describe('"treble8" = treble clef with an 8 below (guitar notation)'),
  measures: z.array(MeasureSchema),
});

export const ScoreSchema = z.object({
  title: z.string(),
  composer: z.string().nullable(),
  tempo: z.number().describe("Starting quarter-note BPM; estimate from the tempo marking if no number (default 100)"),
  timeSig: z.object({ beats: z.number().int(), beatType: z.number().int() }),
  keyFifths: z.number().int().min(-7).max(7).describe("Key signature: sharps positive, flats negative"),
  mode: z.enum(["major", "minor"]),
  parts: z.array(PartSchema).min(1),
  uncertain: z
    .array(z.string())
    .describe('Short notes on anything you could not read confidently, e.g. "m. 7: rhythm unclear"; empty if none'),
});

export type Note = z.infer<typeof NoteSchema>;
export type Measure = z.infer<typeof MeasureSchema>;
export type Part = z.infer<typeof PartSchema>;
export type Score = z.infer<typeof ScoreSchema>;

const BASE: Record<Duration, number> = { whole: 4, half: 2, quarter: 1, eighth: 0.5, "16th": 0.25, "32nd": 0.125 };

/** Length of a note in quarter notes. */
export function quarters(n: Pick<Note, "dur" | "dots" | "triplet">): number {
  let q = BASE[n.dur] * (n.dots === 2 ? 1.75 : n.dots === 1 ? 1.5 : 1);
  if (n.triplet) q = (q * 2) / 3;
  return q;
}

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface ParsedPitch { step: string; alter: number; octave: number; midi: number }

/** "F#3" / "Bb5" / "C♯4" / "Ebb2" → parts + MIDI number (C4 = 60). Returns null if unreadable. */
export function parsePitch(raw: string): ParsedPitch | null {
  const s = raw.trim().replace(/♯/g, "#").replace(/♭/g, "b").replace(/𝄪/g, "x");
  const m = /^([A-Ga-g])(##|#|x|bb|b|n)?(-?\d)$/.exec(s);
  if (!m) return null;
  const step = m[1].toUpperCase();
  const acc = m[2] ?? "";
  const alter = acc === "#" ? 1 : acc === "##" || acc === "x" ? 2 : acc === "b" ? -1 : acc === "bb" ? -2 : 0;
  const octave = +m[3];
  return { step, alter, octave, midi: (octave + 1) * 12 + LETTER[step] + alter };
}

/** Measures whose length doesn't match the time signature (pickups and final bars excluded). */
export function rhythmWarnings(score: Score): string[] {
  const out: string[] = [];
  score.parts.forEach((p) => {
    let ts = score.timeSig;
    p.measures.forEach((m, i) => {
      if (m.timeSig) ts = m.timeSig;
      const want = (ts.beats * 4) / ts.beatType;
      const got = m.notes.reduce((a, n) => a + quarters(n), 0);
      const edge = i === 0 || i === p.measures.length - 1;
      if (!edge && Math.abs(got - want) > 0.01) {
        out.push(`${p.name}, m. ${m.number}: ${fmtQ(got)} beats instead of ${fmtQ(want)}`);
      }
    });
  });
  return out;
}

const fmtQ = (q: number) => (Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0$/, ""));
