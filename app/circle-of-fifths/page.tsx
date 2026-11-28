import type { Metadata } from "next";
import { CircleOfFifths } from "@/components/circle-of-fifths/CircleOfFifths";

export const metadata: Metadata = {
  title: "Circle of Fifths",
  description: "An interactive circle of fifths wheel: drag the window to any key to see its chords, key signature and scale, and hear progressions.",
};

export default function Page() {
  return (
    <>
      <main className="wrap">
        <section className="hero">
          <p className="eyebrow">Theory · Keys · Chords</p>
          <h1>Circle of <span className="grad">Fifths</span></h1>
          <p className="lede">Drag the wooden window to any key, or spin the wheel. The window frames that key&apos;s I–IV–V, ii–iii–vi and vii° chords.</p>
        </section>
        <CircleOfFifths />
      </main>
      <footer className="wrap footer">
        <span>Tap any segment to jump there · tap a chord to hear it.</span>
        <span className="keys"><kbd>←</kbd>/<kbd>→</kbd> window · <kbd>Shift</kbd>+<kbd>←</kbd>/<kbd>→</kbd> wheel · <kbd>Home</kbd> reset · <kbd>T</kbd> theme</span>
      </footer>
    </>
  );
}
