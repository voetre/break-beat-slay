import type { BeatJudgment, ParentGenreId } from '../types/game';
import type { BeatClock } from './BeatClock';

/**
 * Procedural PS1-flavoured synthesizer.
 *
 * - 12 genre patterns (drums / bass / lead) scheduled on a 16th-note grid from the BeatClock.
 * - Retro SFX for game events.
 * - Lo-fi master chain: soft bit-crush waveshaper + short feedback delay "room".
 * - Every public method is a safe no-op when Web Audio is unavailable (Node / Vitest / SSR).
 */

type Wave = OscillatorType;
type Step = number | null;

interface GenrePattern {
  /** 16 chars: 'x' accent hit, 'o' soft hit, '.' rest. Hat also supports 'O' = open hat. */
  kick: string;
  snare: string;
  hat: string;
  /** 16 steps of semitone offsets from (root + chord) or null. */
  bass: Step[];
  /** 32 steps (2 bars) of scale degrees (index into scale) or null. */
  lead: Step[];
  bassWave: Wave;
  leadWave: Wave;
  /** MIDI root note for bass. */
  root: number;
  /** Semitone offsets for the 4-bar chord loop. */
  chords: [number, number, number, number];
  scale: number[];
  bassCutoff: number;
  leadCutoff: number;
  /** 0..0.5: delays odd 16ths by this fraction of a 16th. */
  swing: number;
  leadOctave: number;
  /** Lead gain multiplier. */
  leadLevel: number;
  /** Optional pad chord every bar. */
  pad: boolean;
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const PENT_MINOR = [0, 3, 5, 7, 10];
const PENT_MAJOR = [0, 2, 4, 7, 9];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];

const _ = null;

