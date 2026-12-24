import * as Tone from "tone";

export type Wave = "sine" | "triangle" | "square" | "sawtooth";

export interface SynthParams {
  wave: Wave;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  cutoff: number;
  resonance: number;
  delayMix: number;
  reverbMix: number;
  volume: number; // dB
}

/** Where a note came from, so one source releasing a note doesn't cut off another holding it. */
export type Source = "keys" | "pointer" | "midi";

let contextReady = false;

/**
 * Signal chain: PolySynth -> Filter -> Delay -> Reverb -> Limiter -> Output.
 * Created after a user gesture, because browsers only allow audio after one.
 */
export class SynthEngine {
  private synth: Tone.PolySynth<Tone.Synth>;
  private filter: Tone.Filter;
  private delay: Tone.FeedbackDelay;
  private reverb: Tone.Reverb;
  private limiter: Tone.Limiter;
  /** midi -> set of sources currently holding it */
  private held = new Map<number, Set<Source>>();
  private listeners = new Set<(held: ReadonlySet<number>) => void>();

  static async create(p: SynthParams) {
    if (!contextReady) {
      // Low-latency context: no scheduling lookahead, smallest output buffer the browser allows.
      Tone.setContext(new Tone.Context({ latencyHint: "interactive", lookAhead: 0 }));
      contextReady = true;
    }
    await Tone.start();
    return new SynthEngine(p);
  }

  private constructor(p: SynthParams) {
    this.limiter = new Tone.Limiter(-1).toDestination();
    this.reverb = new Tone.Reverb({ decay: 3, wet: p.reverbMix }).connect(this.limiter);
    this.delay = new Tone.FeedbackDelay({ delayTime: "8n", feedback: 0.35, wet: p.delayMix }).connect(this.reverb);
    this.filter = new Tone.Filter({ type: "lowpass", frequency: p.cutoff, Q: p.resonance }).connect(this.delay);
    this.synth = new Tone.PolySynth(Tone.Synth).connect(this.filter);
    this.synth.maxPolyphony = 16;
    this.apply(p);
  }

  apply(p: SynthParams) {
    this.synth.set({
      oscillator: { type: p.wave },
      envelope: { attack: p.attack, decay: p.decay, sustain: p.sustain, release: p.release },
    });
    this.synth.volume.rampTo(p.volume, 0.05);
    this.filter.frequency.rampTo(p.cutoff, 0.05);
    this.filter.Q.rampTo(p.resonance, 0.05);
    this.delay.wet.rampTo(p.delayMix, 0.05);
    this.reverb.wet.rampTo(p.reverbMix, 0.05);
  }

  noteOn(midi: number, source: Source, velocity = 0.8) {
    const s = this.held.get(midi) ?? new Set<Source>();
    if (s.has(source)) return;
    // Retrigger only when nobody else is holding it, so the voice isn't doubled.
    if (s.size === 0) this.synth.triggerAttack(toNote(midi), Tone.immediate(), velocity);
    s.add(source);
    this.held.set(midi, s);
    this.emit();
  }

  noteOff(midi: number, source: Source) {
    const s = this.held.get(midi);
    if (!s?.delete(source)) return;
    if (s.size === 0) {
      this.held.delete(midi);
      this.synth.triggerRelease(toNote(midi), Tone.immediate());
    }
    this.emit();
  }

  /** Release everything one source is holding (e.g. the window lost focus). */
  releaseSource(source: Source) {
    for (const [midi, s] of [...this.held]) if (s.has(source)) this.noteOff(midi, source);
  }

  panic() {
    this.held.clear();
    this.synth.releaseAll();
    this.emit();
  }

  /** Subscribe to the set of sounding notes (for lighting up keys). */
  subscribe(fn: (held: ReadonlySet<number>) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private emit() {
    const notes = new Set(this.held.keys());
    this.listeners.forEach((fn) => fn(notes));
  }

  dispose() {
    this.listeners.clear();
    this.held.clear();
    [this.synth, this.filter, this.delay, this.reverb, this.limiter].forEach((n) => n.dispose());
  }
}

const toNote = (midi: number) => Tone.Frequency(midi, "midi").toNote();
