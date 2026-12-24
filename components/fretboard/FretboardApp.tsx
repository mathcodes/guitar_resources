"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { TUNING_SOUND, audio, getSound, onNote, playNote, schedule, setInstrument, stopAll } from "@/lib/fretboard/audio";
import { exportPDF, exportPNG } from "@/lib/fretboard/export";
import {
  DEFAULTS, FRET_OPTIONS, INT_NAME, KEYS, SCALES, TUNINGS,
  type FretState, type Model, buildChord, buildModel, hashFromState, lowestPos, parseDeg, stateFromHash, sym,
} from "@/lib/fretboard/theory";
import { takePendingMidi } from "@/lib/score/handoff";
import { useTheme } from "@/lib/theme";
import { ChordVoicings } from "./ChordVoicings";
import { Keyboard } from "./Keyboard";
import { MidiCard } from "./MidiCard";
import DraggableSections from "./DraggableSections";
import { NotationCard } from "./NotationCard";
import { Neck, PAL } from "./Neck";
import { SoundCard, useSound } from "./SoundCard";
import { TunerCard } from "./TunerCard";
import { MIDI_IN, MIDI_OUT, useMidiPlayer } from "./useMidiPlayer";

const isHeptatonic = (scale: string) => {
  const degs = (SCALES[scale] ?? SCALES.major).degs.split(" ");
  return degs.length === 7 && new Set(degs.map((d) => parseDeg(d).num)).size === 7;
};
const normalize = (s: FretState): FretState => ({ ...s, scale: SCALES[s.scale] ? s.scale : DEFAULTS.scale, chord: isHeptatonic(s.scale) ? s.chord : -1 });

