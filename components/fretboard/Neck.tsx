import type { CSSProperties } from "react";
import { INT_NAME, KEYS, type Caged, type ChordTone, type Labels, type Model, type Note, inFocus, mod, sym } from "@/lib/fretboard/theory";

export const PAL = {
  dark:  { bg: "#111318", board: "#1d1915", board2: "#16130f", edge: "#2b251e", fret: "#8d929e", nut: "#e9e3d5", string: "#cfc7b6", inlay: "rgba(255,255,255,.11)",
           label: "#a7adbb", fretNum: "#5b6273", fretNumHi: "#8a91a3", root: "#f43f5e", tone: "#3b82f6", chord: "#f59e0b", ghost: "#3a404d", ghostText: "#9aa1b0", dotText: "#ffffff", hover: "rgba(255,255,255,.07)" },
  light: { bg: "#ffffff", board: "#f1e6d2", board2: "#e8d9bf", edge: "#d6c4a4", fret: "#9fa5b0", nut: "#ffffff", string: "#7f776a", inlay: "rgba(0,0,0,.13)",
           label: "#4b5262", fretNum: "#9aa0ac", fretNumHi: "#5d6474", root: "#e11d48", tone: "#2563eb", chord: "#d97706", ghost: "#d5d9e1", ghostText: "#5d6474", dotText: "#ffffff", hover: "rgba(0,0,0,.06)" },
};
export type Palette = (typeof PAL)["dark"];

function geometry(nStrings: number, nFrets: number, strip: boolean) {
  const W = 1100, mL = 78, mR = 22;
  const sp = nStrings >= 7 ? 30 : nStrings <= 4 ? 42 : 34;
  const mT = 22 + (strip ? 54 : 0);
  const neckH = sp * (nStrings - 1);
  const H = mT + neckH + 42;
  const neckW = W - mL - mR;
  const et = (i: number) => (1 - Math.pow(2, -i / 12)) / (1 - Math.pow(2, -nFrets / 12));
  const fretX = Array.from({ length: nFrets + 1 }, (_, i) => mL + neckW * (0.7 * et(i) + 0.3 * (i / nFrets)));
  const minW = fretX[nFrets] - fretX[nFrets - 1];
  const r = Math.min(12, minW * 0.42, sp * 0.37);
  const cellX = (f: number): [number, number] => (f === 0 ? [mL - 44, mL - 3] : [fretX[f - 1], fretX[f]]);
  const midX = (f: number) => {
    const [a, b] = cellX(f);
    return (a + b) / 2;
  };
  return { W, H, mL, mR, mT, sp, neckH, neckW, fretX, r, cellX, midX };
}

export function neckSize(M: Model) {
  const G = geometry(M.strings.length, M.nFrets, M.cagedOn);
  return { W: G.W, H: G.H };
}

/** Screen geometry for drawing on top of the neck (used by the MIDI overlay). */
export function neckGeo(M: Model, lefty: boolean) {
  const nS = M.strings.length;
  const G = geometry(nS, M.nFrets, M.cagedOn);
  const X = (x: number) => (lefty ? G.W - x : x);
  return { nS, r: G.r, X, midX: G.midX, yOf: (row: number) => G.mT + row * G.sp };
}

function labelFor(labels: Labels, n: Note, chordTone: ChordTone | null | undefined) {
  switch (labels) {
    case "note": return sym(n.name);
    case "degree": return chordTone ? chordTone.deg : sym(n.deg);
    case "interval": return chordTone ? chordTone.int : INT_NAME[n.deg] || n.deg;
    default: return "";
  }
}

interface Props {
  M: Model;
  P: Palette;
  labels: Labels;
  caged: Caged;
  spelling: "auto" | "sharp" | "flat";
  lefty: boolean;
  exportMode?: boolean;
  onPointerDown?: React.PointerEventHandler<SVGSVGElement>;
  svgRef?: React.Ref<SVGSVGElement>;
  /** Empty <g> the MIDI player draws sounding notes into (screen only). */
  midiLayerRef?: React.Ref<SVGGElement>;
  /** Fade the scale dots while MIDI notes are shown. */
  midiOn?: boolean;
}

