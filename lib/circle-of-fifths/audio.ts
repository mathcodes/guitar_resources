"use client";

import { ChordQuality, TRIAD, pitchClass } from "./music";

let ctx: AudioContext | null = null;

function getCtx() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Soft plucked-ish tone built from two detuned oscillators and a lowpass. */
function tone(midi: number, start: number, dur: number, gain = 0.18) {
  const ac = getCtx();
  const out = ac.createGain();
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2600, start);
  filter.frequency.exponentialRampToValueAtTime(700, start + dur);

  out.gain.setValueAtTime(0.0001, start);
  out.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  out.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  for (const [type, detune] of [["triangle", 0], ["sawtooth", 6]] as const) {
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.value = midiToHz(midi);
    osc.detune.value = detune;
    const g = ac.createGain();
    g.gain.value = type === "sawtooth" ? 0.25 : 1;
    osc.connect(g).connect(filter);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }
  filter.connect(out).connect(ac.destination);
}

/** Root-position triad voiced around middle C, with the bass note an octave down. */
export function playChord(root: string, quality: ChordQuality, when = 0, dur = 1.2) {
  const ac = getCtx();
  const t = ac.currentTime + when;
  const base = 48 + pitchClass(root); // C3..B3
  tone(base - 12, t, dur, 0.12);
  TRIAD[quality].forEach((iv, i) => tone(base + iv, t + i * 0.025, dur));
}

export function playScale(scale: string[]) {
  const ac = getCtx();
  const t = ac.currentTime;
  let midi = 60 + pitchClass(scale[0]);
  if (midi > 66) midi -= 12;
  const start = midi;
  const notes = [midi];
  for (let i = 1; i < scale.length; i++) {
    const pc = pitchClass(scale[i]);
    do midi++; while (midi % 12 !== pc);
    notes.push(midi);
  }
  notes.push(start + 12);
  notes.forEach((m, i) => tone(m, t + i * 0.22, 0.5));
}
