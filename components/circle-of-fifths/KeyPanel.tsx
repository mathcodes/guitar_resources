"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { playChord, playScale } from "@/lib/circle-of-fifths/audio";
import { FLAT_ORDER, KEYS, PROGRESSIONS, SHARP_ORDER, diatonicChords, mod12 } from "@/lib/circle-of-fifths/music";

interface Props {
  index: number;
  onSelectKey: (i: number) => void;
}

export function KeyPanel({ index, onSelectKey }: Props) {
  const key = KEYS[index];
  const [useSharpSpelling, setUseSharpSpelling] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const timers = useRef<number[]>([]);

  const spelled = key.alt && useSharpSpelling ? key.alt : null;
  const majorName = spelled ? spelled.major : key.major.split("/")[0];
  const scale = spelled ? spelled.scale : key.scale;
  const sig = spelled ? spelled.signature : key.signature;
  const chords = diatonicChords(scale);
  const minorScale = [...scale.slice(5), ...scale.slice(0, 5)];
  const accidentals = sig.type === "sharps" ? SHARP_ORDER.slice(0, sig.count) : sig.type === "flats" ? FLAT_ORDER.slice(0, sig.count) : [];

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  useEffect(() => {
    clearTimers();
    setActive(null);
  }, [index]);

  const flash = (deg: number, delayMs = 0, holdMs = 700) => {
    timers.current.push(window.setTimeout(() => setActive(deg), delayMs));
    timers.current.push(window.setTimeout(() => setActive((a) => (a === deg ? null : a)), delayMs + holdMs));
  };

  const playOne = (deg: number) => {
    const c = chords[deg];
    playChord(c.root, c.quality);
    flash(deg);
  };

  const playProgression = (degrees: number[]) => {
    clearTimers();
    const beat = 0.85;
    degrees.forEach((deg, i) => {
      const c = chords[deg];
      playChord(c.root, c.quality, i * beat, beat * 1.1);
      flash(deg, i * beat * 1000, beat * 1000 - 60);
    });
  };

  const related = [
    { label: "IV key", i: mod12(index - 1) },
    { label: "V key", i: mod12(index + 1) },
    { label: `${majorName}m shares sig`, i: mod12(index - 3) },
  ];

  return (
    <aside className="card panel">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.header
          key={majorName}
          initial={{ opacity: 0, y: -12, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: 12, filter: "blur(4px)" }}
          transition={{ duration: 0.25 }}
          className="panel-head"
        >
          <h2>{majorName} major</h2>
          <p>
            Relative minor: <strong>{minorScale[0]} minor</strong>
          </p>
        </motion.header>
      </AnimatePresence>

      {key.alt && (
        <div className="enharmonic">
          <button className={!useSharpSpelling ? "on" : ""} onClick={() => setUseSharpSpelling(false)}>G♭ (6♭)</button>
          <button className={useSharpSpelling ? "on" : ""} onClick={() => setUseSharpSpelling(true)}>F♯ (6♯)</button>
        </div>
      )}

      <section>
        <h3>Key signature</h3>
        <p className="sig">
          {sig.count === 0 ? "No sharps or flats" : `${sig.count} ${sig.type === "sharps" ? (sig.count === 1 ? "sharp" : "sharps") : sig.count === 1 ? "flat" : "flats"}`}
          {accidentals.length > 0 && <span className="acc">{accidentals.join("  ")}</span>}
        </p>
      </section>

      <section>
        <h3>
          Scale <button className="mini" onClick={() => playScale(scale)}>▶ play</button>
        </h3>
        <div className="notes">
          {scale.map((n, i) => (
            <motion.span layout key={`${n}-${i}`} className="note" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.03 }}>
              {n}
            </motion.span>
          ))}
        </div>
        <p className="muted">
          {minorScale[0]} natural minor: {minorScale.join(" ")}{" "}
          <button className="mini" onClick={() => playScale(minorScale)}>▶</button>
        </p>
      </section>

      <section>
        <h3>Diatonic chords <span className="muted">(tap to hear)</span></h3>
        <div className="cof-chords">
          {chords.map((c, i) => (
            <motion.button
              key={c.numeral}
              className={`cof-chord ${c.fn.toLowerCase()} ${active === i ? "active" : ""}`}
              onClick={() => playOne(i)}
              whileTap={{ scale: 0.92 }}
              animate={active === i ? { y: -4, scale: 1.06 } : { y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}
            >
              <span className="numeral">{c.numeral}</span>
              <span className="name">{c.name}</span>
              <span className="fn">{c.fn}</span>
            </motion.button>
          ))}
        </div>
      </section>

      <section>
        <h3>Progressions</h3>
        <div className="progs">
          {PROGRESSIONS.map((p) => (
            <button key={p.name} className="prog" onClick={() => playProgression(p.degrees)}>
              <span>▶ {p.name}</span>
              <span className="muted">{p.degrees.map((d) => chords[d].name).join(" – ")}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>Closely related keys</h3>
        <div className="related">
          {related.map((r) => (
            <button key={r.label} onClick={() => onSelectKey(r.i)}>
              <span className="muted">{r.label}</span>
              <strong>{KEYS[r.i].major}</strong>
            </button>
          ))}
        </div>
        <p className="muted small">
          Parallel minor ({majorName}m) shares a signature with {KEYS[mod12(index - 3)].major} major.
        </p>
      </section>
    </aside>
  );
}
