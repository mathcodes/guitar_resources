"use client";

import { useCallback, useRef, useState } from "react";

/** Tiny toast: `const [toastEl, toast] = useToast(); toast("Saved")`. */
export function useToast() {
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  const t = useRef<number | undefined>(undefined);

  const toast = useCallback((m: string) => {
    setMsg(m);
    setShow(true);
    clearTimeout(t.current);
    t.current = window.setTimeout(() => setShow(false), 2000);
  }, []);

  const el = (
    <div className={`toast ${show ? "show" : ""}`} role="status" aria-live="polite">
      {msg}
    </div>
  );
  return [el, toast] as const;
}
