"use client";

import { useEffect } from "react";

/** The old static site lived at "/" and kept its settings in the hash (e.g. /#k=7&s=minor).
 *  Forward those share links to the fretboard page so they keep working. */
export function LegacyHashRedirect() {
  useEffect(() => {
    const h = location.hash.slice(1);
    if (h && /(^|&)(t|k|s|f|l|sp|cg|c|7|lh)=/.test(h)) location.replace(`/fretboard#${h}`);
  }, []);
  return null;
}
