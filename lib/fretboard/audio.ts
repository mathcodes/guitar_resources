"use client";

// Audio engine for the Fretboard Visualizer, ported from the original index.html.
// voices → body EQ (per instrument) → overdrive → chorus → delay → reverb → master → limiter → out

// ═════════════════════════ Sound settings ═════════════════════════
export type InstrumentId = "guitar" | "ukulele" | "piano" | "bass";
export type FxId = "drive" | "chorus" | "delay" | "reverb";
export interface FxState { on: boolean; a: number; b: number }
export interface SoundState { inst: InstrumentId; fx: Record<FxId, FxState> }

export const INSTRUMENTS: Record<InstrumentId, { name: string; ico: string; desc: string; color: string }> = {
  guitar:  { name: "Guitar",  ico: "Gt", desc: "Steel-string acoustic pluck", color: "#f59e0b" },
  ukulele: { name: "Ukulele", ico: "Uk", desc: "Nylon strings, bright & short", color: "#22c55e" },
  piano:   { name: "Piano",   ico: "Pn", desc: "Hammered strings, rich decay", color: "#8b5cf6" },
  bass:    { name: "Bass",    ico: "Bs", desc: "Deep, round electric bass", color: "#3b82f6" },
};

export const FX_DEF: { id: FxId; name: string; desc: string; p: { k: "a" | "b"; label: string; fmt: (v: number) => string }[] }[] = [
  { id: "drive", name: "Overdrive", desc: "Warm tube-style saturation", p: [
    { k: "a", label: "Drive", fmt: (v) => Math.round(v * 100) + "%" },
    { k: "b", label: "Tone",  fmt: (v) => (1.2 + v * 7).toFixed(1) + " kHz" }] },
  { id: "chorus", name: "Chorus", desc: "Stereo shimmer and width", p: [
    { k: "a", label: "Rate",  fmt: (v) => (0.15 + v * 3.5).toFixed(2) + " Hz" },
    { k: "b", label: "Depth", fmt: (v) => (0.5 + v * 6).toFixed(1) + " ms" }] },
  { id: "delay", name: "Delay", desc: "Echo repeats", p: [
    { k: "a", label: "Time",     fmt: (v) => Math.round(60 + v * 840) + " ms" },
    { k: "b", label: "Feedback", fmt: (v) => Math.round((0.1 + v * 0.75) * 100) + "%" }] },
  { id: "reverb", name: "Reverb", desc: "Room to hall ambience", p: [
    { k: "a", label: "Size", fmt: (v) => (0.6 + v * 3.4).toFixed(1) + " s" },
    { k: "b", label: "Mix",  fmt: (v) => Math.round(v * 100) + "%" }] },
];

export const FX_DEFAULTS: Record<FxId, FxState> = {
  drive: { on: false, a: 0.45, b: 0.55 }, chorus: { on: false, a: 0.3, b: 0.45 },
  delay: { on: false, a: 0.35, b: 0.35 }, reverb: { on: false, a: 0.4, b: 0.35 },
};

/** Which voice each tuning family uses by default. */
export const TUNING_SOUND: Record<string, InstrumentId> = { Guitar: "guitar", "7-string guitar": "guitar", Bass: "bass", Ukulele: "ukulele" };

const SOUND_KEY = "fsv-sound"; // same localStorage key as the static site
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const DEFAULT_SOUND: SoundState = { inst: "guitar", fx: clone(FX_DEFAULTS) };

let SOUND: SoundState | null = null;
const soundListeners = new Set<() => void>();

function loadSound(): SoundState {
  const d: SoundState = { inst: "guitar", fx: clone(FX_DEFAULTS) };
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_KEY) || "null");
    if (saved && saved.inst in INSTRUMENTS) d.inst = saved.inst;
    if (saved && saved.fx) for (const k of Object.keys(d.fx) as FxId[]) if (saved.fx[k]) Object.assign(d.fx[k], saved.fx[k]);
  } catch {}
  return d;
}

export function getSound(): SoundState {
  if (!SOUND) SOUND = typeof window === "undefined" ? DEFAULT_SOUND : loadSound();
  return SOUND;
}
export const getServerSound = () => DEFAULT_SOUND;
export function subscribeSound(fn: () => void) {
  soundListeners.add(fn);
  return () => void soundListeners.delete(fn);
}
function commitSound(next: SoundState) {
  SOUND = next;
  try { localStorage.setItem(SOUND_KEY, JSON.stringify(next)); } catch {}
  soundListeners.forEach((l) => l());
}

