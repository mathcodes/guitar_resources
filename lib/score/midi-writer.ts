// Score → Standard MIDI File (format 1). One track per part, plus a tempo/meter track.
import { octaveShift } from "./musicxml";
import { type Part, type Score, parsePitch, quarters } from "./schema";

const PPQ = 480;

/** General MIDI program (0-based) from a free-text instrument name. */
function program(p: Part): number {
  const s = `${p.instrument} ${p.name}`.toLowerCase();
  if (/bass/.test(s)) return 33; // electric bass (finger)
  if (/electric guitar|e\.? ?gtr/.test(s)) return 27; // electric guitar (clean)
  if (/nylon|classical/.test(s)) return 24;
  if (/guitar|gtr/.test(s)) return 25; // acoustic guitar (steel)
  if (/uke|ukulele/.test(s)) return 24;
  if (/organ/.test(s)) return 19;
  if (/violin/.test(s)) return 40;
  if (/cello/.test(s)) return 42;
  if (/flute/.test(s)) return 73;
  if (/clarinet/.test(s)) return 71;
  if (/sax/.test(s)) return 65;
  if (/trumpet/.test(s)) return 56;
  if (/voice|vocal|soprano|alto|tenor|melody/.test(s)) return 52; // choir aahs
  return 0; // piano
}

const vlq = (n: number) => {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0) & 0x7f);

interface Ev { tick: number; order: number; bytes: number[] }

function chunk(events: Ev[]): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const body: number[] = [];
  let last = 0;
  for (const e of events) {
    body.push(...vlq(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  body.push(0, 0xff, 0x2f, 0); // end of track
  return [...ascii("MTrk"), ...u32(body.length), ...body];
}

function metaText(type: number, text: string) {
  const b = ascii(text).slice(0, 120);
  return [0xff, type, ...vlq(b.length), ...b];
}

export function toMidi(score: Score): Uint8Array<ArrayBuffer> {
  // Conductor track: tempo + time signature changes (taken from the first part's measure layout).
  const cond: Ev[] = [{ tick: 0, order: 0, bytes: metaText(0x03, score.title || "Score") }];
  const tempoEv = (tick: number, bpm: number) => {
    const mpq = Math.round(60_000_000 / Math.max(20, Math.min(400, bpm)));
    cond.push({ tick, order: 1, bytes: [0xff, 0x51, 3, (mpq >> 16) & 255, (mpq >> 8) & 255, mpq & 255] });
  };
  const tsEv = (tick: number, beats: number, beatType: number) =>
    cond.push({ tick, order: 1, bytes: [0xff, 0x58, 4, beats, Math.round(Math.log2(beatType)), 24, 8] });

  tempoEv(0, score.tempo);
  tsEv(0, score.timeSig.beats, score.timeSig.beatType);

  const tracks = score.parts.map((p, pi) => {
    const ch = pi >= 9 ? pi + 1 : pi; // skip drum channel 10
    const evs: Ev[] = [
      { tick: 0, order: 0, bytes: metaText(0x03, p.name) },
      { tick: 0, order: 0, bytes: [0xc0 | (ch & 15), program(p)] },
    ];
    const shift = octaveShift(p) * 12;
    let tick = 0;
    // A tied note keeps sounding: track when each held pitch started.
    let held = new Map<number, number>();
    for (const m of p.measures) {
      if (pi === 0) {
        if (m.tempo && tick > 0) tempoEv(tick, m.tempo);
        if (m.timeSig && tick > 0) tsEv(tick, m.timeSig.beats, m.timeSig.beatType);
      }
      for (const n of m.notes) {
        const len = Math.round(quarters(n) * PPQ);
        const end = tick + len;
        const next = new Map<number, number>();
        const midis = n.pitches.map(parsePitch).filter((x): x is NonNullable<typeof x> => !!x).map((x) => x.midi + shift);
        // Close held notes that this note doesn't continue.
        for (const [k, start] of held) if (!midis.includes(k)) evs.push(...noteEvents(ch, k, start, tick));
        for (const k of midis) {
          if (k < 0 || k > 127) continue;
          const start = held.get(k) ?? tick;
          if (n.tie) next.set(k, start);
          else evs.push(...noteEvents(ch, k, start, end));
        }
        held = next;
        tick = end;
      }
    }
    for (const [k, start] of held) evs.push(...noteEvents(ch, k, start, tick));
    return chunk(evs);
  });

  const header = [...ascii("MThd"), ...u32(6), 0, 1, 0, tracks.length + 1, (PPQ >> 8) & 255, PPQ & 255];
  return new Uint8Array([...header, ...chunk(cond), ...tracks.flat()]);
}

function noteEvents(ch: number, key: number, start: number, end: number): Ev[] {
  return [
    { tick: start, order: 3, bytes: [0x90 | (ch & 15), key, 84] },
    { tick: Math.max(start + 1, end), order: 2, bytes: [0x80 | (ch & 15), key, 0] },
  ];
}
