"use client";

import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Keyboard, keyboardSize } from "@/components/fretboard/Keyboard";
import { Neck, PAL, neckSize } from "@/components/fretboard/Neck";
import type { FretState, Model } from "./theory";

const ascii = (s: string) => s.replace(/♯/g, "#").replace(/♭/g, "b");

/** Render a light-theme copy of the neck off-screen and rasterise it at 3×. */
function neckImage(M: Model, state: FretState): Promise<{ canvas: HTMLCanvasElement; W: number; H: number }> {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() =>
    root.render(M.isPiano
      ? <Keyboard M={M} P={PAL.light} labels={state.labels} exportMode />
      : <Neck M={M} P={PAL.light} labels={state.labels} caged={state.caged} spelling={state.spell} lefty={state.lefty} exportMode />),
  );
  const svg = host.querySelector("svg")!;
  const markup = new XMLSerializer().serializeToString(svg);
  root.unmount();
  const { W, H } = M.isPiano ? keyboardSize(M) : neckSize(M);

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml;charset=utf-8" }));
    const img = new Image();
    img.onload = () => {
      const k = 3, c = document.createElement("canvas");
      c.width = W * k;
      c.height = H * k;
      const g = c.getContext("2d")!;
      g.scale(k, k);
      g.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      resolve({ canvas: c, W, H });
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

export function fileBase(M: Model, state: FretState) {
  return `${M.rootName.replace("#", "sharp").replace(/b$/, "flat")}_${state.scale}_${state.tuning}${M.chord ? "_" + M.chord.name.replace(/[^\w]/g, "") : ""}`;
}

export async function exportPNG(M: Model, state: FretState, title: string, sub: string) {
  const { canvas, W, H } = await neckImage(M, state);
  const k = 3, head = 64;
  const out = document.createElement("canvas");
  out.width = W * k;
  out.height = (H + head) * k;
  const g = out.getContext("2d")!;
  g.scale(k, k);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H + head);
  g.fillStyle = "#11131a";
  g.font = "700 24px Inter, Helvetica, Arial, sans-serif";
  g.fillText(title, 28, 36);
  g.fillStyle = "#5d6474";
  g.font = "400 13px Inter, Helvetica, Arial, sans-serif";
  g.fillText(sub, 28, 56);
  g.drawImage(canvas, 0, head, W, H);
  await new Promise<void>((done) =>
    out.toBlob((b) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b!);
      a.download = fileBase(M, state) + ".png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      done();
    }),
  );
}

export async function exportPDF(M: Model, state: FretState, title: string, sub: string) {
  const [{ jsPDF }, { canvas, W, H }] = await Promise.all([import("jspdf"), neckImage(M, state)]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter" });
  const PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(17, 19, 26);
  doc.text(ascii(title), 36, 52);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(93, 100, 116);
  doc.text(ascii(sub), 36, 70, { maxWidth: PW - 72 });
  const iw = PW - 72, ih = iw * (H / W);
  doc.addImage(canvas.toDataURL("image/png"), "PNG", 36, 92, iw, ih);
  const notes = M.notes.map((n) => `${n.name}(${n.deg})`).join("   ");
  doc.setFontSize(10);
  doc.setTextColor(93, 100, 116);
  doc.text("Notes: " + notes, 36, Math.min(PH - 48, 92 + ih + 28), { maxWidth: PW - 72 });
  doc.setFontSize(8);
  doc.setTextColor(140, 147, 163);
  doc.text("Fretboard Scale Visualizer", 36, PH - 24);
  doc.save(fileBase(M, state) + ".pdf");
}