export function setInstrument(id: InstrumentId) {
  const S = getSound();
  if (!(id in INSTRUMENTS) || id === S.inst) return false;
  commitSound({ ...S, inst: id });
  if (actx) setBody(id);
  return true;
}
export function setFx(id: FxId, patch: Partial<FxState>) {
  const S = getSound();
  commitSound({ ...S, fx: { ...S.fx, [id]: { ...S.fx[id], ...patch } } });
  if (patch.on !== undefined) audio();
  applyFX();
}
export function resetFx() {
  commitSound({ ...getSound(), fx: clone(FX_DEFAULTS) });
  applyFX();
}

// ═════════════════════════ Engine ═════════════════════════
let actx: AudioContext | null = null;
let master: GainNode | null = null;
let bus: ReturnType<typeof buildBody> | null = null;
let FX: ReturnType<typeof buildFX> | null = null;
const bufCache = new Map<string, AudioBuffer>();

export function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!actx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = 0.55;
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 6;
    master.connect(comp);
    comp.connect(actx.destination);
    bus = buildBody(actx);
    FX = buildFX(actx);
    bus.out.connect(FX.input);
    FX.output.connect(master);
    setBody(getSound().inst);
    applyFX();
  }
  if (actx.state === "suspended") void actx.resume();
  return actx;
}
export const ctx = () => actx;

// Body resonance / tone shaping per instrument.
const BODY: Record<InstrumentId, { gain: number; p1: [number, number, number]; p2: [number, number, number]; shelf: [number, number] }> = {
  guitar:  { gain: 1.0,  p1: [105, 3, 1.1],  p2: [2400, 2.5, 0.9], shelf: [7000, -1] },
  ukulele: { gain: 1.05, p1: [420, 4, 1.0],  p2: [3200, 2, 1.0],   shelf: [6000, -4] },
  piano:   { gain: 0.9,  p1: [220, 1.5, 0.8], p2: [2800, 1, 0.8],  shelf: [9000, 1] },
  bass:    { gain: 1.15, p1: [75, 4, 0.9],   p2: [800, 2, 1.2],    shelf: [2800, -9] },
};
function buildBody(c: AudioContext) {
  const input = c.createGain(), p1 = c.createBiquadFilter(), p2 = c.createBiquadFilter(), sh = c.createBiquadFilter();
  p1.type = p2.type = "peaking";
  sh.type = "highshelf";
  input.connect(p1); p1.connect(p2); p2.connect(sh);
  return { input, p1, p2, sh, out: sh };
}
function setBody(inst: InstrumentId) {
  if (!bus || !actx) return;
  const b = BODY[inst], t = actx.currentTime;
  bus.input.gain.setTargetAtTime(b.gain, t, 0.02);
  ([[bus.p1, b.p1], [bus.p2, b.p2]] as const).forEach(([f, [fr, g, q]]) => {
    f.frequency.setTargetAtTime(fr, t, 0.02);
    f.gain.setTargetAtTime(g, t, 0.02);
    f.Q.value = q;
  });
  bus.sh.frequency.setTargetAtTime(b.shelf[0], t, 0.02);
  bus.sh.gain.setTargetAtTime(b.shelf[1], t, 0.02);
}

