// Single source of truth for the Tools dropdown and the landing page.
// Add a tool: create app/<slug>/page.tsx, then add an entry here.

export type ToolIcon = "fretboard" | "circle" | "score" | "synth";

export interface Tool {
  href: string;
  name: string;
  blurb: string;
  icon: ToolIcon;
}

export interface ToolGroup {
  label: string;
  tools: Tool[];
}

export const TOOL_GROUPS: ToolGroup[] = [
  {
    label: "Guitar",
    tools: [
      {
        href: "/fretboard",
        name: "Fretboard Visualizer",
        blurb: "Scales, modes, CAGED shapes and diatonic chords on any tuning.",
        icon: "fretboard",
      },
    ],
  },
  {
    label: "Theory",
    tools: [
      {
        href: "/circle-of-fifths",
        name: "Circle of Fifths",
        blurb: "Rotating key wheel with chords, key signatures and progressions.",
        icon: "circle",
      },
    ],
  },
  {
    label: "Play",
    tools: [
      {
        href: "/synth",
        name: "Synth",
        blurb: "A polyphonic synth with envelope, filter and effects. Plays from keys or MIDI.",
        icon: "synth",
      },
    ],
  },
  {
    label: "Convert",
    tools: [
      {
        href: "/score-to-midi",
        name: "Score to MIDI",
        blurb: "Turn a PDF or photo of sheet music into MIDI and MusicXML.",
        icon: "score",
      },
    ],
  },
];

export const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools.map((t) => ({ ...t, group: g.label })));
