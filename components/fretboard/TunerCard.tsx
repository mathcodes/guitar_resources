"use client";

import { useEffect, useState } from "react";
import { playNote } from "@/lib/fretboard/audio";
import { midiName, midiToHz } from "@/lib/fretboard/pitch";
import { type Model, sym } from "@/lib/fretboard/theory";
import { useTuner } from "./useTuner";

const IN_TUNE = 5; // cents

/** Chromatic tuner that follows the selected tuning: auto-detects the nearest string, or lock onto one. */
export function TunerCard({ M, toast, compact }: { M: Model; toast: (m: string) => void; compact?: boolean }) {
  const t = useTuner(toast);
  const [lock, setLock] = useState<number | null>(null); // string index, null = auto
  useEffect(() => setLock(null), [M.tuning.id]);

  const strings = M.isPiano ? [] : M.strings;
  const r = t.reading;

  // Target: a locked string, the nearest open string, or (piano / far from any string) the nearest semitone.
  let target: { midi: number; label: string } | null = null;
  let active = -1;
  if (r) {
    if (lock != null && strings[lock]) {
      active = lock;
    } else if (strings.length) {
      let best = Infinity;
      strings.forEach((s, i) => { const d = Math.abs(r.midi - s.midi); if (d < best) { best = d; active = i; } });
      if (best > 2.5) active = -1; // not near any string: plain chromatic mode
    }
    if (active >= 0) {
      const s = strings[active];
      target = { midi: s.midi, label: `${s.name}${Math.floor(s.midi / 12) - 1}` };
    } else {
      const n = midiName(r.midi);
      target = { midi: Math.round(r.midi), label: `${n.name}${n.octave}` };
    }
  }
  const cents = r && target ? (r.midi - target.midi) * 100 : 0;
  const shown = Math.max(-50, Math.min(50, cents));
  const state = !r ? "idle" : Math.abs(cents) <= IN_TUNE ? "ok" : cents < 0 ? "flat" : "sharp";
  const heard = r ? midiName(r.midi) : null;

  let status = t.on ? "Play a single note…" : compact ? "Tap a string to hear it." : "Start the tuner and allow the microphone. Tap a string to hear its pitch.";
  if (r) {
    if (state === "ok") status = `In tune · ${target!.label}`;
    else if (Math.abs(cents) >= 50) status = `${cents < 0 ? "Tune up" : "Tune down"} to ${target!.label} (${Math.abs(cents / 100).toFixed(1)} semitones ${cents < 0 ? "flat" : "sharp"})`;
    else status = `${cents < 0 ? "♭ Flat — tune up" : "♯ Sharp — tune down"} ${Math.abs(cents).toFixed(0)} cents to ${target!.label}`;
  }

  return (
    <section className={compact ? "tuner-mini" : "card tuner-card"} aria-label="Tuner">
      <div className="tuner-head">
        <div>
          <h3>Tuner {!compact && <span className="tag">{M.isPiano ? "chromatic" : `${M.tuning.inst} · ${M.tuning.label}`}</span>}</h3>
          <p className="sub">{status}</p>
        </div>
        <button className={`btn primary ${t.on ? "playing" : ""}`} onClick={t.toggle}>
          {t.on ? (compact ? "■ Stop" : "■ Stop tuner") : (compact ? "🎤 Start" : "🎤 Start tuner")}
        </button>
      </div>

      <div className={`tuner-body ${t.on ? "" : "off"}`}>
        <div className={`tuner-readout ${state}`} aria-live="polite">
          <b>{heard ? `${heard.name}` : "—"}<sub>{heard ? heard.octave : ""}</sub></b>
          <small>{r ? `${r.hz.toFixed(1)} Hz` : "— Hz"}{r ? ` · ${cents > 0 ? "+" : ""}${cents.toFixed(0)}¢` : ""}</small>
        </div>

        <svg className="tuner-meter" viewBox="0 0 240 132" aria-hidden>
          <path d="M 20 120 A 100 100 0 0 1 220 120" className="arc" />
          <path d={arc(-IN_TUNE * 1.8, IN_TUNE * 1.8)} className="arc-ok" />
          {Array.from({ length: 11 }, (_, i) => {
            const a = ((i - 5) * 18 * Math.PI) / 180;
            const big = i % 5 === 0;
            return <line key={i} x1={120 + Math.sin(a) * (big ? 84 : 89)} y1={120 - Math.cos(a) * (big ? 84 : 89)} x2={120 + Math.sin(a) * 96} y2={120 - Math.cos(a) * 96} className="tick" />;
          })}
          <text x={22} y={130} className="lbl">−50</text>
          <text x={120} y={14} className="lbl" textAnchor="middle">0</text>
          <text x={218} y={130} className="lbl" textAnchor="end">+50</text>
          <g style={{ transform: `rotate(${shown * 1.8}deg)`, transformOrigin: "120px 120px", transition: "transform .12s linear" }}>
            <line x1={120} y1={120} x2={120} y2={30} className={`needle ${state}`} />
          </g>
          <circle cx={120} cy={120} r={6} className="hub" />
        </svg>
      </div>

      {strings.length > 0 && (
        <div className="tuner-strings" role="group" aria-label="Target string">
          <button className={`chip ${lock == null ? "on" : ""}`} onClick={() => setLock(null)} title="Pick the nearest string automatically">
            <span className="rn">Auto</span>{!compact && <span className="cn">nearest</span>}
          </button>
          {strings.map((s, i) => {
            const oct = Math.floor(s.midi / 12) - 1;
            return (
              <button key={i} className={`chip ${lock === i ? "on" : ""} ${active === i ? "hot" : ""}`}
                title={`${lock === i ? "Unlock" : "Lock to"} string ${strings.length - i} · ${midiToHz(s.midi).toFixed(1)} Hz · click to hear it`}
                onClick={() => { setLock(lock === i ? null : i); if (!t.on) playNote(s.midi, 0, 0.9); }}>
                <span className="rn">{strings.length - i}</span><span className="cn">{sym(s.name)}{oct}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function arc(a0: number, a1: number) {
  const p = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(120 + Math.sin(a) * 100).toFixed(2)} ${(120 - Math.cos(a) * 100).toFixed(2)}`;
  };
  return `M ${p(a0)} A 100 100 0 0 1 ${p(a1)}`;
}
