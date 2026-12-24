"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { type Grid, type Show, buildNotation, fifthsFor } from "@/lib/fretboard/notation";
import { downloadText, exportScorePdf } from "@/lib/fretboard/score-pdf";
import { detectKey } from "@/lib/fretboard/midi";
import type { Model } from "@/lib/fretboard/theory";
import type { MidiPlayer } from "./useMidiPlayer";

const PER_PAGE = 8; // bars shown on screen at once (the PDF always contains every bar)

const SHOW: { v: Show; label: string }[] = [{ v: "both", label: "Staff + tab" }, { v: "staff", label: "Staff" }, { v: "tab", label: "Tab" }];
const GRIDS: { v: Grid; label: string; hint: string }[] = [
  { v: "16th", label: "16ths", hint: "Snap to the nearest 16th note" },
  { v: "auto", label: "16ths + triplets", hint: "Detect beats played as triplets" },
  { v: "8th", label: "8ths", hint: "Snap to the nearest 8th note (simplest)" },
];

const safe = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().replace(/\s+/g, "_") || "score";

interface OSMDLike {
  load(xml: string): Promise<unknown>;
  render(): void;
  clear(): void;
  setOptions(o: Record<string, unknown>): void;
}

export function NotationCard({ mp, M, toast }: { mp: MidiPlayer; M: Model; toast: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState<Show>("both");
  const [grid, setGrid] = useState<Grid>("16th");
  const [page, setPage] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const osmd = useRef<{ o: OSMDLike; xml: string } | null>(null);

  const song = mp.song;
  const ready = !!song && mp.notes.length > 0 && !M.isPiano;

  const built = useMemo(() => {
    if (!open || !ready || !song) return null;
    const k = detectKey(mp.notes);
    const trackName = mp.track === "all" ? "All tracks" : (song.tracks[+mp.track]?.name ?? "");
    return buildNotation({
      notes: mp.notes, open: M.strings.map((s) => s.midi), inst: M.tuning.inst, grid, show,
      ts: song.meta.ts, bpm: song.meta.bpm,
      fifths: k ? fifthsFor(k.pc, k.scale) : 0, mode: k?.scale ?? "major",
      title: song.name,
      subtitle: `${trackName} · ${M.tuning.inst} ${M.tuning.label}${mp.transpose ? ` · transposed ${mp.transpose > 0 ? "+" : ""}${mp.transpose}` : ""}`,
    });
  }, [open, ready, song, mp.notes, mp.track, mp.transpose, M.strings, M.tuning, grid, show]);

  const pages = built ? Math.max(1, Math.ceil(built.bars / PER_PAGE)) : 1;
  useEffect(() => setPage(0), [built?.xml]);

  // Draw the current page of bars. OSMD is loaded only when the card is opened.
  useEffect(() => {
    if (!built || !host.current) return;
    let dead = false;
    (async () => {
      try {
        setErr("");
        if (!osmd.current || osmd.current.xml !== built.xml) {
          const { OpenSheetMusicDisplay } = await import("opensheetmusicdisplay");
          if (dead || !host.current) return;
          osmd.current?.o.clear();
          host.current.innerHTML = "";
          const o = new OpenSheetMusicDisplay(host.current, {
            autoResize: true, backend: "svg", drawTitle: false, drawPartNames: false, drawingParameters: "compacttight", autoBeam: true,
          }) as unknown as OSMDLike;
          await o.load(built.xml);
          osmd.current = { o, xml: built.xml };
        }
        if (dead) return;
        osmd.current.o.setOptions({ drawFromMeasureNumber: page * PER_PAGE + 1, drawUpToMeasureNumber: (page + 1) * PER_PAGE });
        osmd.current.o.render();
      } catch (e) {
        if (!dead) setErr(e instanceof Error ? e.message : "Couldn't draw this score");
      }
    })();
    return () => { dead = true; };
  }, [built, page]);

  useEffect(() => () => { try { osmd.current?.o.clear(); } catch { /* gone */ } }, []);
  useEffect(() => { if (!open) osmd.current = null; }, [open]);

  if (!song) return null;

  const base = safe(`${song.name}_${M.tuning.inst}_${mp.track === "all" ? "all" : "track" + (+mp.track + 1)}`);
  const doPdf = async () => {
    if (!built || busy) return;
    setBusy(true);
    try {
      const n = await exportScorePdf(built.xml, base);
      toast(`Saved ${n}-page PDF`);
    } catch {
      toast("Couldn't create the PDF");
    } finally {
      setBusy(false);
    }
  };

  const from = page * PER_PAGE + 1;
  const to = Math.min(built?.bars ?? 0, (page + 1) * PER_PAGE);

  return (
    <section className="card notation-card" aria-label="Notation">
      <div className="midi-head">
        <div>
          <h3>Sheet music &amp; tab</h3>
          <p className="sub">
            {M.isPiano
              ? "Notation is available for guitar, bass and ukulele tunings. Switch the tuning to see this MIDI as staff + tab."
              : "Turn the loaded MIDI into standard notation and tablature for the selected tuning, then print it or save a PDF."}
          </p>
        </div>
        <div className="actions">
          <button className={`btn ${open ? "" : "primary"}`} disabled={!ready} onClick={() => setOpen((o) => !o)}>
            {open ? "Hide notation" : "Show notation"}
          </button>
        </div>
      </div>

      {open && ready && built && (
        <div className="midi-body">
          <div className="opts">
            <div className="opt"><span className="opt-label">Show</span>
              <div className="seg small" role="radiogroup" aria-label="Notation view">
                {SHOW.map((o) => (
                  <button key={o.v} role="radio" aria-checked={show === o.v} className={show === o.v ? "on" : ""} onClick={() => setShow(o.v)}>{o.label}</button>
                ))}
              </div>
            </div>
            <div className="opt"><span className="opt-label">Rhythm snap</span>
              <div className="seg small" role="radiogroup" aria-label="Rhythm quantization">
                {GRIDS.map((o) => (
                  <button key={o.v} role="radio" aria-checked={grid === o.v} title={o.hint} className={grid === o.v ? "on" : ""} onClick={() => setGrid(o.v)}>{o.label}</button>
                ))}
              </div>
            </div>
            <div className="actions">
              <button className="btn primary" disabled={busy} onClick={doPdf}>{busy ? "Building PDF…" : "↓ PDF"}</button>
              <button className="btn" title="Open in MuseScore, Guitar Pro, Finale…" onClick={() => downloadText(base + ".musicxml", built.xml, "application/vnd.recordare.musicxml+xml")}>↓ MusicXML</button>
            </div>
          </div>

          {err ? <p className="stm-error">Couldn&apos;t draw the score: {err}</p> : null}
          <div className="notation-sheet" ref={host} />

          <div className="notation-pager">
            <button className="btn" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>← Prev</button>
            <span>Bars {from}–{to} of {built.bars}</span>
            <button className="btn" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next →</button>
          </div>
          <p className="sub">
            {song.meta.ts.beats}/{song.meta.ts.beatType} · ♩ = {song.meta.bpm} · one voice; chords and overlapping notes are shortened to the next note. The PDF has all {built.bars} bars.
          </p>
        </div>
      )}
    </section>
  );
}
