import type { Metadata } from "next";
import { FretboardApp } from "@/components/fretboard/FretboardApp";

export const metadata: Metadata = {
  title: "Fretboard Scale Visualizer",
  description: "Scales, modes, CAGED shapes, chord voicings and a tuner for piano, guitar, bass and ukulele. Click any fret or key to hear it.",
};

export default function Page() {
  return <FretboardApp />;
}
