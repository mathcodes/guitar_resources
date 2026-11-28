// Monophonic pitch detection (YIN) for the tuner.
// Window 2048 samples with lags down to ~27 Hz, so a 5-string bass low B (30.9 Hz) is in range.

export interface PitchReading { hz: number; clarity: number }

/** Returns the fundamental of `buf`, or null for silence / no clear pitch. `buf` must be ≥ 2048 + sampleRate/27 long. */
export function detectPitch(buf: Float32Array, sampleRate: number, minHz = 27, maxHz = 1500): PitchReading | null {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.008) return null; // silence

  const W = 2048;
  const maxLag = Math.min(Math.floor(sampleRate / minHz), buf.length - W - 1);
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const d = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let s = 0;
    for (let j = 0; j < W; j++) {
      const x = buf[j] - buf[j + tau];
      s += x * x;
    }
    d[tau] = s;
  }
  // Cumulative mean normalised difference.
  const c = new Float32Array(maxLag + 1);
  c[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    run += d[tau];
    c[tau] = run ? (d[tau] * tau) / run : 1;
  }
  // First dip under the threshold, then walk to its local minimum.
  const TH = 0.15;
  let tau = -1;
  for (let t = minLag; t <= maxLag; t++) {
    if (c[t] < TH) {
      while (t + 1 <= maxLag && c[t + 1] < c[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;
  // Parabolic interpolation for sub-sample accuracy.
  const a = c[tau - 1] ?? c[tau], b = c[tau], e = c[tau + 1] ?? c[tau];
  const den = a + e - 2 * b;
  const shift = den ? (a - e) / (2 * den) : 0;
  return { hz: sampleRate / (tau + shift), clarity: 1 - b };
}

const NAMES_SHARP = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const NAMES_FLAT = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

export const hzToMidi = (hz: number, a4 = 440) => 69 + 12 * Math.log2(hz / a4);
export const midiToHz = (m: number, a4 = 440) => a4 * Math.pow(2, (m - 69) / 12);
export function midiName(m: number, flats = false) {
  const r = Math.round(m);
  return { name: (flats ? NAMES_FLAT : NAMES_SHARP)[((r % 12) + 12) % 12], octave: Math.floor(r / 12) - 1 };
}
