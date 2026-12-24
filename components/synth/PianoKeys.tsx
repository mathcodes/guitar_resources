"use client";

import { useRef } from "react";
import type { SynthEngine } from "@/lib/synth/engine";
import { isBlack, noteName } from "@/lib/synth/params";

/**
 * On-screen keys. Each pointer is tracked on its own, so click-and-drag glissando
 * and multi-touch chords both work.
 */
export function PianoKeys({ engine, base, count, lit, onFirstGesture }: {
  engine: SynthEngine | null;
  base: number;
  count: number;
  lit: ReadonlySet<number>;
  onFirstGesture: () => void;
}) {
  const pointers = useRef(new Map<number, number | null>());
  const keys = Array.from({ length: count }, (_, i) => base + i);
  const whites = keys.filter((m) => !isBlack(m));

  const noteAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest("[data-midi]");
    return el ? Number(el.getAttribute("data-midi")) : null;
  };
  const release = (id: number) => {
    const prev = pointers.current.get(id);
    if (prev != null) engine?.noteOff(prev, "pointer");
    pointers.current.delete(id);
  };

  return (
    <div
      className="syn-keys"
      onPointerDown={(e) => {
        e.preventDefault();
        if (!engine) return onFirstGesture();
        e.currentTarget.setPointerCapture(e.pointerId);
        const n = noteAt(e.clientX, e.clientY);
        pointers.current.set(e.pointerId, n);
        if (n !== null) engine.noteOn(n, "pointer");
      }}
      onPointerMove={(e) => {
        if (!engine || !pointers.current.has(e.pointerId)) return;
        const prev = pointers.current.get(e.pointerId) ?? null;
        const n = noteAt(e.clientX, e.clientY);
        if (n === prev) return;
        if (prev !== null) engine.noteOff(prev, "pointer");
        if (n !== null) engine.noteOn(n, "pointer");
        pointers.current.set(e.pointerId, n);
      }}
      onPointerUp={(e) => release(e.pointerId)}
      onPointerCancel={(e) => release(e.pointerId)}
      onLostPointerCapture={(e) => release(e.pointerId)}
    >
      {whites.map((m) => {
        const sharp = m + 1;
        const hasBlack = isBlack(sharp) && keys.includes(sharp);
        return (
          <div className="syn-white-wrap" key={m}>
            <div data-midi={m} role="img" aria-label={noteName(m)} className={`syn-white ${lit.has(m) ? "lit" : ""}`}>
              {m % 12 === 0 && <span>{noteName(m)}</span>}
            </div>
            {hasBlack && (
              <div data-midi={sharp} role="img" aria-label={noteName(sharp)} className={`syn-black ${lit.has(sharp) ? "lit" : ""}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}
