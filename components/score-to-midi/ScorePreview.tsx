"use client";

import { useEffect, useRef, useState } from "react";

/** Renders MusicXML with OpenSheetMusicDisplay (loaded only on this page, in the browser). */
export function ScorePreview({ xml }: { xml: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    let osmd: { clear(): void } | null = null;
    (async () => {
      const el = host.current;
      if (!el) return;
      setErr("");
      try {
        const { OpenSheetMusicDisplay } = await import("opensheetmusicdisplay");
        if (cancelled) return;
        el.innerHTML = "";
        const o = new OpenSheetMusicDisplay(el, {
          autoResize: true,
          backend: "svg",
          drawTitle: true,
          drawingParameters: "compacttight",
        });
        osmd = o;
        await o.load(xml);
        if (!cancelled) o.render();
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Couldn't draw this score");
      }
    })();
    return () => {
      cancelled = true;
      try { osmd?.clear(); } catch { /* already gone */ }
    };
  }, [xml]);

  return (
    <div className="stm-preview">
      {err ? <p className="stm-error">Preview failed: {err}. The downloads may still open in MuseScore.</p> : null}
      <div ref={host} />
    </div>
  );
}
