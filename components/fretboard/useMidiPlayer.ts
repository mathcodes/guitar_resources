"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audio, ctx, hush, prewarm, subscribeSound, voice } from "@/lib/fretboard/audio";
import { type MappedNote, type Song, detectKey, fmtTime, mapSong, parseMidi, sampleSong } from "@/lib/fretboard/midi";
import { KEYS, type Model, type Spelling, mod, sym } from "@/lib/fretboard/theory";
import { keyboardGeo } from "./Keyboard";
import { neckGeo } from "./Neck";

export const MIDI_IN = "#22c55e";
export const MIDI_OUT = "#e879f9";
const SVG_NS = "http://www.w3.org/2000/svg";

function noteName(p: number, M: Model, spell: Spelling) {
  const n = M.byPc.get(mod(p, 12));
  if (n) return sym(n.name);
  const k = KEYS[mod(p, 12)];
  return sym(spell === "sharp" || k.length === 1 ? k[0] : k[1]);
}

function svgEl(tag: string, attrs: Record<string, string | number>, parent: Element, text?: string) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text != null) e.textContent = text;
  parent.appendChild(e);
  return e;
}

interface Opts {
  M: Model;
  spell: Spelling;
  lefty: boolean;
  /** Called before MIDI starts so scale/chord playback can stop. */
  onBeforePlay: () => void;
  toast: (m: string) => void;
}

