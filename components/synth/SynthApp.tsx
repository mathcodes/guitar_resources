"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { SynthEngine, SynthParams } from "@/lib/synth/engine";
import { DEFAULTS, PARAM_GROUPS, WAVES, fromSlider, loadPatch, savePatch, toSlider } from "@/lib/synth/params";
import { PianoKeys } from "./PianoKeys";
import { useComputerKeys } from "./useComputerKeys";
import { useMidiInput } from "./useMidiInput";
import "@/styles/synth.css";

const NARROW = "(max-width: 560px)";
const useNarrow = () =>
  useSyncExternalStore(
    (cb) => { const mq = matchMedia(NARROW); mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); },
    () => matchMedia(NARROW).matches,
    () => false,
  );

export function SynthApp() {
  const [engine, setEngine] = useState<SynthEngine | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useState<SynthParams>(DEFAULTS);
  const [octave, setOctave] = useState(4);
  const [lit, setLit] = useState<ReadonlySet<number>>(new Set());
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const narrow = useNarrow();

  // Load the saved patch after hydration (localStorage isn't available on the server).
  useEffect(() => setParams(loadPatch()), []);

  const start = useCallback(async () => {
    if (engine || starting) return;
    setStarting(true);
    setError(null);
    try {
      // Tone.js is loaded only here, so it stays out of every other page's bundle.
      const { SynthEngine } = await import("@/lib/synth/engine");
      setEngine(await SynthEngine.create(paramsRef.current));
    } catch {
      setError("Couldn't start audio. Check that this tab is allowed to play sound, then try again.");
    } finally {
      setStarting(false);
    }
  }, [engine, starting]);

  useEffect(() => {
    if (!engine) return;
    const unsub = engine.subscribe(setLit);
    return () => { unsub(); engine.dispose(); };
  }, [engine]);

  useEffect(() => {
    engine?.apply(params);
    savePatch(params);
  }, [engine, params]);

  useComputerKeys({ engine, octave, setOctave, onFirstGesture: start });
  const midiStatus = useMidiInput(engine);

  const set = <K extends keyof SynthParams>(k: K, v: SynthParams[K]) => setParams((p) => ({ ...p, [k]: v }));
  const base = (octave + 1) * 12;

  return (
    <div className="syn">
      <section className="card syn-head-card">
        <div className="card-head">
          <div>
            <h3>Oscillator</h3>
            <p className="sub">
              {engine ? "Audio on." : "Audio is off until you start it."} {midiStatus}
            </p>
          </div>
          <div className="actions">
            {engine ? (
              <button className="btn ghost" onClick={() => engine.panic()}>Stop all notes</button>
            ) : (
              <button className="btn primary" onClick={start} disabled={starting}>
                {starting ? "Starting…" : "▶ Start audio"}
              </button>
            )}
          </div>
        </div>
        {error && <p className="syn-error" role="alert">{error}</p>}

        <div className="opts">
          <div className="opt">
            <span className="opt-label">Wave</span>
            <div className="seg" role="radiogroup" aria-label="Waveform">
              {WAVES.map((w) => (
                <button key={w} role="radio" aria-checked={params.wave === w} className={params.wave === w ? "on" : ""} onClick={() => set("wave", w)}>
                  {w}
                </button>
              ))}
            </div>
          </div>
          <div className="opt">
            <span className="opt-label">Octave</span>
            <div className="stepper">
              <button aria-label="Octave down" onClick={() => setOctave((o) => Math.max(1, o - 1))}>−</button>
              <span aria-live="polite">{octave}</span>
              <button aria-label="Octave up" onClick={() => setOctave((o) => Math.min(7, o + 1))}>+</button>
            </div>
          </div>
          <button className="btn ghost" onClick={() => setParams(DEFAULTS)}>Reset patch</button>
        </div>
      </section>

      <div className="syn-grid">
        {PARAM_GROUPS.map((g) => (
          <section key={g.id} className="fx on" aria-label={g.name}>
            <div className="fx-top">
              <div><b>{g.name}</b><small>{g.desc}</small></div>
            </div>
            {g.params.map((p) => (
              <label key={p.key} className="fx-row">
                <span>{p.label}</span>
                <input
                  type="range" min={0} max={1000} value={toSlider(p, params[p.key])}
                  aria-label={p.label} aria-valuetext={p.fmt(params[p.key])}
                  onChange={(e) => set(p.key, fromSlider(p, +e.target.value))}
                />
                <em>{p.fmt(params[p.key])}</em>
              </label>
            ))}
          </section>
        ))}
      </div>

      <section className="card syn-keys-card" aria-label="Keyboard">
        <PianoKeys engine={engine} base={base} count={narrow ? 13 : 25} lit={lit} onFirstGesture={start} />
        {!engine && (
          <button className="syn-overlay" onClick={start} disabled={starting}>
            {starting ? "Starting audio…" : "Tap or press a key to start audio"}
          </button>
        )}
      </section>
    </div>
  );
}
