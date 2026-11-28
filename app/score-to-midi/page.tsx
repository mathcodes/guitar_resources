import type { Metadata } from "next";
import { ScoreToMidi } from "@/components/score-to-midi/ScoreToMidi";

export const metadata: Metadata = {
  title: "Score to MIDI",
  description: "Turn a PDF or photo of sheet music into MIDI and MusicXML, preview it, and play it on the fretboard.",
};

export default function Page() {
  return (
    <>
      <main className="wrap">
        <section className="hero">
          <p className="eyebrow">Sheet music · MIDI · MusicXML</p>
          <h1>Score to <span className="grad">MIDI</span></h1>
          <p className="lede">Upload a PDF or a photo of printed sheet music. An AI model reads the notes, and you get a preview, a MIDI file, a MusicXML file you can edit in MuseScore, and playback on the fretboard.</p>
        </section>
        <ScoreToMidi />
      </main>
      <footer className="wrap footer">
        <span>Works best on clean, printed single-line parts. Dense piano scores and handwriting will need corrections.</span>
        <span className="keys"><kbd>T</kbd> theme</span>
      </footer>
    </>
  );
}
