// Score → MusicXML 4.0 (partwise). Opens in MuseScore, Guitar Pro, Finale, Sibelius, Dorico.
import { type Note, type Part, type Score, parsePitch, quarters } from "./schema";

const DIV = 96; // divisions per quarter: fits dotted and triplet 32nds
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Written → sounding octave shift for a part (guitar notation sounds an octave lower). */
export const octaveShift = (p: Part) => (p.clef === "treble8" ? -1 : 0);

function clefXml(p: Part) {
  if (p.clef === "bass") return "<clef><sign>F</sign><line>4</line></clef>";
  if (p.clef === "treble8") return "<clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>";
  return "<clef><sign>G</sign><line>2</line></clef>";
}

function noteXml(n: Note, tieStop: Set<string>, shift: number): { xml: string; ties: Set<string> } {
  const dur = Math.round(quarters(n) * DIV);
  const type = n.dur;
  const dots = "<dot/>".repeat(n.dots);
  const tm = n.triplet ? "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>" : "";
  const pitches = n.pitches.map(parsePitch).filter((p): p is NonNullable<typeof p> => !!p);
  const nextTies = new Set<string>();

  if (!pitches.length) {
    return { xml: `<note><rest/><duration>${dur}</duration><voice>1</voice><type>${type}</type>${dots}${tm}</note>`, ties: nextTies };
  }
  const xml = pitches
    .map((p, i) => {
      // MusicXML pitch is the sounding pitch; an octave clef only changes how it's drawn.
      const oct = p.octave + shift;
      const key = `${p.step}${p.alter}${oct}`;
      const stop = tieStop.has(key);
      const start = n.tie;
      if (start) nextTies.add(key);
      const tieEl = (stop ? '<tie type="stop"/>' : "") + (start ? '<tie type="start"/>' : "");
      const tied = (stop ? '<tied type="stop"/>' : "") + (start ? '<tied type="start"/>' : "");
      return (
        "<note>" +
        (i > 0 ? "<chord/>" : "") +
        `<pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ""}<octave>${oct}</octave></pitch>` +
        `<duration>${dur}</duration>${tieEl}<voice>1</voice><type>${type}</type>${dots}${tm}` +
        (tied ? `<notations>${tied}</notations>` : "") +
        "</note>"
      );
    })
    .join("");
  return { xml, ties: nextTies };
}

export function toMusicXml(score: Score): string {
  const partList = score.parts
    .map((p, i) => `<score-part id="P${i + 1}"><part-name>${esc(p.name)}</part-name></score-part>`)
    .join("");

  const parts = score.parts
    .map((p, pi) => {
      const shift = octaveShift(p);
      let ties = new Set<string>();
      const measures = p.measures
        .map((m, mi) => {
          let attrs = "";
          if (mi === 0) {
            const ts = m.timeSig ?? score.timeSig;
            attrs =
              `<attributes><divisions>${DIV}</divisions>` +
              `<key><fifths>${m.keyFifths ?? score.keyFifths}</fifths><mode>${score.mode}</mode></key>` +
              `<time><beats>${ts.beats}</beats><beat-type>${ts.beatType}</beat-type></time>${clefXml(p)}</attributes>`;
          } else if (m.timeSig || m.keyFifths != null) {
            attrs =
              "<attributes>" +
              (m.keyFifths != null ? `<key><fifths>${m.keyFifths}</fifths></key>` : "") +
              (m.timeSig ? `<time><beats>${m.timeSig.beats}</beats><beat-type>${m.timeSig.beatType}</beat-type></time>` : "") +
              "</attributes>";
          }
          const bpm = mi === 0 && pi === 0 ? (m.tempo ?? score.tempo) : pi === 0 ? m.tempo : null;
          const tempo = bpm
            ? `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(bpm)}</per-minute></metronome></direction-type><sound tempo="${Math.round(bpm)}"/></direction>`
            : "";
          const notes = m.notes
            .map((n) => {
              const r = noteXml(n, ties, shift);
              ties = r.ties;
              return r.xml;
            })
            .join("");
          const implicit = mi === 0 && m.number === 0 ? ' implicit="yes"' : "";
          return `<measure number="${mi + 1}"${implicit}>${attrs}${tempo}${notes}</measure>`;
        })
        .join("\n");
      return `<part id="P${pi + 1}">\n${measures}\n</part>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>${esc(score.title || "Untitled")}</work-title></work>
<identification>${score.composer ? `<creator type="composer">${esc(score.composer)}</creator>` : ""}<encoding><software>Guitar Resources · Score to MIDI</software></encoding></identification>
<part-list>${partList}</part-list>
${parts}
</score-partwise>
`;
}
