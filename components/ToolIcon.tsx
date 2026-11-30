import type { ToolIcon as Icon } from "@/lib/tools";

export function ToolIcon({ icon, size = 18 }: { icon: Icon; size?: number }) {
  const common = { className: "ic", viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": true } as const;
  switch (icon) {
    case "fretboard":
      return (
        <svg {...common}>
          <rect x="2.5" y="6" width="19" height="12" rx="2" />
          <path d="M8 6v12M13 6v12M17.5 6v12M2.5 10h19M2.5 14h19" strokeWidth={1.2} />
          <circle cx="10.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case "circle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" strokeWidth={1.2} />
        </svg>
      );
    case "score":
      return (
        <svg {...common}>
          <path d="M3 7h18M3 10.5h18M3 14h18M3 17.5h18" strokeWidth={1.1} />
          <path d="M10 17.5V6.5l6-1.5v11" />
          <ellipse cx="8.5" cy="17.5" rx="1.9" ry="1.4" fill="currentColor" stroke="none" />
          <ellipse cx="14.5" cy="16" rx="1.9" ry="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case "synth":
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="2" />
          <path d="M7 19v-5M12 19v-5M17 19v-5" strokeWidth={1.2} />
          <path d="M5 9.5c1.2-2 2.3-2 3.5 0s2.3 2 3.5 0 2.3-2 3.5 0 2.3 2 3.5 0" strokeWidth={1.3} />
        </svg>
      );
  }
}