export const GENRE_PATTERNS: Record<ParentGenreId, GenrePattern> = {
  electronic: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    bass: [0, _, 0, 12, _, 0, _, 12, 0, _, 0, 12, _, 0, 7, 12],
    lead: [0, _, 2, _, 4, _, 2, _, 0, _, 4, _, 6, _, 4, _, 7, _, 6, _, 4, _, 2, _, 4, _, _, _, 2, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 36,
    chords: [0, 8, 3, 10],
    scale: MINOR,
    bassCutoff: 700,
    leadCutoff: 2600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.7,
    pad: true,
  },
  rock: {
    kick: 'x.....x.x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, 0],
    lead: [0, _, _, 2, 4, _, 4, _, 3, _, 2, _, 0, _, _, _, 4, _, _, 5, 6, _, 4, _, 3, _, 2, _, 0, _, _, _],
    bassWave: 'square',
    leadWave: 'sawtooth',
    root: 40,
    chords: [0, 5, 7, 5],
    scale: PENT_MINOR,
    bassCutoff: 900,
    leadCutoff: 1800,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.6,
    pad: false,
  },
  metal: {
    kick: 'xoxoxoxoxoxoxoxo',
    snare: '....x.......x...',
    hat: 'x...x...x...x...',
    bass: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 0, 0, 1, 0, 0],
    lead: [0, 1, 2, 1, 0, _, 4, 3, 2, 1, 0, _, 6, 5, 4, 3, 0, 1, 2, 1, 0, _, 4, 3, 5, _, 4, _, 3, _, 1, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 28,
    chords: [0, 0, 1, 3],
    scale: PHRYGIAN,
    bassCutoff: 1200,
    leadCutoff: 2200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: false,
  },
  hiphop: {
    kick: 'x.....x...x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.xx',
    bass: [0, _, _, _, _, _, 0, _, _, _, 7, _, 5, _, _, _],
    lead: [4, _, _, _, 2, _, _, _, 0, _, _, _, _, _, _, _, 4, _, _, _, 5, _, 4, _, 2, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 33,
    chords: [0, 3, 8, 7],
    scale: MINOR,
    bassCutoff: 400,
    leadCutoff: 1500,
    swing: 0.28,
    leadOctave: 2,
    leadLevel: 0.7,
    pad: true,
  },
  pop: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    bass: [0, _, _, 0, _, _, 0, _, 0, _, _, 0, _, _, 7, _],
    lead: [4, _, 4, _, 5, _, 4, _, 2, _, 0, _, 2, _, _, _, 4, _, 4, _, 5, _, 7, _, 6, _, 4, _, 2, _, _, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 36,
    chords: [0, 7, 9, 5],
    scale: MAJOR,
    bassCutoff: 800,
    leadCutoff: 3000,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.65,
    pad: true,
  },
  jazz: {
    kick: 'x.........x.....',
    snare: '......o.......o.',
    hat: 'x..x..x.x..x..x.',
    bass: [0, _, _, _, 4, _, _, _, 7, _, _, _, 9, _, _, _],
    lead: [_, _, 4, 5, 6, _, 4, _, 2, _, _, 1, 0, _, _, _, _, _, 6, _, 5, 4, 2, _, 0, _, _, _, 4, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 36,
    chords: [2, 7, 0, 9],
    scale: DORIAN,
    bassCutoff: 600,
    leadCutoff: 2000,
    swing: 0.33,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
  },
  classical: {
    kick: 'x...............',
    snare: '................',
    hat: '........o.......',
    bass: [0, _, _, _, 7, _, _, _, 12, _, _, _, 7, _, _, _],
    lead: [0, 2, 4, 2, 0, 2, 4, 7, 6, 4, 2, 4, 0, _, _, _, 4, 6, 7, 6, 4, 2, 0, 2, 1, _, 0, _, -1, _, 0, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 36,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 900,
    leadCutoff: 3500,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.7,
    pad: true,
  },
  funk: {
    kick: 'x.....x..x..x...',
    snare: '....x..o....x..o',
    hat: 'xxxxxxxxxxxxxxxx',
    bass: [0, _, 12, 0, _, _, 10, _, 0, _, 7, 0, 12, _, 10, 7],
    lead: [_, _, 4, _, _, 4, _, 3, _, _, 2, _, 0, _, _, _, _, _, 4, _, _, 4, 5, 4, 2, _, 0, _, _, _, _, _],
    bassWave: 'square',
    leadWave: 'square',
    root: 36,
    chords: [0, 0, 5, 7],
    scale: MIXO,
    bassCutoff: 1100,
    leadCutoff: 2400,
    swing: 0.15,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
  },
  reggae: {
    kick: '........x.......',
    snare: '........x.......',
    hat: '..x...x...x...x.',
    bass: [0, _, _, 0, _, _, 7, _, _, _, 5, _, 3, _, 0, _],
    lead: [_, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 2, _, _, _, 2, _, _, _, 4, _, _, _, 2, _],
    bassWave: 'sine',
    leadWave: 'square',
    root: 33,
    chords: [0, 5, 0, 7],
    scale: MAJOR,
    bassCutoff: 350,
    leadCutoff: 1800,
    swing: 0.1,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
  },
  punk: {
    kick: 'x.x.x.x.x.x.x.x.',
    snare: '..x...x...x...x.',
    hat: 'xxxxxxxxxxxxxxxx',
    bass: [0, 0, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 7, 7, 7, 7],
    lead: [0, _, 0, _, 2, _, 4, _, 4, _, 2, _, 0, _, _, _, 4, _, 4, _, 3, _, 2, _, 0, _, 0, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 40,
    chords: [0, 5, 7, 5],
    scale: PENT_MAJOR,
    bassCutoff: 1300,
    leadCutoff: 2000,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.45,
    pad: false,
  },
  folk: {
    kick: 'x.......x.......',
    snare: '....o.......o...',
    hat: 'x.o.x.o.x.o.x.o.',
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, 4, _],
    lead: [0, 1, 2, _, 4, _, 2, 1, 0, _, 2, _, 1, _, _, _, 2, 3, 4, _, 3, _, 2, 1, 0, _, 1, _, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 38,
    chords: [0, 5, 7, 0],
    scale: MAJOR,
    bassCutoff: 700,
    leadCutoff: 2800,
    swing: 0.12,
    leadOctave: 2,
    leadLevel: 0.65,
    pad: false,
  },
  ambient: {
    kick: 'x...............',
    snare: '................',
    hat: '.......o.......o',
    bass: [0, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _],
    lead: [4, _, _, _, _, _, 2, _, _, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _, 1, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'sine',
    root: 36,
    chords: [0, 8, 5, 10],
    scale: MINOR,
    bassCutoff: 300,
    leadCutoff: 1600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.8,
    pad: true,
  },
};

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/** Look-ahead in seconds for scheduling notes. */
const LOOKAHEAD_SEC = 0.12;

export class SynthEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private genre: ParentGenreId = 'electronic';
  private musicEnabled = true;
  private lastScheduledStep = Number.NEGATIVE_INFINITY;
  private intensity = 1;

  private volumes = { master: 0.8, music: 0.7, sfx: 0.8 };

  /** True when Web Audio is available in this environment. */
  static isSupported(): boolean {
    return getAudioContextCtor() !== null;
  }

  /** Lazily create the AudioContext. Call from a user gesture in browsers. Returns success. */
  init(): boolean {
    if (this.ctx) return true;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return false;
    try {
      const ctx = new Ctor();
      this.ctx = ctx;
      this.buildGraph(ctx);
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  getContext(): AudioContext | null {
    return this.ctx;
  }

  async resume(): Promise<void> {
    if (!this.init() || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        /* ignore */
      }
    }
  }

  async suspend(): Promise<void> {
    if (this.ctx && this.ctx.state === 'running') {
      try {
        await this.ctx.suspend();
      } catch {
        /* ignore */
      }
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.volumes.master;

    // Lo-fi: gentle quantising waveshaper (PS1 SPU-ish grit).
    const crush = ctx.createWaveShaper();
    const steps = 64;
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.round(Math.tanh(x * 1.2) * steps) / steps;
    }
    crush.curve = curve;

    // Short feedback delay "room" for that console reverb vibe.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.09;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 9000; // PS1 SPU output was band-limited

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;

    master.connect(crush);
    crush.connect(lp);
    lp.connect(comp);
    lp.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(comp);
    comp.connect(ctx.destination);

    const musicBus = ctx.createGain();
    musicBus.gain.value = this.volumes.music;
    musicBus.connect(master);
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = this.volumes.sfx;
    sfxBus.connect(master);

    const len = Math.floor(ctx.sampleRate * 1);
    const noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let seed = 1337;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }

    this.master = master;
    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.noiseBuffer = noise;
  }

  // ---------------------------------------------------------------- settings

  setVolumes(master: number, music: number, sfx: number): void {
    const c = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
    this.volumes = { master: c(master), music: c(music), sfx: c(sfx) };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master?.gain.setTargetAtTime(this.volumes.master, t, 0.02);
    this.musicBus?.gain.setTargetAtTime(this.volumes.music, t, 0.02);
    this.sfxBus?.gain.setTargetAtTime(this.volumes.sfx, t, 0.02);
  }

  setGenre(genre: ParentGenreId): void {
    if (GENRE_PATTERNS[genre]) this.genre = genre;
  }

  getGenre(): ParentGenreId {
    return this.genre;
  }

  /** Enable/disable procedural music (disable while a YouTube/local track provides music). */
  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.lastScheduledStep = Number.NEGATIVE_INFINITY;
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  /** 0..2 — higher intensity adds hats/lead density (driven by song phase). */
  setIntensity(v: number): void {
    this.intensity = Math.max(0, Math.min(2, v));
  }

  // ---------------------------------------------------------------- music scheduling

  /**
   * Schedule upcoming 16th-note steps. Call every frame after `clock.update()`.
   */
  update(clock: BeatClock): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicEnabled || !clock.isRunning() || ctx.state !== 'running') return;

    const songNow = clock.getSongTime();
    const stepDur = clock.getBeatDurationSec() / 4;
    const posNow = clock.getBeatPosition(songNow) * 4;
    const lastStepToSchedule = Math.floor(posNow + LOOKAHEAD_SEC / stepDur);

    // Handle seeks / first run / big hitches: don't machine-gun missed steps.
    if (
      !Number.isFinite(this.lastScheduledStep) ||
      lastStepToSchedule - this.lastScheduledStep > 8 ||
      lastStepToSchedule < this.lastScheduledStep - 1
    ) {
      this.lastScheduledStep = Math.floor(posNow) - 1;
    }

    const pattern = GENRE_PATTERNS[this.genre];
    for (let step = this.lastScheduledStep + 1; step <= lastStepToSchedule; step++) {
      if (step < 0) continue;
      const swingDelay = step % 2 === 1 ? pattern.swing * stepDur : 0;
      const stepSongTime = clock.getTimeOfBeat(step / 4) + swingDelay;
      const when = ctx.currentTime + Math.max(0, stepSongTime - songNow);
      this.playStep(pattern, step, when, stepDur);
    }
    this.lastScheduledStep = Math.max(this.lastScheduledStep, lastStepToSchedule);
  }

  private playStep(p: GenrePattern, step: number, when: number, stepDur: number): void {
    const s16 = step % 16;
    const bar = Math.floor(step / 16);
    const chord = p.chords[bar % 4];
    const bus = this.musicBus;
    if (!bus) return;

    const k = p.kick[s16];
    if (k === 'x' || k === 'o') this.kick(when, k === 'x' ? 1 : 0.6, bus);
    const sn = p.snare[s16];
    if (sn === 'x' || sn === 'o') this.snare(when, sn === 'x' ? 0.8 : 0.4, bus);
    const h = p.hat[s16];
    if (h === 'x' || h === 'o' || h === 'O') {
      this.hat(when, h === 'O' ? 0.22 : 0.04, h === 'o' ? 0.12 : 0.2, bus);
    } else if (this.intensity > 1.3 && s16 % 2 === 1) {
      this.hat(when, 0.03, 0.08, bus);
    }

    const b = p.bass[s16];
    if (b !== null && b !== undefined) {
      this.tone(midiToFreq(p.root + chord + b), when, stepDur * 0.9, p.bassWave, 0.32, p.bassCutoff, bus);
    }

    if (this.intensity >= 0.5) {
      const l = p.lead[step % 32];
      if (l !== null && l !== undefined) {
        const midi = p.root + 12 * p.leadOctave + chord + this.degree(p.scale, l);
        this.tone(midiToFreq(midi), when, stepDur * 1.6, p.leadWave, 0.12 * p.leadLevel, p.leadCutoff, bus, 6);
      }
    }

    if (p.pad && s16 === 0) {
      const base = p.root + 12 + chord;
      for (const iv of [0, 3 + (p.scale === MAJOR || p.scale === MIXO || p.scale === PENT_MAJOR ? 1 : 0), 7]) {
        this.tone(midiToFreq(base + iv), when, stepDur * 15, 'triangle', 0.035, 1200, bus, 0, 0.3);
      }
    }
  }

  private degree(scale: number[], d: number): number {
    const n = scale.length;
    const oct = Math.floor(d / n);
    const idx = ((d % n) + n) % n;
    return scale[idx] + oct * 12;
  }

  // ---------------------------------------------------------------- voices

  private env(g: GainNode, when: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
  }

  private kick(when: number, vel: number, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, when);
    o.frequency.exponentialRampToValueAtTime(42, when + 0.12);
    this.env(g, when, 0.9 * vel, 0.002, 0.28);
    o.connect(g).connect(out);
    o.start(when);
    o.stop(when + 0.32);
  }

  private noise(
    when: number,
    dur: number,
    peak: number,
    filterType: BiquadFilterType,
    freq: number,
    out: AudioNode,
    freqEnd?: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, when);
    if (freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), when + dur);
    f.Q.value = filterType === 'bandpass' ? 2 : 0.7;
    const g = ctx.createGain();
    this.env(g, when, peak, 0.002, dur);
    src.connect(f).connect(g).connect(out);
    src.start(when, Math.random() * 0.5);
    src.stop(when + dur + 0.05);
  }

  private snare(when: number, vel: number, out: AudioNode): void {
    this.noise(when, 0.16, 0.45 * vel, 'highpass', 1200, out);
    this.tone(190, when, 0.08, 'triangle', 0.25 * vel, 3000, out);
  }

  private hat(when: number, dur: number, vel: number, out: AudioNode): void {
    this.noise(when, dur, vel, 'highpass', 7000, out);
  }

  private tone(
    freq: number,
    when: number,
    dur: number,
    wave: Wave,
    peak: number,
    cutoff: number,
    out: AudioNode,
    detuneCents = 0,
    attack = 0.005,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, when);
    f.Q.value = 3;
    this.env(g, when, peak, attack, Math.max(0.03, dur));
    f.connect(g).connect(out);
    const voices = detuneCents ? [-detuneCents, detuneCents] : [0];
    for (const dt of voices) {
      const o = ctx.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(freq, when);
      o.detune.value = dt;
      o.connect(f);
      o.start(when);
      o.stop(when + attack + dur + 0.05);
    }
  }

  private sweep(
    wave: Wave,
    from: number,
    to: number,
    dur: number,
    peak: number,
    when?: number,
    out?: AudioNode | null,
  ): void {
    const ctx = this.ctx;
    const dest = out ?? this.sfxBus;
    if (!ctx || !dest) return;
    const t = when ?? ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(Math.max(1, from), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    this.env(g, t, peak, 0.003, dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private get canPlaySfx(): boolean {
    return !!this.ctx && !!this.sfxBus && this.ctx.state !== 'closed';
  }

  // ---------------------------------------------------------------- SFX

  playSlash(judgment: BeatJudgment): void {
    if (!this.canPlaySfx || !this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    const bus = this.sfxBus;
    if (judgment === 'PERFECT') {
      this.noise(t, 0.12, 0.4, 'bandpass', 5000, bus, 900);
      this.sweep('square', 880, 1760, 0.08, 0.12, t);
      this.sweep('square', 1320, 2640, 0.1, 0.08, t + 0.04);
    } else if (judgment === 'GOOD') {
      this.noise(t, 0.1, 0.32, 'bandpass', 3500, bus, 800);
      this.sweep('square', 660, 990, 0.07, 0.09, t);
    } else {
      this.noise(t, 0.09, 0.22, 'bandpass', 1500, bus, 500);
      this.sweep('sawtooth', 220, 140, 0.1, 0.07, t);
    }
  }

  playHit(): void {
    if (!this.canPlaySfx || !this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.noise(t, 0.06, 0.35, 'lowpass', 2500, this.sfxBus);
    this.sweep('square', 320, 90, 0.07, 0.18, t);
  }

  playPlayerHurt(): void {
    if (!this.canPlaySfx || !this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.sweep('sawtooth', 440, 70, 0.3, 0.25, t);
    this.sweep('square', 300, 60, 0.25, 0.12, t + 0.02);
    this.noise(t, 0.2, 0.25, 'lowpass', 1200, this.sfxBus);
  }

  playDash(): void {
    if (!this.canPlaySfx || !this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.noise(t, 0.18, 0.3, 'bandpass', 600, this.sfxBus, 4000);
    this.sweep('triangle', 200, 600, 0.12, 0.1, t);
  }

  playBreakBurst(): void {
    if (!this.canPlaySfx || !this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.sweep('sine', 120, 30, 0.8, 0.6, t);
    this.sweep('sawtooth', 60, 1200, 0.35, 0.18, t);
    this.noise(t, 0.9, 0.45, 'lowpass', 6000, this.sfxBus, 200);
    [0, 4, 7, 12].forEach((iv, i) => {
      this.sweep('square', midiToFreq(72 + iv), midiToFreq(72 + iv), 0.12, 0.08, t + 0.05 * i);
    });
  }

  playLevelUp(): void {
    if (!this.canPlaySfx || !this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    const notes = [72, 76, 79, 84, 88];
    notes.forEach((n, i) => {
      const f = midiToFreq(n);
      this.sweep('square', f, f, 0.14, 0.12, t + i * 0.07);
      this.sweep('triangle', f * 2, f * 2, 0.14, 0.06, t + i * 0.07);
    });
  }

  playBossSpawn(): void {
    if (!this.canPlaySfx || !this.ctx || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    this.sweep('sawtooth', 55, 40, 1.6, 0.35, t);
    this.sweep('sawtooth', 58, 41, 1.6, 0.25, t);
    this.sweep('square', 110, 55, 1.2, 0.12, t + 0.1);
    this.noise(t, 1.4, 0.3, 'lowpass', 400, this.sfxBus, 80);
    // Ominous gong partials.
    [1, 2.76, 5.4].forEach((m, i) => {
      this.sweep('sine', 98 * m, 96 * m, 2 - i * 0.4, 0.15 / (i + 1), t + 0.4);
    });
  }

  /** Short UI blip (menus). */
  playBlip(high = false): void {
    if (!this.canPlaySfx || !this.ctx) return;
    const f = high ? 1320 : 880;
    this.sweep('square', f, f, 0.05, 0.08);
  }
}