function Seg<T extends string>({ value, options, onChange, label, small }: {
  value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string; small?: boolean;
}) {
  return (
    <div className={`seg ${small ? "small" : ""}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} className={value === o.v ? "on" : ""} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const TUNING_GROUPS = TUNINGS.reduce<Record<string, typeof TUNINGS>>((acc, t) => ((acc[t.inst] ??= []).push(t), acc), {});
const SCALE_GROUPS = Object.entries(SCALES).reduce<Record<string, [string, (typeof SCALES)[string]][]>>((acc, e) => ((acc[e[1].group] ??= []).push(e), acc), {});

export function FretboardApp() {
  const [state, setState] = useState<FretState>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [bpm, setBpm] = useState("160");
  const [toastEl, toast] = useToast();
  const theme = useTheme();
  const neckWrap = useRef<HTMLDivElement>(null);

  const M = useMemo(() => buildModel(state), [state]);
  const P = PAL[theme];
  const update = useCallback((patch: Partial<FretState>) => setState((s) => normalize({ ...s, ...patch })), []);

  // ---- URL hash <-> state ----
  useEffect(() => {
    const read = () => setState(normalize(stateFromHash(location.hash)));
    read();
    setReady(true);
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const h = hashFromState(state);
    history.replaceState(null, "", h ? "#" + h : location.pathname + location.search);
  }, [state, ready]);

  // ---- light up what's sounding: pulse fret dots, press piano keys ----
  useEffect(() => {
    const keyTimers = new Map<Element, number>();
    const off = onNote((midi) => {
      const root = neckWrap.current;
      if (!root) return;
      root.querySelectorAll(`.dot[data-midi="${midi}"]`).forEach((g) => {
        g.classList.remove("ring");
        void (g as SVGGElement).getBoundingClientRect();
        g.classList.add("ring");
      });
      root.querySelectorAll(`.pkey[data-midi="${midi}"]`).forEach((k) => {
        k.classList.add("lit");
        clearTimeout(keyTimers.get(k));
        keyTimers.set(k, window.setTimeout(() => k.classList.remove("lit"), 420));
      });
    });
    return () => { off(); keyTimers.forEach((t) => clearTimeout(t)); };
  }, []);

  // ---- picking a Piano / Ukulele / Bass / Guitar voice shows that instrument ----
  const inst = useSound().inst;
  const lastInst = useRef(inst);
  const synced = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (!synced.current) {
      // On load the view (from the URL) wins: match the voice to it.
      synced.current = true;
      const want = TUNING_SOUND[M.tuning.inst];
      lastInst.current = want;
      if (want && inst !== want) setInstrument(want);
      return;
    }
    if (lastInst.current === inst) return;
    lastInst.current = inst;
    const family = { piano: "Piano", ukulele: "Ukulele", bass: "Bass", guitar: "Guitar" }[inst];
    const fallback = { piano: "piano", ukulele: "uke", bass: "bass4", guitar: "standard" }[inst];
    if (family && fallback && M.tuning.inst !== family) {
      update({ tuning: fallback });
      toast(`Showing the ${family.toLowerCase()} · switch back with Instrument · tuning`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inst, ready]);

  // ---- playback ----
  const stop = useCallback(() => {
    stopAll();
    setPlaying(false);
  }, []);
  useEffect(() => stopAll, []); // silence when leaving the page

  const strum = (m: Model) => {
    if (!m.chord || playing) return;
    const root = lowestPos(m, m.chord.rootPc);
    m.chord.rel.concat(12).forEach((r, k) => playNote(root + r, k * 0.035, 0.65));
  };

  const latest = useRef({ M, bpm });
  latest.current = { M, bpm };

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const midi = useMidiPlayer({
    M, spell: state.spell, lefty: state.lefty, toast,
    onBeforePlay: () => { if (playingRef.current) stop(); },
  });

  // A score converted on /score-to-midi arrives here via sessionStorage.
  const loadMidiFile = midi.loadFile;
  useEffect(() => {
    const f = takePendingMidi();
    if (f) {
      loadMidiFile(f);
      toast(`Loaded “${f.name.replace(/\.mid$/, "")}”. Press Play in the MIDI player.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startPlayback = useCallback(() => {
    const { M, bpm } = latest.current;
    if (!audio()) return toast("Audio isn't supported in this browser");
    midi.pause();
    stop();
    setPlaying(true);
    const step = 60 / Math.max(40, Math.min(300, +bpm || 160));
    let seq: [number, number, number?][] = [], total: number;
    if (M.chord) {
      const root = lowestPos(M, M.chord.rootPc);
      const up = M.chord.rel.map((r) => root + r).concat(root + 12);
      seq = up.concat(up.slice(0, -1).reverse()).map((m, i) => [m, i * step]);
      const t0 = seq.length * step;
      M.chord.rel.concat(12).forEach((r, k) => seq.push([root + r, t0 + k * 0.035, 0.7]));
      total = t0 + 1.6;
    } else {
      const root = lowestPos(M, M.rootPc);
      const up = M.notes.map((n) => root + n.semis).concat(root + 12);
      seq = up.concat(up.slice(0, -1).reverse()).map((m, i) => [m, i * step]);
      total = seq.length * step + 0.6;
    }
    seq.forEach(([m, t, v]) => playNote(m, t, v ?? 0.8));
    schedule(() => setPlaying(false), total * 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop, toast]);

  /** Play button / Space: drives the MIDI player when a file is loaded, otherwise scale/chord playback. */
  const mainToggle = () => {
    if (midi.song) return midi.toggle();
    if (playingRef.current) stop(); else startPlayback();
  };
  const toggleRef = useRef(mainToggle);
  toggleRef.current = mainToggle;

  // ---- keyboard: Space play/stop, Esc clear chord (T is global) ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName ?? "") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        toggleRef.current();
      } else if (e.key === "Escape") update({ chord: -1 });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [startPlayback, stop, update]);

  // ---- derived text ----
  const ch = M.chord;
  const title = `${sym(M.rootName)} ${M.scale.name}`;
  let subtitle = M.isPiano
    ? `Piano · C3–C6 · ${M.notes.length} notes`
    : `${M.tuning.inst} · ${M.tuning.label} (${M.strings.map((s) => s.name).join(" ")}) · ${M.notes.length} notes`;
  if (ch) subtitle += ` · ${ch.rn} = ${ch.name}: ${ch.tones.map((t) => sym(t.name)).join(" ")}`;
  if (M.focus) subtitle += ` · ${state.caged} shape`;

  const legend: [string, string][] = ch
    ? [[P.root, "Chord root"], [P.chord, "Chord tone"], [P.ghost, "Other scale tone"]]
    : [[P.root, "Root"], [P.tone, "Scale tone"]];
  if (M.focus) {
    if (ch) legend[2][1] = `Other scale tone / outside ${state.caged} shape`;
    else legend.push([P.ghost, `Outside ${state.caged} shape`]);
  }
  if (midi.song) legend.push([MIDI_IN, "MIDI note (in scale)"], [MIDI_OUT, "MIDI note (outside scale)"]);

  const onNeckDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const h = (e.target as Element).closest(".hit, .pkey") as SVGRectElement | null;
    if (!h) return;
    playNote(+h.dataset.midi!, 0, 0.85);
    h.classList.add("tap");
    setTimeout(() => h.classList.remove("tap"), 180);
  };

  const onChord = (i: number) => {
    if (state.chord === i) return update({ chord: -1 }); // click again to clear
    const next = normalize({ ...state, chord: i });
    setState(next);
    strum(buildModel(next)); // quick audible preview
  };

  const run = (fn: typeof exportPNG, label: string) =>
    fn(M, state, title, subtitle).then(() => toast(`${label} downloaded`), () => toast("Export failed"));

  return (
    <>
      <main className="wrap">
        <section className="hero">
          <p className="eyebrow">Piano · Guitar · Bass · Ukulele</p>
          <h1>Fretboard <span className="grad">Scale Visualizer</span></h1>
          <p className="lede">Scales, modes, CAGED shapes, chord voicings and a tuner, on any tuning or on piano. Click any fret or key to hear it.</p>
        </section>

        <DraggableSections sections={[
          { id: "settings", label: "Settings", node: (
<section className="card" aria-label="Settings">
          <div className="controls-grid">
            <label className="field"><span>Instrument · tuning</span>
              <select value={state.tuning} onChange={(e) => {
                // The sound follows the instrument (and picking a voice in Sound switches the view, below).
                const after = (TUNINGS.find((t) => t.id === e.target.value) ?? TUNINGS[0]).inst;
                if (getSound().inst !== TUNING_SOUND[after]) { lastInst.current = TUNING_SOUND[after]; setInstrument(TUNING_SOUND[after]); }
                update({ tuning: e.target.value });
              }}>
                {Object.entries(TUNING_GROUPS).map(([inst, ts]) => (
                  <optgroup key={inst} label={inst}>
                    {ts.map((t) => (
                      <option key={t.id} value={t.id}>
                        {`${t.label}  ·  ${t.notes.split(" ").map((n) => sym(n.replace(/-?\d+$/, ""))).join(" ")}`}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="field"><span>Key</span>
              <select value={state.key} onChange={(e) => update({ key: +e.target.value })}>
                {KEYS.map((names, pc) => <option key={pc} value={pc}>{names.map(sym).join(" / ")}</option>)}
              </select>
            </label>
            <label className="field"><span>Scale</span>
              <select value={state.scale} onChange={(e) => update({ scale: e.target.value })}>
                {Object.entries(SCALE_GROUPS).map(([g, list]) => (
                  <optgroup key={g} label={g}>
                    {list.map(([id, s]) => <option key={id} value={id}>{s.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="field"><span>{M.isPiano ? "Range" : "Frets"}</span>
              <select value={M.isPiano ? "piano" : state.frets} disabled={M.isPiano} onChange={(e) => update({ frets: +e.target.value })}>
                {M.isPiano && <option value="piano">3 octaves</option>}
                {FRET_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
          </div>
          <div className="opts">
            <div className="opt"><span className="opt-label">Labels</span>
              <Seg label="Dot labels" value={state.labels} onChange={(v) => update({ labels: v })}
                options={[{ v: "note", label: "Notes" }, { v: "degree", label: "Degrees" }, { v: "interval", label: "Intervals" }, { v: "none", label: "None" }]} />
            </div>
            <div className={`opt ${KEYS[state.key].length === 1 ? "disabled" : ""}`}><span className="opt-label">Spelling</span>
              <Seg label="Accidental spelling" value={state.spell} onChange={(v) => update({ spell: v })}
                options={[{ v: "auto", label: "Auto" }, { v: "sharp", label: "♯" }, { v: "flat", label: "♭" }]} />
            </div>
            <div className={`opt ${M.cagedAvail ? "" : "disabled"}`}
              title={M.cagedAvail ? "Highlight CAGED shape positions" : "CAGED needs a guitar tuned in standard intervals (Standard, Half or Full step down)"}>
              <span className="opt-label">CAGED</span>
              <Seg label="CAGED shape" value={M.cagedAvail ? state.caged : "off"} onChange={(v) => update({ caged: v })}
                options={(["off", "all", "C", "A", "G", "E", "D"] as const).map((v) => ({ v, label: v === "off" ? "Off" : v === "all" ? "All" : v }))} />
            </div>
            <label className={`switch ${M.isPiano ? "disabled" : ""}`}>
              <input type="checkbox" disabled={M.isPiano} checked={state.lefty} onChange={(e) => update({ lefty: e.target.checked })} />
              <span className="track" aria-hidden /><span>Left-handed</span>
            </label>
          </div>
        </section>
          ) },
          { id: "info", label: "Scale info", node: (
<section className="card" aria-label="Scale info">
          <div className="info-head">
            <div><h2>{title}</h2><p className="sub">{subtitle}</p></div>
            <div className="actions">
              <button className={`btn primary ${(midi.song ? midi.playing : playing) ? "playing" : ""}`} title="Play / stop (Space)" onClick={mainToggle}>
                {midi.song ? (midi.playing ? "❚❚ Pause MIDI" : "▶ Play MIDI") : playing ? "■ Stop" : ch ? "▶ Play chord" : "▶ Play scale"}
              </button>
              <label className="tempo" title="Tempo (notes per minute)"><span>BPM</span>
                <input type="number" min={40} max={300} step={5} value={bpm} onChange={(e) => setBpm(e.target.value)} />
              </label>
              <button className="btn" title="Download PNG" onClick={() => run(exportPNG, "PNG")}>PNG</button>
              <button className="btn" title="Download PDF" onClick={() => run(exportPDF, "PDF")}>PDF</button>
              <button className="btn" title="Copy a link to this view" onClick={async () => {
                try { await navigator.clipboard.writeText(location.href); toast("Link copied"); } catch { toast("Copy failed — use the address bar"); }
              }}>Share</button>
              <button className="btn ghost" onClick={() => { stop(); setState(DEFAULTS); toast("Reset"); }}>Reset</button>
            </div>
          </div>

          <div className="pills">
            {M.notes.map((n) => {
              const ct = ch ? ch.map.get(n.pc) : null;
              const color = ch ? (ct ? (ct.rel === 0 ? "#f43f5e" : "#f59e0b") : "#8a91a3") : n.pc === M.rootPc ? "#f43f5e" : "#3b82f6";
              return (
                <button key={n.deg} className={`pill ${ch && !ct ? "dim" : ""}`} style={{ "--c": color } as React.CSSProperties}
                  title={`Play ${sym(n.name)}`} onClick={() => playNote(lowestPos(M, M.rootPc) + n.semis)}>
                  <b>{sym(n.name)}</b>
                  <small>{ct && state.labels === "interval" ? ct.int : ct ? ct.deg : state.labels === "interval" ? INT_NAME[n.deg] : sym(n.deg)}</small>
                </button>
              );
            })}
          </div>

          <div className="chords">
            <div className="chords-head">
              <span className="opt-label">Diatonic chords</span>
              {M.heptatonic && (
                <Seg small label="Chord size" value={state.sev ? "7" : "3"} onChange={(v) => update({ sev: v === "7" })}
                  options={[{ v: "3", label: "Triads" }, { v: "7", label: "7ths" }]} />
              )}
            </div>
            <div className="chord-chips">
              {M.heptatonic ? (
                Array.from({ length: 7 }, (_, i) => buildChord(M.notes, i, state.sev)).map((c) => (
                  <button key={c.i} className={`chip ${state.chord === c.i ? "on" : ""}`} aria-pressed={state.chord === c.i}
                    title={`${c.name}: ${c.tones.map((t) => sym(t.name)).join(" ")} — click to highlight, again to clear`} onClick={() => onChord(c.i)}>
                    <span className="rn">{c.rn}</span><span className="cn">{c.name}</span>
                  </button>
                ))
              ) : (
                <p className="hint">Diatonic chords are available for 7-note scales (major, minor, modes, harmonic &amp; melodic minor).</p>
              )}
            </div>
          </div>
        </section>
          ) },
          { id: "chords", label: "Chord voicings", node: (
<ChordVoicings M={M} seventh={state.sev} labels={state.labels} selected={state.chord}
          onSelect={(i) => update({ chord: i })} />
          ) },
          { id: "tuner", label: "Tuner", node: (
<TunerCard M={M} toast={toast} />
          ) },
          { id: "sound", label: "Sound", node: (
<SoundCard M={M} toast={toast} />
          ) },
          { id: "midi", label: "MIDI player", node: (
<MidiCard mp={midi} currentKey={state.key} currentScale={state.scale}
          onApplyKey={(pc, scale) => update({ key: pc, scale, chord: -1 })} />
          ) },
          { id: "neck", label: "Fretboard", node: (
<section className="card neck-card" aria-label={M.isPiano ? "Keyboard" : "Fretboard"}>
          <div className="neck-scroll" ref={neckWrap}>
            {M.isPiano ? (
              <Keyboard M={M} P={P} labels={state.labels} onPointerDown={onNeckDown} midiLayerRef={midi.refs.layerRef} />
            ) : (
              <Neck M={M} P={P} labels={state.labels} caged={state.caged} spelling={state.spell} lefty={state.lefty} onPointerDown={onNeckDown} midiLayerRef={midi.refs.layerRef} />
            )}
          </div>
          <div className="legend">
            {legend.map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}
          </div>
        </section>
          ) },
          ...(midi.song ? [{ id: "notation", label: "Sheet music & tab", node: <NotationCard mp={midi} M={M} toast={toast} /> }] : []),
        ]} />
      </main>

      <footer className="wrap footer">
        <span>Click any fret or key to hear it · tap a note or chord above to select or play it.</span>
        <span className="keys"><kbd>Space</kbd> play/stop (MIDI when loaded) · <kbd>T</kbd> theme · <kbd>Esc</kbd> clear chord</span>
      </footer>
      {toastEl}
    </>
  );
}
