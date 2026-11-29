"use client";

import { useSyncExternalStore } from "react";
import {
  FX_DEF, INSTRUMENTS, type InstrumentId, getServerSound, getSound, playNote, audio, resetFx, setFx, setInstrument, subscribeSound,
} from "@/lib/fretboard/audio";
import { type Model, lowestPos } from "@/lib/fretboard/theory";

export const useSound = () => useSyncExternalStore(subscribeSound, getSound, getServerSound);

/** A short arpeggio + strum on the current key with the current sound. */
export function testSound(M: Model) {
  if (!audio()) return;
  const inst = getSound().inst;
  const root = lowestPos(M, M.rootPc) + (inst === "piano" && M.tuning.inst !== "Bass" ? 12 : 0);
  const third = M.notes.find((n) => n.semis === 3 || n.semis === 4);
  const tones = [0, third ? third.semis : 4, 7, 12];
  tones.forEach((r, k) => playNote(root + r, k * 0.22, 0.75));
  tones.forEach((r, k) => playNote(root + r, 1.0 + k * 0.03, 0.6));
}

/** Lean row of instrument voices: sits directly above the neck / keyboard. */
export function InstrumentBar({ M }: { M: Model }) {
  const S = useSound();
  const pick = (id: InstrumentId) => {
    if (setInstrument(id)) testSound(M);
  };
  return (
    <section className="inst-bar" aria-label="Instrument sound">
      <span className="opt-label">Sound</span>
      <div className="inst-row" role="radiogroup" aria-label="Instrument sound">
        {(Object.entries(INSTRUMENTS) as [InstrumentId, (typeof INSTRUMENTS)[InstrumentId]][]).map(([id, it]) => (
          <button key={id} className={`inst ${S.inst === id ? "on" : ""}`} role="radio" aria-checked={S.inst === id}
            title={it.desc} style={{ "--c": it.color } as React.CSSProperties} onClick={() => pick(id)}>
            <span className="ico" aria-hidden>{it.ico}</span>
            <b>{it.name}</b>
          </button>
        ))}
      </div>
      <button className="btn" title="Play a short phrase with the current sound" onClick={() => testSound(M)}>♪ Test</button>
    </section>
  );
}

/** Compact effects panel: sits to the right of the chord voicings. */
export function EffectsCard({ toast }: { toast: (m: string) => void }) {
  const S = useSound();
  const active = FX_DEF.filter((f) => S.fx[f.id].on).map((f) => f.name);
  return (
    <section className="card fx-card" aria-label="Effects">
      <div className="card-head">
        <div>
          <h3>Effects</h3>
          <p className="sub">{INSTRUMENTS[S.inst].name}{active.length ? " → " + active.join(" → ") : ", dry"}</p>
        </div>
        <button className="btn ghost small" onClick={() => { resetFx(); toast("Effects reset"); }}>Reset</button>
      </div>
      <div className="fx-stack">
        {FX_DEF.map((fx) => {
          const st = S.fx[fx.id];
          return (
            <div key={fx.id} className={`fx ${st.on ? "on" : ""}`}>
              <div className="fx-top">
                <b title={fx.desc}>{fx.name}</b>
                <label className="switch" title={`Turn ${fx.name} ${st.on ? "off" : "on"}`}>
                  <input type="checkbox" checked={st.on} aria-label={fx.name} onChange={(e) => setFx(fx.id, { on: e.target.checked })} />
                  <span className="track" aria-hidden />
                </label>
              </div>
              {fx.p.map((p) => (
                <label key={p.k} className="fx-row">
                  <span>{p.label}</span>
                  <input type="range" min={0} max={100} value={Math.round(st[p.k] * 100)} aria-label={`${fx.name} ${p.label}`}
                    onChange={(e) => setFx(fx.id, { [p.k]: +e.target.value / 100 })} />
                  <em>{p.fmt(st[p.k])}</em>
                </label>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
