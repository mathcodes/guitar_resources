// Parameter definitions with no audio imports, so the page can render before Tone.js loads.
import type { SynthParams, Wave } from "./engine";

export const WAVES: Wave[] = ["sine", "triangle", "square", "sawtooth"];

export const DEFAULTS: SynthParams = {
  wave: "sawtooth", attack: 0.02, decay: 0.2, sustain: 0.6, release: 0.8,
  cutoff: 2000, resonance: 1, delayMix: 0.15, reverbMix: 0.25, volume: -12,
};

type NumKey = Exclude<keyof SynthParams, "wave">;

export interface Param {
  key: NumKey;
  label: string;
  min: number;
  max: number;
  /** Log sliders spread frequency and time ranges evenly across their travel. */
  log?: boolean;
  fmt: (v: number) => string;
}

const sec = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const pct = (v: number) => `${Math.round(v * 100)}%`;

export const PARAM_GROUPS: { id: string; name: string; desc: string; params: Param[] }[] = [
  { id: "env", name: "Envelope", desc: "How each note fades in and out", params: [
    { key: "attack", label: "Attack", min: 0.001, max: 2, log: true, fmt: sec },
    { key: "decay", label: "Decay", min: 0.01, max: 2, log: true, fmt: sec },
    { key: "sustain", label: "Sustain", min: 0, max: 1, fmt: pct },
    { key: "release", label: "Release", min: 0.01, max: 4, log: true, fmt: sec },
  ]},
  { id: "filter", name: "Filter", desc: "Low-pass: darker below the cutoff", params: [
    { key: "cutoff", label: "Cutoff", min: 60, max: 12000, log: true, fmt: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`) },
    { key: "resonance", label: "Reso", min: 0.1, max: 20, fmt: (v) => v.toFixed(1) },
  ]},
  { id: "fx", name: "Effects", desc: "Delay and reverb, then a limiter", params: [
    { key: "delayMix", label: "Delay", min: 0, max: 1, fmt: pct },
    { key: "reverbMix", label: "Reverb", min: 0, max: 1, fmt: pct },
    { key: "volume", label: "Volume", min: -40, max: 0, fmt: (v) => `${Math.round(v)} dB` },
  ]},
];

// Slider position (0..1000) <-> parameter value
const STEPS = 1000;
export function toSlider(p: Param, v: number) {
  const t = p.log ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min);
  return Math.round(Math.min(1, Math.max(0, t)) * STEPS);
}
export function fromSlider(p: Param, pos: number) {
  const t = pos / STEPS;
  return p.log ? p.min * Math.pow(p.max / p.min, t) : p.min + t * (p.max - p.min);
}

// Saved patch (per browser), same idea as the fretboard's saved effects.
const STORAGE_KEY = "synth-patch";
export function loadPatch(): SynthParams {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const saved = JSON.parse(raw) as Partial<SynthParams>;
    const out = { ...DEFAULTS };
    if (WAVES.includes(saved.wave as Wave)) out.wave = saved.wave as Wave;
    for (const g of PARAM_GROUPS) for (const p of g.params) {
      const v = saved[p.key];
      if (typeof v === "number" && Number.isFinite(v)) out[p.key] = Math.min(p.max, Math.max(p.min, v));
    }
    return out;
  } catch {
    return DEFAULTS;
  }
}
export function savePatch(p: SynthParams) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {}
}

// Computer keyboard -> semitone offset from the base C (piano-style layout)
export const KEYMAP: Record<string, number> = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
  k: 12, o: 13, l: 14, p: 15, ";": 16,
};

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const noteName = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
export const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);
