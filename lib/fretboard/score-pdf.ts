// Score (MusicXML) → multi-page Letter PDF. OSMD lays the music out in print pages and each page's SVG is
// written into the PDF as vector graphics (small file, sharp at any zoom or print size).

export async function exportScorePdf(xml: string, fileBase: string): Promise<number> {
  const [{ OpenSheetMusicDisplay }, { jsPDF }, { svg2pdf }] = await Promise.all([import("opensheetmusicdisplay"), import("jspdf"), import("svg2pdf.js")]);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-20000px;top:0;width:900px;background:#fff";
  document.body.appendChild(host);
  try {
    const osmd = new OpenSheetMusicDisplay(host, {
      autoResize: false, backend: "svg", autoBeam: true, drawTitle: true, drawPartNames: false, pageFormat: "Letter_P", pageBackgroundColor: "#FFFFFF",
    });
    await osmd.load(xml);
    osmd.render();
    const pages = [...host.querySelectorAll("svg")] as SVGSVGElement[];
    if (!pages.length) throw new Error("Nothing was rendered");
    const doc = new jsPDF({ unit: "pt", format: "letter", compress: true });
    const PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight();
    for (let i = 0; i < pages.length; i++) {
      const svg = pages[i];
      const vb = svg.viewBox?.baseVal;
      const w = parseFloat(svg.getAttribute("width") || "") || (vb && vb.width) || svg.clientWidth || 816;
      const h = parseFloat(svg.getAttribute("height") || "") || (vb && vb.height) || svg.clientHeight || 1056;
      if (!svg.getAttribute("viewBox")) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      // svg2pdf drops text it can't resolve: give every label a plain px size, an explicit fill and a built-in PDF font.
      svg.querySelectorAll("text").forEach((t) => {
        const pt = /^([\d.]+)pt$/.exec(t.getAttribute("font-size") || "");
        if (pt) t.setAttribute("font-size", String((parseFloat(pt[1]) * 4) / 3));
        if (!t.getAttribute("fill")) t.setAttribute("fill", "#000");
        const fam = (t.getAttribute("font-family") || "").toLowerCase();
        t.setAttribute("font-family", /times|serif/.test(fam) && !/sans/.test(fam) ? "times" : "helvetica");
        t.removeAttribute("stroke-width");
      });
      if (i) doc.addPage();
      await svg2pdf(svg, doc, { x: 0, y: 0, width: PW, height: Math.min(PH, PW * (h / w)) });
    }
    doc.save(fileBase + ".pdf");
    return pages.length;
  } finally {
    host.remove();
  }
}

export function downloadText(name: string, text: string, mime: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
