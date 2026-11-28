"use client";

import { useMemo, useState } from "react";
import { playNote } from "@/lib/fretboard/audio";
import { type Chord, type Labels, type Model, buildChord, mod, sym } from "@/lib/fretboard/theory";
import { type Voicing, frettedVoicings, pianoVoicings } from "@/lib/fretboard/voicings";

/** Chord-tone colours: root, 3rd, 5th, 7th. */
export const TONE_COLORS = ["#f43f5e", "#f59e0b", "#3b82f6", "#a855f7"];
const TONE_NAMES = ["Root", "3rd", "5th", "7th"];

interface Props {
  M: Model;
  seventh: boolean;
  labels: Labels;
  selected: number;
  onSelect: (i: number) => void;
}

/** Every diatonic chord of the current scale, with playable voicings. Click a card to hear it and step to the next voicing. */
export function ChordVoicings({ M, seventh, labels, selected, onSelect }: Props) {
  const chords = useMemo(() => (M.heptatonic ? Array.from({ length: 7 }, (_, i) => buildChord(M.notes, i, seventh)) : []), [M, seventh]);
  const voicings = useMemo(
    () => chords.map((c) => (M.isPiano ? pianoVoicings(c) : frettedVoicings(M.strings.map((s) => s.midi), c, M.nFrets))),
    [chords, M],
  );
  // Remember the voicing index per chord + instrument, so switching keys starts fresh.
  const [idx, setIdx] = useState<Record<string, number>>({});
  const k = (c: Chord) => `${M.tuning.id}|${c.name}|${c.rel.join(",")}`;

  const play = (v: Voicing) => v.midis.forEach((m, j) => playNote(m, j * (M.isPiano ? 0.012 : 0.04), 0.7));

  return (
    <section className="card voicings-card" aria-label="Chord voicings">
      <div className="voicings-head">
        <div>
          <h3>Chords in this scale</h3>
          <p className="sub">
            {M.heptatonic
              ? `${seventh ? "7th chords" : "Triads"} of ${sym(M.rootName)} ${M.scale.name} on ${M.isPiano ? "piano" : `${M.tuning.inst.toLowerCase()} · ${M.tuning.label}`}. Click a chord to hear it and step through its voicings.`
              : "Chord voicings are available for 7-note scales (major, minor, the modes, harmonic and melodic minor)."}
          </p>
        </div>
      </div>

      {M.heptatonic && (
        <>
          <div className="voicing-grid">
            {chords.map((c, ci) => {
              const vs = voicings[ci];
              const n = vs.length;
              const cur = n ? (idx[k(c)] ?? 0) % n : 0;
              const v = vs[cur];
              return (
                <button key={ci} className={`voicing ${selected === ci ? "on" : ""}`} disabled={!n}
                  title={n ? `${c.name}: ${c.tones.map((t) => sym(t.name)).join(" ")} — click for the next voicing` : `No playable voicing for ${c.name} in this tuning`}
                  onClick={() => {
                    if (!n) return;
                    const next = selected === ci ? (cur + 1) % n : cur; // first click selects + plays, then cycles
                    setIdx((s) => ({ ...s, [k(c)]: next }));
                    if (selected !== ci) onSelect(ci);
                    play(vs[next]);
                  }}>
                  <span className="v-top"><span className="rn">{c.rn}</span><b>{c.name}</b></span>
                  <span className="v-count">{n ? `${cur + 1}/${n}` : "—"}</span>
                  {v ? (M.isPiano ? <PianoDiagram chord={c} v={v} labels={labels} /> : <FretDiagram M={M} chord={c} v={v} labels={labels} />) : <span className="v-none">No voicing</span>}
                  <span className="v-label">{v ? (M.isPiano ? v.label : `${v.label} · ${v.frets.map((f) => (f === null ? "x" : f)).join(v.frets.some((f) => (f ?? 0) > 9) ? "-" : "")}`) : ""}</span>
                </button>
              );
            })}
          </div>
          <div className="legend">
            {TONE_NAMES.slice(0, seventh ? 4 : 3).map((t, i) => <span key={t}><i style={{ background: TONE_COLORS[i] }} />{t}</span>)}
            {!M.isPiano && <span className="muted-key">✕ muted · ○ open string</span>}
          </div>
        </>
      )}
    </section>
  );
}

