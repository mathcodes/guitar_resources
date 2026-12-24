"use client";

import { useEffect, useState } from "react";
import type { SynthEngine } from "@/lib/synth/engine";

/** Web MIDI input (Chrome, Edge, Firefox). Velocity-sensitive; listens to every connected input. */
export function useMidiInput(engine: SynthEngine | null) {
  const [status, setStatus] = useState("MIDI: start audio to connect");

  useEffect(() => {
    if (!engine) return;
    if (!navigator.requestMIDIAccess) {
      setStatus("MIDI: not supported in this browser");
      return;
    }
    let access: MIDIAccess | null = null;
    let cancelled = false;

    const handle = (msg: MIDIMessageEvent) => {
      if (!msg.data || msg.data.length < 3) return;
      const [status, note, vel] = msg.data;
      const cmd = status & 0xf0;
      if (cmd === 0x90 && vel > 0) engine.noteOn(note, "midi", vel / 127);
      else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) engine.noteOff(note, "midi");
    };
    const bind = () => {
      if (!access || cancelled) return;
      const inputs = [...access.inputs.values()];
      inputs.forEach((i) => (i.onmidimessage = handle));
      setStatus(inputs.length ? `MIDI: ${inputs.map((i) => i.name).join(", ")}` : "MIDI: no devices found");
    };

    setStatus("MIDI: connecting…");
    navigator.requestMIDIAccess()
      .then((a) => {
        if (cancelled) return;
        access = a;
        a.onstatechange = bind;
        bind();
      })
      .catch(() => !cancelled && setStatus("MIDI: permission denied"));

    return () => {
      cancelled = true;
      if (access) {
        access.onstatechange = null;
        access.inputs.forEach((i) => (i.onmidimessage = null));
      }
      engine.releaseSource("midi");
    };
  }, [engine]);

  return status;
}
