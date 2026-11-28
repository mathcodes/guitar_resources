"use client";

import { animate, useMotionValue, useMotionValueEvent } from "motion/react";
import { useCallback, useRef, useState } from "react";
import { KEYS, mod12 } from "@/lib/circle-of-fifths/music";
import "@/styles/circle-of-fifths.css";
import { KeyPanel } from "./KeyPanel";
import { R_HOLE, R_MIN, R_OUT, Wheel } from "./Wheel";

const STEP = 30;
const SPRING = { type: "spring", stiffness: 280, damping: 26 } as const;

/** Wrap any angle into (-180, 180]. */
const wrap180 = (a: number) => {
  const r = ((a % 360) + 360) % 360;
  return r > 180 ? r - 360 : r;
};

type Target = "window" | "wheel";

interface Drag {
  target: Target;
  pointerId: number;
  lastAngle: number;
  accum: number;
  startValue: number;
  startX: number;
  startY: number;
  moved: boolean;
  downIndex: number; // wheel segment under the pointer at press time
}

export function CircleOfFifths() {
  const wheelAngle = useMotionValue(0);
  const windowAngle = useMotionValue(0);
  const [selected, setSelected] = useState(0);
  const [upright, setUpright] = useState(true);
  const [dragging, setDragging] = useState<Target | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);

  // The selected key is whatever wheel segment sits under the window.
  const recompute = useCallback(() => {
    const idx = mod12(Math.round((windowAngle.get() - wheelAngle.get()) / STEP));
    setSelected((prev) => (prev === idx ? prev : idx));
  }, [wheelAngle, windowAngle]);
  useMotionValueEvent(wheelAngle, "change", recompute);
  useMotionValueEvent(windowAngle, "change", recompute);

  const mv = (t: Target) => (t === "window" ? windowAngle : wheelAngle);

  // Where each part is heading, so rapid key presses / clicks stack up instead of
  // rounding from a mid-animation value.
  const goals = useRef<Record<Target, number | null>>({ window: null, wheel: null });
  const go = useCallback(
    (t: Target, value: number, opts: object = SPRING) => {
      goals.current[t] = value;
      animate(t === "window" ? windowAngle : wheelAngle, value, opts);
    },
    [wheelAngle, windowAngle],
  );

  const nudge = useCallback(
    (t: Target, steps: number) => {
      const m = t === "window" ? windowAngle : wheelAngle;
      const base = goals.current[t] ?? Math.round(m.get() / STEP) * STEP;
      go(t, base + steps * STEP);
    },
    [go, wheelAngle, windowAngle],
  );

  /** Move the window (shortest way round) so it frames key `idx`. */
  const selectKey = useCallback(
    (idx: number) => {
      const wheel = goals.current.wheel ?? wheelAngle.get();
      const cur = goals.current.window ?? windowAngle.get();
      go("window", cur + wrap180(wheel + idx * STEP - cur));
    },
    [go, wheelAngle, windowAngle],
  );

  const reset = () => {
    go("wheel", Math.round(wheelAngle.get() / 360) * 360);
    go("window", Math.round(windowAngle.get() / 360) * 360);
  };

  // ---- pointer -> polar coordinates in SVG space ----
  const polar = (e: React.PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const scale = (262 * 2) / rect.width;
    const x = (e.clientX - rect.left) * scale - 262;
    const y = (e.clientY - rect.top) * scale - 262;
    const r = Math.hypot(x, y);
    const angle = (Math.atan2(x, -y) * 180) / Math.PI; // 0 = top, clockwise
    return { r, angle };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const { r, angle } = polar(e);
    if (r < R_HOLE - 4 || r > R_OUT + 8) return;
    const rel = Math.abs(wrap180(angle - windowAngle.get()));
    const inWindow = (r <= R_MIN && rel <= 45) || (r > R_MIN && rel <= 15);
    const target: Target = inWindow ? "window" : "wheel";
    const m = mv(target);
    m.stop();
    goals.current[target] = null;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      target,
      pointerId: e.pointerId,
      lastAngle: angle,
      accum: 0,
      startValue: m.get(),
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      downIndex: mod12(Math.round((angle - wheelAngle.get()) / STEP)),
    };
    setDragging(target);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const { angle } = polar(e);
    d.accum += wrap180(angle - d.lastAngle);
    d.lastAngle = angle;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 5) d.moved = true;
    if (d.moved) mv(d.target).set(d.startValue + d.accum);
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(null);
    if (!d.moved) {
      // A tap on the disc jumps the window to that key.
      if (d.target === "wheel") selectKey(d.downIndex);
      return;
    }
    const m = mv(d.target);
    // Snap to the nearest detent, carrying a little of the flick velocity.
    const fling = Math.max(-20, Math.min(20, m.getVelocity() * 0.08));
    const projected = m.get() + fling;
    go(d.target, Math.round(projected / STEP) * STEP, { ...SPRING, velocity: m.getVelocity() });
  };

  const onKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const t: Target = e.shiftKey ? "wheel" : "window";
    if (e.key === "ArrowRight" || e.key === "ArrowUp") nudge(t, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") nudge(t, -1);
    else if (e.key === "Home") reset();
    else return;
    e.preventDefault();
  };

  return (
    <div className="cof layout">
      <section className="stage">
        <div className={`wheel-wrap ${dragging ? `dragging-${dragging}` : ""}`}>
          <Wheel
            ref={svgRef}
            wheelAngle={wheelAngle}
            windowAngle={windowAngle}
            upright={upright}
            selected={selected}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onKeyDown={onKeyDown}
          />
        </div>

        <div className="controls">
          <div className="control-group">
            <span>Window</span>
            <button onClick={() => nudge("window", -1)} aria-label="Move window counter-clockwise">⟲ ♭</button>
            <button onClick={() => nudge("window", 1)} aria-label="Move window clockwise">♯ ⟳</button>
          </div>
          <div className="control-group">
            <span>Wheel</span>
            <button onClick={() => nudge("wheel", -1)} aria-label="Turn wheel counter-clockwise">⟲</button>
            <button onClick={() => nudge("wheel", 1)} aria-label="Turn wheel clockwise">⟳</button>
          </div>
          <button className="btn ghost" onClick={reset}>Reset</button>
          <label className="switch">
            <input type="checkbox" checked={upright} onChange={(e) => setUpright(e.target.checked)} />
            <span className="track" aria-hidden />
            <span>Upright labels</span>
          </label>
        </div>

      </section>

      <KeyPanel index={selected} onSelectKey={selectKey} />
    </div>
  );
}

