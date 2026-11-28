"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectPitch, hzToMidi } from "@/lib/fretboard/pitch";

export interface TunerReading {
  hz: number;
  /** Fractional MIDI number of the detected pitch. */
  midi: number;
}

/** Microphone pitch tracker. Readings are median-smoothed; null while silent. */
export function useTuner(onError: (msg: string) => void) {
  const [on, setOn] = useState(false);
  const [reading, setReading] = useState<TunerReading | null>(null);
  const R = useRef({ ctx: null as AudioContext | null, stream: null as MediaStream | null, an: null as AnalyserNode | null, timer: 0, hist: [] as number[], quiet: 0 });
  const err = useRef(onError);
  err.current = onError;

  const stop = useCallback(() => {
    const r = R.current;
    clearInterval(r.timer);
    r.stream?.getTracks().forEach((t) => t.stop());
    r.ctx?.close().catch(() => {});
    Object.assign(r, { ctx: null, stream: null, an: null, hist: [], quiet: 0 });
    setOn(false);
    setReading(null);
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return err.current("This browser can't use the microphone");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 4096;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      const r = R.current;
      Object.assign(r, { ctx, stream, an, hist: [], quiet: 0 });
      r.timer = window.setInterval(() => {
        an.getFloatTimeDomainData(buf);
        const p = detectPitch(buf, ctx.sampleRate);
        if (!p || p.clarity < 0.8) {
          // Hold the last reading briefly so the display doesn't flicker between plucks.
          if (++r.quiet > 12) { r.hist = []; setReading(null); }
          return;
        }
        r.quiet = 0;
        const m = hzToMidi(p.hz);
        // Drop the history on a jump of more than a semitone (new string / note).
        if (r.hist.length && Math.abs(m - r.hist[r.hist.length - 1]) > 1) r.hist = [];
        r.hist.push(m);
        if (r.hist.length > 7) r.hist.shift();
        const med = [...r.hist].sort((a, b) => a - b)[r.hist.length >> 1];
        setReading({ midi: med, hz: 440 * Math.pow(2, (med - 69) / 12) });
      }, 50);
      setOn(true);
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      err.current(denied ? "Microphone access was blocked. Allow it in your browser's site settings." : "Couldn't start the microphone");
      stop();
    }
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { on, reading, start, stop, toggle: () => (on ? stop() : void start()) };
}