/** MIDI player: parsing, string/fret mapping, transport and the on-neck overlay. */
export function useMidiPlayer({ M, spell, lefty, onBeforePlay, toast }: Opts) {
  const [, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);

  const MP = useRef({
    song: null as Song | null, notes: [] as MappedNote[], track: "all", transpose: 0, rate: 1, playing: false,
    offset: 0, startCtx: 0, next: 0, timer: 0, raf: 0, dur: 0, maxDur: 0, folded: 0, shift: 0,
    srcs: new Set<AudioBufferSourceNode>(), dragging: false, nowText: "", mapKey: "", shown: new Map<number, Element>(),
  }).current;

  const layerRef = useRef<SVGGElement>(null);
  const seekRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const nowRef = useRef<HTMLParagraphElement>(null);

  // Latest render values for callbacks fired from timers / rAF.
  const live = useRef({ M, spell, lefty, onBeforePlay, toast });
  live.current = { M, spell, lefty, onBeforePlay, toast };

  const firstAtOrAfter = (t: number) => {
    let lo = 0, hi = MP.notes.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (MP.notes[m].start < t) lo = m + 1; else hi = m; }
    return lo;
  };
  const songTime = () => (MP.playing ? MP.offset + (ctx()!.currentTime - MP.startCtx) * MP.rate : MP.offset);
  const isShowing = () => !!MP.song && (MP.playing || MP.offset > 0);

  // Light up every note sounding at the current song time.
  const drawActive = useCallback(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const { M, spell, lefty } = live.current;
    const ac = ctx();
    const lat = MP.playing && ac ? (ac.outputLatency || ac.baseLatency || 0) * MP.rate : 0;
    const t = songTime() - lat;
    const showing = isShowing();
    layer.ownerSVGElement?.classList.toggle("midi-on", showing);
    const act = new Map<number, MappedNote>();
    if (showing) {
      for (let i = firstAtOrAfter(t - MP.maxDur); i < MP.notes.length && MP.notes[i].start <= t; i++) {
        const n = MP.notes[i];
        if (t < n.start + Math.max(n.dur, 0.12)) act.set(n.id, n);
      }
    }
    for (const [id, g] of MP.shown) if (!act.has(id)) { g.remove(); MP.shown.delete(id); }
    // Piano: press the keys that are sounding.
    const svg = layer.ownerSVGElement;
    if (svg && M.isPiano) {
      const down = new Set([...act.values()].map((n) => String(n.p)));
      svg.querySelectorAll<SVGElement>(".pkey").forEach((k) => k.classList.toggle("held", down.has(k.dataset.midi ?? "")));
    }
    // Piano: place on the key; guitar family: on the string/fret the mapper chose.
    let place: (n: MappedNote) => { cx: number; cy: number } | null, R: number;
    if (M.isPiano) {
      const K = keyboardGeo(M);
      R = K.r;
      place = (n) => { const k = K.at(n.p); return k && { cx: k.cx, cy: k.cy }; };
    } else {
      const G = neckGeo(M, lefty);
      R = G.r;
      place = (n) => ({ cx: G.X(G.midX(n.f)), cy: G.yOf(G.nS - 1 - n.s) });
    }
    for (const [id, n] of act) {
      if (MP.shown.has(id)) continue;
      const pos = place(n);
      if (!pos) continue;
      const { cx, cy } = pos;
      const color = M.byPc.has(mod(n.p, 12)) ? MIDI_IN : MIDI_OUT;
      const g = svgEl("g", { class: "mnote" }, layer);
      const c = svgEl("g", { class: "mcore" }, g);
      svgEl("circle", { cx, cy, r: R + 6, fill: color, opacity: 0.25 }, c);
      svgEl("circle", { cx, cy, r: R + 1, fill: color, stroke: "#fff", "stroke-width": 1.5 }, c);
      const name = noteName(n.p, M, spell);
      const fs = ([...name].length <= 1 ? 0.95 : 0.8) * R;
      svgEl("text", { x: cx, y: cy + fs * 0.36, "text-anchor": "middle", "font-size": fs.toFixed(1), "font-weight": 700, "font-family": "Inter, system-ui, sans-serif", fill: "#0b0d12" }, c, name);
      MP.shown.set(id, g);
    }
    // Progress + "now playing"
    if (!MP.dragging) {
      if (seekRef.current) seekRef.current.value = String(MP.dur ? Math.round((Math.max(0, t) / MP.dur) * 1000) : 0);
      if (timeRef.current) timeRef.current.textContent = fmtTime(t);
    }
    const now = [...act.values()].sort((a, b) => a.p - b.p).map((n) => noteName(n.p, M, spell) + (Math.floor(n.p / 12) - 1)).join("  ");
    if (now !== MP.nowText) {
      MP.nowText = now;
      if (nowRef.current) nowRef.current.innerHTML = now ? `Now: <b>${now}</b>` : showing ? "Now: —" : "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearLayer = () => {
    MP.shown.forEach((g) => g.remove());
    MP.shown.clear();
    layerRef.current?.ownerSVGElement?.querySelectorAll(".pkey.held").forEach((k) => k.classList.remove("held"));
  };

  // ---- transport ----
  const pump = () => {
    if (!MP.playing) return;
    const ac = ctx()!;
    const horizon = songTime() + 0.3 * MP.rate;
    while (MP.next < MP.notes.length && MP.notes[MP.next].start < horizon) {
      const n = MP.notes[MP.next++];
      const at = MP.startCtx + (n.start - MP.offset) / MP.rate;
      if (at < ac.currentTime - 0.05) continue;
      voice(n.p, Math.max(at, ac.currentTime), n.dur / MP.rate, 0.25 + (0.6 * n.vel) / 127, MP.srcs);
    }
    if (songTime() > MP.dur + 0.25) stop();
  };
  const frame = () => {
    drawActive();
    if (MP.playing) MP.raf = requestAnimationFrame(frame);
  };
  const play = () => {
    if (!MP.notes.length) return;
    const ac = audio();
    if (!ac) return;
    prewarm(MP.notes.map((n) => n.p));
    live.current.onBeforePlay();
    if (MP.offset >= MP.dur - 0.05) MP.offset = 0;
    MP.startCtx = ac.currentTime + 0.06;
    MP.playing = true;
    MP.next = firstAtOrAfter(MP.offset);
    pump();
    clearInterval(MP.timer);
    MP.timer = window.setInterval(pump, 40);
    cancelAnimationFrame(MP.raf);
    MP.raf = requestAnimationFrame(frame);
    bump();
  };
  const pause = () => {
    if (!MP.playing) return;
    MP.offset = Math.min(songTime(), MP.dur);
    MP.playing = false;
    clearInterval(MP.timer);
    cancelAnimationFrame(MP.raf);
    hush(MP.srcs);
    bump();
    drawActive();
  };
  function stop() {
    pause();
    MP.offset = 0;
    bump();
    drawActive();
  }
  const toggle = () => (MP.playing ? pause() : play());
  const seekTo = (t: number) => {
    const was = MP.playing;
    if (was) pause();
    MP.offset = Math.max(0, Math.min(MP.dur, t));
    if (was) play(); else { drawActive(); bump(); }
  };
  const setRate = (r: number) => {
    const was = MP.playing;
    if (was) pause();
    MP.rate = r;
    if (was) play();
    bump();
  };

  // ---- mapping: rerun when the song, tuning, frets, transpose or track change ----
  const ensureMap = () => {
    const { M } = live.current;
    if (!MP.song) return;
    const key = [M.tuning.id, M.nFrets, MP.transpose, MP.track].join("|");
    if (key === MP.mapKey) return;
    const was = MP.playing;
    if (was) pause();
    const m = mapSong(MP.song, M.strings.map((s) => s.midi), M.nFrets, MP.transpose, MP.track);
    Object.assign(MP, { notes: m.notes, dur: m.dur, maxDur: m.maxDur, folded: m.folded, shift: m.shift, mapKey: key });
    prewarm(MP.notes.map((n) => n.p));
    MP.offset = Math.min(MP.offset, MP.dur);
    bump();
    if (was) play();
  };

  // Neck redrawn (key, tuning, labels, lefty…): rebuild the overlay at the new geometry.
  useEffect(() => {
    clearLayer();
    if (!MP.song) return;
    ensureMap();
    drawActive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [M, lefty, spell]);

  // Re-render buffers for the new voice when the instrument changes.
  useEffect(() => subscribeSound(() => { if (MP.notes.length) prewarm(MP.notes.map((n) => n.p)); }), [MP]);

  // Stop everything on unmount.
  useEffect(() => () => {
    MP.playing = false;
    clearInterval(MP.timer);
    cancelAnimationFrame(MP.raf);
    hush(MP.srcs);
  }, [MP]);

  // ---- loading ----
  const setSong = (song: Song) => {
    stop();
    if (!song.notes.length) return live.current.toast("No notes found in that file");
    Object.assign(MP, { song, track: "all", offset: 0, transpose: 0, mapKey: "" });
    ensureMap();
    bump();
    drawActive();
    live.current.toast(`Loaded ${song.name}`);
  };
  const loadFile = (file?: File | null) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return live.current.toast("That file is too large (max 8 MB)");
    const rd = new FileReader();
    rd.onload = () => {
      try {
        setSong({ ...parseMidi(rd.result as ArrayBuffer), name: file.name.replace(/\.(mid|midi)$/i, "") });
      } catch {
        live.current.toast("Couldn't read that MIDI file");
      }
    };
    rd.readAsArrayBuffer(file);
  };
  const clear = () => {
    stop();
    Object.assign(MP, { song: null, notes: [], mapKey: "", nowText: "" });
    clearLayer();
    layerRef.current?.ownerSVGElement?.classList.remove("midi-on");
    if (nowRef.current) nowRef.current.textContent = "";
    bump();
  };
  const setTrack = (t: string) => { MP.track = t; ensureMap(); drawActive(); };
  const transposeBy = (d: number) => { MP.transpose = Math.max(-12, Math.min(12, MP.transpose + d)); ensureMap(); drawActive(); };
  const seekInput = (v: number) => {
    MP.dragging = true;
    const t = (v / 1000) * MP.dur;
    if (timeRef.current) timeRef.current.textContent = fmtTime(t);
    if (!MP.playing) { MP.offset = t; drawActive(); }
  };
  const seekCommit = (v: number) => { MP.dragging = false; seekTo((v / 1000) * MP.dur); };

  const key = MP.notes.length ? detectKey(MP.notes) : null;

  if (typeof window !== "undefined") (window as unknown as { FSV?: object }).FSV = { parseMidi, MP };

  return {
    song: MP.song, notes: MP.notes, track: MP.track, transpose: MP.transpose, rate: MP.rate, playing: MP.playing,
    offset: MP.offset, dur: MP.dur, folded: MP.folded, shift: MP.shift, showing: isShowing(), key,
    refs: { layerRef, seekRef, timeRef, nowRef },
    play, pause, stop, toggle, setRate, setTrack, transposeBy, seekInput, seekCommit, loadFile, loadSample: () => setSong(sampleSong()), clear,
  };
}

export type MidiPlayer = ReturnType<typeof useMidiPlayer>;
