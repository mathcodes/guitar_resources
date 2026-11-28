"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toMidi } from "@/lib/score/midi-writer";
import { toMusicXml } from "@/lib/score/musicxml";
import { type Score, rhythmWarnings } from "@/lib/score/schema";
import { PENDING_MIDI_KEY } from "@/lib/score/handoff";
import { ScorePreview } from "./ScorePreview";
import "@/styles/score-to-midi.css";

const MAX = 4 * 1024 * 1024;
const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";
const KEYS_MAJ = ["C♭", "G♭", "D♭", "A♭", "E♭", "B♭", "F", "C", "G", "D", "A", "E", "B", "F♯", "C♯"];
const KEYS_MIN = ["A♭", "E♭", "B♭", "F", "C", "G", "D", "A", "E", "B", "F♯", "C♯", "G♯", "D♯", "A♯"];

type Status = { kind: "idle" } | { kind: "working"; since: number } | { kind: "error"; msg: string } | { kind: "done" };

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slug = (s: string) => s.trim().replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").slice(0, 60) || "score";

export function ScoreToMidi() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [hint, setHint] = useState("");
  const [drag, setDrag] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [score, setScore] = useState<Score | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (status.kind !== "working") return;
    const id = setInterval(() => setElapsed(Math.round((Date.now() - status.since) / 1000)), 500);
    return () => clearInterval(id);
  }, [status]);

  const out = useMemo(() => {
    if (!score) return null;
    return { xml: toMusicXml(score), midi: toMidi(score), warnings: rhythmWarnings(score) };
  }, [score]);

  const pick = (f?: File | null) => {
    if (!f) return;
    if (!ACCEPT.split(",").includes(f.type)) return setStatus({ kind: "error", msg: "Upload a PDF, PNG, JPG or WebP." });
    if (f.size > MAX) return setStatus({ kind: "error", msg: "That file is over 4 MB. Split the PDF or export fewer pages." });
    setFile(f);
    setStatus({ kind: "idle" });
  };

  const convert = async () => {
    if (!file) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setElapsed(0);
    setStatus({ kind: "working", since: Date.now() });
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("hint", hint);
      const res = await fetch("/api/omr", { method: "POST", body, signal: ac.signal });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.score) throw new Error(json.error || `Request failed (${res.status})`);
      setScore(json.score as Score);
      setStatus({ kind: "done" });
    } catch (e) {
      if (ac.signal.aborted) return setStatus({ kind: "idle" });
      setStatus({ kind: "error", msg: e instanceof Error ? e.message : "Something went wrong" });
    }
  };

  const openOnFretboard = () => {
    if (!out || !score) return;
    let bin = "";
    out.midi.forEach((b) => (bin += String.fromCharCode(b)));
    try {
      sessionStorage.setItem(PENDING_MIDI_KEY, JSON.stringify({ name: score.title || "Score", b64: btoa(bin) }));
    } catch {
      return download(`${slug(score.title)}.mid`, out.midi, "audio/midi");
    }
    router.push("/fretboard");
  };

  const working = status.kind === "working";
  const name = score ? slug(score.title) : "score";
  const measures = score ? Math.max(...score.parts.map((p) => p.measures.length)) : 0;
  const key = score ? `${(score.mode === "minor" ? KEYS_MIN : KEYS_MAJ)[score.keyFifths + 7]} ${score.mode}` : "";

  return (
    <div className="stm">
      <section
        className={`card stm-drop ${drag ? "drag" : ""}`}
        aria-label="Upload sheet music"
        onDragEnter={(e) => { e.preventDefault(); setDrag(true); }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={(e) => { e.preventDefault(); setDrag(false); }}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
      >
        <div className="stm-head">
          <div>
            <h3>1 · Sheet music</h3>
            <p className="sub">
              {file ? <><b>{file.name}</b> · {(file.size / 1024).toFixed(0)} KB</> : "Drop a PDF or a photo of a score here, up to 4 MB. Printed music works best."}
            </p>
          </div>
          <div className="actions">
            <label className="btn">
              ⬆ Choose file
              <input type="file" accept={ACCEPT} hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {file && !working && <button className="btn ghost" onClick={() => { setFile(null); setStatus({ kind: "idle" }); }}>✕ Remove</button>}
          </div>
        </div>

        <label className="field stm-hint">
          <span>Hints (optional)</span>
          <textarea
            rows={2}
            maxLength={500}
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="e.g. Only the guitar part · Drop D tuning · ignore the vocal line · pages 1–2 only"
          />
        </label>

        <div className="stm-go">
          {working ? (
            <>
              <button className="btn primary playing" onClick={() => abort.current?.abort()}>■ Cancel</button>
              <span className="sub" aria-live="polite">Reading the score… {elapsed}s · a page usually takes 20–60 seconds</span>
            </>
          ) : (
            <button className="btn primary" disabled={!file} onClick={convert}>Convert ▸</button>
          )}
        </div>
        {status.kind === "error" && <p className="stm-error" role="alert">{status.msg}</p>}
      </section>

      {score && out && (
        <section className="card" aria-label="Result">
          <div className="stm-head">
            <div>
              <h3>2 · {score.title || "Untitled"} {score.composer && <span className="sub">· {score.composer}</span>}</h3>
              <p className="sub">
                {score.parts.map((p) => p.name).join(", ")} · {measures} measures · {score.timeSig.beats}/{score.timeSig.beatType} · {key} · ♩ = {Math.round(score.tempo)}
              </p>
            </div>
            <div className="actions">
              <button className="btn primary" onClick={openOnFretboard} title="Play it on the Fretboard Visualizer's MIDI player">▶ Play on fretboard</button>
              <button className="btn" onClick={() => download(`${name}.mid`, out.midi, "audio/midi")}>⬇ MIDI</button>
              <button className="btn" onClick={() => download(`${name}.musicxml`, out.xml, "application/vnd.recordare.musicxml+xml")}>⬇ MusicXML</button>
            </div>
          </div>

          {(out.warnings.length > 0 || score.uncertain.length > 0) && (
            <div className="stm-warn">
              <b>Check these spots</b> — recognition isn&apos;t perfect. Open the MusicXML in MuseScore to fix them, or re-run with a hint.
              <ul>
                {score.uncertain.map((u, i) => <li key={`u${i}`}>{u}</li>)}
                {out.warnings.slice(0, 12).map((w, i) => <li key={`w${i}`}>{w}</li>)}
                {out.warnings.length > 12 && <li>…and {out.warnings.length - 12} more measures with the wrong length</li>}
              </ul>
            </div>
          )}

          <ScorePreview xml={out.xml} />
        </section>
      )}
    </div>
  );
}