function toneLabel(chord: Chord, midi: number, labels: Labels) {
  const pc = mod(midi, 12);
  const k = chord.tones.findIndex((t) => t.pc === pc);
  const t = chord.tones[k];
  const ct = chord.map.get(pc)!;
  const text = labels === "degree" ? ct.deg : labels === "interval" ? ct.int : labels === "none" ? "" : sym(t.name);
  return { k, text };
}

function FretDiagram({ M, chord, v, labels }: { M: Model; chord: Chord; v: Voicing; labels: Labels }) {
  const nS = v.frets.length;
  const sp = nS >= 6 ? 14 : 18, x0 = 18, y0 = 26, fh = 22, rows = 5;
  const W = x0 * 2 + sp * (nS - 1), H = y0 + fh * rows + 10;
  const X = (s: number) => x0 + s * sp;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="v-svg" aria-hidden>
      {v.base === 0 ? (
        <rect x={X(0) - 1.5} y={y0 - 3} width={sp * (nS - 1) + 3} height={4} rx={1} className="nut" />
      ) : (
        <text x={X(0) - 8} y={y0 + fh * 0.5 + 4} textAnchor="end" className="base">{v.base}</text>
      )}
      {Array.from({ length: rows + 1 }, (_, r) => <line key={`f${r}`} x1={X(0)} y1={y0 + r * fh} x2={X(nS - 1)} y2={y0 + r * fh} className="fret" />)}
      {Array.from({ length: nS }, (_, s) => <line key={`s${s}`} x1={X(s)} y1={y0} x2={X(s)} y2={y0 + rows * fh} className="str" />)}
      {M.strings.map((s, i) => <text key={`n${i}`} x={X(i)} y={H - 1} textAnchor="middle" className="sname">{s.name}</text>)}
      {v.frets.map((f, s) => {
        if (f === null) return <text key={s} x={X(s)} y={y0 - 9} textAnchor="middle" className="mute">✕</text>;
        const midi = M.strings[s].midi + f;
        const { k, text } = toneLabel(chord, midi, labels);
        const color = TONE_COLORS[k] ?? "#8a91a3";
        if (f === 0) return <circle key={s} cx={X(s)} cy={y0 - 12} r={4.5} fill="none" stroke={color} strokeWidth={2} />;
        const row = f - (v.base === 0 ? 1 : v.base);
        const cy = y0 + (row + 0.5) * fh;
        return (
          <g key={s}>
            <circle cx={X(s)} cy={cy} r={sp * 0.46} fill={color} />
            {text && <text x={X(s)} y={cy + 3} textAnchor="middle" className="dtext" fontSize={[...text].length > 1 ? 7 : 8.5}>{text}</text>}
          </g>
        );
      })}
    </svg>
  );
}

const BLACK = new Set([1, 3, 6, 8, 10]);

function PianoDiagram({ chord, v, labels }: { chord: Chord; v: Voicing; labels: Labels }) {
  const lo = Math.floor(v.midis[0] / 12) * 12;
  const hi = Math.max(lo + 23, Math.ceil((v.midis[v.midis.length - 1] + 1) / 12) * 12 - 1);
  const whites: number[] = [];
  for (let m = lo; m <= hi; m++) if (!BLACK.has(mod(m, 12))) whites.push(m);
  const ww = 9, W = whites.length * ww + 4, H = 70, bw = 6;
  const on = new Set(v.midis);
  const pos = (m: number) => {
    if (!BLACK.has(mod(m, 12))) { const i = whites.indexOf(m); return { x: 2 + i * ww + ww / 2, y: 52 }; }
    const i = whites.indexOf(m - 1); return { x: 2 + (i + 1) * ww, y: 30 };
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="v-svg piano" aria-hidden>
      {whites.map((m, i) => <rect key={m} x={2 + i * ww} y={4} width={ww - 0.8} height={58} rx={1.5} className="wkey" />)}
      {Array.from({ length: hi - lo + 1 }, (_, j) => lo + j).filter((m) => BLACK.has(mod(m, 12))).map((m) => {
        const i = whites.indexOf(m - 1);
        return <rect key={m} x={2 + (i + 1) * ww - bw / 2} y={4} width={bw} height={36} rx={1} className="bkey" />;
      })}
      {[...on].map((m) => {
        const { k } = toneLabel(chord, m, labels);
        const p = pos(m);
        return <circle key={m} cx={p.x} cy={p.y} r={3.4} fill={TONE_COLORS[k] ?? "#8a91a3"} stroke="#fff" strokeWidth={0.8} />;
      })}
      <text x={2} y={H - 1} className="sname" textAnchor="start">C{Math.floor(lo / 12) - 1}</text>
    </svg>
  );
}
