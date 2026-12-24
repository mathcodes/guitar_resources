import type { Metadata } from "next";
import { SynthApp } from "@/components/synth/SynthApp";

export const metadata: Metadata = {
  title: "Synth",
  description: "A polyphonic browser synth with ADSR, a resonant filter, delay and reverb. Play it with your computer keyboard, the mouse, touch or a MIDI keyboard.",
};

export default function Page() {
  return (
    <>
      <main className="wrap">
        <section className="hero">
          <p className="eyebrow">Synth · Keyboard · MIDI</p>
          <h1>Poly <span className="grad">Synth</span></h1>
          <p className="lede">A 16-voice subtractive synth. Shape the sound with the envelope and filter, then play it from your computer keyboard, the on-screen keys, or a MIDI controller.</p>
        </section>
        <SynthApp />
      </main>
      <footer className="wrap footer">
        <span>Drag across the keys for a glissando · plug in a MIDI keyboard for velocity.</span>
        <span className="keys"><kbd>A</kbd>–<kbd>;</kbd> play (<kbd>W</kbd> <kbd>E</kbd> <kbd>T</kbd> <kbd>Y</kbd> <kbd>U</kbd> <kbd>O</kbd> <kbd>P</kbd> sharps) · <kbd>Z</kbd>/<kbd>X</kbd> octave</span>
      </footer>
    </>
  );
}
