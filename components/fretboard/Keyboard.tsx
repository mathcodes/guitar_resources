import type { CSSProperties } from "react";
import { INT_NAME, type ChordTone, type Labels, type Model, type Note, mod, sym } from "@/lib/fretboard/theory";
import type { Palette } from "./Neck";

const BLACK = new Set([1, 3, 6, 8, 10]);
const W = 1100, mL = 22, mR = 22, mT = 18;
const WH = 200, BH = 124;

function geometry(M: Model) {
  const lo = M.strings[0].midi, hi = lo + M.nFrets;
  const whites: number[] = [];
  for (let m = lo; m <= hi; m++) if (!BLACK.has(mod(m, 12))) whites.push(m);
  const ww = (W - mL - mR) / whites.length, bw = ww * 0.6;
  const H = mT + WH + 30;
  const keys = [] as { midi: number; black: boolean; x: number; w: number; h: number; cx: number; cy: number }[];
  whites.forEach((m, i) => {
    const x = mL + i * ww;
    keys.push({ midi: m, black: false, x, w: ww, h: WH, cx: x + ww / 2, cy: mT + WH - 24 });
  });
  for (let m = lo; m <= hi; m++) {
    if (!BLACK.has(mod(m, 12))) continue;
    const left = whites.indexOf(m - 1);
    if (left < 0) continue;
    const x = mL + (left + 1) * ww - bw / 2;
    keys.push({ midi: m, black: true, x, w: bw, h: BH, cx: x + bw / 2, cy: mT + BH - 20 });
  }
  const r = Math.min(12, ww * 0.34);
  return { W, H, keys, r, lo, hi };
}

export function keyboardSize(M: Model) {
  const G = geometry(M);
  return { W: G.W, H: G.H };
}

/** Where to draw a sounding MIDI note on the keyboard (used by the MIDI overlay). */
export function keyboardGeo(M: Model) {
  const G = geometry(M);
  const byMidi = new Map(G.keys.map((k) => [k.midi, k]));
  return { r: G.r, at: (midi: number) => byMidi.get(midi) ?? null };
}

function labelFor(labels: Labels, n: Note, ct: ChordTone | null | undefined) {
  switch (labels) {
    case "note": return sym(n.name);
    case "degree": return ct ? ct.deg : sym(n.deg);
    case "interval": return ct ? ct.int : INT_NAME[n.deg] || n.deg;
    default: return "";
  }
}

interface Props {
  M: Model;
  P: Palette;
  labels: Labels;
  exportMode?: boolean;
  onPointerDown?: React.PointerEventHandler<SVGSVGElement>;
  midiLayerRef?: React.Ref<SVGGElement>;
}

/** Piano view of the current scale/chord: C3–C6, same colours and labels as the neck. */
export function Keyboard({ M, P, labels, exportMode = false, onPointerDown, midiLayerRef }: Props) {
  const G = geometry(M);
  const ch = M.chord;
  const font = exportMode ? "Helvetica, Arial, sans-serif" : "Inter, system-ui, sans-serif";
  const ordered = [...G.keys.filter((k) => !k.black), ...G.keys.filter((k) => k.black)];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={exportMode ? undefined : "neck keyboard"}
      viewBox={`0 0 ${G.W} ${G.H}`}
      width={exportMode ? G.W : undefined}
      height={exportMode ? G.H : undefined}
      role="img"
      aria-label="Piano keyboard diagram"
      style={exportMode ? undefined : ({ "--hit-hover": P.hover } as CSSProperties)}
      onPointerDown={onPointerDown}
    >
      {exportMode && <rect x={0} y={0} width={G.W} height={G.H} fill={P.bg} />}
      {ordered.map((k) => (
        <rect key={k.midi} className={k.black ? "pkey black" : "pkey"} data-midi={k.midi} x={k.x + 0.5} y={mT} width={k.w - 1} height={k.h} rx={k.black ? 3 : 5}
          fill={k.black ? "#15161a" : "#f7f5ef"} stroke={k.black ? "#000" : "#b9b4a8"} strokeWidth={1} />
      ))}
      {/* Octave labels under each C */}
      {G.keys.filter((k) => mod(k.midi, 12) === 0).map((k) => (
        <text key={`o${k.midi}`} x={k.cx} y={mT + WH + 18} textAnchor="middle" fontSize={11} fontFamily={font} fill={P.fretNum}>
          C{Math.floor(k.midi / 12) - 1}
        </text>
      ))}
      {/* Scale / chord markers */}
      {ordered.map((k) => {
        const n = M.byPc.get(mod(k.midi, 12));
        if (!n) return null;
        const ct = ch ? ch.map.get(n.pc) : null;
        const fill = ch ? (ct ? (ct.rel === 0 ? P.root : P.chord) : P.ghost) : n.pc === M.rootPc ? P.root : P.tone;
        const text = ch && !ct ? P.ghostText : P.dotText;
        const label = labelFor(labels, n, ct);
        const fs = ([...label].length <= 1 ? 0.95 : [...label].length === 2 ? 0.8 : 0.66) * G.r;
        return (
          <g key={`d${k.midi}`} className="dot" data-midi={k.midi} pointerEvents="none">
            <g className="core">
              <circle cx={k.cx} cy={k.cy} r={G.r} fill={fill} stroke={k.black ? "#9aa1b0" : "#fff"} strokeWidth={1.5} />
              {label && (
                <text x={k.cx} y={k.cy + fs * 0.36} textAnchor="middle" fontSize={fs.toFixed(1)} fontWeight={700} fontFamily={font} fill={text}>{label}</text>
              )}
            </g>
          </g>
        );
      })}
      {!exportMode && <g className="midiLayer" ref={midiLayerRef} pointerEvents="none" />}
    </svg>
  );
}