// ── Effects: every unit is input → dry/wet → out so toggling never clicks ──
function buildFX(c: AudioContext) {
  const unit = () => {
    const input = c.createGain(), out = c.createGain(), dry = c.createGain(), wet = c.createGain();
    input.connect(dry); dry.connect(out); wet.connect(out);
    wet.gain.value = 0;
    return { input, out, dry, wet };
  };
  const d = unit();
  const drive = { ...d, pre: c.createGain(), shaper: c.createWaveShaper(), tone: c.createBiquadFilter(), post: c.createGain() };
  drive.shaper.oversample = "4x";
  drive.tone.type = "lowpass";
  drive.input.connect(drive.pre); drive.pre.connect(drive.shaper); drive.shaper.connect(drive.tone); drive.tone.connect(drive.post); drive.post.connect(drive.wet);

  const ch = unit();
  const chorus = { ...ch, lfo: c.createOscillator(), dL: c.createDelay(0.06), dR: c.createDelay(0.06), mL: c.createGain(), mR: c.createGain(), pL: c.createStereoPanner(), pR: c.createStereoPanner() };
  chorus.lfo.type = "sine";
  chorus.dL.delayTime.value = 0.018; chorus.dR.delayTime.value = 0.022;
  chorus.pL.pan.value = -0.75; chorus.pR.pan.value = 0.75;
  chorus.lfo.connect(chorus.mL); chorus.lfo.connect(chorus.mR);
  chorus.mL.connect(chorus.dL.delayTime); chorus.mR.connect(chorus.dR.delayTime);
  chorus.input.connect(chorus.dL); chorus.input.connect(chorus.dR);
  chorus.dL.connect(chorus.pL); chorus.dR.connect(chorus.pR); chorus.pL.connect(chorus.wet); chorus.pR.connect(chorus.wet);
  chorus.lfo.start();

  const dl = unit();
  const delay = { ...dl, d: c.createDelay(2), fb: c.createGain(), lp: c.createBiquadFilter() };
  delay.lp.type = "lowpass";
  delay.lp.frequency.value = 3600;
  delay.input.connect(delay.d); delay.d.connect(delay.lp); delay.lp.connect(delay.fb); delay.fb.connect(delay.d); delay.lp.connect(delay.wet);

  const rv = unit();
  const reverb = { ...rv, conv: c.createConvolver() };
  reverb.input.connect(reverb.conv); reverb.conv.connect(reverb.wet);

  drive.out.connect(chorus.input); chorus.out.connect(delay.input); delay.out.connect(reverb.input);
  return { input: drive.input, output: reverb.out, drive, chorus, delay, reverb, irSize: -1 };
}
function driveCurve(amount: number) {
  const k = 1 + amount * 60, n = 2048, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  // gentle asymmetry for even harmonics, like a tube stage
  for (let i = 0; i < n; i++) curve[i] = curve[i] * 0.92 + 0.08 * curve[i] * Math.abs(curve[i]);
  return curve;
}
function impulse(sec: number) {
  const ac = actx!;
  const sr = ac.sampleRate, len = Math.floor(sr * sec), pre = Math.floor(sr * 0.012);
  const ir = ac.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / (len - pre);
      const damp = 0.65 - 0.5 * t; // highs fade faster than lows
      lp += damp * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.pow(1 - t, 2.2) * (i < pre + sr * 0.004 ? 0.5 : 1);
    }
  }
  return ir;
}
let irTimer: number | undefined;
function applyFX() {
  if (!FX || !actx) return;
  const t = actx.currentTime, set = (param: AudioParam, v: number) => param.setTargetAtTime(v, t, 0.03);
  const { drive, chorus, delay, reverb } = FX, F = getSound().fx;

  drive.shaper.curve = driveCurve(F.drive.a);
  set(drive.pre.gain, 1 + F.drive.a * 3);
  set(drive.tone.frequency, 1200 + F.drive.b * 7000);
  set(drive.post.gain, 0.55 - F.drive.a * 0.2);
  set(drive.dry.gain, F.drive.on ? 0 : 1);
  set(drive.wet.gain, F.drive.on ? 1 : 0);

  set(chorus.lfo.frequency, 0.15 + F.chorus.a * 3.5);
  const depth = (0.5 + F.chorus.b * 6) / 2000;
  set(chorus.mL.gain, depth); set(chorus.mR.gain, -depth);
  set(chorus.dry.gain, 1); set(chorus.wet.gain, F.chorus.on ? 0.75 : 0);

  set(delay.d.delayTime, 0.06 + F.delay.a * 0.84);
  set(delay.fb.gain, F.delay.on ? 0.1 + F.delay.b * 0.75 : 0);
  set(delay.dry.gain, 1); set(delay.wet.gain, F.delay.on ? 0.42 : 0);

  const size = +(0.6 + F.reverb.a * 3.4).toFixed(2);
  if (size !== FX.irSize) { // regenerate the room (debounced)
    clearTimeout(irTimer);
    const fx = FX;
    const build = () => { fx.reverb.conv.buffer = impulse(size); fx.irSize = size; };
    if (fx.irSize < 0) build(); else irTimer = window.setTimeout(build, 120);
  }
  set(reverb.dry.gain, F.reverb.on ? 1 - F.reverb.b * 0.45 : 1);
  set(reverb.wet.gain, F.reverb.on ? F.reverb.b * 1.6 : 0);
}

