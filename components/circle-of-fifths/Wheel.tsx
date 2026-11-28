"use client";

import { MotionValue, motion, useTransform } from "motion/react";
import { forwardRef } from "react";
import { KEYS } from "@/lib/circle-of-fifths/music";

// ---- geometry (SVG units, viewBox centred on 0,0) -------------------------
export const R_HOLE = 62;
export const R_MAJ = 138;
export const R_MIN = 192;
export const R_OUT = 246;
const VIEW = 262;

/** Angle in degrees, clockwise from 12 o'clock. */
const pt = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)] as const;
};
const f = (n: number) => n.toFixed(2);

function sector(r1: number, r2: number, a1: number, a2: number) {
  const [x1, y1] = pt(r2, a1);
  const [x2, y2] = pt(r2, a2);
  const [x3, y3] = pt(r1, a2);
  const [x4, y4] = pt(r1, a1);
  const large = a2 - a1 > 180 ? 1 : 0;
  return `M${f(x1)} ${f(y1)} A${r2} ${r2} 0 ${large} 1 ${f(x2)} ${f(y2)} L${f(x3)} ${f(y3)} A${r1} ${r1} 0 ${large} 0 ${f(x4)} ${f(y4)} Z`;
}

/** The selector window: 3 cells on the major + minor rings, 1 cell on the diminished ring. */
const WINDOW_PATH = (() => {
  const P = (r: number, a: number) => pt(r, a).map(f).join(" ");
  return [
    `M${P(R_HOLE, -45)}`,
    `L${P(R_MIN, -45)}`,
    `A${R_MIN} ${R_MIN} 0 0 1 ${P(R_MIN, -15)}`,
    `L${P(R_OUT, -15)}`,
    `A${R_OUT} ${R_OUT} 0 0 1 ${P(R_OUT, 15)}`,
    `L${P(R_MIN, 15)}`,
    `A${R_MIN} ${R_MIN} 0 0 1 ${P(R_MIN, 45)}`,
    `L${P(R_HOLE, 45)}`,
    `A${R_HOLE} ${R_HOLE} 0 0 0 ${P(R_HOLE, -45)}`,
    "Z",
  ].join(" ");
})();

const ANNULUS = `M0 ${-R_OUT} A${R_OUT} ${R_OUT} 0 1 1 0 ${R_OUT} A${R_OUT} ${R_OUT} 0 1 1 0 ${-R_OUT} Z M0 ${-R_HOLE} A${R_HOLE} ${R_HOLE} 0 1 0 0 ${R_HOLE} A${R_HOLE} ${R_HOLE} 0 1 0 0 ${-R_HOLE} Z`;

const NUMERALS: { label: string; r: number; a: number }[] = [
  { label: "IV", r: R_HOLE + 13, a: -30 },
  { label: "I", r: R_HOLE + 13, a: 0 },
  { label: "V", r: R_HOLE + 13, a: 30 },
  { label: "ii", r: R_MAJ + 10, a: -40 },
  { label: "vi", r: R_MAJ + 10, a: -10 },
  { label: "iii", r: R_MAJ + 10, a: 20 },
  { label: "vii°", r: R_MIN + 11, a: -9 },
];

interface Props {
  wheelAngle: MotionValue<number>;
  windowAngle: MotionValue<number>;
  upright: boolean;
  selected: number;
  onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<SVGSVGElement>) => void;
}

function Label({
  x, y, size, children, counter, weight = 500, className,
}: {
  x: number; y: number; size: number; children: string; counter: MotionValue<number>;
  weight?: number; className?: string;
}) {
  return (
    <motion.text
      x={x}
      y={y}
      fontSize={size}
      fontWeight={weight}
      textAnchor="middle"
      dominantBaseline="central"
      className={className}
      style={{ rotate: counter }}
    >
      {children}
    </motion.text>
  );
}

