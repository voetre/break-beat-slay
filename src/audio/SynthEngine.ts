import type { BeatJudgment, ParentGenreId, SongPhase } from '../types/game';
import type { BeatClock } from './BeatClock';

/**
 * Procedural PS1-flavoured synthesizer.
 *
 * - 84 genre patterns (drums / perc / bass / lead / chord stabs / pads) scheduled on a 16th-note
 *   grid from the BeatClock. Bars may be 16 steps (4/4), 12 (6/8 jig) or 14 (7/8 prog).
 * - Dynamic phase layering (`setIntensity(phase, fever)`): intro → verse → chorus → boss → fever sparkle.
 * - Retro SFX for game events.
 * - Lo-fi master chain: soft bit-crush waveshaper + short feedback delay "room".
 * - Every public method is a safe no-op when Web Audio is unavailable (Node / Vitest / SSR).
 */

type Wave = OscillatorType;
type Step = number | null;

export type KickVoice = 'sine' | '909' | '808' | 'gabber' | 'taiko' | 'chip';
export type SnareVoice = 'snare' | 'clap' | 'rim' | 'clank' | 'brush' | 'chip' | 'gated';
export type PercVoice =
  | 'clave'
  | 'cowbell'
  | 'shaker'
  | 'conga'
  | 'tom'
  | 'wood'
  | 'clank'
  | 'crackle'
  | 'rim'
  | 'taiko';

export interface GenrePattern {
  /**
   * One bar of hits (length = barSteps): 'x' accent, 'o' soft, '.' rest.
   * Hat also supports 'O' = open hat. Empty string = lane unused.
   */
  kick: string;
  snare: string;
  hat: string;
  /** One bar of semitone offsets from (root + chord), or null. */
  bass: Step[];
  /** Usually 2 bars of scale degrees (index into scale), or null. Loops on its own length. */
  lead: Step[];
  bassWave: Wave;
  leadWave: Wave;
  /** MIDI root note for bass. */
  root: number;
  /** Semitone offsets per bar for the chord loop (any length: 4-bar loops, 12-bar blues…). */
  chords: number[];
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

  // ---- Optional extensions (defaults keep the original 12 patterns sounding the same) ----
  /** 16ths per bar. 16 = 4/4, 12 = 6/8, 14 = 7/8. */
  barSteps?: number;
  /** 0..0.5: 8th-note shuffle — delays the off-beat 8th by this fraction of an 8th. */
  swing8?: number;
  kickVoice?: KickVoice;
  snareVoice?: SnareVoice;
  /** Extra percussion lane (same syntax as kick). */
  perc?: string;
  percVoice?: PercVoice;
  /** Chord stab rhythm (ska upstrokes, house piano, country "chick", power chords…). */
  stab?: string;
  stabWave?: Wave;
  stabCutoff?: number;
  stabLevel?: number;
  /** Stab length in 16th steps. */
  stabDur?: number;
  /** Bass note length in 16th steps (default 0.9). */
  bassDur?: number;
  /** Bass detune in cents (reese bass). */
  bassDetune?: number;
  /** Bass filter wobble rate in cycles per beat (dubstep). */
  wobble?: number;
  /** Lead note length in 16th steps (default 1.6). */
  leadDur?: number;
  /** Lead detune in cents (default 6). */
  leadDetune?: number;
  padWave?: Wave;
  padLevel?: number;
  padAttack?: number;
  padCutoff?: number;
  /** Notes per diatonic chord for pads/stabs (3 = triads, 4 = 7ths). */
  chordSize?: number;
  /** Fixed chord voicing (semitones above chord root) overriding diatonic stacking. */
  voicing?: number[];
  /** Amplitude tremolo on lead / stabs / pads, in cycles per beat (surf spring amp, Rhodes). */
  tremolo?: number;
  /** Tremolo depth 0..1 (default 0.6). */
  tremoloDepth?: number;
  /** Double the lead an octave up (emo octave lead, choir). */
  leadOctaveDouble?: boolean;
  /** Lead pitch scoop: each note starts this many semitones off and glides in (hyperpop glitch, shamisen suri). */
  leadBend?: number;
  /** Pad oscillator detune in cents (shoegaze wash). */
  padDetune?: number;
}