export function Neck({ M, P, labels, caged, spelling, lefty, exportMode = false, onPointerDown, svgRef, midiLayerRef, midiOn }: Props) {
  const nS = M.strings.length, nF = M.nFrets;
  const G = geometry(nS, nF, M.cagedOn);
  const { W, H, mL, mT, sp, neckH, neckW, fretX, r } = G;
  const L = lefty;
  const X = (x: number) => (L ? W - x : x);
  const RX = (x: number, w: number) => (L ? W - x - w : x);
  const anchor = (a: "start" | "middle" | "end") => (!L ? a : a === "end" ? "start" : a === "start" ? "end" : a);
  const font = exportMode ? "Helvetica, Arial, sans-serif" : "Inter, system-ui, sans-serif";

  const y0 = mT - 12, bh = neckH + 24;
  const yOf = (s: number) => mT + s * sp; // s = display row, 0 = highest string
  const inlays = M.tuning.inst === "Ukulele" ? [5, 7, 10, 12, 15, 17, 19, 22, 24] : [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];
  const ch = M.chord;
  const rows = Array.from({ length: nS }, (_, s) => ({ s, str: M.strings[nS - 1 - s], y: yOf(s) }));

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      className={exportMode ? undefined : `neck${midiOn ? " midi-on" : ""}`}
      viewBox={`0 0 ${W} ${H}`}
      width={exportMode ? W : undefined}
      height={exportMode ? H : undefined}
      role="img"
      aria-label="Fretboard diagram"
      style={exportMode ? undefined : ({ "--hit-hover": P.hover } as CSSProperties)}
      onPointerDown={onPointerDown}
    >
      {exportMode && <rect x={0} y={0} width={W} height={H} fill={P.bg} />}
      <defs>
        <linearGradient id="board" x1={0} y1={0} x2={0} y2={1}>
          <stop offset="0%" stopColor={P.board} />
          <stop offset="50%" stopColor={P.board2} />
          <stop offset="100%" stopColor={P.board} />
        </linearGradient>
      </defs>

      {/* CAGED strip */}
      {M.cagedOn &&
        M.windows.map((w, i) => {
          const xa = G.cellX(w.a)[0] + 1, xb = G.cellX(w.b)[1] - 1;
          const dim = !!M.focus && w.s !== caged;
          const ry = 6 + w.row * 16;
          return (
            <g key={`cw${i}`}>
              <rect x={RX(xa, xb - xa)} y={ry} width={xb - xa} height={14} rx={4} fill={w.color} fillOpacity={dim ? 0.08 : 0.2} stroke={w.color} strokeOpacity={dim ? 0.2 : 0.6} />
              <text x={X((xa + xb) / 2)} y={ry + 10.5} textAnchor="middle" fontSize={10} fontWeight={700} fontFamily={font} fill={w.color} opacity={dim ? 0.45 : 1}>
                {xb - xa > 64 ? w.s + " shape" : w.s}
              </text>
            </g>
          );
        })}

      {/* Board + focus overlay */}
      <rect x={RX(mL, neckW)} y={y0} width={neckW} height={bh} rx={4} fill="url(#board)" stroke={P.edge} />
      {M.focus?.map((w, i) => {
        const xa = Math.max(G.cellX(w.a)[0], mL - 44), xb = G.cellX(w.b)[1];
        return <rect key={`fw${i}`} x={RX(xa, xb - xa)} y={y0} width={xb - xa} height={bh} rx={4} fill={w.color} fillOpacity={0.1} stroke={w.color} strokeOpacity={0.35} />;
      })}

      {/* Inlays */}
      {inlays
        .filter((f) => f <= nF)
        .map((f) => {
          const cx = X(G.midX(f));
          return f % 12 === 0 ? (
            <g key={`in${f}`}>
              <circle cx={cx} cy={mT + neckH * 0.25} r={5.5} fill={P.inlay} />
              <circle cx={cx} cy={mT + neckH * 0.75} r={5.5} fill={P.inlay} />
            </g>
          ) : (
            <circle key={`in${f}`} cx={cx} cy={mT + neckH / 2} r={5.5} fill={P.inlay} />
          );
        })}

      {/* Frets + nut */}
      {Array.from({ length: nF }, (_, k) => k + 1).map((i) => (
        <rect key={`fr${i}`} x={RX(fretX[i] - 1, 2)} y={y0} width={2} height={bh} fill={P.fret} opacity={0.9} />
      ))}
      <rect x={RX(mL - 4, 7)} y={y0 - 2} width={7} height={bh + 4} rx={2} fill={P.nut} stroke={P.edge} strokeWidth={0.6} />

      {/* Fret numbers */}
      {Array.from({ length: nF }, (_, k) => k + 1).map((i) => {
        const hi = inlays.includes(i);
        return (
          <text key={`fn${i}`} x={X(G.midX(i))} y={y0 + bh + 18} textAnchor="middle" fontSize={hi ? 11 : 10} fontWeight={hi ? 600 : 400} fontFamily={font} fill={hi ? P.fretNumHi : P.fretNum}>
            {i}
          </text>
        );
      })}

      {/* Strings + labels */}
      {rows.map(({ s, str, y }) => {
        const w = Math.max(0.7, Math.min(3.4, 0.7 + (64 - str.midi) * 0.075));
        return (
          <g key={`st${s}`}>
            <line x1={X(mL)} y1={y} x2={X(mL + neckW)} y2={y} stroke={P.string} strokeWidth={w} opacity={0.85} />
            <text x={X(28)} y={y + 4.5} textAnchor={anchor("end")} fontSize={12.5} fontWeight={600} fontFamily={font} fill={P.label}>
              {str.name}
            </text>
          </g>
        );
      })}

      {/* Dots */}
      {rows.flatMap(({ s, str, y }) =>
        Array.from({ length: nF + 1 }, (_, f) => {
          const midi = str.midi + f, pc = mod(midi, 12);
          const n = M.byPc.get(pc);
          if (!n) return null;
          const ct = ch ? ch.map.get(pc) : null;
          let role: "root" | "chord" | "ghost" | "tone" = ch ? (ct ? (ct.rel === 0 ? "root" : "chord") : "ghost") : pc === M.rootPc ? "root" : "tone";
          if (!inFocus(M, f)) role = "ghost";
          const ghost = role === "ghost";
          const rr = ghost ? r * 0.74 : f === 0 ? r * 0.9 : r;
          const cx = X(G.midX(f));
          const fill = { root: P.root, tone: P.tone, chord: P.chord, ghost: P.ghost }[role];
          const label = ghost && ch && labels !== "note" ? "" : labelFor(labels, n, ct);
          const len = [...label].length;
          const fs = (len <= 1 ? 0.98 : len === 2 ? 0.84 : len === 3 ? 0.7 : 0.58) * rr;
          return (
            <g key={`d${s}-${f}`} className="dot" data-midi={midi}>
              <g className="core">
                {!ghost && <circle cx={cx} cy={y} r={rr + 3} fill={fill} opacity={0.18} />}
                <circle cx={cx} cy={y} r={rr} fill={fill} opacity={ghost ? 0.9 : 1} {...(f === 0 && !ghost ? { stroke: P.bg, strokeWidth: 1.5 } : {})} />
                {label && (
                  <text x={cx} y={y + fs * 0.36} textAnchor="middle" fontSize={fs.toFixed(1)} fontWeight={700} fontFamily={font} fill={ghost ? P.ghostText : P.dotText} letterSpacing="-0.3">
                    {label}
                  </text>
                )}
              </g>
            </g>
          );
        }),
      )}

      {/* Click targets (screen only) */}
      {!exportMode &&
        rows.flatMap(({ s, str, y }) =>
          Array.from({ length: nF + 1 }, (_, f) => {
            const [a, b] = G.cellX(f);
            const midi = str.midi + f;
            const n = M.byPc.get(mod(midi, 12));
            const names = KEYS[mod(midi, 12)];
            const nm = n ? sym(n.name) : sym(names[spelling === "flat" ? names.length - 1 : 0]);
            return (
              <rect key={`h${s}-${f}`} className="hit" x={RX(a, b - a)} y={y - sp / 2} width={b - a} height={sp} data-midi={midi}>
                <title>{`${nm}${Math.floor(midi / 12) - 1} · string ${nS - s}, fret ${f}${n ? " · " + sym(n.deg) : ""}`}</title>
              </rect>
            );
          }),
        )}
      {!exportMode && <g className="midiLayer" ref={midiLayerRef} pointerEvents="none" />}
    </svg>
  );
}