export const Wheel = forwardRef<SVGSVGElement, Props>(function Wheel(
  { wheelAngle, windowAngle, upright, selected, onPointerDown, onPointerMove, onPointerUp, onKeyDown },
  ref,
) {
  const wheelCounter = useTransform(wheelAngle, (a) => (upright ? -a : 0));
  const windowCounter = useTransform(windowAngle, (a) => (upright ? -a : 0));

  return (
    <svg
      ref={ref}
      viewBox={`${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`}
      className="wheel"
      role="slider"
      tabIndex={0}
      aria-label="Circle of fifths. Arrow keys move the window, Shift plus arrows turn the wheel."
      aria-valuemin={0}
      aria-valuemax={11}
      aria-valuenow={selected}
      aria-valuetext={`${KEYS[selected].major} major`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <defs>
        <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c0683a" />
          <stop offset="0.5" stopColor="#9c4f27" />
          <stop offset="1" stopColor="#7a3b1b" />
        </linearGradient>
        <linearGradient id="frameWood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d07c48" />
          <stop offset="1" stopColor="#8a4421" />
        </linearGradient>
        <radialGradient id="navy" r="0.5">
          <stop offset="0.25" stopColor="#2d3577" />
          <stop offset="1" stopColor="#1c2257" />
        </radialGradient>
        <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="3" dy="5" stdDeviation="4" floodOpacity="0.45" />
        </filter>
        <mask id="windowHole" maskUnits="userSpaceOnUse" x={-VIEW} y={-VIEW} width={VIEW * 2} height={VIEW * 2}>
          <rect x={-VIEW} y={-VIEW} width={VIEW * 2} height={VIEW * 2} fill="white" />
          <path d={WINDOW_PATH} fill="black" />
        </mask>
      </defs>

      {/* ---------------- rotating disc ---------------- */}
      <motion.g style={{ rotate: wheelAngle }} filter="url(#shadow)">
        {/* bounding circle keeps the rotation origin exactly at 0,0 */}
        <path d={ANNULUS} fillRule="evenodd" fill="url(#wood)" />
        <path d={sector(R_HOLE, R_MIN, 0, 359.99)} fill="url(#navy)" />
        <circle r={R_MIN} fill="none" stroke="#d9c27c" strokeWidth={1.5} />
        <circle r={R_MAJ} fill="none" stroke="#d9c27c" strokeWidth={1.5} />
        <circle r={R_HOLE} fill="none" stroke="#d9c27c" strokeWidth={1.5} />
        <circle r={R_OUT - 2} fill="none" stroke="#f0c9a0" strokeOpacity={0.35} strokeWidth={1} />

        {KEYS.map((k, i) => {
          const a = i * 30;
          const [lx1, ly1] = pt(R_HOLE, a - 15);
          const [lx2, ly2] = pt(R_OUT, a - 15);
          const [mx, my] = pt((R_HOLE + R_MAJ) / 2 + 4, a);
          const [nx, ny] = pt((R_MAJ + R_MIN) / 2, a);
          const [dx, dy] = pt((R_MIN + R_OUT) / 2 + 2, a);
          const long = k.major.length > 2;
          return (
            <g key={k.major}>
              <line x1={lx1} y1={ly1} x2={lx2} y2={ly2} stroke="#d9c27c" strokeWidth={1.2} />
              <Label x={mx} y={my} size={long ? 17 : 34} weight={700} counter={wheelCounter} className="t-major">
                {k.major}
              </Label>
              <Label x={nx} y={ny} size={k.minor.length > 4 ? 10.5 : 15} counter={wheelCounter} className="t-minor">
                {k.minor}
              </Label>
              <Label x={dx} y={dy} size={k.dim.length > 4 ? 12 : 17} counter={wheelCounter} className="t-dim">
                {k.dim}
              </Label>
              {i === selected && (
                <motion.circle
                  key={`pulse-${i}`}
                  cx={pt((R_HOLE + R_MAJ) / 2 + 4, a)[0]}
                  cy={pt((R_HOLE + R_MAJ) / 2 + 4, a)[1]}
                  r={30}
                  fill="none"
                  stroke="#f5dc8c"
                  strokeWidth={2}
                  initial={{ opacity: 0.9, scale: 0.7 }}
                  animate={{ opacity: 0, scale: 1.35 }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
                  style={{ pointerEvents: "none" }}
                />
              )}
            </g>
          );
        })}
      </motion.g>

      {/* ---------------- sliding window ---------------- */}
      <motion.g style={{ rotate: windowAngle }} className="window">
        <circle r={R_OUT} fill="none" pointerEvents="none" />
        {/* dim everything that's outside the window */}
        <path d={ANNULUS} fillRule="evenodd" fill="#0b0d1f" fillOpacity={0.5} mask="url(#windowHole)" pointerEvents="none" />
        {/* wooden frame */}
        <path d={WINDOW_PATH} fill="none" stroke="#3b1a08" strokeOpacity={0.5} strokeWidth={13} strokeLinejoin="round" filter="url(#shadow)" />
        <path d={WINDOW_PATH} fill="transparent" stroke="url(#frameWood)" strokeWidth={10} strokeLinejoin="round" className="window-frame" />
        {/* centre cell dividers inside the window */}
        {NUMERALS.map((n) => {
          const [x, y] = pt(n.r, n.a);
          return (
            <Label key={n.label} x={x} y={y} size={10} weight={700} counter={windowCounter} className="t-numeral">
              {n.label}
            </Label>
          );
        })}
      </motion.g>
    </svg>
  );
});

export { pt };