// ── Plucked strings: Karplus–Strong with fractional delay, pick-position comb and per-instrument decay ──
const PLUCK: Record<"guitar" | "ukulele" | "bass", { t60: (m: number) => number; cap: number; smooth: number; pick: number; lp: number; lpMax: number }> = {
  guitar:  { t60: (m) => 4.8 * Math.pow(2, -(m - 40) / 22), cap: 3.0, smooth: 1, pick: 0.12, lp: 14, lpMax: 9500 },
  ukulele: { t60: (m) => 1.7 * Math.pow(2, -(m - 60) / 26), cap: 1.8, smooth: 3, pick: 0.2,  lp: 9,  lpMax: 7000 },
  bass:    { t60: (m) => 7.5 * Math.pow(2, -(m - 28) / 28), cap: 3.6, smooth: 4, pick: 0.25, lp: 6,  lpMax: 2600 },
};
function pluckBuf(inst: keyof typeof PLUCK, midi: number) {
  const ac = actx!;
  const P = PLUCK[inst], sr = ac.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12);
  const T60 = Math.max(0.35, P.t60(midi));
  const len = Math.floor(sr * Math.min(P.cap, Math.max(1, T60 * 0.9)));
  const buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const D = sr / f - 0.5, Di = Math.floor(D), fr = D - Di, L = Di + 2;
  // excitation: noise, softened (finger/pick hardness), with a pluck-position comb
  const ex = new Float32Array(L);
  for (let i = 0; i < L; i++) ex[i] = Math.random() * 2 - 1;
  for (let pass = 0; pass < P.smooth; pass++) for (let i = 1; i < L; i++) ex[i] = 0.5 * ex[i] + 0.5 * ex[i - 1];
  const pp = Math.max(1, Math.round(P.pick * L));
  for (let i = 0; i < L; i++) d[i] = ex[i] - ex[(i - pp + L) % L];
  const rho = Math.pow(0.001, 1 / (T60 * f)); // per-period loss for the target T60
  for (let i = L; i < len; i++) {
    const a = (1 - fr) * d[i - Di] + fr * d[i - Di - 1];
    const b = (1 - fr) * d[i - Di - 1] + fr * d[i - Di - 2];
    d[i] = rho * 0.5 * (a + b);
  }
  finish(d, sr);
  return buf;
}

// ── Piano: additive partials with string inharmonicity, double-decay, detuned unison and hammer thump ──
function pianoBuf(midi: number) {
  const ac = actx!;
  const sr = ac.sampleRate, f0 = 440 * Math.pow(2, (midi - 69) / 12);
  const tau = Math.max(0.4, Math.min(4.5, 3.4 * Math.pow(2, -(midi - 40) / 17)));
  const len = Math.floor(sr * Math.min(3.6, Math.max(1.2, tau * 2.4)));
  const buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const B = 0.00011 * Math.pow(2, (midi - 48) / 16); // inharmonicity grows up the keyboard
  const unison = midi >= 45 ? [-0.00055, 0.00055] : [0]; // ±1 cent unison detune → natural beating
  const maxN = midi < 48 ? 26 : midi < 72 ? 18 : 10;
  for (const dt of unison) {
    for (let n = 1; n <= maxN; n++) {
      const fn = n * f0 * Math.sqrt(1 + B * n * n) * (1 + dt);
      if (fn > sr * 0.45) break;
      let amp = (0.12 + Math.abs(Math.sin((Math.PI * n) / 7.6))) / Math.pow(n, 1.1); // hammer struck ~1/7.6 along
      if (midi > 72) amp *= Math.pow(0.75, n - 1);
      amp /= unison.length;
      const tn = tau / (1 + 0.28 * (n - 1));
      const k1 = Math.exp(-1 / (sr * tn * 0.16)), k2 = Math.exp(-1 / (sr * tn));
      let e1 = 0.6 * amp, e2 = 0.4 * amp;
      const w = (2 * Math.PI * fn) / sr, c = Math.cos(w), sn = Math.sin(w);
      let re = 1, im = 0;
      for (let i = 0; i < len; i++) {
        const nr = re * c - im * sn;
        im = re * sn + im * c;
        re = nr;
        d[i] += im * (e1 + e2);
        e1 *= k1; e2 *= k2;
        if (e2 < 1e-6 * amp && i > 4000) break;
      }
    }
  }
  const hl = Math.floor(sr * 0.014);
  let lp = 0;
  for (let i = 0; i < hl; i++) { lp += 0.3 * (Math.random() * 2 - 1 - lp); d[i] += lp * 0.25 * (1 - i / hl); }
  const atk = Math.floor(sr * 0.0015);
  for (let i = 0; i < atk; i++) d[i] *= i / atk;
  finish(d, sr);
  return buf;
}
function finish(d: Float32Array, sr: number) {
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const fade = Math.floor(sr * 0.15), len = d.length;
  for (let i = 0; i < len; i++) d[i] = (d[i] / (peak || 1)) * (i > len - fade ? (len - i) / fade : 1);
}
export function getBuf(midi: number, inst: InstrumentId = getSound().inst) {
  const key = inst + ":" + midi;
  const hit = bufCache.get(key);
  if (hit) return hit;
  const buf = inst === "piano" ? pianoBuf(midi) : pluckBuf(inst, midi);
  bufCache.set(key, buf);
  return buf;
}

