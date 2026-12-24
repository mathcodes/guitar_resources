"use client";

import { useEffect, useRef } from "react";
import type { SynthEngine } from "@/lib/synth/engine";
import { KEYMAP } from "@/lib/synth/params";

const isTextEntry = (el: Element | null) =>
  el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ||
  (el instanceof HTMLInputElement && !["range", "checkbox", "radio", "button"].includes(el.type));

/**
 * A–; play notes, Z/X shift the octave. Each held key remembers the note it started,
 * so changing octave mid-note can't strand it. Notes release when the window loses focus.
 */
export function useComputerKeys(opts: {
  engine: SynthEngine | null;
  octave: number;
  setOctave: (fn: (o: number) => number) => void;
  onFirstGesture: () => void;
}) {
  const { engine, octave, setOctave, onFirstGesture } = opts;
  const pressed = useRef(new Map<string, number>());
  const latest = useRef({ engine, octave, setOctave, onFirstGesture });
  latest.current = { engine, octave, setOctave, onFirstGesture };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTextEntry(document.activeElement)) return;
      const k = e.key.toLowerCase();
      const { engine, octave, setOctave, onFirstGesture } = latest.current;
      const isNote = k in KEYMAP;
      if (!isNote && k !== "z" && k !== "x") return;
      // Claim the key so site-wide shortcuts (T = theme) don't also fire.
      e.preventDefault();
      if (e.repeat) return;
      if (!engine) return onFirstGesture();
      if (k === "z") return setOctave((o) => Math.max(1, o - 1));
      if (k === "x") return setOctave((o) => Math.min(7, o + 1));
      if (pressed.current.has(k)) return;
      const midi = (octave + 1) * 12 + KEYMAP[k];
      pressed.current.set(k, midi);
      engine.noteOn(midi, "keys");
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const midi = pressed.current.get(k);
      if (midi === undefined) return;
      pressed.current.delete(k);
      latest.current.engine?.noteOff(midi, "keys");
    };
    const releaseAll = () => {
      pressed.current.clear();
      latest.current.engine?.releaseSource("keys");
    };
    const onVis = () => document.hidden && releaseAll();

    // Capture phase on window runs before the header's document listener.
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", onVis);
      releaseAll();
    };
  }, []);
}