const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const PENT_MINOR = [0, 3, 5, 7, 10];
const PENT_MAJOR = [0, 2, 4, 7, 9];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const BLUES = [0, 3, 5, 6, 7, 10];
/** Japanese "in" (miyako-bushi) pentatonic. */
const IN_SCALE = [0, 1, 5, 7, 8];
/** Phrygian dominant (Misirlou / flamenco "E major-Phrygian"). */
const PHRYGIAN_DOM = [0, 1, 4, 5, 7, 8, 10];
/** Yonanuki minor pentatonic (enka). */
const YONANUKI_MINOR = [0, 2, 3, 7, 8];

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

  // ------------------------------------------------------------------ extended genres

  /** Neo-soul R&B: laid-back 808, clap backbeat, swung hats, Rhodes-ish 7th chords. */
  rnb: {
    kick: 'x......x..x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.xxx.x.x.xx',
    bass: [0, _, _, _, _, _, _, 0, _, _, 7, _, _, _, 5, _],
    lead: [4, _, _, 3, 2, _, _, _, 0, _, _, _, _, _, 2, _, 4, _, 5, _, 4, _, 2, _, 3, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'sine',
    root: 36,
    chords: [0, 5, 3, 10],
    scale: DORIAN,
    bassCutoff: 380,
    leadCutoff: 1800,
    swing: 0.22,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
    kickVoice: '808',
    snareVoice: 'clap',
    bassDur: 2.5,
    padWave: 'triangle',
    padLevel: 0.045,
    chordSize: 4,
  },
  /** 12-bar shuffle: boogie-woogie walking bass, dominant-7th comping, blues-scale licks. */
  blues: {
    kick: 'x.......x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, 4, _, 7, _, 9, _, 10, _, 9, _, 7, _, 4, _],
    lead: [_, _, 3, 4, 3, _, 1, _, 0, _, _, _, _, _, _, _, 5, _, 4, _, 3, _, 2, 1, 0, _, _, _, -2, _, 0, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 40,
    chords: [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7],
    scale: BLUES,
    bassCutoff: 800,
    leadCutoff: 1600,
    swing: 0,
    swing8: 0.33,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    snareVoice: 'brush',
    stab: '....x.......x...',
    stabWave: 'square',
    stabCutoff: 1400,
    stabLevel: 0.05,
    stabDur: 1.5,
    voicing: [0, 4, 7, 10],
  },
  /** Country train beat: brushed 16ths w/ 2&4 accents, boom-chick root/fifth bass, twang lead. */
  country: {
    kick: 'x.......x.......',
    snare: 'ooooxoooooooxooo',
    hat: '',
    bass: [0, _, _, _, _, _, _, _, -5, _, _, _, _, _, _, _],
    lead: [4, _, 4, 5, 4, _, 2, _, 0, _, 2, _, 4, _, _, _, 7, _, 7, _, 6, _, 4, _, 5, _, 4, _, 2, _, _, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 43,
    chords: [0, 0, 5, 7],
    scale: MAJOR,
    bassCutoff: 700,
    leadCutoff: 1800,
    swing: 0,
    swing8: 0.15,
    leadOctave: 1,
    leadLevel: 0.5,
    pad: false,
    snareVoice: 'brush',
    stab: '....x.......x...',
    stabWave: 'square',
    stabCutoff: 2000,
    stabLevel: 0.055,
    stabDur: 0.7,
    bassDur: 2,
  },
  /** Latin: dembow kick/snare, son clave 3-2, anticipated tumbao bass, piano montuno. */
  latin: {
    kick: 'x...x...x...x...',
    snare: '...x..x....x..x.',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: 'x..x..x...x.x...',
    percVoice: 'clave',
    bass: [_, _, _, _, _, _, 0, _, _, _, _, _, 7, _, _, _],
    lead: [0, _, 4, 2, _, 4, _, 2, 0, _, 4, 2, _, 4, _, 7, 0, _, 4, 2, _, 4, _, 2, 1, _, 4, 2, _, 4, _, 6],
    bassWave: 'sine',
    leadWave: 'square',
    root: 33,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 450,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: false,
    snareVoice: 'rim',
    bassDur: 4,
    leadDur: 0.8,
    leadDetune: 0,
  },
  /** Afrobeat: Tony-Allen-style syncopated kit, bell pattern, scratchy guitar, horn riff vamp. */
  afrobeat: {
    kick: 'x..x....x.x.....',
    snare: '....x..o....x.o.',
    hat: 'x.xxx.xxx.xxx.xx',
    perc: 'x.x..x.x..x.x.x.',
    percVoice: 'cowbell',
    bass: [0, _, _, 0, _, _, 10, _, 0, _, 7, _, _, 10, _, _],
    lead: [0, _, _, 2, _, _, 4, _, 3, _, 2, _, 0, _, _, _, 0, _, _, 2, _, _, 4, _, 6, _, 5, _, 4, _, 2, _],
    bassWave: 'square',
    leadWave: 'square',
    root: 38,
    chords: [0, 0, 0, 5],
    scale: DORIAN,
    bassCutoff: 900,
    leadCutoff: 2200,
    swing: 0.12,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: false,
    stab: '.x.x.x.x.x.x.x.x',
    stabWave: 'square',
    stabCutoff: 3000,
    stabLevel: 0.03,
    stabDur: 0.3,
  },
  /** J-pop: bright four-on-the-floor, octave bass, royal-road IV-V-iii-vi, sparkly square lead. */
  jpop: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.xO',
    bass: [0, _, 12, _, 0, _, 12, _, 0, _, 12, _, 0, _, 12, _],
    lead: [4, _, 5, _, 6, _, 7, _, 6, _, 4, _, 2, _, 4, _, 5, _, 4, _, 2, _, 4, _, 1, _, _, 2, _, _, 0, _],
    bassWave: 'square',
    leadWave: 'square',
    root: 41,
    chords: [5, 7, 4, 9],
    scale: MAJOR,
    bassCutoff: 900,
    leadCutoff: 3800,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.6,
    pad: true,
    stab: '..x...x...x...x.',
    stabWave: 'sawtooth',
    stabCutoff: 3000,
    stabLevel: 0.035,
    stabDur: 0.8,
  },
  /** K-pop: punchy 808 + clap, trap-ish hats, minor i-VI-III-VII, saw stabs and hook. */
  kpop: {
    kick: 'x...x...x..xx...',
    snare: '....x.......x...',
    hat: 'x.xxx.xxx.xxx.xx',
    bass: [0, _, _, _, _, _, _, 0, _, _, 0, _, _, _, _, _],
    lead: [7, _, 6, _, 4, _, _, 4, 6, _, 4, _, 2, _, _, _, 4, _, 4, _, 6, _, 7, _, 9, _, 7, _, 6, _, 4, _],
    bassWave: 'sine',
    leadWave: 'sawtooth',
    root: 37,
    chords: [0, 8, 3, 10],
    scale: MINOR,
    bassCutoff: 300,
    leadCutoff: 3200,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.5,
    pad: false,
    kickVoice: '808',
    snareVoice: 'clap',
    stab: '..x..x....x..x..',
    stabWave: 'sawtooth',
    stabCutoff: 2600,
    stabLevel: 0.05,
    stabDur: 0.7,
    bassDur: 3,
  },
  /** Synthwave: pulsing 16th octave saw bass, gated snare, chord-tone arpeggios, saw pads. */
  synthwave: {
    kick: 'x.......x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0],
    lead: [0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 9, 7, 4, 2, 4, 7, 0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 11, 9, 7, 4, 2, 4],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 36,
    chords: [0, 8, 3, 10],
    scale: MINOR,
    bassCutoff: 650,
    leadCutoff: 2600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: true,
    snareVoice: 'gated',
    bassDur: 0.6,
    leadDur: 0.8,
    padWave: 'sawtooth',
    padLevel: 0.03,
    padAttack: 0.2,
    padCutoff: 1600,
  },
  /** Lo-fi: dusty swung kit, rim clicks, vinyl crackle, warm maj7/min7 chords, sleepy lead. */
  lofi: {
    kick: 'x......x..x.....',
    snare: '....x.......x...',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: '.x...x.x..x....x',
    percVoice: 'crackle',
    bass: [0, _, _, _, _, _, _, _, _, _, 7, _, _, _, _, _],
    lead: [4, _, _, _, _, _, 2, _, _, _, _, _, _, _, _, _, 6, _, _, 4, _, _, _, _, 2, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'sine',
    root: 36,
    chords: [5, 4, 2, 0],
    scale: MAJOR,
    bassCutoff: 320,
    leadCutoff: 1200,
    swing: 0.3,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
    snareVoice: 'rim',
    bassDur: 3,
    leadDur: 3,
    padWave: 'triangle',
    padLevel: 0.05,
    padCutoff: 900,
    chordSize: 4,
  },
  /** Industrial: pounding kick, metallic clank snare + scrap percussion, grinding phrygian saw. */
  industrial: {
    kick: 'x..x..x.x..x..x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    perc: '...x..x...x..x..',
    percVoice: 'clank',
    bass: [0, 0, _, 0, 1, _, 0, _, 0, 0, _, 0, 6, _, 0, _],
    lead: [0, _, _, _, 1, _, _, _, _, _, _, _, _, _, _, _, 4, _, _, _, 3, _, _, _, 1, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 28,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN,
    bassCutoff: 1000,
    leadCutoff: 1400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: false,
    kickVoice: 'gabber',
    snareVoice: 'clank',
  },
  /** Goth: post-punk floor toms, melodic chorus bass, minor organ pad, mournful lead. */
  goth: {
    kick: 'x.......x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    perc: '......x.......xx',
    percVoice: 'tom',
    bass: [0, _, 7, _, 12, _, 7, _, 3, _, 7, _, 10, _, 7, _],
    lead: [0, _, _, _, _, _, _, _, 2, _, _, _, 1, _, _, _, 0, _, _, _, _, _, _, _, -1, _, _, _, 0, _, _, _],
    bassWave: 'square',
    leadWave: 'triangle',
    root: 33,
    chords: [0, 8, 5, 7],
    scale: HARMONIC_MINOR,
    bassCutoff: 800,
    leadCutoff: 2000,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
    leadDur: 6,
    padWave: 'square',
    padLevel: 0.03,
    padAttack: 0.08,
    padCutoff: 1400,
  },
  /** Grunge: drop-D sludge — heavy sustained power-chord stabs, quiet/loud kit, root bass. */
  grunge: {
    kick: 'x.....x.x.x.....',
    snare: '....x.......x...',
    hat: 'O.x.x.x.O.x.x.x.',
    bass: [0, _, _, 0, _, _, 0, _, 0, _, _, 0, _, _, _, _],
    lead: [0, _, _, _, _, _, 1, _, 2, _, _, _, _, _, _, _, 3, _, _, 2, _, _, 1, _, 0, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 3, 5, 3],
    scale: PENT_MINOR,
    bassCutoff: 700,
    leadCutoff: 1500,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.4,
    pad: false,
    stab: 'x..x..x.x..x....',
    stabWave: 'sawtooth',
    stabCutoff: 1400,
    stabLevel: 0.11,
    stabDur: 2.5,
    voicing: [-12, -5, 0],
  },
  /** Prog: 7/8 (2+2+3) odd-meter groove, winding dorian lines, saw pad. */
  prog: {
    barSteps: 14,
    kick: 'x.......x.....',
    snare: '....x......x..',
    hat: 'x.x.x.x.x.x.x.',
    bass: [0, _, 0, _, 7, _, _, _, 10, _, 12, _, 10, _],
    lead: [0, 1, 2, _, 4, _, 2, _, 3, _, 4, 5, _, _, 6, _, 4, _, 7, _, 6, 5, 4, _, 2, _, 1, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 10, 5, 7],
    scale: DORIAN,
    bassCutoff: 900,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.025,
    padCutoff: 1500,
  },
  /** Ska: offbeat guitar upstrokes, walking bass, two-tone horn line. */
  ska: {
    kick: 'x.......x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, 4, _, 7, _, 9, _, 12, _, 9, _, 7, _, 4, _],
    lead: [4, _, 4, _, 4, _, 2, _, 4, _, _, 5, 4, _, _, _, 2, _, 2, _, 2, _, 0, _, 2, _, _, 4, 2, _, _, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 43,
    chords: [0, 5, 7, 5],
    scale: MAJOR,
    bassCutoff: 800,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.45,
    pad: false,
    stab: '..x...x...x...x.',
    stabWave: 'square',
    stabCutoff: 2600,
    stabLevel: 0.06,
    stabDur: 0.5,
  },
  /** Disco: four-on-the-floor, open offbeat hats, octave bass, lush string pads and swoops. */
  disco: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: 'x.O.x.O.x.O.x.O.',
    bass: [0, _, 12, _, 0, _, 12, _, 0, _, 12, _, 0, _, 12, _],
    lead: [0, _, 2, _, 4, _, 7, _, _, _, _, _, _, _, _, _, 7, 6, 4, 2, 0, _, _, _, _, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 5, 8, 7],
    scale: MINOR,
    bassCutoff: 1100,
    leadCutoff: 3000,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: true,
    leadDetune: 10,
    padWave: 'sawtooth',
    padLevel: 0.045,
    padAttack: 0.25,
    padCutoff: 2400,
  },
  /** House: 909 four-on-the-floor, clap, open offbeat hat, syncopated 7th piano stabs. */
  house: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    bass: [_, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 0, 12],
    lead: [4, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, 3, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    root: 36,
    chords: [0, 10, 7, 5],
    scale: DORIAN,
    bassCutoff: 500,
    leadCutoff: 2000,
    swing: 0.08,
    leadOctave: 2,
    leadLevel: 0.35,
    pad: false,
    kickVoice: '909',
    snareVoice: 'clap',
    stab: '..x..x....x..x..',
    stabWave: 'square',
    stabCutoff: 2200,
    stabLevel: 0.06,
    stabDur: 1,
    chordSize: 4,
  },
  /** Techno: relentless 909 thump, offbeat rumble bass, rim ticks, minimal phrygian stab. */
  techno: {
    kick: 'x...x...x...x...',
    snare: '....o.......o...',
    hat: 'xxOxxxOxxxOxxxOx',
    perc: '...x..x....x..x.',
    percVoice: 'rim',
    bass: [_, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 0, _],
    lead: [0, _, _, 0, _, _, 0, _, _, _, 3, _, _, 0, _, _, 0, _, _, 0, _, _, 1, _, _, _, 0, _, _, 4, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 33,
    chords: [0, 0, 0, 1],
    scale: PHRYGIAN,
    bassCutoff: 260,
    leadCutoff: 1100,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: false,
    kickVoice: '909',
    snareVoice: 'clap',
    leadDur: 0.7,
  },
  /** Drum & bass: chopped amen-style break, reese bass, airy pads. */
  dnb: {
    kick: 'x.x.......xx....',
    snare: '....x..x.x....x.',
    hat: 'x.xxx.xxx.xxx.xx',
    bass: [0, _, _, _, _, _, _, _, _, _, 3, _, _, _, _, _],
    lead: [7, _, _, _, _, _, _, _, 6, _, _, _, 4, _, _, _, 7, _, _, _, _, _, _, _, 9, _, _, _, 8, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    root: 33,
    chords: [0, 8, 3, 7],
    scale: MINOR,
    bassCutoff: 500,
    leadCutoff: 2200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: true,
    kickVoice: '909',
    bassDur: 6,
    bassDetune: 14,
    leadDur: 4,
    padWave: 'sine',
    padLevel: 0.04,
  },
  /** Dubstep: half-time kick/snare, LFO wobble bass, sparse menacing lead. */
  dubstep: {
    kick: 'x.........x.....',
    snare: '........x.......',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, _, _, 0, _, _, _, 0, _, _, 0, _, _, 12, _],
    lead: [0, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, 4, _, _, _, 3, _, _, _, 1, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 29,
    chords: [0, 0, 8, 7],
    scale: MINOR,
    bassCutoff: 400,
    leadCutoff: 1800,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.35,
    pad: false,
    kickVoice: '909',
    bassDur: 3.5,
    bassDetune: 8,
    wobble: 2,
  },
  /** Trance: driving 909, rolling offbeat bass, supersaw 16th arpeggio, swelling pads. */
  trance: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    bass: [_, 0, 0, _, _, 0, 0, _, _, 0, 0, _, _, 0, 0, _],
    lead: [0, 2, 4, 2, 7, 4, 2, 4, 0, 2, 4, 2, 7, 4, 9, 7, 0, 2, 4, 2, 7, 4, 2, 4, 0, 2, 4, 2, 9, 7, 4, 2],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 8, 3, 10],
    scale: MINOR,
    bassCutoff: 600,
    leadCutoff: 3400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: true,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDur: 0.7,
    leadDur: 0.9,
    leadDetune: 14,
    padWave: 'sawtooth',
    padLevel: 0.035,
    padAttack: 0.4,
    padCutoff: 2000,
  },
  /** Chiptune: square lead with NES arps, triangle bass, noise-channel drums. */
  chiptune: {
    kick: 'x.......x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, 12, _, 0, _, 12, _, 0, _, 12, _, 7, _, 12, _],
    lead: [0, _, 2, _, 4, _, 7, _, 6, _, 4, _, 2, _, 4, _, 0, 2, 4, 7, 9, 7, 4, 2, 0, _, _, _, 4, _, _, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 36,
    chords: [0, 9, 5, 7],
    scale: MAJOR,
    bassCutoff: 2000,
    leadCutoff: 6000,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.55,
    pad: false,
    kickVoice: 'chip',
    snareVoice: 'chip',
    bassDur: 1.6,
    leadDur: 0.8,
    leadDetune: 0,
  },
  /** Celtic: 6/8 jig — bodhrán triplet pulse, bagpipe drone, fiddle/whistle melody in 8ths. */
  celtic: {
    barSteps: 12,
    kick: 'x.....x.....',
    snare: '',
    hat: '',
    perc: 'x.o.o.x.o.o.',
    percVoice: 'tom',
    bass: [0, _, _, _, _, _, _, _, _, _, _, _],
    lead: [4, _, 2, _, 0, _, 2, _, 4, _, 7, _, 6, _, 4, _, 2, _, 1, _, 2, _, 0, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 38,
    chords: [0, 0, 10, 0],
    scale: MIXO,
    bassCutoff: 500,
    leadCutoff: 2200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    bassDur: 11.5,
    leadDur: 1.8,
    leadDetune: 4,
  },
  /** Bossa nova: surdo-style kick, bossa clave rim clicks, shaker, nylon comping, ii-V-I-vi 7ths. */
  bossa: {
    kick: 'o.....o.o.....o.',
    snare: 'o..o..o...o..o..',
    hat: '',
    perc: 'xoxoxoxoxoxoxoxo',
    percVoice: 'shaker',
    bass: [0, _, _, _, _, _, 7, _, 0, _, _, _, _, _, 7, _],
    lead: [4, _, _, 4, _, _, 3, _, 2, _, _, _, _, _, _, _, 1, _, _, 1, _, _, 2, _, 3, _, _, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 36,
    chords: [2, 7, 0, 9],
    scale: MAJOR,
    bassCutoff: 500,
    leadCutoff: 2200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.55,
    pad: false,
    snareVoice: 'rim',
    stab: 'x..x..x...x..x..',
    stabWave: 'triangle',
    stabCutoff: 1800,
    stabLevel: 0.06,
    stabDur: 1,
    bassDur: 3,
    chordSize: 4,
  },
  /** World: thundering taiko "don don doko", wood "ka" accents, drone, in-scale pentatonic flute. */
  world: {
    kick: 'x...x...x.x.x...',
    snare: '',
    hat: '',
    perc: '..x...x...x...xx',
    percVoice: 'wood',
    bass: [0, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _],
    lead: [4, _, _, _, 3, _, _, _, 2, _, _, _, _, _, _, _, 1, _, _, _, 2, _, 3, _, 0, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 38,
    chords: [0, 0, 5, 0],
    scale: IN_SCALE,
    bassCutoff: 300,
    leadCutoff: 1800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.65,
    pad: false,
    kickVoice: 'taiko',
    bassDur: 15,
    leadDur: 3,
    leadDetune: 0,
  },
  /** Soul / Motown: four-on-the-snare backbeat, tambourine 16ths, Jamerson-style melodic bass, piano stabs. */
  soul: {
    kick: 'x.....x.x.....x.',
    snare: 'x...x...x...x...',
    hat: '..x...x...x...x.',
    perc: 'xoxoxoxoxoxoxoxo',
    percVoice: 'shaker',
    bass: [0, _, _, 7, 12, _, 10, _, 0, _, 4, _, 7, _, 9, _],
    lead: [4, _, 4, _, 5, _, 4, _, 2, _, _, _, 0, _, 2, _, 4, _, _, _, 7, _, 6, _, 4, _, _, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 36,
    chords: [0, 9, 5, 7],
    scale: MAJOR,
    bassCutoff: 700,
    leadCutoff: 2000,
    swing: 0.08,
    leadOctave: 2,
    leadLevel: 0.55,
    pad: false,
    snareVoice: 'clap',
    stab: '....x.......x...',
    stabWave: 'triangle',
    stabCutoff: 2400,
    stabLevel: 0.07,
    stabDur: 1.5,
    bassDur: 1.4,
  },
  /** Gospel: shuffled clap backbeat, Hammond-style square organ pad, choir lead doubled in octaves. */
  gospel: {
    kick: 'x.......x.x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, _, _, _, _, 7, _, 0, _, _, _, 5, _, 7, _],
    lead: [2, _, _, _, 4, _, _, _, 5, _, 4, _, 2, _, _, _, 0, _, _, _, 2, _, _, _, 0, _, _, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 36,
    chords: [0, 5, 0, 7],
    scale: MAJOR,
    bassCutoff: 600,
    leadCutoff: 1800,
    swing: 0,
    swing8: 0.33,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
    padWave: 'square',
    padLevel: 0.03,
    padAttack: 0.05,
    padCutoff: 1600,
    chordSize: 4,
    snareVoice: 'clap',
    stab: '..x...x...x...x.',
    stabWave: 'square',
    stabCutoff: 1400,
    stabLevel: 0.04,
    stabDur: 1.5,
    bassDur: 1.8,
    leadDur: 3.5,
    leadDetune: 4,
    leadOctaveDouble: true,
    tremolo: 1.5,
    tremoloDepth: 0.3,
  },
  /** Opera: timpani rolls, tremolo-bowed string stabs, swelling saw strings, soaring soprano line. */
  opera: {
    kick: 'x...............',
    snare: '',
    hat: '',
    perc: 'x.......o.o.xooo',
    percVoice: 'tom',
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _],
    lead: [4, _, _, _, _, _, 5, _, 4, _, 3, _, 2, _, _, _, 6, _, _, _, _, _, 7, _, 4, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    root: 33,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 500,
    leadCutoff: 2600,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.7,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.045,
    padAttack: 0.6,
    padCutoff: 1800,
    stab: 'oooooooooooooooo',
    stabWave: 'sawtooth',
    stabCutoff: 1500,
    stabLevel: 0.025,
    stabDur: 0.7,
    bassDur: 7,
    leadDur: 5,
    leadDetune: 9,
  },
  /** Big Band swing: feathered kick, brushes on 2 & 4, "ding ding-a" ride, walking bass, horn-section shouts. */
  swing: {
    kick: 'o...o...o...o...',
    snare: '....o.......o...',
    snareVoice: 'brush',
    hat: 'x...x.x.x...x.x.',
    bass: [0, _, _, _, 3, _, _, _, 7, _, _, _, 6, _, _, _],
    lead: [4, _, _, 5, 6, _, 4, _, 2, _, _, _, _, _, 1, _, 2, _, 4, _, 6, _, 8, _, 7, _, _, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 36,
    chords: [2, 7, 0, 9],
    scale: MAJOR,
    bassCutoff: 600,
    leadCutoff: 1600,
    swing: 0,
    swing8: 0.33,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    chordSize: 4,
    stab: '......x.......x.',
    stabWave: 'sawtooth',
    stabCutoff: 1700,
    stabLevel: 0.05,
    stabDur: 1.2,
    bassDur: 3.5,
    leadDur: 1.8,
    leadDetune: 8,
  },
  /** Surf: driving 8ths, spring-reverb tremolo-picked Phrygian-dominant lead, reverb-drenched guitar chops. */
  surf: {
    kick: 'x..x..x.x..x..x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 1, _, 1, _],
    lead: [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 3, 3, 2, 2, 1, 1, 1, 1, 0, 0, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 40,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN_DOM,
    bassCutoff: 650,
    leadCutoff: 2800,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.45,
    pad: false,
    stab: 'x.....x.....x...',
    stabWave: 'square',
    stabCutoff: 2200,
    stabLevel: 0.04,
    stabDur: 1,
    bassDur: 1.2,
    leadDur: 0.85,
    leadDetune: 3,
    tremolo: 4,
    tremoloDepth: 0.7,
  },
  /** Emo: double-time punk drums, chunky power-chord stabs, twinkly lead doubled an octave up. */
  emo: {
    kick: 'x.x...x.x.x...x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _],
    lead: [0, 4, 7, 4, 9, 4, 7, 4, 0, 4, 7, 4, 8, 7, 4, 2, 0, 4, 7, 4, 9, 4, 7, 4, 6, 4, 2, 4, 1, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 38,
    chords: [0, 7, 9, 5],
    scale: MAJOR,
    bassCutoff: 800,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: false,
    stab: 'x.......x...x...',
    stabWave: 'sawtooth',
    stabCutoff: 1300,
    stabLevel: 0.05,
    stabDur: 3,
    voicing: [0, 7, 12],
    bassDur: 1.6,
    leadDur: 0.9,
    leadDetune: 5,
    leadOctaveDouble: true,
  },
  /** Shoegaze: crash-wash hats, detuned saw "wall of sound" pad, strummed 8th wash, buried dreamy lead. */
  shoegaze: {
    kick: 'x.......x.x.....',
    snare: '....x.......x...',
    hat: 'O.O.O.O.O.O.O.O.',
    bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _],
    lead: [4, _, _, _, _, _, _, _, 5, _, _, _, 4, _, _, _, 2, _, _, _, _, _, _, _, 1, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 5, 9, 7],
    scale: MAJOR,
    bassCutoff: 450,
    leadCutoff: 1400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.05,
    padAttack: 0.9,
    padCutoff: 1500,
    padDetune: 28,
    chordSize: 4,
    stab: 'o.o.o.o.o.o.o.o.',
    stabWave: 'sawtooth',
    stabCutoff: 1100,
    stabLevel: 0.02,
    stabDur: 2,
    bassDur: 7.5,
    leadDur: 6,
    leadDetune: 22,
  },
  /** Vaporwave: half-time slowed beat, warbly tremolo Rhodes maj7 pad, lazy detuned sine lead. */
  vaporwave: {
    kick: 'x.........x.....',
    snare: '........x.......',
    hat: '..o...o...o...o.',
    bass: [0, _, _, _, _, _, _, _, _, _, 7, _, _, _, _, _],
    lead: [4, _, _, _, _, _, 6, _, _, _, _, _, 7, _, _, _, _, _, _, _, 6, _, _, _, 4, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'sine',
    root: 34,
    chords: [5, 4, 2, 0],
    scale: MAJOR,
    bassCutoff: 400,
    leadCutoff: 1200,
    swing: 0.12,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.05,
    padAttack: 0.15,
    padCutoff: 1100,
    chordSize: 4,
    kickVoice: '808',
    bassDur: 6,
    leadDur: 4,
    leadDetune: 14,
    tremolo: 0.75,
    tremoloDepth: 0.5,
  },
  /** Hyperpop: blown-out 808s, stuttering hat rolls, chipmunk pitch-scooped glitch lead, supersaw chords. */
  hyperpop: {
    kick: 'x.....x...x..x..',
    snare: '....x.......x...',
    hat: 'xxx.xxxxx.xxxxxx',
    bass: [0, _, _, _, _, _, 0, _, _, _, 12, _, _, 7, _, _],
    lead: [7, 7, _, 9, 11, _, 9, 7, _, 4, _, 7, 14, _, 11, _, 9, _, 9, 11, _, 7, 4, _, 2, 4, _, 7, 0, _, _, _],
    bassWave: 'sine',
    leadWave: 'square',
    root: 36,
    chords: [0, 7, 9, 5],
    scale: MAJOR,
    bassCutoff: 900,
    leadCutoff: 4200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.03,
    padAttack: 0.02,
    padCutoff: 3000,
    padDetune: 18,
    kickVoice: '808',
    snareVoice: 'clap',
    bassDur: 3.5,
    leadDur: 0.8,
    leadDetune: 10,
    leadBend: 12,
    leadOctaveDouble: true,
  },
  /** Happy Hardcore / Gabber (~176 BPM feel): distorted 4/4 gabber kick, off-beat hats, rave piano stabs, hoover lead. */
  hardcore: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    kickVoice: 'gabber',
    snareVoice: 'clap',
    bass: [_, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 0, _],
    lead: [4, _, 4, _, 5, _, 7, _, 7, _, 5, 4, 2, _, 0, _, 2, _, 2, _, 4, _, 2, _, 0, _, _, _, 4, _, 7, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 41,
    chords: [0, 7, 9, 5],
    scale: MAJOR,
    bassCutoff: 1200,
    leadCutoff: 3600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: false,
    stab: 'x..x..x...x..x..',
    stabWave: 'square',
    stabCutoff: 3200,
    stabLevel: 0.06,
    stabDur: 1,
    bassDur: 1.6,
    leadDur: 1.4,
    leadDetune: 18,
  },
  /** Flamenco: 12-beat bulerías compás palmas, rasgueado strums, Phrygian-dominant falseta, Andalusian-style cadence. */
  flamenco: {
    barSteps: 12,
    kick: 'x.....x.....',
    snare: '..x..x.x.x.x',
    snareVoice: 'clap',
    hat: '',
    perc: 'o.o.o.o.o.o.',
    percVoice: 'wood',
    bass: [0, _, _, _, _, _, 0, _, _, _, _, _],
    lead: [4, 3, 2, 1, 0, _, 1, _, 2, 1, 0, _, 4, _, 5, 4, 3, 2, 1, _, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 40,
    chords: [5, 1, 0, 0],
    scale: PHRYGIAN_DOM,
    bassCutoff: 600,
    leadCutoff: 2600,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.6,
    pad: false,
    stab: 'x.xx.x.x.x.x',
    stabWave: 'sawtooth',
    stabCutoff: 2000,
    stabLevel: 0.04,
    stabDur: 0.6,
    bassDur: 5,
    leadDur: 0.9,
    leadDetune: 2,
  },
  /** Enka: slow taiko/wood ballad pulse, plucked shamisen with suri-age scoops, yonanuki minor pentatonic. */
  enka: {
    kick: 'x.......x.......',
    snare: '',
    hat: '',
    perc: '....x.......x.o.',
    percVoice: 'wood',
    kickVoice: 'taiko',
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, _, _],
    lead: [4, _, 3, _, 2, _, _, _, 1, _, 2, _, 0, _, _, _, 2, _, 3, _, 4, _, 5, _, 4, _, _, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 5, 7, 0],
    scale: YONANUKI_MINOR,
    bassCutoff: 450,
    leadCutoff: 2400,
    swing: 0.1,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.025,
    padAttack: 0.5,
    padCutoff: 900,
    bassDur: 3,
    leadDur: 1.2,
    leadDetune: 0,
    leadBend: -2,
  },

  // ---------------------------------------------------------------- Phase G (12 more → 60)

  /** Psychedelic: tabla-ish conga shuffle, drone sitar lead with meend scoops, phased organ pad (tremolo + detune). */
  psychedelic: {
    kick: 'x.....x...x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    perc: '..o..o....o..o.o',
    percVoice: 'conga',
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 0, 10, _, 7, _],
    lead: [7, _, 8, 7, 6, _, 4, _, 5, _, 4, 3, 4, _, _, _, 4, 5, 6, 7, 8, _, 7, _, 6, _, 5, _, 4, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 0, 10, 5],
    scale: MIXO,
    bassCutoff: 650,
    leadCutoff: 2200,
    swing: 0,
    swing8: 0.12,
    leadOctave: 1,
    leadLevel: 0.55,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.03,
    padAttack: 0.6,
    padCutoff: 1100,
    padDetune: 16,
    tremolo: 0.5,
    tremoloDepth: 0.45,
    bassDur: 1.8,
    leadDur: 1.8,
    leadDetune: 3,
    leadBend: -1,
  },
  /** Post-punk: motorik four-on-the-floor, crisp rim + snare backbeat, high melodic chorus bass, chorused square guitar. */
  postpunk: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    perc: '..o...o...o...o.',
    percVoice: 'rim',
    bass: [12, _, 12, _, 10, _, 7, _, 12, _, 12, _, 15, _, 14, _],
    lead: [4, _, _, _, 2, _, _, _, 3, _, 2, _, 0, _, _, _, 4, _, _, 5, 6, _, 4, _, 2, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 28,
    chords: [0, 8, 3, 10],
    scale: MINOR,
    bassCutoff: 1400,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    bassDetune: 12,
    bassDur: 1.6,
    leadDur: 3,
    leadDetune: 14,
  },
  /** Nu-metal: drop-D syncopated chug, power-chord stabs, pitch-bent turntable "scratch" blips. */
  numetal: {
    kick: 'x..x..x.x.x..x..',
    snare: '....x.......x...',
    hat: 'x...x...x...x...',
    bass: [0, 0, _, 0, _, 0, 0, _, 1, _, 0, 0, _, 3, _, 0],
    lead: [_, _, _, _, _, _, _, _, _, _, _, _, 7, 7, _, 7, _, _, _, _, _, _, _, _, 7, _, 9, 7, _, _, 7, 6],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 26,
    chords: [0, 0, 3, 1],
    scale: PHRYGIAN,
    bassCutoff: 1100,
    leadCutoff: 3800,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.4,
    pad: false,
    stab: 'x..x..x.x.x..x..',
    stabWave: 'sawtooth',
    stabCutoff: 1600,
    stabLevel: 0.05,
    stabDur: 0.7,
    voicing: [0, 7, 12],
    bassDur: 0.6,
    leadDur: 0.45,
    leadDetune: 0,
    leadBend: -7,
  },
  /** Trap: rolling 808 sub with long tails, half-time clap, stuttering hi-hat rolls, dark bell lead. */
  trap: {
    kick: 'x......x..x.....',
    snare: '........x.......',
    hat: 'x.x.xxx.x.x.xxxx',
    kickVoice: '808',
    snareVoice: 'clap',
    bass: [0, _, _, _, _, _, _, 0, _, _, 0, _, _, _, _, _],
    lead: [4, _, _, 3, _, _, 4, _, 7, _, _, _, 6, _, 4, _, 4, _, _, 3, _, _, 2, _, 0, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 30,
    chords: [0, 0, 8, 7],
    scale: HARMONIC_MINOR,
    bassCutoff: 300,
    leadCutoff: 3200,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.55,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.025,
    padAttack: 0.4,
    padCutoff: 900,
    bassDur: 6,
    leadDur: 1.2,
    leadDetune: 0,
  },
  /** Phonk: Memphis cowbell melody, distorted square 808 boom, clap backbeat, lightly swung hats. */
  phonk: {
    kick: 'x.....x...x.....',
    snare: '....x.......x...',
    hat: 'x.xxx.x.x.xxx.x.',
    kickVoice: '808',
    snareVoice: 'clap',
    perc: 'x..x..x...x.x...',
    percVoice: 'cowbell',
    bass: [0, _, _, _, _, _, 0, _, _, _, 1, _, _, _, _, _],
    lead: [7, _, _, 7, _, _, 8, _, _, _, 7, _, 5, _, 4, _, 7, _, _, 7, _, _, 8, _, 10, _, 8, _, 7, _, _, _],
    bassWave: 'square',
    leadWave: 'square',
    root: 32,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN,
    bassCutoff: 520,
    leadCutoff: 3400,
    swing: 0.1,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    bassDur: 3,
    leadDur: 0.7,
    leadDetune: 9,
  },
  /** Breakbeat: chopped funk break with ghost snares, resonant acid squelch bass, short square stabs. */
  breakbeat: {
    kick: 'x.x.......x..x..',
    snare: '....x..o.o..x..o',
    hat: 'x.x.x.xOx.x.x.x.',
    bass: [0, _, 12, 0, _, _, 15, _, 0, 12, _, 0, _, 10, _, 12],
    lead: [_, _, _, _, 4, _, _, _, _, _, _, _, 3, _, 2, _, _, _, _, _, 4, _, 6, _, _, _, 7, _, 4, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 36,
    chords: [0, 0, 5, 3],
    scale: MINOR,
    bassCutoff: 2200,
    leadCutoff: 2600,
    swing: 0.06,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    stab: 'x.....x.........',
    stabWave: 'square',
    stabCutoff: 2800,
    stabLevel: 0.05,
    stabDur: 0.6,
    bassDur: 0.5,
    leadDur: 1,
  },
  /** UK garage: 2-step skippy kick/rim, shuffled shaker, warping detuned organ bass, 7th-chord organ stabs. */
  garage: {
    kick: 'x.........x..x..',
    snare: '....x.......x...',
    hat: '..x...O...x.x.O.',
    snareVoice: 'rim',
    perc: 'o.o.o.o.o.o.o.o.',
    percVoice: 'shaker',
    bass: [0, _, _, 0, _, _, _, _, _, _, 12, _, 0, _, _, _],
    lead: [4, _, _, 6, _, _, 4, _, _, _, 2, _, _, _, _, _, 4, _, _, 6, _, _, 7, _, _, 6, 4, _, _, _, _, _],
    bassWave: 'square',
    leadWave: 'triangle',
    root: 38,
    chords: [0, 5, 3, 10],
    scale: DORIAN,
    bassCutoff: 600,
    leadCutoff: 2600,
    swing: 0.3,
    leadOctave: 2,
    leadLevel: 0.55,
    pad: false,
    stab: '...x......x.....',
    stabWave: 'square',
    stabCutoff: 1800,
    stabLevel: 0.045,
    stabDur: 1.2,
    chordSize: 4,
    bassDetune: 20,
    wobble: 0.5,
    bassDur: 2.5,
    leadDur: 1.4,
  },
  /** Hardstyle: distorted gabber kick with pitched "reverse bass" tail on the off-16ths, euphoric supersaw lead. */
  hardstyle: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    kickVoice: 'gabber',
    snareVoice: 'clap',
    bass: [_, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 12],
    lead: [4, _, 4, _, 3, _, 2, _, 4, _, _, _, 7, _, 6, _, 4, _, 4, _, 5, _, 6, _, 7, _, _, _, 9, _, 7, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 37,
    chords: [0, 8, 3, 10],
    scale: MINOR,
    bassCutoff: 900,
    leadCutoff: 4200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.42,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.028,
    padAttack: 0.2,
    padCutoff: 2400,
    padDetune: 18,
    bassDetune: 10,
    bassDur: 0.9,
    leadDur: 1.8,
    leadDetune: 22,
    leadOctaveDouble: true,
  },
  /** Dungeon synth: harpsichord arpeggios (4' octave stop), distant taiko/tom, low medieval cavern pad, harmonic minor. */
  dungeon: {
    kick: 'x.......x.......',
    snare: '',
    hat: '',
    kickVoice: 'taiko',
    perc: '......o.......o.',
    percVoice: 'tom',
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _],
    lead: [0, 2, 4, 7, 4, 2, 0, 2, 4, 6, 4, 2, 1, _, _, _, 0, 2, 4, 7, 9, 7, 4, 2, 6, 4, 3, 1, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 380,
    leadCutoff: 3400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.045,
    padAttack: 0.8,
    padCutoff: 700,
    bassDur: 7,
    leadDur: 0.8,
    leadDetune: 4,
    leadOctaveDouble: true,
  },
  /** Soundtrack: heroic JRPG brass fanfare, sweeping root/5th string arpeggio, timpani + snare roll, slow string pad. */
  soundtrack: {
    kick: 'x.......x...x...',
    snare: '............x.oo',
    hat: '',
    kickVoice: 'taiko',
    bass: [0, 7, 12, 19, 24, 19, 12, 7, 0, 7, 12, 19, 24, 19, 12, 7],
    lead: [0, _, _, 0, 4, _, _, _, 4, _, 3, _, 4, _, 7, _, 6, _, _, _, 5, _, 4, _, 3, _, 2, _, 4, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 36,
    chords: [0, 9, 5, 7],
    scale: MAJOR,
    bassCutoff: 2000,
    leadCutoff: 1800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.03,
    padAttack: 0.6,
    padCutoff: 1500,
    padDetune: 10,
    bassDur: 0.8,
    leadDur: 2.6,
    leadDetune: 8,
  },
  /** Tango: habanera bass (dotted-8th / 16th / 8ths), marcato staccato bandoneon chords + reedy lead, clave arrastre. */
  tango: {
    kick: 'x.......x.......',
    snare: '',
    hat: '',
    perc: 'x..xx.x.',
    percVoice: 'clave',
    bass: [0, _, _, 7, 12, _, 7, _, 0, _, _, 7, 12, _, 7, _],
    lead: [4, _, 4, 3, 4, _, _, _, 5, _, 4, _, 3, _, _, _, 2, _, 2, 1, 2, _, _, _, 4, _, 3, _, 1, _, 0, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 700,
    leadCutoff: 2200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    stab: 'x...x...x...x..o',
    stabWave: 'square',
    stabCutoff: 1900,
    stabLevel: 0.05,
    stabDur: 0.5,
    bassDur: 1.2,
    leadDur: 0.7,
    leadDetune: 10,
  },
  /** Polka: bouncy oom-pah — tuba on the beat, accordion chord "pah" on the off-beat, chirpy reedy accordion lead. */
  polka: {
    kick: 'x...x...x...x...',
    snare: '..o...o...o...o.',
    hat: '',
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, _, _],
    lead: [0, _, 2, _, 4, _, 4, _, 4, _, 5, 4, 2, _, 0, _, 1, _, 3, _, 5, _, 5, _, 4, _, 3, _, 2, _, _, _],
    bassWave: 'square',
    leadWave: 'square',
    root: 41,
    chords: [0, 7, 7, 0],
    scale: MAJOR,
    bassCutoff: 500,
    leadCutoff: 2600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    stab: '..x...x...x...x.',
    stabWave: 'square',
    stabCutoff: 2400,
    stabLevel: 0.045,
    stabDur: 1.2,
    bassDur: 1.5,
    leadDur: 1.2,
    leadDetune: 12,
  },

  // ------------------------------------------------------------------ Phase H (12 new genres -> 72 total)

  /** Bluegrass: rapid driving boom-chick, crisp mandolin chop on 2 & 4, brisk banjo-roll 16th lead. */
  bluegrass: {
    kick: 'x.......x.......',
    snare: 'ooooxoooooooxooo',
    hat: '',
    perc: '....x.......x...',
    percVoice: 'wood',
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _],
    lead: [0, 4, 7, 4, 2, 4, 7, 4, 0, 2, 4, 7, 5, 4, 2, 0, 0, 4, 7, 9, 7, 4, 2, 4, 5, 4, 2, 4, 0, _, 4, 7],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 43,
    chords: [0, 0, 5, 7],
    scale: PENT_MAJOR,
    bassCutoff: 750,
    leadCutoff: 3200,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.45,
    pad: false,
    snareVoice: 'brush',
    stab: '....x.......x...',
    stabWave: 'square',
    stabCutoff: 2800,
    stabLevel: 0.055,
    stabDur: 0.45,
    bassDur: 1.8,
    leadDur: 0.65,
    leadDetune: 4,
  },
  /** Dub: heavy one-drop kit, cavernously deep wobbling sub-bass, skanking offbeat stabs, tremolo melodica echo. */
  dub: {
    kick: '........x.......',
    snare: '........x.......',
    hat: 'x.o.x.o.x.o.x.o.',
    perc: '..x...x...x...x.',
    percVoice: 'rim',
    bass: [0, _, _, _, _, _, 0, _, _, _, 7, _, _, _, 5, _],
    lead: [_, _, _, _, 4, _, _, _, _, _, _, _, 2, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 31,
    chords: [0, 0, 5, 3],
    scale: MINOR,
    bassCutoff: 280,
    leadCutoff: 1400,
    swing: 0.14,
    leadOctave: 2,
    leadLevel: 0.55,
    pad: true,
    snareVoice: 'rim',
    stab: '..x...x...x...x.',
    stabWave: 'square',
    stabCutoff: 1200,
    stabLevel: 0.05,
    stabDur: 0.6,
    bassDur: 4.5,
    wobble: 0.5,
    leadDur: 3.5,
    tremolo: 2,
    tremoloDepth: 0.7,
    padWave: 'sine',
    padLevel: 0.035,
    padAttack: 0.35,
    padCutoff: 900,
  },
  /** Grime: stripped-back 140 BPM eskibeat, sharp claps/rims, menacing saw/square sub drops, icy angular stabs. */
  grime: {
    kick: 'x..x..x...x.....',
    snare: '........x.......',
    hat: 'x.x.x.xxx.x.x.x.',
    perc: '....x.......x.x.',
    percVoice: 'rim',
    bass: [0, _, _, 0, _, _, 0, _, _, _, 3, _, _, _, 1, _],
    lead: [0, _, _, 3, _, _, 0, _, _, _, _, _, 4, _, _, _, 0, _, _, 3, _, _, 6, _, 5, _, 3, _, 1, _, _, _],
    bassWave: 'square',
    leadWave: 'square',
    root: 32,
    chords: [0, 0, 0, 1],
    scale: PHRYGIAN,
    bassCutoff: 480,
    leadCutoff: 2800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.48,
    pad: false,
    kickVoice: '808',
    snareVoice: 'clap',
    stab: 'x.....x...x.....',
    stabWave: 'sawtooth',
    stabCutoff: 2400,
    stabLevel: 0.05,
    stabDur: 0.6,
    bassDur: 2.2,
    leadDur: 0.75,
    leadDetune: 10,
  },
  /** Eurobeat: hyper-driving 4-on-the-floor 909, relentless 16th octave saw bass, brassy octave-doubled supersaw riff. */
  eurobeat: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    perc: 'x.x.x.x.x.x.x.x.',
    percVoice: 'shaker',
    bass: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12],
    lead: [4, _, 4, 5, 4, _, 2, _, 4, _, 7, _, 6, _, 4, _, 5, _, 4, 2, 0, _, 2, _, 4, _, 2, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 8, 10, 0],
    scale: MINOR,
    bassCutoff: 1100,
    leadCutoff: 4400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: true,
    kickVoice: '909',
    snareVoice: 'clap',
    stab: 'x..x..x...x..x..',
    stabWave: 'sawtooth',
    stabCutoff: 3600,
    stabLevel: 0.045,
    stabDur: 0.65,
    bassDur: 0.65,
    leadDur: 1.1,
    leadDetune: 18,
    leadOctaveDouble: true,
    padWave: 'sawtooth',
    padLevel: 0.025,
    padCutoff: 2400,
    padDetune: 14,
  },
  /** City pop: glossy 80s Japanese maj7/9th chords, bouncy slap-style octave bass, crisp hats, bright catchy lead. */
  citypop: {
    kick: 'x...x...x..xx...',
    snare: '....x.......x...',
    hat: 'x.O.x.x.x.O.x.xx',
    bass: [0, _, 12, 0, _, 0, 10, 12, 0, _, 12, _, 7, _, 10, 12],
    lead: [4, _, 6, _, 7, _, 4, _, 2, _, 4, _, 0, _, _, _, 4, _, 6, _, 9, _, 7, _, 6, _, 4, _, 2, _, _, _],
    bassWave: 'square',
    leadWave: 'triangle',
    root: 36,
    chords: [5, 4, 2, 7],
    scale: MAJOR,
    bassCutoff: 1200,
    leadCutoff: 3400,
    swing: 0.08,
    leadOctave: 2,
    leadLevel: 0.52,
    pad: true,
    snareVoice: 'gated',
    stab: '..x...x...x..x..',
    stabWave: 'triangle',
    stabCutoff: 2600,
    stabLevel: 0.05,
    stabDur: 1.0,
    chordSize: 4,
    bassDur: 0.85,
    leadDur: 1.6,
    leadDetune: 8,
    tremolo: 1.5,
    tremoloDepth: 0.35,
    padWave: 'sawtooth',
    padLevel: 0.032,
    padAttack: 0.18,
    padCutoff: 1800,
  },
  /** Baroque: Bach-style harpsichord counterpoint — stately continuo bass, brisk 16th harmonic-minor arpeggios. */
  baroque: {
    kick: 'x.......o.......',
    snare: '',
    hat: '',
    perc: 'x...o...x...o...',
    percVoice: 'wood',
    bass: [0, _, _, _, 4, _, _, _, 7, _, _, _, 4, _, 7, _],
    lead: [0, 2, 4, 7, 4, 2, 0, 4, 1, 3, 5, 7, 5, 3, 1, 4, 2, 4, 6, 7, 6, 4, 2, 0, 7, 6, 4, 2, 0, 4, 2, 1],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 850,
    leadCutoff: 3600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.42,
    pad: true,
    bassDur: 2.2,
    leadDur: 0.65,
    leadDetune: 3,
    leadOctaveDouble: true,
    padWave: 'triangle',
    padLevel: 0.025,
    padAttack: 0.25,
    padCutoff: 1400,
  },
  /** Death metal: relentless double-kick blast beats, low drop-tuned chromatic Phrygian chug, jagged tremolo lead. */
  deathmetal: {
    kick: 'xxxxxxxxxxxxxxxx',
    snare: 'x.x.x.x.x.x.x.x.',
    hat: 'x...x...x...x...',
    bass: [0, 0, 0, 0, 1, 0, 0, 0, 3, 0, 1, 0, 0, 0, 6, 1],
    lead: [0, 1, 0, 1, 3, 1, 0, 1, 6, 5, 4, 3, 1, 0, 1, 3, 0, 1, 0, 1, 4, 3, 1, 0, 6, 5, 6, 5, 3, 1, 0, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 24,
    chords: [0, 1, 0, 6],
    scale: PHRYGIAN,
    bassCutoff: 1300,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.38,
    pad: false,
    kickVoice: 'gabber',
    stab: 'x..xx..xx..xx..x',
    stabWave: 'sawtooth',
    stabCutoff: 1700,
    stabLevel: 0.09,
    stabDur: 0.6,
    voicing: [-12, -5, 0],
    bassDur: 0.6,
    leadDur: 0.55,
    leadDetune: 12,
  },
  /** Black metal: raw hypnotic blast beat, open-hat wash, cold howling minor tremolo lead, icy pad drone. */
  blackmetal: {
    kick: 'xoxoxoxoxoxoxoxo',
    snare: '.x.x.x.x.x.x.x.x',
    hat: 'OOOOOOOOOOOOOOOO',
    bass: [0, _, _, _, 0, _, _, _, 3, _, _, _, 1, _, _, _],
    lead: [0, 0, 2, 2, 3, 3, 2, 2, 4, 4, 3, 3, 2, 2, 1, 1, 0, 0, 2, 2, 5, 5, 4, 4, 3, 3, 2, 2, 0, 0, -1, -1],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 28,
    chords: [0, 8, 5, 7],
    scale: HARMONIC_MINOR,
    bassCutoff: 950,
    leadCutoff: 2900,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.36,
    pad: true,
    snareVoice: 'clank',
    bassDur: 3.5,
    leadDur: 0.55,
    leadDetune: 20,
    tremolo: 4,
    tremoloDepth: 0.5,
    padWave: 'sawtooth',
    padLevel: 0.028,
    padAttack: 0.5,
    padCutoff: 1200,
    padDetune: 22,
  },
  /** Doom metal: crushing cavernous slow taiko/kick, colossal sustained power chords, thick fuzz bass, mournful lead. */
  doommetal: {
    kick: 'x.......o...x...',
    snare: '........x.......',
    hat: 'O.......O.......',
    bass: [0, _, _, _, _, _, _, _, 0, _, _, _, 3, _, 1, _],
    lead: [0, _, _, _, _, _, _, _, 3, _, _, _, 2, _, _, _, 0, _, _, _, _, _, _, _, -1, _, _, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 26,
    chords: [0, 3, 1, 0],
    scale: PHRYGIAN,
    bassCutoff: 520,
    leadCutoff: 1100,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.42,
    pad: true,
    kickVoice: 'taiko',
    stab: 'x.......x.......',
    stabWave: 'sawtooth',
    stabCutoff: 950,
    stabLevel: 0.12,
    stabDur: 6,
    voicing: [-12, -5, 0],
    bassDur: 6,
    bassDetune: 16,
    leadDur: 6,
    leadDetune: 14,
    padWave: 'sawtooth',
    padLevel: 0.032,
    padAttack: 0.6,
    padCutoff: 650,
    padDetune: 18,
  },
  /** Drill: dark UK/NY drill — sliding 808s, syncopated tresillo snare bounce, stuttering hats, icy minor bells. */
  drill: {
    kick: 'x.....x...x..x..',
    snare: '....x..x....x...',
    hat: 'x.xx.xx.x.xxx.xx',
    bass: [0, _, _, _, _, _, 0, _, _, _, 12, _, 0, _, _, 1],
    lead: [0, _, _, 3, _, _, 0, _, _, _, _, _, 1, _, _, _, 4, _, _, 3, _, _, 0, _, _, _, 1, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 30,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN,
    bassCutoff: 320,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: true,
    kickVoice: '808',
    snareVoice: 'clap',
    bassDur: 3.5,
    leadDur: 1.1,
    leadBend: 2,
    leadDetune: 8,
    padWave: 'triangle',
    padLevel: 0.028,
    padAttack: 0.35,
    padCutoff: 850,
  },
  /** Ambient DnB: liquid jungle breakbeat, deep warm rolling reese sub, lush detuned maj7/min7 pads, dreamy lead. */
  ambient_dnb: {
    kick: 'x.........x.....',
    snare: '....x..o.o..x..o',
    hat: 'x.xxx.xxx.xxx.xx',
    perc: 'o.o.o.o.o.o.o.o.',
    percVoice: 'shaker',
    bass: [0, _, _, _, _, _, _, _, 5, _, _, _, _, _, 3, _],
    lead: [4, _, _, _, _, _, 6, _, 7, _, _, _, _, _, _, _, 6, _, _, _, 4, _, _, _, 2, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'sine',
    root: 34,
    chords: [0, 8, 5, 3],
    scale: MINOR,
    bassCutoff: 380,
    leadCutoff: 2000,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.52,
    pad: true,
    kickVoice: '909',
    snareVoice: 'brush',
    bassDur: 6,
    bassDetune: 12,
    leadDur: 4.5,
    padWave: 'triangle',
    padLevel: 0.055,
    padAttack: 0.5,
    padCutoff: 1500,
    padDetune: 16,
    chordSize: 4,
  },
  /** Klezmer: festive freylekhs hora — bouncy oom-pah bass, Phrygian dominant clarinet lead, offbeat accordion stabs. */
  klezmer: {
    kick: 'x...x...x...x...',
    snare: '..o...o...o...o.',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: '....x.......x...',
    percVoice: 'shaker',
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, 4, _],
    lead: [0, _, 1, 2, 3, _, 2, 1, 0, _, 2, _, 4, _, 3, 2, 3, _, 4, 5, 4, _, 3, 2, 1, _, 2, 1, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN_DOM,
    bassCutoff: 650,
    leadCutoff: 2600,
    swing: 0.08,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    snareVoice: 'rim',
    stab: '..x...x...x...x.',
    stabWave: 'square',
    stabCutoff: 2200,
    stabLevel: 0.045,
    stabDur: 0.85,
    bassDur: 1.4,
    leadDur: 1.1,
    leadBend: -1,
    leadDetune: 10,
  },

  // ------------------------------------------------------------------ Phase I (12 new genres -> 84 total)
  glam: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..o...o...o...o.',
    perc: '....x.......x...',
    percVoice: 'cowbell',
    bass: [0, 0, 12, 0, 0, 0, 12, 7, 0, 0, 12, 0, 5, 5, 7, 7],
    lead: [4, _, 4, _, 2, 0, _, _, 4, _, 5, _, 4, _, 2, _, 4, _, 7, _, 5, _, 4, _, 2, _, 4, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 40,
    chords: [0, 5, 7, 0],
    scale: MIXO,
    bassCutoff: 1100,
    leadCutoff: 3000,
    swing: 0.14,
    leadOctave: 2,
    leadLevel: 0.48,
    pad: false,
    snareVoice: 'gated',
    stab: 'x...x...x...x...',
    stabWave: 'sawtooth',
    stabCutoff: 2400,
    stabLevel: 0.06,
    stabDur: 1.4,
    leadOctaveDouble: true,
    leadDetune: 8,
  },
  krautrock: {
    kick: 'x...x..ox...x...',
    snare: '....x.......x...',
    hat: 'o.o.o.o.o.o.o.o.',
    bass: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 7, 5, 5],
    lead: [0, _, _, 2, _, _, 4, _, 2, _, _, 0, _, _, _, _, 4, _, _, 5, _, _, 4, _, 2, _, _, 4, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    root: 38,
    chords: [0, 0, 2, 0],
    scale: DORIAN,
    bassCutoff: 850,
    leadCutoff: 2200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.1,
    padAttack: 0.25,
    padCutoff: 1200,
    padDetune: 8,
    bassDur: 0.85,
    leadDur: 2.2,
  },
  mathrock: {
    barSteps: 14,
    kick: 'x..o..x..o.x..',
    snare: '...x..o...x..o',
    hat: 'o.o.O.o.o.o.O.',
    perc: '..o..o...o..o.',
    percVoice: 'wood',
    bass: [0, _, 7, _, 12, _, 0, _, 5, _, 7, _, 12, _],
    lead: [0, 4, 2, 6, 4, 7, 2, 5, 4, 6, 7, 4, 2, 0, 2, 5, 4, 7, 6, 4, 2, 6, 5, 4, 2, 0, 4, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 45,
    chords: [0, 5, 9, 7],
    scale: MAJOR,
    bassCutoff: 1000,
    leadCutoff: 2800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.46,
    pad: false,
    snareVoice: 'rim',
    stab: 'x..x..x..x.x..',
    stabWave: 'triangle',
    stabCutoff: 2600,
    stabLevel: 0.045,
    stabDur: 0.7,
    leadDur: 0.75,
    leadOctaveDouble: true,
    chordSize: 4,
  },
  postrock: {
    kick: 'x.......x..o....',
    snare: '....o.......x...',
    hat: 'o.o.o.o.o.o.o.o.',
    bass: [0, _, _, _, _, _, _, _, 0, _, _, _, 7, _, _, _],
    lead: [4, _, _, _, 2, _, _, _, 0, _, _, _, _, _, 2, _, 4, _, _, _, 5, _, _, _, 4, _, _, _, 2, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 40,
    chords: [0, 9, 5, 7],
    scale: MAJOR,
    bassCutoff: 600,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.14,
    padAttack: 0.35,
    padCutoff: 1300,
    padDetune: 14,
    snareVoice: 'brush',
    bassDur: 3.8,
    leadDur: 3.2,
    tremolo: 4,
    tremoloDepth: 0.5,
  },
  stoner: {
    kick: 'x..o..x.x.....o.',
    snare: '....x.......x...',
    hat: 'O...O...O...O...',
    bass: [0, _, 0, 3, _, 0, _, 5, 0, _, 0, 3, _, 6, 5, 3],
    lead: [0, _, _, 3, 2, _, 0, _, 5, _, 3, _, 2, _, 0, _, 0, _, _, 3, 5, _, 6, 5, 3, _, _, 2, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 0, 3, 5],
    scale: BLUES,
    bassCutoff: 750,
    leadCutoff: 1600,
    swing: 0,
    swing8: 0.22,
    leadOctave: 1,
    leadLevel: 0.46,
    pad: false,
    stab: 'x.....x.x.......',
    stabWave: 'sawtooth',
    stabCutoff: 950,
    stabLevel: 0.08,
    stabDur: 2.2,
    bassDur: 1.7,
    bassDetune: 14,
    leadDur: 1.9,
    leadDetune: 10,
  },
  idm: {
    kick: 'x..x.o....x..o..',
    snare: '..o..x.o...x.o..',
    hat: 'o.oO.oo.o.Oo.o.o',
    perc: '.x..o..x..o.x..o',
    percVoice: 'clank',
    bass: [0, _, 12, _, 3, 7, _, 0, _, 10, _, 0, 5, _, 12, _],
    lead: [0, 7, _, 4, 2, _, 6, 0, _, 5, 3, _, 7, _, 1, 4, 6, _, 2, 0, _, 7, 4, _, 3, 6, _, 0, 2, _, _, _],
    bassWave: 'square',
    leadWave: 'square',
    root: 39,
    chords: [0, 3, 8, 7],
    scale: MINOR,
    bassCutoff: 1400,
    leadCutoff: 3200,
    swing: 0.1,
    leadOctave: 2,
    leadLevel: 0.4,
    pad: true,
    padWave: 'sine',
    padLevel: 0.08,
    padAttack: 0.2,
    padCutoff: 1800,
    kickVoice: 'chip',
    snareVoice: 'chip',
    bassDur: 0.65,
    leadDur: 0.65,
    leadBend: -3,
  },
  boogie: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: 'o.o.O.o.o.o.O.o.',
    perc: '....o.......o...',
    percVoice: 'cowbell',
    bass: [0, _, 4, _, 7, _, 9, _, 10, _, 9, _, 7, _, 4, _],
    lead: [0, _, 2, _, 4, _, 2, 0, 4, _, 5, _, 4, _, 2, _, 7, _, 5, _, 4, _, 2, 0, 4, _, 2, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 40,
    chords: [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7],
    scale: MIXO,
    bassCutoff: 950,
    leadCutoff: 2700,
    swing: 0,
    swing8: 0.32,
    leadOctave: 2,
    leadLevel: 0.44,
    pad: false,
    snareVoice: 'rim',
    stab: '..x...x...x...x.',
    stabWave: 'triangle',
    stabCutoff: 2400,
    stabLevel: 0.06,
    stabDur: 0.85,
    chordSize: 4,
  },
  calypso: {
    kick: 'x..x..x...x..x..',
    snare: '....o.......o...',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: 'x..x..x.x..x..x.',
    percVoice: 'conga',
    bass: [0, _, _, 4, _, _, 7, _, 0, _, _, 4, _, _, 7, 5],
    lead: [4, _, 4, 2, 0, _, 2, 4, 5, _, 4, 2, 0, _, _, _, 4, _, 6, 4, 2, _, 4, 5, 4, _, 2, 0, 2, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sine',
    root: 43,
    chords: [0, 5, 7, 0],
    scale: MAJOR,
    bassCutoff: 750,
    leadCutoff: 3400,
    swing: 0.08,
    leadOctave: 3,
    leadLevel: 0.52,
    pad: false,
    snareVoice: 'rim',
    stab: '..x...x...x...x.',
    stabWave: 'triangle',
    stabCutoff: 2800,
    stabLevel: 0.045,
    stabDur: 0.7,
    leadDur: 0.85,
    leadDetune: 10,
  },
  salsa: {
    kick: 'x..o..x...o.x...',
    snare: '..o...o...o...o.',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: 'x..x..x...x.x...',
    percVoice: 'clave',
    bass: [_, _, _, 0, _, _, 7, _, _, _, _, 0, _, _, 7, 4],
    lead: [4, _, 5, 4, 2, _, 4, _, 7, _, 5, 4, 2, _, 0, _, 4, _, 5, 4, 2, _, 4, 5, 7, _, 4, _, 2, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 41,
    chords: [0, 5, 7, 5],
    scale: MAJOR,
    bassCutoff: 850,
    leadCutoff: 2900,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.46,
    pad: false,
    snareVoice: 'rim',
    stab: 'x..x..x..x..x.x.',
    stabWave: 'triangle',
    stabCutoff: 2600,
    stabLevel: 0.06,
    stabDur: 0.8,
    leadOctaveDouble: true,
    leadDur: 1.0,
    chordSize: 4,
  },
  mariachi: {
    barSteps: 12,
    kick: 'x.....o..x..',
    snare: '....x.....x.',
    hat: 'o.o.o.o.o.o.',
    perc: '..o..o..o..o',
    percVoice: 'shaker',
    bass: [0, _, _, _, 7, _, 0, _, _, 7, _, _],
    lead: [4, _, 4, 5, 4, 2, 0, _, 2, 4, _, _, 5, _, 5, 7, 5, 4, 2, _, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 0, 7, 0],
    scale: MAJOR,
    bassCutoff: 700,
    leadCutoff: 2900,
    swing: 0.06,
    leadOctave: 2,
    leadLevel: 0.48,
    pad: false,
    snareVoice: 'rim',
    stab: '..x.x...x.x.',
    stabWave: 'sawtooth',
    stabCutoff: 2200,
    stabLevel: 0.055,
    stabDur: 0.8,
    leadOctaveDouble: true,
    leadDetune: 9,
  },
  ragtime: {
    kick: 'x...o...x...o...',
    snare: '....x.......x...',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: '..o...o...o...o.',
    percVoice: 'wood',
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, 4, _],
    lead: [0, 2, 4, _, 2, 4, 5, _, 7, 5, 4, 2, 0, _, 4, _, 2, 4, 5, _, 4, 2, 0, _, 4, _, 2, _, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 48,
    chords: [0, 5, 7, 0],
    scale: MAJOR,
    bassCutoff: 950,
    leadCutoff: 3000,
    swing: 0.12,
    leadOctave: 2,
    leadLevel: 0.48,
    pad: false,
    snareVoice: 'brush',
    stab: '..x...x...x...x.',
    stabWave: 'triangle',
    stabCutoff: 2600,
    stabLevel: 0.065,
    stabDur: 0.65,
    leadDur: 0.8,
  },
  gregorian: {
    kick: '',
    snare: '',
    hat: '',
    bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _],
    lead: [0, _, _, _, 1, _, _, _, 2, _, _, _, 3, _, 2, _, 1, _, _, _, 2, _, _, _, 0, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 38,
    chords: [0, 0, 5, 0],
    scale: DORIAN,
    bassCutoff: 450,
    leadCutoff: 1400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.46,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.16,
    padAttack: 0.45,
    padCutoff: 900,
    padDetune: 12,
    voicing: [0, 7, 12],
    bassDur: 8,
    leadDur: 3.6,
    leadOctaveDouble: true,
    tremolo: 2,
    tremoloDepth: 0.18,
  },
  dreampop: {
    kick: 'x...o...x...o...',
    snare: '....x.......x...',
    hat: 'o.o.o.o.o.o.o.O.',
    bass: [0, _, _, _, 0, _, _, _, 0, _, _, _, 7, _, _, _],
    lead: [4, _, 2, _, 4, _, 6, _, 5, _, 4, _, 2, _, _, _, 3, _, 2, _, 0, _, 2, _, 4, _, _, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 40,
    chords: [0, 5, 9, 7],
    scale: MAJOR,
    bassCutoff: 520,
    leadCutoff: 1650,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.34,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.22,
    padAttack: 0.42,
    padCutoff: 1100,
    padDetune: 20,
    chordSize: 4,
    snareVoice: 'gated',
    bassDur: 3.6,
    leadDur: 3.2,
    leadDetune: 12,
    tremolo: 1.5,
    tremoloDepth: 0.32,
  },
  chillwave: {
    kick: 'x..o....x...o...',
    snare: '....x..o....x...',
    hat: 'x.o.x.O.x.o.x.o.',
    perc: '..o...o...o...o.',
    percVoice: 'shaker',
    bass: [0, _, _, 0, _, _, 0, _, 5, _, _, 5, _, _, 3, _],
    lead: [0, _, 2, _, 4, _, _, 2, 3, _, 2, _, 0, _, _, _, 4, _, 5, _, 4, _, 2, _, 0, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 38,
    chords: [0, 9, 5, 7],
    scale: PENT_MAJOR,
    bassCutoff: 620,
    leadCutoff: 1300,
    swing: 0.14,
    leadOctave: 3,
    leadLevel: 0.28,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.18,
    padAttack: 0.35,
    padCutoff: 950,
    padDetune: 16,
    chordSize: 4,
    snareVoice: 'clap',
    bassDur: 2.4,
    leadDur: 2.8,
    leadDetune: 14,
    tremolo: 2,
    tremoloDepth: 0.28,
  },
  darksynth: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: 'o.x.o.x.o.x.o.O.',
    bass: [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 10],
    lead: [0, _, 0, 2, 3, _, 2, _, 5, _, 4, _, 3, 2, 0, _, 6, _, 5, _, 4, _, 2, _, 3, _, 2, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 8, 5, 7],
    scale: HARMONIC_MINOR,
    bassCutoff: 1150,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.38,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.14,
    padAttack: 0.2,
    padCutoff: 850,
    padDetune: 14,
    kickVoice: '909',
    snareVoice: 'gated',
    bassDetune: 14,
    bassDur: 0.8,
    leadDur: 1.4,
    leadDetune: 10,
  },
  french_house: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    stab: '..x...x...o..x..',
    stabWave: 'sawtooth',
    stabCutoff: 1500,
    stabLevel: 0.24,
    stabDur: 1.4,
    bass: [0, _, 12, _, 0, 7, _, 10, 0, _, 12, _, 5, _, 7, _],
    lead: [4, _, 6, _, 4, _, 2, _, 0, _, 2, 4, 2, _, _, _, 5, _, 4, _, 2, _, 4, _, 6, _, 4, _, 2, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 36,
    chords: [0, 5, 9, 7],
    scale: DORIAN,
    bassCutoff: 950,
    leadCutoff: 1850,
    swing: 0.12,
    leadOctave: 3,
    leadLevel: 0.3,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.1,
    padCutoff: 1000,
    chordSize: 4,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDur: 1.1,
    leadDur: 1.5,
  },
  deep_house: {
    kick: 'x...x...x...x...',
    snare: '....o.......o...',
    hat: 'o.x.o.O.o.x.o.O.',
    perc: '.o.o.o.o.o.o.o.o',
    percVoice: 'shaker',
    stab: 'x..o..x....o..x.',
    stabWave: 'triangle',
    stabCutoff: 920,
    stabLevel: 0.22,
    stabDur: 2.2,
    bass: [0, _, _, 0, _, _, 7, _, _, 0, _, _, 5, _, 3, _],
    lead: [2, _, _, 4, _, _, 2, _, 0, _, _, _, _, _, _, _, 3, _, _, 5, _, _, 4, _, 2, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 36,
    chords: [0, 3, 5, 7],
    scale: DORIAN,
    bassCutoff: 420,
    leadCutoff: 1200,
    swing: 0.16,
    leadOctave: 3,
    leadLevel: 0.28,
    pad: true,
    padWave: 'sine',
    padLevel: 0.16,
    padAttack: 0.28,
    padCutoff: 850,
    chordSize: 4,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDur: 2.2,
    leadDur: 2.4,
    tremolo: 2,
    tremoloDepth: 0.22,
  },
  psytrance: {
    kick: 'x...x...x...x...',
    snare: '....o.......o...',
    hat: 'x.x.x.O.x.x.x.O.',
    bass: [_, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 0],
    lead: [0, 1, 0, 3, 0, 4, 3, 1, 0, 1, 4, 5, 4, 3, 1, 0, 0, 3, 1, 4, 5, 4, 3, 1, 0, _, 4, _, 3, 1, 0, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 34,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN,
    bassCutoff: 1250,
    leadCutoff: 2800,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.32,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.09,
    padCutoff: 900,
    padDetune: 18,
    kickVoice: '909',
    bassDur: 0.65,
    leadDur: 0.75,
    leadBend: 0.4,
    leadDetune: 10,
  },
  neurofunk: {
    kick: 'x.........x.....',
    snare: '....x..o.o..x...',
    hat: 'x.x.x.x.x.x.x.O.',
    perc: '..o...o...o...o.',
    percVoice: 'rim',
    bass: [0, _, _, _, 0, _, 1, _, 3, _, _, _, 2, _, 1, _],
    lead: [0, _, 1, 3, _, 4, _, 1, 0, _, _, 6, _, 4, 3, _, 0, _, 3, _, 4, 3, 1, _, 0, _, _, _, 1, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 31,
    chords: [0, 1, 3, 2],
    scale: PHRYGIAN,
    bassCutoff: 1400,
    leadCutoff: 2300,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.3,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.08,
    padCutoff: 700,
    padDetune: 14,
    kickVoice: '909',
    snareVoice: 'clank',
    bassDetune: 24,
    bassDur: 3.4,
    wobble: 1,
    leadDur: 1.1,
  },
  footwork: {
    kick: 'x..x..x...x..x..',
    snare: '....x...o...x...',
    hat: 'xxoxxxoxxxoxxxox',
    perc: '.o..o..o..o..o..',
    percVoice: 'cowbell',
    stab: 'x..x..o...x..o..',
    stabWave: 'square',
    stabCutoff: 1400,
    stabLevel: 0.2,
    stabDur: 0.8,
    bass: [0, _, _, 0, _, _, 0, _, _, _, 7, _, _, 5, _, _],
    lead: [0, 2, 0, _, 4, 2, 0, _, 3, _, 2, 0, 4, _, _, _, 0, 2, 4, _, 2, 0, _, _, 3, 2, 0, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'square',
    root: 36,
    chords: [0, 0, 3, 5],
    scale: PENT_MINOR,
    bassCutoff: 520,
    leadCutoff: 1850,
    swing: 0.08,
    leadOctave: 3,
    leadLevel: 0.3,
    pad: false,
    kickVoice: '808',
    snareVoice: 'clap',
    bassDur: 1.8,
    leadDur: 0.85,
  },
  electroswing: {
    kick: 'x...x...x...x...',
    snare: '....x...o...x...',
    hat: 'x.o.x.O.x.o.x.O.',
    stab: '..x...x...x...x.',
    stabWave: 'sawtooth',
    stabCutoff: 1650,
    stabLevel: 0.22,
    stabDur: 0.9,
    bass: [0, _, 3, _, 4, _, 5, _, 7, _, 5, _, 4, _, 3, _],
    lead: [0, 2, 4, _, 6, 4, 2, _, 4, 5, 4, 2, 0, _, _, _, 2, 4, 5, _, 6, _, 4, _, 2, 1, 0, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 36,
    chords: [0, 5, 8, 7],
    scale: HARMONIC_MINOR,
    bassCutoff: 750,
    leadCutoff: 2100,
    swing: 0.28,
    leadOctave: 3,
    leadLevel: 0.36,
    pad: false,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDur: 1.4,
    leadDur: 1.2,
    chordSize: 4,
  },
  neoclassical: {
    kick: 'x.......o.......',
    snare: '',
    hat: '',
    perc: 'x.......x.......',
    percVoice: 'taiko',
    bass: [0, _, _, _, 0, _, _, _, 7, _, _, _, 0, _, _, _],
    lead: [0, 2, 4, 6, 4, 2, 0, 2, 4, 5, 4, 2, 1, 2, 4, 2, 0, 2, 4, 6, 7, 6, 4, 2, 1, 4, 2, 1, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    root: 33,
    chords: [0, 8, 5, 7],
    scale: HARMONIC_MINOR,
    bassCutoff: 620,
    leadCutoff: 1950,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.2,
    padAttack: 0.38,
    padCutoff: 1050,
    padDetune: 10,
    bassDur: 4.0,
    leadDur: 1.4,
    leadOctaveDouble: true,
    tremolo: 2.5,
    tremoloDepth: 0.16,
  },
  acid_jazz: {
    kick: 'x...o..x..o.x...',
    snare: '....x..o....x...',
    hat: 'x.o.x.O.x.o.x.o.',
    perc: '.o.o.o.o.o.o.o.o',
    percVoice: 'shaker',
    stab: '..x..o..x..o..x.',
    stabWave: 'triangle',
    stabCutoff: 1200,
    stabLevel: 0.24,
    stabDur: 1.8,
    bass: [0, _, 3, _, 5, _, 7, _, 10, _, 7, _, 5, _, 3, _],
    lead: [4, _, 6, 5, 4, _, 2, _, 0, _, 2, 4, 5, _, 4, _, 2, _, 4, 6, 7, _, 6, _, 4, _, 2, _, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 38,
    chords: [0, 5, 2, 7],
    scale: DORIAN,
    bassCutoff: 700,
    leadCutoff: 1700,
    swing: 0.22,
    leadOctave: 3,
    leadLevel: 0.34,
    pad: true,
    padWave: 'sine',
    padLevel: 0.12,
    padCutoff: 900,
    chordSize: 4,
    snareVoice: 'rim',
    bassDur: 1.6,
    leadDur: 1.8,
    tremolo: 4,
    tremoloDepth: 0.35,
  },
  reggaeton: {
    kick: 'x...x...x...x...',
    snare: '...x..x....x..x.',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: 'x...o..x...o..x.',
    percVoice: 'clave',
    stab: '..x...o...x...o.',
    stabWave: 'square',
    stabCutoff: 1250,
    stabLevel: 0.18,
    stabDur: 1.1,
    bass: [0, _, _, 0, _, _, 0, _, 0, _, _, 0, _, _, 7, _],
    lead: [0, _, 2, _, 3, _, 2, _, 0, _, _, _, 4, _, 3, _, 2, _, 0, _, 2, _, 3, _, 4, _, 2, _, 0, _, _, _],
    bassWave: 'sine',
    leadWave: 'square',
    root: 36,
    chords: [0, 8, 3, 10],
    scale: MINOR,
    bassCutoff: 460,
    leadCutoff: 1650,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.3,
    pad: false,
    kickVoice: '808',
    snareVoice: 'rim',
    bassDur: 2.0,
    leadDur: 1.4,
  },
  dancehall: {
    kick: 'x..o..x...o..x..',
    snare: '...x..o...x...o.',
    hat: 'x.o.x.O.x.o.x.o.',
    perc: '..o...o...o...o.',
    percVoice: 'cowbell',
    stab: '..x...x...x...x.',
    stabWave: 'triangle',
    stabCutoff: 1400,
    stabLevel: 0.2,
    stabDur: 0.9,
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 3, _, _, 5, _],
    lead: [0, _, 4, 2, 0, _, 3, _, 2, _, 0, _, 4, _, _, _, 0, 2, 4, _, 2, _, 0, _, 3, _, 2, _, 0, _, _, _],
    bassWave: 'sine',
    leadWave: 'square',
    root: 34,
    chords: [0, 3, 5, 7],
    scale: PENT_MINOR,
    bassCutoff: 500,
    leadCutoff: 1750,
    swing: 0.1,
    leadOctave: 3,
    leadLevel: 0.32,
    pad: false,
    kickVoice: '808',
    snareVoice: 'rim',
    bassDur: 1.9,
    leadDur: 1.1,
  },
  gamelan: {
    kick: 'x.......o.......',
    snare: '',
    hat: '',
    perc: 'x.o.x.o.x.o.x.o.',
    percVoice: 'wood',
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _],
    lead: [0, 2, 1, 3, 2, 4, 3, 1, 0, 1, 3, 2, 4, 2, 1, 0, 2, 4, 3, 1, 0, 2, 4, 3, 2, 1, 3, 2, 0, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 36,
    chords: [0, 0, 5, 0],
    scale: [0, 2, 5, 7, 9],
    bassCutoff: 400,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.4,
    pad: true,
    padWave: 'sine',
    padLevel: 0.14,
    padAttack: 0.3,
    padCutoff: 1000,
    padDetune: 18,
    kickVoice: 'taiko',
    bassDur: 6.0,
    leadDur: 1.8,
    leadDetune: 18,
  },
  tuareg: {
    kick: 'x..o..x..o..x...',
    snare: '....o.......o...',
    hat: 'x.o.x.o.x.o.x.o.',
    perc: 'x.o.x.o.x.o.x.o.',
    percVoice: 'conga',
    bass: [0, _, 0, 3, _, 0, 5, _, 0, _, 3, 0, 5, _, 3, _],
    lead: [0, 2, 3, 2, 0, _, 3, 4, 3, 2, 0, _, 2, 3, 2, 0, 0, 2, 3, 4, 3, 2, 0, _, 3, 2, 0, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 40,
    chords: [0, 0, 3, 0],
    scale: PENT_MINOR,
    bassCutoff: 650,
    leadCutoff: 1750,
    swing: 0.14,
    leadOctave: 3,
    leadLevel: 0.38,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.1,
    padCutoff: 800,
    snareVoice: 'rim',
    bassDur: 1.2,
    leadDur: 1.5,
    leadBend: 0.25,
    tremolo: 3,
    tremoloDepth: 0.2,
  },
  choral: {
    kick: '',
    snare: '',
    hat: '',
    bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _],
    lead: [0, _, _, _, 2, _, _, _, 4, _, _, _, 5, _, 4, _, 2, _, _, _, 4, _, _, _, 2, _, _, _, 0, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 41,
    chords: [0, 5, 9, 7],
    scale: MAJOR,
    bassCutoff: 420,
    leadCutoff: 1650,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.44,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.22,
    padAttack: 0.55,
    padCutoff: 1100,
    padDetune: 16,
    chordSize: 4,
    bassDur: 8.0,
    leadDur: 4.0,
    leadOctaveDouble: true,
    tremolo: 3,
    tremoloDepth: 0.22,
  },
  // ---- Phase Q (20 new parent genres: 100 -> 120) ----
  cumbia: {
    kick: 'x..o..x.x..o..x.',
    snare: '....o..o....o..o',
    hat: 'x.o.x.o.x.o.x.o.',
    perc: 'x.xx.xx.x.xx.xx.',
    percVoice: 'shaker',
    bass: [0, _, _, 4, 7, _, 4, _, 0, _, _, 4, 7, _, 4, _],
    lead: [0, 2, 4, _, 4, 2, 0, _, 2, 4, 5, _, 4, 2, 0, _, 4, 5, 7, _, 5, 4, 2, _, 4, 2, 0, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 43,
    chords: [0, 7, 0, 7],
    scale: MAJOR,
    bassCutoff: 580,
    leadCutoff: 2200,
    swing: 0.08,
    leadOctave: 2,
    leadLevel: 0.45,
    pad: false,
    stab: '..x...x...x...x.',
    stabWave: 'triangle',
    stabCutoff: 1900,
    stabLevel: 0.22,
    stabDur: 0.6,
    snareVoice: 'rim',
    bassDur: 1.0,
    leadDur: 1.1,
  },
  bachata: {
    kick: 'x...x...x..ox.x.',
    snare: '....o..o....o..o',
    hat: 'x.x.x.x.x.x.x.xx',
    perc: 'x..x..x.x..x..xx',
    percVoice: 'conga',
    bass: [0, _, 7, _, 0, _, 7, _, 5, _, 0, _, 7, _, 5, _],
    lead: [0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 6, 4, 2, 4, 0, _, 0, 3, 4, 7, 6, 4, 3, 2, 0, _, 2, 4, 2, 0, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 40,
    chords: [0, 5, 7, 5],
    scale: MINOR,
    bassCutoff: 520,
    leadCutoff: 2600,
    swing: 0.04,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: true,
    padWave: 'sine',
    padLevel: 0.12,
    padAttack: 0.2,
    padCutoff: 950,
    snareVoice: 'rim',
    bassDur: 1.1,
    leadDur: 0.9,
  },
  merengue: {
    kick: 'x...x...x...x...',
    snare: 'o.x.o.x.o.x.o.x.',
    hat: 'xxxxxxxxxxxxxxxx',
    perc: 'x.o.x.o.x.o.x.o.',
    percVoice: 'cowbell',
    bass: [0, _, 7, _, 0, _, 7, 5, 0, _, 7, _, 0, 4, 7, _],
    lead: [0, 4, 7, _, 5, 4, 2, _, 4, 5, 7, _, 6, 4, 2, _, 7, _, 5, 4, 2, _, 0, 2, 4, 5, 4, 2, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 45,
    chords: [0, 7, 0, 7],
    scale: MAJOR,
    bassCutoff: 750,
    leadCutoff: 2500,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.42,
    pad: false,
    stab: 'x..x..x...x.x...',
    stabWave: 'sawtooth',
    stabCutoff: 2300,
    stabLevel: 0.2,
    stabDur: 0.5,
    bassDur: 0.85,
    leadDur: 0.9,
  },
  samba: {
    kick: 'o...x...o...x...',
    snare: 'x.o.x.o.o.x.o.x.',
    hat: 'x.xxx.xxx.xxx.xx',
    perc: 'x..x..x...x.x..x',
    percVoice: 'clave',
    bass: [0, _, 7, 5, 0, _, _, 7, 0, _, 4, 7, 0, _, 7, _],
    lead: [4, 2, 0, _, 2, 4, 6, 4, 2, _, 0, 2, 4, 2, 0, _, 6, 4, 2, _, 4, 6, 7, 6, 4, 2, 0, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 41,
    chords: [0, 9, 2, 7],
    scale: MAJOR,
    bassCutoff: 620,
    leadCutoff: 2400,
    swing: 0.1,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: false,
    stab: '.x.x..x..x.x..x.',
    stabWave: 'triangle',
    stabCutoff: 2100,
    stabLevel: 0.2,
    stabDur: 0.5,
    chordSize: 4,
    snareVoice: 'rim',
    bassDur: 0.95,
    leadDur: 0.85,
  },
  fado: {
    kick: 'x.......o.......',
    snare: '',
    hat: '',
    perc: 'x...o...x...o...',
    percVoice: 'wood',
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 5, _, 7, _],
    lead: [0, 2, 3, 4, 6, 4, 3, 2, 0, _, 3, 2, 0, _, _, _, 4, 3, 2, 3, 4, 6, 7, 6, 4, 3, 2, 0, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 40,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 420,
    leadCutoff: 2100,
    swing: 0.06,
    leadOctave: 3,
    leadLevel: 0.44,
    pad: true,
    padWave: 'sine',
    padLevel: 0.12,
    padAttack: 0.35,
    padCutoff: 850,
    bassDur: 2.2,
    leadDur: 1.5,
    tremolo: 4,
    tremoloDepth: 0.28,
  },
  qawwali: {
    kick: 'x..o..x.o..o.x..',
    snare: '....x.......x...',
    hat: '',
    perc: 'x.x.x.x.x.x.x.x.',
    percVoice: 'conga',
    bass: [0, _, _, 0, 7, _, 0, _, 0, _, 5, _, 7, _, 0, _],
    lead: [0, 1, 2, 3, 4, 3, 2, 1, 0, _, 2, 4, 5, 4, 2, _, 4, 5, 6, 7, 6, 5, 4, 2, 3, 2, 1, 0, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 38,
    chords: [0, 0, 5, 0],
    scale: PHRYGIAN_DOM,
    bassCutoff: 520,
    leadCutoff: 1950,
    swing: 0.08,
    leadOctave: 2,
    leadLevel: 0.42,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.16,
    padAttack: 0.3,
    padCutoff: 950,
    padDetune: 14,
    snareVoice: 'clap',
    bassDur: 1.4,
    leadDur: 1.3,
    leadBend: 0.3,
  },
  rai: {
    kick: 'x...x..ox...x...',
    snare: '....x..o....x..o',
    hat: 'x.o.x.o.x.o.x.o.',
    perc: 'x.o.x.xx..o.x.o.',
    percVoice: 'conga',
    bass: [0, _, 0, 7, _, 0, 5, _, 0, _, 0, 7, _, 5, 3, _],
    lead: [0, 1, 2, 4, 2, 1, 0, _, 2, 4, 5, 4, 2, 1, 0, _, 4, 5, 6, 5, 4, 2, 1, 0, 2, 1, 0, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 39,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN_DOM,
    bassCutoff: 680,
    leadCutoff: 2100,
    swing: 0.1,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.12,
    padCutoff: 900,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDur: 1.0,
    leadDur: 1.2,
    leadBend: 0.35,
  },
  highlife: {
    kick: 'x...x...x...x...',
    snare: '....o..o....o...',
    hat: 'x.o.x.o.x.o.x.o.',
    perc: 'x..x..x...x.x...',
    percVoice: 'clave',
    bass: [0, _, 4, 7, _, 4, 0, _, 5, _, 0, 4, 7, _, 4, _],
    lead: [0, 1, 2, 4, 2, 1, 0, 1, 2, 4, 3, 2, 1, 0, _, _, 4, 3, 2, 4, 3, 1, 0, 2, 1, 0, _, 2, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 43,
    chords: [0, 5, 7, 5],
    scale: PENT_MAJOR,
    bassCutoff: 640,
    leadCutoff: 2600,
    swing: 0.06,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: false,
    stab: '..x...x...x...x.',
    stabWave: 'sawtooth',
    stabCutoff: 2100,
    stabLevel: 0.22,
    stabDur: 0.7,
    snareVoice: 'rim',
    bassDur: 1.0,
    leadDur: 0.9,
  },
  amapiano: {
    kick: 'x...x...x...x...',
    snare: '....o.......o...',
    hat: 'x.xxx.xxx.xxx.xx',
    perc: 'o.o.x.o.o.o.x.o.',
    percVoice: 'shaker',
    bass: [0, _, _, 0, _, _, 7, _, _, 0, _, 5, _, 0, _, _],
    lead: [0, _, _, 2, _, 4, _, _, 2, _, _, 0, _, _, _, _, 4, _, _, 2, _, 0, _, _, 3, _, 2, _, 0, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 34,
    chords: [0, 5, 9, 7],
    scale: DORIAN,
    bassCutoff: 420,
    leadCutoff: 1850,
    swing: 0.14,
    leadOctave: 3,
    leadLevel: 0.34,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.2,
    padAttack: 0.22,
    padCutoff: 1150,
    chordSize: 4,
    kickVoice: '808',
    snareVoice: 'rim',
    bassDur: 1.8,
    leadDur: 1.2,
  },
  kuduro: {
    kick: 'x..x..x.x..x..x.',
    snare: '..x...x...x.x..x',
    hat: 'x.o.x.o.x.o.x.o.',
    perc: 'x..x.x..x..x.x..',
    percVoice: 'clave',
    bass: [0, _, 0, _, 7, _, 5, _, 0, _, 3, _, 7, _, 0, _],
    lead: [0, _, 2, 0, 4, _, 2, 0, 5, _, 4, 2, 0, _, _, _, 4, _, 5, 4, 2, _, 0, 2, 4, _, 2, 0, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 36,
    chords: [0, 0, 5, 7],
    scale: MINOR,
    bassCutoff: 950,
    leadCutoff: 2800,
    swing: 0.04,
    leadOctave: 2,
    leadLevel: 0.48,
    pad: false,
    stab: 'x..x..x...x...x.',
    stabWave: 'sawtooth',
    stabCutoff: 2600,
    stabLevel: 0.24,
    stabDur: 0.5,
    kickVoice: '808',
    snareVoice: 'clap',
    bassDur: 0.75,
    leadDur: 0.75,
  },
  blackgaze: {
    kick: 'xoxoxoxoxoxoxoxo',
    snare: '..o.x..o..o.x..o',
    hat: 'xxxxxxxxxxxxxxxx',
    bass: [0, 0, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 3, 3, 3, 3],
    lead: [0, _, 2, _, 4, _, 5, _, 6, _, 5, _, 4, _, 2, _, 4, _, 5, _, 6, _, 4, _, 2, _, 0, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 8, 5, 3],
    scale: MINOR,
    bassCutoff: 980,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 3,
    leadLevel: 0.42,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.24,
    padAttack: 0.35,
    padCutoff: 1500,
    padDetune: 28,
    leadOctaveDouble: true,
    leadDetune: 14,
    bassDur: 1.0,
    leadDur: 2.2,
  },
  power_metal: {
    kick: 'x.xxx.xxx.xxx.xx',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, 0, 0, _, 0, 0, 0, _, 0, 0, 0, _, 5, _, 7, _],
    lead: [0, 2, 3, 4, 6, 4, 3, 2, 4, 6, 7, 6, 4, 3, 2, _, 0, 2, 4, 6, 7, 6, 4, 2, 3, 2, 0, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 8, 3, 10],
    scale: HARMONIC_MINOR,
    bassCutoff: 1150,
    leadCutoff: 2800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.14,
    padAttack: 0.12,
    padCutoff: 1300,
    leadOctaveDouble: true,
    bassDur: 0.7,
    leadDur: 0.9,
  },
  thrash_metal: {
    kick: 'xoxoxoxoxoxoxoxo',
    snare: '....x...x...x..o',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 3, 0, 0, 1, 0, 2],
    lead: [0, 1, 0, 2, 3, 2, 1, 0, 6, 5, 4, 3, 2, 1, 0, _, 0, 1, 2, 3, 4, 3, 2, 1, 5, 4, 3, 1, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 28,
    chords: [0, 0, 1, 3],
    scale: PHRYGIAN,
    bassCutoff: 1400,
    leadCutoff: 2600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.46,
    pad: false,
    bassDur: 0.65,
    leadDur: 0.75,
  },
  speed_garage: {
    kick: 'x...x...x...x...',
    snare: '....x.......x..o',
    hat: '.xO..xO..xO..xO.',
    bass: [0, _, 7, _, 0, _, 3, 5, _, 0, 7, _, 5, _, 3, _],
    lead: [0, _, _, 2, 4, _, _, 2, 0, _, 3, _, 2, _, _, _, 4, _, 3, _, 2, _, 0, _, 2, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 34,
    chords: [0, 3, 5, 7],
    scale: MINOR,
    bassCutoff: 620,
    leadCutoff: 2100,
    swing: 0.16,
    leadOctave: 2,
    leadLevel: 0.38,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.12,
    padCutoff: 950,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDetune: 18,
    bassDur: 1.2,
    leadDur: 1.1,
  },
  big_beat: {
    kick: 'x..o..x...x.o...',
    snare: '....x..o....x...',
    hat: 'x.x.x.O.x.x.x.O.',
    perc: 'o...o...o.o.o...',
    percVoice: 'cowbell',
    bass: [0, _, 0, 3, _, 0, 5, _, 0, _, 7, _, 5, 3, 0, _],
    lead: [0, _, 0, 2, 3, _, 2, 0, 4, _, 2, _, 0, _, _, _, 3, _, 4, 3, 2, _, 0, _, 2, _, 0, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 0, 3, 5],
    scale: PENT_MINOR,
    bassCutoff: 1150,
    leadCutoff: 2600,
    swing: 0.1,
    leadOctave: 2,
    leadLevel: 0.5,
    pad: false,
    stab: 'x.....x...x.....',
    stabWave: 'sawtooth',
    stabCutoff: 2400,
    stabLevel: 0.26,
    stabDur: 0.9,
    bassDetune: 12,
    bassDur: 0.95,
    leadDur: 0.9,
  },
  acid_techno: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    bass: [0, 0, 12, 0, 3, _, 12, 0, 5, 0, 12, 3, 7, 0, 10, 0],
    lead: [0, _, _, 3, _, _, 0, _, 5, _, _, 3, _, 0, _, _, 7, _, _, 5, _, 3, _, 0, _, _, _, _, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 33,
    chords: [0, 0, 0, 0],
    scale: MINOR,
    bassCutoff: 1450,
    leadCutoff: 2400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.36,
    pad: false,
    kickVoice: '909',
    snareVoice: 'clap',
    wobble: 1,
    bassDur: 0.65,
    leadDur: 0.6,
  },
  minimal_techno: {
    kick: 'x...x...x...x...',
    snare: '............o...',
    hat: '..o...x...o...x.',
    perc: '.o...o..o..o..o.',
    percVoice: 'wood',
    bass: [0, _, _, 0, _, _, _, _, 0, _, _, _, 0, _, 7, _],
    lead: [0, _, _, _, _, 2, _, _, _, _, _, 4, _, _, _, _, _, _, 2, _, _, _, _, _, 0, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'sine',
    root: 33,
    chords: [0, 0, 0, 0],
    scale: MINOR,
    bassCutoff: 360,
    leadCutoff: 1600,
    swing: 0.05,
    leadOctave: 3,
    leadLevel: 0.32,
    pad: false,
    kickVoice: '909',
    snareVoice: 'rim',
    bassDur: 0.9,
    leadDur: 0.5,
  },
  gabber: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 1, _],
    lead: [0, 1, 0, _, 2, 1, 0, _, 3, 2, 1, 0, 4, 3, 1, _, 0, 1, 0, _, 2, 1, 0, _, 5, 4, 3, 1, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 31,
    chords: [0, 0, 1, 0],
    scale: PHRYGIAN,
    bassCutoff: 1600,
    leadCutoff: 3200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.52,
    pad: false,
    stab: 'x...x...x...x..x',
    stabWave: 'sawtooth',
    stabCutoff: 2900,
    stabLevel: 0.28,
    stabDur: 0.6,
    kickVoice: 'gabber',
    snareVoice: 'clap',
    bassDur: 0.7,
    leadDur: 0.65,
  },
  breakcore: {
    kick: 'x..xx.o.x.o..x.x',
    snare: '..x..x.xx.x.x..x',
    hat: 'xoxoxoxoxoxoxoxo',
    bass: [0, _, 12, 0, _, 7, 0, _, 0, 12, _, 3, _, 0, 7, 12],
    lead: [0, 4, 2, 6, 0, 5, 3, 7, 2, 0, 6, 4, 3, 1, 5, 0, 4, 2, 7, 5, 1, 3, 6, 0, 2, 5, 4, 0, _, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 33,
    chords: [0, 3, 1, 6],
    scale: MINOR,
    bassCutoff: 1300,
    leadCutoff: 3000,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.44,
    pad: false,
    bassDetune: 24,
    leadBend: 1.5,
    bassDur: 0.55,
    leadDur: 0.5,
  },
  hardbass: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    bass: [_, _, 0, _, _, _, 0, _, _, _, 0, _, _, _, 7, _],
    lead: [0, 0, 2, _, 3, 2, 0, _, 0, 0, 4, _, 3, 2, 0, _, 5, 4, 3, _, 2, 0, 2, _, 3, 2, 0, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 36,
    chords: [0, 0, 3, 5],
    scale: MINOR,
    bassCutoff: 880,
    leadCutoff: 2500,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.48,
    pad: false,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDur: 0.7,
    leadDur: 0.7,
  },
  // ---- Phase S (20 new genres) ----
  koto: {
    kick: 'x.......o.......',
    snare: '',
    hat: '',
    perc: '....x.......o.x.',
    percVoice: 'wood',
    kickVoice: 'taiko',
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _],
    lead: [0, _, 1, _, 2, _, _, 4, 3, _, 2, _, 1, _, _, _, 2, _, 4, _, 3, _, 2, _, 1, _, 0, _, _, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 45,
    chords: [0, 0, 5, 0],
    scale: IN_SCALE,
    bassCutoff: 420,
    leadCutoff: 2600,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.72,
    pad: true,
    padWave: 'sine',
    padLevel: 0.25,
    padAttack: 0.2,
    padCutoff: 900,
    leadDur: 0.9,
    leadBend: 0.75,
  },
  taiko: {
    kick: 'x..ox.o.x.x.xo..',
    snare: '',
    hat: '',
    perc: 'o.x.o.x.o.xx.xo.',
    percVoice: 'taiko',
    kickVoice: 'taiko',
    bass: [0, _, _, _, 0, _, _, _, 0, _, 0, _, 7, _, _, _],
    lead: [0, _, _, _, 2, _, 3, _, 4, _, _, _, 2, _, _, _, 0, _, 2, _, 4, _, _, _, 3, _, 2, _, 0, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 33,
    chords: [0, 0, 0, 5],
    scale: IN_SCALE,
    bassCutoff: 320,
    leadCutoff: 1400,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.36,
    pad: false,
    bassDur: 1.4,
    leadDur: 1.8,
  },
  bhangra: {
    kick: 'x..x..x...x.x...',
    snare: '....x..o....x..o',
    hat: 'x.x.x.x.x.x.x.x.',
    perc: 'x.ox.xo.x.ox.xox',
    percVoice: 'conga',
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 0, 5, _, 7, _],
    lead: [0, 2, 3, 2, 4, _, 3, 2, 0, 2, 4, 5, 4, _, 2, _, 0, 3, 4, 5, 6, _, 4, 3, 2, 3, 4, 2, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 43,
    chords: [0, 0, 5, 0],
    scale: MIXO,
    bassCutoff: 650,
    leadCutoff: 2400,
    swing: 0,
    swing8: 0.14,
    leadOctave: 2,
    leadLevel: 0.56,
    pad: false,
    kickVoice: 'taiko',
    snareVoice: 'clap',
    bassDur: 0.75,
    leadDur: 0.9,
    leadBend: 0.5,
  },
  carnatic: {
    barSteps: 14,
    kick: 'x..o..x..o.x..',
    snare: '',
    hat: 'x.o.x.x.o.x.o.',
    perc: 'x.xo.xo.x.ox.o',
    percVoice: 'conga',
    bass: [0, _, _, _, _, _, 0, _, _, _, 7, _, _, _],
    lead: [0, 1, 2, 3, 4, 3, 2, 1, 0, _, 2, 4, 5, 4, 6, 5, 4, 3, 2, 1, 0, 2, 3, 4, 2, 1, 0, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 40,
    chords: [0, 0, 0, 0],
    scale: PHRYGIAN_DOM,
    bassCutoff: 360,
    leadCutoff: 2800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.62,
    pad: true,
    padWave: 'sine',
    padLevel: 0.3,
    padAttack: 0.3,
    padCutoff: 850,
    leadDur: 0.8,
    leadBend: 1,
  },
  gnawa: {
    barSteps: 12,
    kick: 'x..o..x..o..',
    snare: '',
    hat: '',
    perc: 'x.xx.xx.xx.x',
    percVoice: 'clank',
    bass: [0, _, 0, 3, _, 0, 5, _, 0, 7, _, 5],
    lead: [0, _, 2, 0, _, 3, 2, _, 0, 4, _, 3, 2, _, 0, 3, _, 2, 0, _, 1, 0, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 38,
    chords: [0, 0, 3, 0],
    scale: PENT_MINOR,
    bassCutoff: 480,
    leadCutoff: 1500,
    swing: 0.08,
    leadOctave: 1,
    leadLevel: 0.45,
    pad: false,
    kickVoice: 'taiko',
    bassDur: 1.1,
    leadDur: 1.0,
  },
  soukous: {
    kick: 'x...x...x...x...',
    snare: '..x...o...x...o.',
    hat: 'x.x.x.x.x.x.x.x.',
    perc: 'o.x.o.x.o.x.o.xx',
    percVoice: 'conga',
    stab: '..x..x...x..x...',
    stabWave: 'triangle',
    stabCutoff: 2600,
    stabLevel: 0.38,
    stabDur: 0.6,
    bass: [0, _, 4, 7, 0, _, 4, 7, 5, _, 9, 12, 7, _, 11, 7],
    lead: [0, 2, 4, 2, 5, 4, 2, 0, 4, 5, 6, 4, 2, 4, 0, _, 0, 2, 4, 6, 5, 4, 2, 4, 3, 2, 1, 2, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'square',
    root: 45,
    chords: [0, 5, 7, 5],
    scale: MAJOR,
    bassCutoff: 780,
    leadCutoff: 3000,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.56,
    pad: false,
    snareVoice: 'rim',
    bassDur: 0.75,
    leadDur: 0.65,
  },
  zydeco: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: 'x.oxx.oxx.oxx.ox',
    perc: 'o.xxo.xxo.xxo.xx',
    percVoice: 'shaker',
    bass: [0, _, 7, _, 0, _, 7, _, 5, _, 0, _, 7, _, 4, _],
    lead: [0, 2, 4, 2, 3, 2, 0, _, 4, 5, 4, 2, 0, _, _, _, 0, 2, 4, 6, 5, 4, 2, _, 3, 2, 0, 2, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 43,
    chords: [0, 0, 5, 7],
    scale: MIXO,
    bassCutoff: 600,
    leadCutoff: 2100,
    swing: 0,
    swing8: 0.2,
    leadOctave: 2,
    leadLevel: 0.58,
    pad: false,
    leadDetune: 12,
    bassDur: 0.8,
    leadDur: 0.85,
  },
  soca: {
    kick: 'x...x...x...x...',
    snare: '...x..o....x..o.',
    hat: 'x.O.x.O.x.O.x.O.',
    perc: 'x..x..x.o.x..x..',
    percVoice: 'cowbell',
    stab: '..x...x...x...x.',
    stabWave: 'sawtooth',
    stabCutoff: 2400,
    stabLevel: 0.34,
    stabDur: 0.7,
    bass: [0, _, 0, 7, _, 0, 4, _, 0, _, 0, 7, _, 5, 7, _],
    lead: [4, _, 2, 4, 5, _, 4, 2, 0, _, 2, 4, 2, _, _, _, 4, _, 6, 5, 4, _, 2, 0, 2, _, 4, 2, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 41,
    chords: [0, 5, 7, 5],
    scale: MAJOR,
    bassCutoff: 850,
    leadCutoff: 2900,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.55,
    pad: false,
    kickVoice: '909',
    snareVoice: 'rim',
    bassDur: 0.65,
    leadDur: 0.7,
  },
  forro: {
    kick: 'x..x..x...x..x..',
    snare: '..o...o...o...o.',
    hat: 'x.xx.xx.x.xx.xx.',
    perc: 'o.x.o.x.o.x.o.x.',
    percVoice: 'clank',
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 0, _, 5, 7, _],
    lead: [0, 2, 4, _, 2, 0, 2, 4, 5, _, 4, 2, 0, _, _, _, 2, 4, 6, _, 4, 2, 4, 5, 4, _, 2, 0, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'sawtooth',
    root: 43,
    chords: [0, 5, 7, 0],
    scale: MIXO,
    bassCutoff: 620,
    leadCutoff: 2200,
    swing: 0,
    swing8: 0.1,
    leadOctave: 2,
    leadLevel: 0.54,
    pad: false,
    kickVoice: 'taiko',
    leadDetune: 10,
    bassDur: 0.85,
    leadDur: 0.8,
  },
  rembetiko: {
    kick: 'x...o.x...o.x...',
    snare: '..o.....x...o...',
    hat: 'x.x.o.x.x.x.o.x.',
    perc: 'x..x..o.x..x..o.',
    percVoice: 'rim',
    bass: [0, _, 7, _, 0, _, 3, _, 5, _, 7, _, 0, _, _, _],
    lead: [0, 1, 2, 3, 4, _, 3, 2, 1, 0, 2, _, 4, 3, 2, _, 5, 4, 3, 2, 1, _, 0, 1, 2, 3, 4, 2, 0, _, _, _],
    bassWave: 'triangle',
    leadWave: 'triangle',
    root: 45,
    chords: [0, 5, 7, 0],
    scale: HARMONIC_MINOR,
    bassCutoff: 580,
    leadCutoff: 2500,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.6,
    pad: false,
    snareVoice: 'brush',
    bassDur: 1.0,
    leadDur: 0.6,
    leadBend: 0.6,
  },
  synthpop: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: 'x.O.x.O.x.O.x.O.',
    stab: 'x..x..x...x..x..',
    stabWave: 'sawtooth',
    stabCutoff: 1900,
    stabLevel: 0.28,
    stabDur: 0.75,
    bass: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 7, 12],
    lead: [4, _, 2, _, 0, _, 2, 4, 5, _, 4, _, 2, _, _, _, 4, _, 6, _, 4, _, 2, 0, 2, _, 4, _, 2, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 36,
    chords: [0, 9, 5, 7],
    scale: MAJOR,
    bassCutoff: 950,
    leadCutoff: 2800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.56,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.34,
    padAttack: 0.12,
    padCutoff: 1500,
    snareVoice: 'gated',
    leadDetune: 10,
    bassDur: 0.65,
  },
  italo_disco: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..O...O...O...O.',
    bass: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 3, 15, 7, 19],
    lead: [0, 2, 4, 6, 4, 2, 4, _, 5, 4, 2, 0, 2, 4, _, _, 4, 5, 6, 4, 2, 0, 2, _, 3, 2, 1, 2, 4, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 36,
    chords: [0, 8, 10, 7],
    scale: MINOR,
    bassCutoff: 1100,
    leadCutoff: 3100,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.58,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.28,
    padCutoff: 1600,
    kickVoice: '909',
    snareVoice: 'clap',
    bassDur: 0.55,
    leadDur: 0.7,
    leadDetune: 12,
  },
  future_bass: {
    kick: 'x.....x...x.....',
    snare: '........x.......',
    hat: 'x.xxx.xxx.xxx.xx',
    stab: 'x..x..x...x.x...',
    stabWave: 'sawtooth',
    stabCutoff: 2800,
    stabLevel: 0.48,
    stabDur: 2.2,
    bass: [0, _, _, _, _, _, 0, _, _, _, 7, _, _, _, _, _],
    lead: [4, _, _, 6, 5, _, 4, _, 2, _, _, 4, 0, _, _, _, 4, _, 6, _, 7, _, 6, _, 4, _, 2, _, 4, _, _, _],
    bassWave: 'sine',
    leadWave: 'square',
    root: 36,
    chords: [0, 8, 5, 10],
    scale: MAJOR,
    chordSize: 4,
    bassCutoff: 300,
    leadCutoff: 3200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.48,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.42,
    padDetune: 18,
    padCutoff: 2200,
    kickVoice: '808',
    snareVoice: 'clap',
    leadBend: 1.5,
    bassDur: 1.8,
    leadDur: 0.85,
  },
  liquid_dnb: {
    kick: 'x.........x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.O.',
    bass: [0, _, _, _, _, _, _, _, 0, _, _, _, 7, _, 5, _],
    lead: [4, _, _, 2, 0, _, _, _, 2, _, 4, _, 5, _, 4, _, 2, _, _, 0, 2, _, 4, _, 6, _, 4, _, 2, _, _, _],
    bassWave: 'sine',
    leadWave: 'triangle',
    root: 36,
    chords: [0, 5, 8, 3],
    scale: MINOR,
    chordSize: 4,
    bassCutoff: 340,
    leadCutoff: 2100,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.52,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.48,
    padAttack: 0.25,
    padCutoff: 1400,
    padDetune: 10,
    bassDur: 3.0,
    leadDur: 2.2,
  },
  jungle: {
    kick: 'x..o......x.o...',
    snare: '....x..o.x..x..o',
    hat: 'xoxoxoxoxoxoxoxo',
    perc: '..o...x...o...x.',
    percVoice: 'rim',
    stab: 'x.........x.....',
    stabWave: 'triangle',
    stabCutoff: 1500,
    stabLevel: 0.28,
    stabDur: 1.4,
    bass: [0, _, _, _, 0, _, _, 7, _, _, 5, _, _, _, 3, _],
    lead: [0, _, _, _, _, _, 2, _, 4, _, _, _, _, _, _, _, 3, _, _, _, 2, _, _, _, 0, _, _, _, _, _, _, _],
    bassWave: 'sine',
    leadWave: 'square',
    root: 33,
    chords: [0, 0, 3, 5],
    scale: MINOR,
    bassCutoff: 260,
    leadCutoff: 1600,
    swing: 0.04,
    leadOctave: 2,
    leadLevel: 0.34,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.22,
    padCutoff: 950,
    kickVoice: '808',
    bassDur: 2.6,
  },
  dub_techno: {
    kick: 'x...x...x...x...',
    snare: '',
    hat: '..o...O...o...O.',
    perc: '...x...o...x...o',
    percVoice: 'shaker',
    stab: '..x...o...x.....',
    stabWave: 'sawtooth',
    stabCutoff: 900,
    stabLevel: 0.36,
    stabDur: 1.6,
    bass: [0, _, _, 0, _, _, 0, _, _, _, 7, _, 0, _, _, _],
    lead: [],
    bassWave: 'sine',
    leadWave: 'sine',
    root: 36,
    chords: [0, 0, 3, 0],
    scale: MINOR,
    chordSize: 4,
    bassCutoff: 240,
    leadCutoff: 800,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0,
    pad: true,
    padWave: 'triangle',
    padLevel: 0.35,
    padAttack: 0.3,
    padCutoff: 650,
    tremolo: 1.5,
    tremoloDepth: 0.55,
    kickVoice: '909',
    bassDur: 1.1,
  },
  melodeath: {
    kick: 'xoxoxoxoxoxoxoxo',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: [0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 5, 5, 7, 7],
    lead: [0, 2, 4, 2, 5, 4, 2, 0, 4, 5, 6, 5, 4, 2, 0, _, 0, 2, 3, 5, 4, 3, 2, 0, 2, 4, 6, 4, 3, 2, 0, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 33,
    chords: [0, 8, 5, 7],
    scale: HARMONIC_MINOR,
    bassCutoff: 1100,
    leadCutoff: 2700,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.54,
    leadOctaveDouble: true,
    leadDetune: 12,
    pad: false,
    bassDur: 0.65,
    leadDur: 0.8,
  },
  sludge: {
    kick: 'x..o..x.....x...',
    snare: '........x.......',
    hat: 'x...x...x...O...',
    stab: 'x.....x.....x...',
    stabWave: 'sawtooth',
    stabCutoff: 900,
    stabLevel: 0.4,
    stabDur: 2.5,
    bass: [0, _, _, 0, _, _, 0, _, _, _, _, _, 3, _, 1, _],
    lead: [0, _, _, _, 2, _, _, _, 1, _, _, _, 0, _, _, _, 3, _, _, _, 2, _, _, _, 1, _, _, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 28,
    chords: [0, 0, 3, 1],
    scale: PHRYGIAN,
    bassCutoff: 650,
    leadCutoff: 1100,
    swing: 0,
    leadOctave: 1,
    leadLevel: 0.48,
    bassDetune: 20,
    leadDetune: 16,
    pad: true,
    padWave: 'sawtooth',
    padLevel: 0.25,
    padCutoff: 520,
    bassDur: 2.4,
    leadDur: 2.6,
  },
  mathcore: {
    barSteps: 14,
    kick: 'x.xx..x.x..xx.',
    snare: '.x..x..x..x..x',
    hat: 'xoxoxoxoxoxoxo',
    perc: 'x..x.x..x.x..x',
    percVoice: 'clank',
    stab: 'x..x..x..x..x.',
    stabWave: 'sawtooth',
    stabCutoff: 2400,
    stabLevel: 0.36,
    stabDur: 0.45,
    bass: [0, _, 1, 0, _, 6, _, 0, 3, _, 1, _, 0, _],
    lead: [0, 6, 1, _, 5, 0, 4, _, 2, 6, 1, 3, 0, _, 6, 2, 5, 1, 4, 0, _, 3, 6, 1, 5, 2, 0, _],
    bassWave: 'sawtooth',
    leadWave: 'square',
    root: 31,
    chords: [0, 1, 6, 3],
    scale: PHRYGIAN,
    bassCutoff: 1400,
    leadCutoff: 3200,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.46,
    pad: false,
    snareVoice: 'clank',
    bassDur: 0.45,
    leadDur: 0.45,
  },
  noise_rock: {
    kick: 'x...x.x.x...x...',
    snare: '....x.......x..o',
    hat: 'x.x.x.x.x.x.x.O.',
    perc: '..x...o...x...x.',
    percVoice: 'clank',
    bass: [0, 0, 0, _, 3, 3, 0, _, 0, 0, 6, _, 5, 5, 1, _],
    lead: [6, _, 5, 4, _, 6, _, 1, 0, _, _, 6, 4, _, 2, _, 5, _, 6, _, 1, _, 0, _, 4, 3, 1, _, 0, _, _, _],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    root: 36,
    chords: [0, 0, 6, 1],
    scale: PHRYGIAN,
    bassCutoff: 1350,
    leadCutoff: 3100,
    swing: 0,
    leadOctave: 2,
    leadLevel: 0.5,
    bassDetune: 28,
    leadDetune: 26,
    pad: false,
    snareVoice: 'clank',
    bassDur: 0.7,
    leadDur: 0.75,
  },
};

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** Reads a hit lane character; lanes loop on their own length and an empty lane is silent. */
function lane(str: string, i: number): string {
  return str.length ? str[i % str.length] : '.';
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
  private analyser: AnalyserNode | null = null;
  private spectrumBuf: Uint8Array<ArrayBuffer> | null = null;

  private genre: ParentGenreId = 'electronic';
  private musicEnabled = true;
  private lastScheduledStep = Number.NEGATIVE_INFINITY;
  private intensity = 1;
  /**
   * Phase layers. Defaults = full mix (drums + bass + chords + lead) so callers that never call
   * `setIntensity(phase)` keep the complete arrangement; drive/sparkle are opt-in extras.
   */
  private layers = { chords: true, lead: true, drive: false, sparkle: false, sparse: false };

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
    this.analyser = null;
    this.spectrumBuf = null;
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

    if (typeof ctx.createAnalyser === 'function') {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      master.connect(analyser);
      this.analyser = analyser;
      this.spectrumBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    } else {
      this.analyser = null;
      this.spectrumBuf = null;
    }
  }

  /** Return real-time FFT magnitude bins (0..255, length 32), or null when unavailable/uninitialized. */
  public getSpectrum(): Uint8Array | null {
    if (!this.analyser || !this.spectrumBuf) return null;
    this.analyser.getByteFrequencyData(this.spectrumBuf);
    return this.spectrumBuf;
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

  /**
   * Dynamic phase layering.
   * - `INTRO`: sparse drums + bass · `VERSE`: + chords/pads · `CHORUS`/`BRIDGE`: + lead melody
   * - `MINIBOSS`/`FINAL_BOSS`/`ENCORE`: + driving percussion & overdrive pulse
   * - `feverActive`: + shimmering high-octave sparkle arp
   * A plain number (legacy 0..2 density) restores the full mix with that hat/lead density.
   */
  setIntensity(phase: SongPhase | number, feverActive = false): void {
    if (typeof phase === 'number') {
      this.intensity = Number.isFinite(phase) ? Math.max(0, Math.min(2, phase)) : 1;
      this.layers = { chords: true, lead: true, drive: false, sparkle: feverActive, sparse: false };
      return;
    }
    const boss = phase === 'MINIBOSS' || phase === 'FINAL_BOSS' || phase === 'ENCORE';
    const intro = phase === 'INTRO';
    const known = intro || boss || phase === 'VERSE' || phase === 'CHORUS' || phase === 'BRIDGE';
    if (!known) {
      this.intensity = 1;
      this.layers = { chords: true, lead: true, drive: false, sparkle: feverActive, sparse: false };
      return;
    }
    this.intensity = boss ? 1.5 : 1;
    this.layers = {
      chords: !intro,
      lead: !intro && phase !== 'VERSE',
      drive: boss,
      sparkle: feverActive === true,
      sparse: intro,
    };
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
      let swingDelay = step % 2 === 1 ? pattern.swing * stepDur : 0;
      // 8th-note shuffle: push the off-beat 8th (and its trailing 16th) toward the triplet.
      if (pattern.swing8 && step % 4 >= 2) swingDelay += pattern.swing8 * 2 * stepDur * (step % 4 === 2 ? 1 : 0.5);
      const stepSongTime = clock.getTimeOfBeat(step / 4) + swingDelay;
      const when = ctx.currentTime + Math.max(0, stepSongTime - songNow);
      this.playStep(pattern, step, when, stepDur);
    }
    this.lastScheduledStep = Math.max(this.lastScheduledStep, lastStepToSchedule);
  }

  private playStep(p: GenrePattern, step: number, when: number, stepDur: number): void {
    const barSteps = Math.max(1, p.barSteps ?? 16);
    const s = step % barSteps;
    const bar = Math.floor(step / barSteps);
    const chord = p.chords.length ? p.chords[bar % p.chords.length] : 0;
    const bus = this.musicBus;
    if (!bus) return;

    const L = this.layers;
    const beatStep = s % 4 === 0;

    // ---- drums (INTRO = sparse: ghost notes and the extra perc lane drop out)
    const k = lane(p.kick, s);
    const kickHit = k === 'x' || (k === 'o' && !L.sparse);
    if (kickHit) this.kick(when, k === 'x' ? 1 : 0.6, bus, p.kickVoice ?? 'sine');
    else if (L.drive && beatStep) this.kick(when, 0.75, bus, p.kickVoice ?? 'sine');
    const sn = lane(p.snare, s);
    if (sn === 'x' || (sn === 'o' && !L.sparse)) this.snare(when, sn === 'x' ? 0.8 : 0.4, bus, p.snareVoice ?? 'snare');
    const h = lane(p.hat, s);
    if (h === 'x' || h === 'O' || (h === 'o' && !L.sparse)) {
      this.hat(when, h === 'O' ? 0.22 : 0.04, h === 'o' ? 0.12 : 0.2, bus);
    } else if (L.drive) {
      // Driving boss percussion: relentless 16th hats even on hat-less genres.
      this.hat(when, 0.025, s % 2 === 1 ? 0.09 : 0.06, bus);
    } else if (this.intensity > 1.3 && s % 2 === 1 && p.hat.length > 0) {
      this.hat(when, 0.03, 0.08, bus);
    }
    if (p.perc && p.percVoice && !L.sparse) {
      const pc = lane(p.perc, s);
      if (pc === 'x' || pc === 'o') this.perc(when, pc === 'x' ? 1 : 0.55, bus, p.percVoice);
    }
    if (L.drive) {
      // Overdrive pulse: gritty 8th-note octave saw + a crash every other downbeat.
      if (s % 2 === 0) {
        this.tone(midiToFreq(p.root + 12 + chord), when, stepDur * 0.6, 'sawtooth', 0.07, 1800, bus, 12, 0.002);
      }
      if (s === 0 && bar % 2 === 0) this.noise(when, 0.6, 0.12, 'highpass', 5000, bus);
      if (s === barSteps - 2 && bar % 4 === 3) this.snare(when, 0.5, bus, 'snare');
    }

    const trem = p.tremolo ? { rate: p.tremolo / (stepDur * 4), depth: p.tremoloDepth ?? 0.6 } : undefined;

    const b = p.bass.length ? p.bass[s % p.bass.length] : null;
    if (b !== null && b !== undefined) {
      const dur = stepDur * (p.bassDur ?? 0.9);
      const lfo = p.wobble ? { rate: p.wobble / (stepDur * 4), depth: p.bassCutoff * 1.8 } : undefined;
      this.tone(midiToFreq(p.root + chord + b), when, dur, p.bassWave, 0.32, p.bassCutoff * (lfo ? 2 : 1), bus, p.bassDetune ?? 0, 0.005, lfo);
    }

    if (L.lead && this.intensity >= 0.5 && p.lead.length) {
      const l = p.lead[step % p.lead.length];
      if (l !== null && l !== undefined) {
        const midi = p.root + 12 * p.leadOctave + chord + this.degree(p.scale, l);
        const dur = stepDur * (p.leadDur ?? 1.6);
        const fx = { trem, bend: p.leadBend };
        const level = 0.12 * p.leadLevel;
        this.tone(midiToFreq(midi), when, dur, p.leadWave, level, p.leadCutoff, bus, p.leadDetune ?? 6, 0.005, undefined, fx);
        if (p.leadOctaveDouble) {
          this.tone(midiToFreq(midi + 12), when, dur, p.leadWave, level * 0.55, p.leadCutoff * 1.5, bus, p.leadDetune ?? 6, 0.005, undefined, fx);
        }
      }
    }

    if (L.sparkle) {
      // Fever sparkle: high-octave chord-tone arp — 16ths on straight grooves, 8ths on swung/odd ones.
      const dense = !p.swing && !p.swing8 && barSteps === 16;
      if (dense || s % 2 === 0) {
        const tones = this.chordTones(p, chord);
        const n = dense ? step : step >> 1;
        const len = Math.max(1, tones.length);
        const iv = tones[n % len] + 12 * (Math.floor(n / len) % 2);
        let midi = p.root + 36 + chord + iv;
        while (midi > 100) midi -= 12;
        this.tone(midiToFreq(midi), when, stepDur * 0.7, 'triangle', 0.035, 7000, bus, 7, 0.002);
      }
    }

    if (p.stab && L.chords) {
      const st = lane(p.stab, s);
      if (st === 'x' || st === 'o') {
        const base = p.root + 12 + chord;
        const level = (p.stabLevel ?? 0.05) * (st === 'x' ? 1 : 0.6);
        const dur = stepDur * (p.stabDur ?? 0.8);
        for (const iv of this.chordTones(p, chord)) {
          this.tone(midiToFreq(base + iv), when, dur, p.stabWave ?? 'square', level, p.stabCutoff ?? 2000, bus, 3, 0.003, undefined, { trem });
        }
      }
    }

    if (p.pad && s === 0 && L.chords) {
      const base = p.root + 12 + chord;
      const wave = p.padWave ?? 'triangle';
      const level = p.padLevel ?? 0.035;
      const cutoff = p.padCutoff ?? 1200;
      const attack = p.padAttack ?? 0.3;
      for (const iv of this.chordTones(p, chord)) {
        const detune = p.padDetune ?? (wave === 'sawtooth' ? 8 : 0);
        this.tone(midiToFreq(base + iv), when, stepDur * (barSteps - 1), wave, level, cutoff, bus, detune, attack, undefined, { trem });
      }
    }
  }

  /**
   * Chord intervals (relative to root + chord offset) for pads/stabs. Uses an explicit voicing if
   * given, otherwise stacks diatonic thirds from the scale (so ii/V/vi etc. get the right quality).
   */
  private chordTones(p: GenrePattern, chord: number): number[] {
    if (p.voicing && p.voicing.length) return p.voicing;
    const size = Math.max(2, Math.min(5, p.chordSize ?? 3));
    const sc = p.scale;
    const pc = ((chord % 12) + 12) % 12;
    const idx = sc.indexOf(pc);
    if (idx < 0 || sc.length < 5) {
      const major = sc === MAJOR || sc === MIXO || sc === PENT_MAJOR;
      const triad = [0, major ? 4 : 3, 7];
      return size >= 4 ? [...triad, major ? 11 : 10] : triad;
    }
    const rootSemi = sc[idx];
    const out: number[] = [];
    for (let k = 0; k < size; k++) out.push(this.degree(sc, idx + 2 * k) - rootSemi);
    return out;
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

  private kick(when: number, vel: number, out: AudioNode, voice: KickVoice = 'sine'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // [start Hz, end Hz, pitch-drop time, decay, wave, peak]
    const spec: Record<KickVoice, [number, number, number, number, Wave, number]> = {
      sine: [150, 42, 0.12, 0.28, 'sine', 0.9],
      '909': [190, 48, 0.07, 0.32, 'sine', 1],
      '808': [120, 38, 0.18, 0.7, 'sine', 0.95],
      gabber: [260, 46, 0.09, 0.3, 'square', 0.55],
      taiko: [110, 58, 0.2, 0.6, 'sine', 1],
      chip: [220, 50, 0.06, 0.12, 'triangle', 0.8],
    };
    const [f0, f1, drop, decay, wave, peak] = spec[voice] ?? spec.sine;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f0, when);
    o.frequency.exponentialRampToValueAtTime(f1, when + drop);
    this.env(g, when, peak * vel, 0.002, decay);
    if (voice === 'gabber') {
      // Overdriven, low-passed square: that distorted Rotterdam "doof".
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      f.Q.value = 6;
      o.connect(f).connect(g).connect(out);
    } else {
      o.connect(g).connect(out);
    }
    o.start(when);
    o.stop(when + decay + 0.05);
    if (voice === '909') this.noise(when, 0.012, 0.25 * vel, 'highpass', 3000, out);
    if (voice === 'taiko') this.noise(when, 0.25, 0.3 * vel, 'lowpass', 500, out, 120);
    if (voice === 'gabber') this.noise(when, 0.03, 0.2 * vel, 'bandpass', 2500, out);
  }

  private perc(when: number, vel: number, out: AudioNode, voice: PercVoice): void {
    switch (voice) {
      case 'clave':
        this.tone(2500, when, 0.035, 'sine', 0.18 * vel, 6000, out);
        break;
      case 'cowbell':
        this.tone(540, when, 0.14, 'square', 0.06 * vel, 2500, out);
        this.tone(800, when, 0.14, 'square', 0.05 * vel, 2500, out);
        break;
      case 'shaker':
        this.noise(when, 0.05, 0.1 * vel, 'highpass', 6000, out);
        break;
      case 'conga':
        this.sweep('sine', 340, 290, 0.16, 0.25 * vel, when, out);
        break;
      case 'tom':
        this.sweep('sine', 190, 105, 0.22, 0.4 * vel, when, out);
        this.noise(when, 0.04, 0.08 * vel, 'lowpass', 1500, out);
        break;
      case 'wood':
        this.tone(1250, when, 0.04, 'triangle', 0.2 * vel, 4000, out);
        this.noise(when, 0.015, 0.1 * vel, 'bandpass', 2200, out);
        break;
      case 'clank':
        this.metal(when, 0.12, 0.09 * vel, out);
        break;
      case 'crackle':
        this.noise(when, 0.008, 0.06 * vel, 'highpass', 4000, out);
        this.noise(when + 0.03, 0.006, 0.04 * vel, 'highpass', 5000, out);
        break;
      case 'rim':
        this.tone(1700, when, 0.025, 'triangle', 0.12 * vel, 5000, out);
        this.noise(when, 0.02, 0.1 * vel, 'bandpass', 3000, out);
        break;
      case 'taiko':
        this.kick(when, vel, out, 'taiko');
        break;
    }
  }

  /** Inharmonic square cluster through a bandpass — anvil / sheet-metal clank. */
  private metal(when: number, decay: number, peak: number, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400;
    f.Q.value = 3;
    const g = ctx.createGain();
    this.env(g, when, peak, 0.001, decay);
    f.connect(g).connect(out);
    for (const hz of [317, 447, 811, 1213]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(hz, when);
      o.connect(f);
      o.start(when);
      o.stop(when + decay + 0.05);
    }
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

  private snare(when: number, vel: number, out: AudioNode, voice: SnareVoice = 'snare'): void {
    switch (voice) {
      case 'clap':
        // Three staggered bursts + a tail = classic drum-machine clap.
        for (let i = 0; i < 3; i++) this.noise(when + i * 0.011, 0.02, 0.35 * vel, 'bandpass', 1500, out);
        this.noise(when + 0.033, 0.14, 0.3 * vel, 'bandpass', 1300, out);
        break;
      case 'rim':
        this.tone(1700, when, 0.03, 'triangle', 0.18 * vel, 5000, out);
        this.noise(when, 0.025, 0.12 * vel, 'bandpass', 3200, out);
        break;
      case 'clank':
        this.metal(when, 0.18, 0.12 * vel, out);
        this.noise(when, 0.12, 0.3 * vel, 'highpass', 2000, out);
        break;
      case 'brush':
        this.noise(when, 0.12, 0.18 * vel, 'bandpass', 3500, out);
        break;
      case 'chip':
        this.noise(when, 0.09, 0.4 * vel, 'highpass', 2500, out);
        break;
      case 'gated':
        // Big 80s gated-reverb snare: loud body that cuts off abruptly.
        this.noise(when, 0.32, 0.5 * vel, 'highpass', 900, out);
        this.tone(180, when, 0.1, 'triangle', 0.3 * vel, 3000, out);
        break;
      default:
        this.noise(when, 0.16, 0.45 * vel, 'highpass', 1200, out);
        this.tone(190, when, 0.08, 'triangle', 0.25 * vel, 3000, out);
    }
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
    lfo?: { rate: number; depth: number },
    fx?: { trem?: { rate: number; depth: number }; bend?: number },
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, when);
    f.Q.value = lfo ? 8 : 3;
    this.env(g, when, peak, attack, Math.max(0.03, dur));
    const end = when + attack + dur + 0.05;
    const trem = fx?.trem;
    if (trem && Number.isFinite(trem.rate) && trem.rate > 0 && trem.depth > 0) {
      // Amplitude tremolo (surf spring amp / Rhodes): gain swings between 1-depth and 1.
      const depth = Math.min(1, trem.depth);
      const tg = ctx.createGain();
      tg.gain.value = 1 - depth / 2;
      const mod = ctx.createOscillator();
      const modDepth = ctx.createGain();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(trem.rate, when);
      modDepth.gain.value = depth / 2;
      mod.connect(modDepth).connect(tg.gain);
      mod.start(when);
      mod.stop(end);
      f.connect(tg).connect(g).connect(out);
    } else {
      f.connect(g).connect(out);
    }
    if (lfo && Number.isFinite(lfo.rate) && lfo.rate > 0) {
      // Filter wobble (dubstep "wub").
      const mod = ctx.createOscillator();
      const depth = ctx.createGain();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(lfo.rate, when);
      depth.gain.value = lfo.depth;
      mod.connect(depth).connect(f.frequency);
      mod.start(when);
      mod.stop(when + attack + dur + 0.05);
    }
    const voices = detuneCents ? [-detuneCents, detuneCents] : [0];
    for (const dt of voices) {
      const o = ctx.createOscillator();
      o.type = wave;
      if (fx?.bend) {
        // Pitch scoop into the note (hyperpop glitch / shamisen suri).
        o.frequency.setValueAtTime(Math.max(1, freq * Math.pow(2, fx.bend / 12)), when);
        o.frequency.exponentialRampToValueAtTime(Math.max(1, freq), when + Math.min(0.06, dur * 0.5));
      } else {
        o.frequency.setValueAtTime(freq, when);
      }
      o.detune.value = dt;
      o.connect(f);
      o.start(when);
      o.stop(end);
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
