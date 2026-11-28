"use client";

import { useState } from "react";
import { fmtTime } from "@/lib/fretboard/midi";
import { SCALES, chooseRoot, sym } from "@/lib/fretboard/theory";
import type { MidiPlayer } from "./useMidiPlayer";

const RATES = [0.5, 0.75, 1, 1.25, 1.5];

interface Props {
  mp: MidiPlayer;
  currentKey: number;
  currentScale: string;
  onApplyKey: (pc: number, scale: "major" | "minor") => void;
}

export function MidiCard({ mp, currentKey, currentScale, onApplyKey }: Props) {
  const [drag, setDrag] = useState(false);
  const has = !!mp.song;

  let info = "Upload a .mid file (or drop one here) to play it on the neck. Each note lights up as it sounds.";
  if (mp.song) {
    info = `${mp.song.name} · ${fmtTime(mp.dur)} · ${mp.notes.length} notes`;
    if (mp.shift) info += ` · shifted ${mp.shift > 0 ? "up" : "down"} ${Math.abs(mp.shift / 12)} octave${Math.abs(mp.shift) > 12 ? "s" : ""} to fit`;
    if (mp.folded) info += ` · ${mp.folded} out-of-range note${mp.folded > 1 ? "s" : ""} moved by an octave`;
  }

  const k = mp.key;
  const keyName = k ? sym(chooseRoot(k.pc, SCALES[k.scale].degs.split(" "), "auto")) : "";
  const isCurrent = k && currentKey === k.pc && currentScale === k.scale;

  const dragOn = (e: React.DragEvent) => { e.preventDefault(); setDrag(true); };
  const dragOff = (e: React.DragEvent) => { e.preventDefault(); setDrag(false); };

  return (
    <section className={`card midi-card ${drag ? "drag" : ""}`} aria-label="MIDI player"
      onDragEnter={dragOn} onDragOver={dragOn} onDragLeave={dragOff}
      onDrop={(e) => { dragOff(e); mp.loadFile(e.dataTransfer.files[0]); }}>
      <div className="midi-head">
        <div>
          <h3>MIDI player {has && <span className="tag">loaded</span>}</h3>
          <p className="sub">{info}</p>
        </div>
        <div className="actions">
          <label className="btn" title="Upload a .mid / .midi file">
            ⬆ Upload MIDI
            <input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" hidden
              onChange={(e) => { mp.loadFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <button className="btn" title="Load a short public-domain sample" onClick={mp.loadSample}>Try a sample</button>
          {has && <button className="btn ghost" onClick={mp.clear}>✕ Remove</button>}
        </div>
      </div>

      {has && mp.song && (
        <div className="midi-body">
          <div className="transport">
            <button className={`btn primary ${mp.playing ? "playing" : ""}`} onClick={mp.toggle}>
              {mp.playing ? "❚❚ Pause" : mp.offset > 0 ? "▶ Resume" : "▶ Play"}
            </button>
            <button className="btn" title="Stop and rewind" onClick={mp.stop}>■</button>
            <span className="time" ref={mp.refs.timeRef}>0:00</span>
            <input type="range" ref={mp.refs.seekRef} min={0} max={1000} defaultValue={0} aria-label="Song position"
              onInput={(e) => mp.seekInput(+e.currentTarget.value)} onChange={() => {}}
              onPointerUp={(e) => mp.seekCommit(+e.currentTarget.value)} onKeyUp={(e) => mp.seekCommit(+e.currentTarget.value)} />
            <span className="time">{fmtTime(mp.dur)}</span>
          </div>
          <div className="opts">
            <label className="field inline"><span>Track</span>
              <select value={mp.track} onChange={(e) => mp.setTrack(e.target.value)}>
                <option value="all">All tracks{mp.song.tracks.some((t) => t.drums) ? " (no drums)" : ""}</option>
                {mp.song.tracks.map((t, i) => t.count ? (
                  <option key={i} value={String(i)}>{`${i + 1}. ${t.name} · ${t.count} notes${t.drums ? " (drums)" : ""}`}</option>
                ) : null)}
              </select>
            </label>
            <div className="opt"><span className="opt-label">Speed</span>
              <div className="seg small" role="radiogroup" aria-label="Playback speed">
                {RATES.map((r) => (
                  <button key={r} role="radio" aria-checked={mp.rate === r} className={mp.rate === r ? "on" : ""} onClick={() => mp.setRate(r)}>{r}×</button>
                ))}
              </div>
            </div>
            <div className="opt"><span className="opt-label">Transpose</span>
              <div className="stepper">
                <button aria-label="Transpose down" onClick={() => mp.transposeBy(-1)}>−</button>
                <span>{(mp.transpose > 0 ? "+" : "") + mp.transpose}</span>
                <button aria-label="Transpose up" onClick={() => mp.transposeBy(1)}>+</button>
              </div>
            </div>
            {k && (
              <div className="keyguess">
                <span>Key guess: <b>{keyName} {k.scale}</b></span>
                {!isCurrent && <button className="btn" onClick={() => onApplyKey(k.pc, k.scale)}>Show this scale</button>}
              </div>
            )}
          </div>
          <p className="now" ref={mp.refs.nowRef} />
        </div>
      )}
    </section>
  );
}
