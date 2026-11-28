import type { Metadata } from "next";
import { FretboardApp } from "@/components/fretboard/FretboardApp";

export const metadata: Metadata = {
  title: "Fretboard Scale Visualizer",
  description: "Scales, modes, CAGED shapes and diatonic chords on guitar, 7-string, bass and ukulele. Click any fret to hear it.",
};

export default function Page() {
  return <FretboardApp />;
}