// Generate buffers for upcoming notes during idle time (piano voices are the expensive ones).
const warmQ: [InstrumentId, number][] = [];
type IdleDeadlineLike = { timeRemaining: () => number };
export function prewarm(midis: number[]) {
  if (!actx) return;
  const inst = getSound().inst;
  for (const m of new Set(midis)) if (!bufCache.has(inst + ":" + m)) warmQ.push([inst, m]);
  const idle: (f: (d: IdleDeadlineLike) => void) => void =
    "requestIdleCallback" in window ? (f) => window.requestIdleCallback(f) : (f) => setTimeout(() => f({ timeRemaining: () => 8 }), 30);
  const work = (dl: IdleDeadlineLike) => {
    while (warmQ.length && dl.timeRemaining() > 4) {
      const [i, m] = warmQ.shift()!;
      getBuf(m, i);
    }
    if (warmQ.length) idle(work);
  };
  idle(work);
}

/** One voice. `dur` (seconds) adds a release so held notes end when the MIDI note does. */
export function voice(midi: number, at: number, dur: number | null, vel: number, bag: Set<AudioBufferSourceNode>) {
  const ac = actx!;
  const inst = getSound().inst;
  const src = ac.createBufferSource();
  src.buffer = getBuf(midi, inst);
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const P = inst === "piano" ? { lp: 30, lpMax: 12000 } : PLUCK[inst];
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = Math.min(P.lpMax, f * P.lp * (0.6 + 0.6 * vel)); // harder hits are brighter
  const g = ac.createGain();
  g.gain.setValueAtTime(vel * (midi < 40 ? 1.2 : 1), at);
  src.connect(lp); lp.connect(g); g.connect(bus!.input);
  src.start(at);
  if (dur != null) {
    const rel = inst === "piano" ? 0.12 : inst === "bass" ? 0.09 : 0.07; // damper / palm release
    g.gain.setTargetAtTime(0, at + Math.max(0.05, dur), rel);
    src.stop(at + Math.max(0.05, dur) + rel * 8);
  }
  bag.add(src);
  src.onended = () => bag.delete(src);
}

export function hush(bag: Set<AudioBufferSourceNode>) {
  if (!actx || !master) return;
  const now = actx.currentTime;
  bag.forEach((s) => { try { s.stop(now + 0.05); } catch {} });
  bag.clear();
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0, now + 0.04);
  master.gain.setValueAtTime(0.55, now + 0.07);
}

// ═════════════════════════ One-shot notes (frets, scale/chord playback) ═════════════════════════
type Listener = (midi: number) => void;
const sources = new Set<AudioBufferSourceNode>();
let timers: number[] = [];
const listeners = new Set<Listener>();

/** Subscribe to "note sounded" events (used to pulse dots on the neck). */
export function onNote(fn: Listener) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function schedule(fn: () => void, ms: number) {
  const t = window.setTimeout(() => {
    timers = timers.filter((x) => x !== t);
    fn();
  }, ms);
  timers.push(t);
  return t;
}

export function playNote(midi: number, when = 0, vel = 0.8) {
  const ac = audio();
  if (!ac) return;
  voice(midi, ac.currentTime + when, null, vel, sources);
  schedule(() => listeners.forEach((l) => l(midi)), when * 1000);
}

/** Stop scale/chord playback and anything scheduled. */
export function stopAll() {
  timers.forEach(clearTimeout);
  timers = [];
  hush(sources);
}
