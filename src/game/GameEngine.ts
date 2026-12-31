import { BeatClock, PERFECT_WINDOW_MS } from '../audio/BeatClock';
import { GENRES } from '../data/genres';
import {
  CASTLE_MAX_HEIGHT,
  CASTLE_MAX_WIDTH,
  CastleTerrain,
} from './CastleTerrain';
import type { WorldBiomeId } from './WorldBiomes';
import { SUBGENRES } from '../data/subgenres';
import { ENEMIES_BY_GENRE, BOSSES_BY_GENRE } from '../data/enemies';
import { UPGRADES } from '../data/upgrades';
import { CHARACTERS, type PlayableCharacter, type PlayableCharacterId, type WeaponStyle } from '../data/characters';
import { findActiveSynergies, type SynergyDefinition, type SynergyStatBonuses } from '../data/synergies';
import { computeMetaBonuses, type MetaBonuses } from '../data/metaShop';
import { MUTATOR_MAP, computeMutatorMultipliers, type MutatorId, type MutatorMultipliers } from '../data/mutators';
import type {
  ArenaCrate,
  ArenaObjectsView,
  BeatJudgment,
  BeatShrine,
  BossChest,
  FloorPattern,
  StageProp,
  StagePropKind,
  StyleRank,
  EnemyDefinition,
  EnemyEntity,
  FloatingText,
  GameSettings,
  GameStateSnapshot,
  GenreDefinition,
  HazardZone,
  ParentGenreId,
  Particle,
  Pickup,
  PlayerState,
  Projectile,
  RunCarryOver,
  RunSummary,
  SongPhase,
  SongTimelineMarker,
  SongTimelineView,
  SongTrack,
  SubgenreId,
  SubgenreModifier,
  UpgradeDefinition,
  UpgradeEffectType,
} from '../types/game';

// =====================================================================================
// Constants
// =====================================================================================

/** Visible arena (canvas / viewport) size in logical pixels. */
export const ARENA_WIDTH = 800;
export const ARENA_HEIGHT = 540;
/** Scrolling playfield the camera follows the player across. */
export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 1080;

export const BREAK_BURST_COST = 100;
const MAX_GROOVE = 100;
const PLAYER_BASE_SPEED = 210;
const PLAYER_BASE_HP = 100;
const PLAYER_RADIUS = 14;
const BASE_ATTACK_DAMAGE = 16;
const BASE_ATTACK_ARC = (110 * Math.PI) / 180;
const BASE_ATTACK_RANGE = 86;
const ATTACK_COOLDOWN = 0.12;
const ATTACK_ANIM_TIME = 0.18;
const DASH_COOLDOWN = 0.95;
const DASH_TIME = 0.18;
const DASH_SPEED = 720;
const HURT_INVULN = 0.95;
const BREAK_BURST_RADIUS = 280;
const MAX_PARTICLES = 500;
const MAX_TEXTS = 60;
const MAX_ENEMY_PROJECTILES = 260;
const DEFAULT_DURATION_SEC = 180;

/** Base song-phase timings (seconds) for a full-length track. Scaled for short tracks. */
const PHASE_TIMES = { verse: 20, chorus: 55, miniboss: 90, finalBoss: 140 };

const JUDGMENT_MULT: Record<BeatJudgment, number> = { PERFECT: 1.5, GOOD: 1.15, OFF: 0.6 };
const JUDGMENT_GROOVE: Record<BeatJudgment, number> = { PERFECT: 12, GOOD: 6, OFF: 0 };
const JUDGMENT_COLOR: Record<BeatJudgment, string> = { PERFECT: '#ffe14d', GOOD: '#5cf2ff', OFF: '#9a8fb0' };

// ---- Phase C: Style Rank / FEVER OVERDRIVE
export const STYLE_RANKS: readonly StyleRank[] = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
/** Minimum style score (0..100) for each rank, aligned with STYLE_RANKS. */
export const STYLE_THRESHOLDS: readonly number[] = [0, 20, 35, 50, 65, 78, 90];
export const STYLE_RANK_COLOR: Record<StyleRank, string> = {
  D: '#8a8aa0',
  C: '#5cf2ff',
  B: '#5dff8a',
  A: '#ff3fa4',
  S: '#ffb13d',
  SS: '#ffe14d',
  SSS: '#fff6a8',
};
const STYLE_RECENT = 16;
const STYLE_IDLE_GRACE = 1.5;
const STYLE_IDLE_DECAY = 12; // points per second after the grace window
const FEVER_RANK_INDEX = 4; // S
const FEVER_BASE_DURATION = 8;
const FEVER_COOLDOWN = 6;
/** Attack cadence boost while in FEVER (cooldown divided by this). */
export const FEVER_CADENCE_MULT = 1.35;
/** Score & XP multiplier while in FEVER. */
export const FEVER_REWARD_MULT = 2;
const FEVER_GOLD = '#ffd23f';

// ---- Phase E: interactive arena objects
export const CRATE_INITIAL_MIN = 4;
export const CRATE_INITIAL_MAX = 6;
export const CRATE_CAP = 10;
export const CRATE_TRICKLE_SEC = 18;
export const SHRINE_REQUIRED_HITS = 4;
export const SHRINE_RADIUS = 70;
export const SHRINE_LIFE_SEC = 35;
/** Respawn delay while CHORUS/BRIDGE continue without an active shrine. */
export const SHRINE_RESPAWN_SEC = 30;
export const SHRINE_ENCORE_SEC = 55;
export const SHRINE_CREDITS = 25;
export const SHRINE_HEAL = 15;
export const CHEST_CREDITS = 30;
export const CHEST_HEAL = 20;
export const CHEST_GROOVE = 50;
const CHEST_PICKUP_DELAY = 0.5;
const CRATE_CONFETTI = ['#ff3fa4', '#5cf2ff', '#ffe14d', '#5dff8a', '#c78bff', '#ffffff'];

const PROP_KINDS_BY_FLOOR: Record<FloorPattern, [StagePropKind, StagePropKind]> = {
  grid: ['speaker_stack', 'amp_wall'],
  circuit: ['amp_wall', 'speaker_stack'],
  neon_tile: ['speaker_stack', 'lantern'],
  checker: ['amp_wall', 'obelisk'],
  stripes: ['speaker_stack', 'obelisk'],
  lava: ['obelisk', 'amp_wall'],
  hex: ['obelisk', 'speaker_stack'],
  marble: ['obelisk', 'lantern'],
  mosaic: ['lantern', 'obelisk'],
  wood: ['lantern', 'speaker_stack'],
  tatami: ['lantern', 'obelisk'],
  cobble: ['lantern', 'amp_wall'],
  prism: ['obelisk', 'lantern'],
  cyber_hex: ['amp_wall', 'speaker_stack'],
  bamboo: ['lantern', 'obelisk'],
  vinyl_ring: ['speaker_stack', 'amp_wall'],
  stained_glass: ['obelisk', 'lantern'],
  circuit_gold: ['amp_wall', 'speaker_stack'],
  volcanic: ['obelisk', 'amp_wall'],
  starfield: ['lantern', 'obelisk'],
};

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * Deterministic genre-themed concert-stage dressing around the arena edges.
 * Same genre (id + floorPattern + palette) → identical layout every run.
 */
export function buildStageProps(genre: GenreDefinition, worldW = WORLD_WIDTH, worldH = WORLD_HEIGHT): StageProp[] {
  const [primary, secondary] = PROP_KINDS_BY_FLOOR[genre.floorPattern] ?? ['speaker_stack', 'amp_wall'];
  const pal = genre.palette;
  const rng = mulberry32(hashString(`${genre.id}|${genre.floorPattern}|${pal.accent}`));
  const props: StageProp[] = [];
  const add = (kind: StagePropKind, x: number, y: number, scale: number, alt: boolean) => {
    props.push({
      kind,
      x: Math.round(x),
      y: Math.round(y),
      scale,
      flip: x > worldW / 2,
      color: alt ? pal.highlight : pal.accent,
      accent: alt ? pal.accent : pal.highlight,
      seed: Math.floor(rng() * 1e6),
    });
  };
  const inset = 44;
  // Corners: the headline rigs.
  add(primary, inset, inset + 18, 1.25, false);
  add(primary, worldW - inset, inset + 18, 1.25, true);
  add(primary, inset, worldH - inset, 1.25, true);
  add(primary, worldW - inset, worldH - inset, 1.25, false);
  // Top edge (the "stage" side): alternating rigs with a little jitter.
  const topCount = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < topCount; i++) {
    const x = (worldW * (i + 1)) / (topCount + 1) + (rng() - 0.5) * 60;
    add(i % 2 === 0 ? secondary : primary, x, 34 + rng() * 10, 1, i % 2 === 1);
  }
  // Bottom edge + side midpoints.
  for (const fx of [0.33, 0.67]) add(secondary, worldW * fx + (rng() - 0.5) * 50, worldH - 26, 0.9, fx > 0.5);
  add(secondary, 26, worldH * (0.4 + rng() * 0.2), 0.9, false);
  add(secondary, worldW - 26, worldH * (0.4 + rng() * 0.2), 0.9, true);
  return props;
}

/** Base relic reroll charges every run gets for free. */
export const FREE_REROLLS = 1;
/** Base relic banish charges every run gets for free. */
export const FREE_BANISHES = 1;

export function styleRankFor(score: number): StyleRank {
  let idx = 0;
  for (let i = 0; i < STYLE_THRESHOLDS.length; i++) if (score >= STYLE_THRESHOLDS[i]) idx = i;
  return STYLE_RANKS[idx];
}

export interface CreditInputs {
  score: number;
  kills: number;
  bossesDefeated: number;
  victory: boolean;
  levelReached: number;
  /** Combined Remix Mutator credit multiplier (1 = none). */
  mutatorCreditMult?: number;
  /** Meta-shop Royalty Check multiplier (1 = none). */
  metaCreditMult?: number;
}

/** Beat Credits (¢) earned for a finished run. */
export function computeRunCredits(i: CreditInputs): number {
  const base =
    Math.max(0, i.score) / 400 +
    Math.max(0, i.kills) * 0.35 +
    Math.max(0, i.bossesDefeated) * 20 +
    Math.max(0, i.levelReached - 1) * 1.5 +
    (i.victory ? 50 : 0);
  const mult = Math.max(0, i.mutatorCreditMult ?? 1) * Math.max(0, i.metaCreditMult ?? 1);
  return Math.max(0, Math.round(base * mult));
}

type SynergyTotals = Required<SynergyStatBonuses>;
const ZERO_SYNERGY: SynergyTotals = {
  damagePct: 0,
  critMult: 0,
  grooveGainPct: 0,
  rangePct: 0,
  extraOrbitals: 0,
  lifestealPct: 0,
  feverDurationPct: 0,
};

interface PhaseConfig {
  spawnEveryBeats: number;
  perSpawn: number;
  cap: number;
  tierWeights: [number, number, number];
  modChance: number;
}

const PHASE_CONFIG: Record<SongPhase, PhaseConfig> = {
  INTRO: { spawnEveryBeats: 3, perSpawn: 1, cap: 6, tierWeights: [1, 0, 0], modChance: 0.15 },
  VERSE: { spawnEveryBeats: 2, perSpawn: 1, cap: 14, tierWeights: [0.8, 0.2, 0], modChance: 0.3 },
  CHORUS: { spawnEveryBeats: 1, perSpawn: 2, cap: 30, tierWeights: [0.5, 0.35, 0.15], modChance: 0.55 },
  MINIBOSS: { spawnEveryBeats: 4, perSpawn: 1, cap: 10, tierWeights: [0.7, 0.3, 0], modChance: 0.4 },
  BRIDGE: { spawnEveryBeats: 2, perSpawn: 2, cap: 22, tierWeights: [0.4, 0.4, 0.2], modChance: 0.55 },
  FINAL_BOSS: { spawnEveryBeats: 4, perSpawn: 2, cap: 14, tierWeights: [0.5, 0.3, 0.2], modChance: 0.5 },
  ENCORE: { spawnEveryBeats: 1, perSpawn: 3, cap: 45, tierWeights: [0.2, 0.4, 0.4], modChance: 0.7 },
};

// =====================================================================================
// Public types
// =====================================================================================

export type BehaviorTag = SubgenreModifier['behaviorTag'];

/** Any object with these optional methods (e.g. SynthEngine) can receive game SFX. */
export interface GameAudioHooks {
  playSlash?(judgment: BeatJudgment): void;
  playHit?(): void;
  playPlayerHurt?(): void;
  playDash?(): void;
  playBreakBurst?(): void;
  playLevelUp?(): void;
  playBossSpawn?(): void;
}

export type GameEvent =
  | { type: 'start' }
  | { type: 'beat'; beatIndex: number }
  | { type: 'judgment'; judgment: BeatJudgment; combo: number; errorMs: number }
  | { type: 'miss' }
  | { type: 'phase_change'; phase: SongPhase }
  | { type: 'enemy_discovered'; defId: string; isBoss: boolean }
  | { type: 'enemy_killed'; defId: string; isBoss: boolean }
  | { type: 'boss_spawn'; name: string; isFinal: boolean }
  | { type: 'boss_defeated'; name: string; isFinal: boolean }
  | { type: 'level_up'; level: number; choices: UpgradeDefinition[] }
  | { type: 'upgrade_chosen'; upgradeId: string; stacks: number }
  | { type: 'player_hurt'; damage: number; hp: number }
  | { type: 'dash' }
  | { type: 'break_burst' }
  | { type: 'pause'; paused: boolean }
  | { type: 'victory'; summary: RunSummary }
  | { type: 'game_over'; summary: RunSummary }
  | { type: 'encore'; level: number }
  | { type: 'synergy'; id: string; name: string; icon: string; color: string }
  | { type: 'style_rank'; rank: StyleRank; previous: StyleRank }
  | { type: 'fever'; active: boolean }
  | { type: 'reroll'; choices: UpgradeDefinition[]; rerollsLeft: number }
  | { type: 'parry'; x: number; y: number }
  | { type: 'banish'; upgradeId: string; choices: UpgradeDefinition[]; banishesLeft: number }
  // ---- Phase E: interactive arena objects
  | { type: 'crate_shattered'; uid: number; perfect: boolean; drop: Pickup['kind'] }
  | { type: 'shrine_spawn'; uid: number; x: number; y: number }
  | { type: 'shrine_charge'; uid: number; charge: number; required: number }
  | { type: 'shrine_complete'; uid: number }
  | { type: 'chest_drop'; uid: number; x: number; y: number }
  | { type: 'chest_collected'; uid: number };

export type GameEventListener = (event: GameEvent) => void;

/** Enemy as exposed to the renderer (EnemyEntity + presentation extras). */
export interface RenderEnemy extends EnemyEntity {
  /** Subgenre tint colour, if any modifier is applied. */
  tint: string | null;
  badgeIcons: string[];
  behaviors: ReadonlySet<BehaviorTag>;
  isFinalBoss: boolean;
  telegraphing: boolean;
  enraged: boolean;
}

export interface RenderHazard extends HazardZone {
  /** True for expanding ring hazards (draw as a ring band rather than a filled zone). */
  ring: boolean;
}

export interface PlayerAttackVisual {
  active: boolean;
  angle: number;
  arc: number;
  range: number;
  judgment: BeatJudgment | null;
  timer: number;
  maxTimer: number;
  /** DJ Class weapon flavor (undefined = classic blade). */
  style?: WeaponStyle;
}

export interface CameraState {
  /** Top-left corner of the viewport in world coordinates (before shake). */
  x: number;
  y: number;
  width: number;
  height: number;
  shakeX: number;
  shakeY: number;
}

export interface RenderWorld {
  arenaWidth: number;
  arenaHeight: number;
  worldWidth: number;
  worldHeight: number;
  camera: Readonly<CameraState>;
  time: number;
  songTime: number;
  beatIndex: number;
  beatProgress: number;
  /** 1 on each beat, decays to 0 — handy for pulsing visuals. */
  beatPulse: number;
  phase: SongPhase;
  status: GameStateSnapshot['status'];
  genre: GenreDefinition;
  track: SongTrack;
  player: Readonly<PlayerState>;
  playerDashing: boolean;
  playerAttack: Readonly<PlayerAttackVisual>;
  orbitals: ReadonlyArray<{ x: number; y: number; radius: number }>;
  enemies: ReadonlyArray<RenderEnemy>;
  projectiles: ReadonlyArray<Projectile>;
  hazards: ReadonlyArray<RenderHazard>;
  pickups: ReadonlyArray<Pickup>;
  particles: ReadonlyArray<Particle>;
  floatingTexts: ReadonlyArray<FloatingText>;
  groove: number;
  combo: number;
  lastJudgment: BeatJudgment | null;
  screenFlash: { color: string; alpha: number };
  activeBoss: RenderEnemy | null;
  settings: Readonly<GameSettings>;
  // ---- Phase E extras (optional so older consumers keep compiling)
  crates?: ReadonlyArray<ArenaCrate>;
  shrines?: ReadonlyArray<BeatShrine>;
  chests?: ReadonlyArray<BossChest>;
  stageProps?: ReadonlyArray<StageProp>;
  feverActive?: boolean;
  castleTerrain?: CastleTerrain;
}

export type DebugMapOverride =
  | 'auto'
  | 'battlefield'
  | 'castle_hall'
  | 'castle_dungeon'
  | 'dungeon_citadel'
  | 'dungeon_lava_cross'
  | 'dungeon_twin_bastions'
  | 'dungeon_amphitheater'
  | 'flat_arena';

export interface GameEngineOptions {
  track: SongTrack;
  settings?: Partial<GameSettings>;
  /** RNG seed for deterministic runs (tests). */
  seed?: number;
  audio?: GameAudioHooks | null;
  clock?: BeatClock;
  /** Playable DJ Class. When omitted the classic (pre-class) baseline stats are used. */
  characterId?: PlayableCharacterId | string;
  /** Active Remix Mutators. */
  mutators?: MutatorId[];
  /** Permanent Meta-Shop upgrade levels (from the save). */
  metaLevels?: Record<string, number>;
  /** Optional carry-over state when chaining into the next song of a setlist/run. */
  carryOver?: RunCarryOver;
  /** Optional stage index (0..2) for multi-track tours/playlists. */
  stageIndex?: number;
  /** Debug: disable enemy & boss spawns for map/layout testing. */
  debugDisableEnemySpawns?: boolean;
  /** Debug: force a specific stage/archetype or flat arena on any song. */
  debugMapOverride?: DebugMapOverride;
  /** Debug: force a specific HD-2D world biome on any song. */
  debugBiomeOverride?: DebugBiomeOverride;
}

export type DebugBiomeOverride = 'auto' | WorldBiomeId;

// =====================================================================================
// Internal types
// =====================================================================================

interface SimEnemy extends RenderEnemy {
  behaviors: Set<BehaviorTag>;
  def: EnemyDefinition;
  dead: boolean;
  pendingAction: boolean;
  splitDepth: number;
  cloned: boolean;
  dashesQueued: number;
  trailTimer: number;
  pulseTimer: number;
  dodgeCooldown: number;
  strumQueue: number;
  strumTimer: number;
  actionCount: number;
  bounceAngle: number;
  orbitDir: number;
  contactCooldown: number;
  baseSpeed: number;
  /** Beats counted since the last gabber stomp. */
  stompCounter: number;
  /** breakcore_glitch: countdown to the next micro-teleport jitter. */
  glitchTimer: number;
  /** euro_drift: remaining arc-charge time, current heading and turn rate (rad/s). */
  arcTimer: number;
  arcAngle: number;
  arcTurn: number;
  /** power_charge: damage reduction + knockback immunity while > 0. */
  armorTimer: number;
  /** glitch_blink: hits taken since the last blink, and blink cooldown. */
  blinkHits: number;
  blinkCooldown: number;
  /** riddim_pulse: countdown to the second ring of the double pulse (<= 0 = none queued). */
  pulseEchoTimer: number;
  /** flamenco_burst: countdown to the offset follow-up burst (<= 0 = none queued). */
  burstEchoTimer: number;
  /** dungeon_summon: cooldown before another summon is allowed. */
  summonCooldown: number;
}

interface SimProjectile extends Projectile {
  dead: boolean;
  orbitOwner?: number;
  orbitRadius?: number;
  orbitAngle?: number;
  orbitSpeed?: number;
  hitSet?: Set<number>;
  /** Exponential velocity decay per second (chopped_drag: heavy, lingering shots). */
  drag?: number;
  /** Minimum speed retained under drag. */
  minSpeed?: number;
  /** Seconds of player slow applied on hit. */
  slowOnHit?: number;
}

interface SimHazard extends RenderHazard {
  dead: boolean;
  /** One-shot hazards hit each target at most once. */
  oneShot: boolean;
  hitSet: Set<number>;
  hitPlayer: boolean;
  /** Player knockback impulse applied on a one-shot hit (default hurtPlayer knockback otherwise). */
  knockback?: number;
  /** Telegraph: harmless (and drawn thin) until this reaches 0. */
  armTimer?: number;
  /** Radius to grow to once armed. */
  armedRadius?: number;
  /** Drift velocity (px/s) for moving zones such as vapor haze. */
  driftX?: number;
  driftY?: number;
  /** Phase E: arena crates already struck by this one-shot hazard. */
  crateHits?: Set<number>;
}

interface SimPickup extends Pickup {
  dead: boolean;
  magnetized: boolean;
}

// =====================================================================================
// Helpers
// =====================================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Interpret an upgrade value as a fraction: 0.15 → 15%, 15 → 15%. */
function pct(v: number): number {
  return Math.abs(v) > 1 ? v / 100 : v;
}

/** Interpret an upgrade value as an absolute amount; fractions are scaled by `base`. */
function absAmount(v: number, base: number): number {
  return Math.abs(v) <= 1 ? v * base : v;
}

function toArray<T>(v: T | T[] | undefined | null): T[] {
  if (Array.isArray(v)) return v;
  return v ? [v] : [];
}

const FALLBACK_PALETTE = {
  bg: '#140c24',
  floorA: '#24163d',
  floorB: '#1b1030',
  accent: '#ff3fa4',
  highlight: '#5cf2ff',
  outline: '#05020a',
};

function fallbackGenre(id: ParentGenreId): GenreDefinition {
  return {
    id,
    name: id.toUpperCase(),
    bpmRange: [90, 160],
    defaultBpm: 120,
    palette: FALLBACK_PALETTE,
    floorPattern: 'grid',
    synthStyle: id,
    description: '',
  };
}

function fallbackEnemies(genreId: ParentGenreId): EnemyDefinition[] {
  const base = (
    id: string,
    name: string,
    tier: 1 | 2 | 3,
    archetype: EnemyDefinition['archetype'],
    hp: number,
    speed: number,
    shape: EnemyDefinition['spriteShape'],
  ): EnemyDefinition => ({
    id: `${genreId}_${id}`,
    name,
    genreId,
    isBoss: false,
    tier,
    hp,
    speed,
    damage: 8 + tier * 3,
    radius: 12 + tier * 2,
    xpValue: tier * 2,
    archetype,
    beatCadence: 2,
    attackPattern: archetype,
    spriteSeed: id.length * 97,
    spriteShape: shape,
    lore: '',
  });
  return [
    base('blob', 'Beat Blob', 1, 'chaser', 24, 80, 'slime'),
    base('turret', 'Snare Turret', 1, 'shooter', 20, 50, 'turret'),
    base('bat', 'Hi-Hat Bat', 2, 'dasher', 36, 95, 'bat'),
    base('golem', 'Sub Golem', 3, 'tank', 120, 45, 'golem'),
  ];
}

function fallbackBoss(genreId: ParentGenreId): EnemyDefinition {
  return {
    id: `${genreId}_boss`,
    name: 'The Headliner',
    genreId,
    isBoss: true,
    tier: 3,
    hp: 1400,
    speed: 60,
    damage: 18,
    radius: 42,
    xpValue: 60,
    archetype: 'summoner',
    beatCadence: 2,
    attackPattern: 'radial',
    spriteSeed: 4242,
    spriteShape: 'monolith',
    lore: '',
  };
}

const HAZARD_FOR_SUBGENRE: Partial<Record<SubgenreId, HazardZone['kind']>> = {
  acid: 'acid',
  doom: 'tar',
  dubstep: 'wobble',
  phonk: 'flame',
  synthwave: 'laser',
};

// =====================================================================================
// Engine
// =====================================================================================

export class GameEngine {
  // ---- configuration
  private track: SongTrack;
  private settings: GameSettings;
  private audio: GameAudioHooks | null;
  private readonly clock: BeatClock;
  private rng: () => number;
  private readonly seed: number;

  private genre: GenreDefinition;
  private enemyPool: EnemyDefinition[] = [];
  private bossPool: EnemyDefinition[] = [];
  private activeMods: SubgenreModifier[] = [];
  private upgradePool: UpgradeDefinition[] = [];
  private upgradeById = new Map<string, UpgradeDefinition>();

  // ---- state
  private status: GameStateSnapshot['status'] = 'MENU';
  private phase: SongPhase = 'INTRO';
  private time = 0; // simulation time (not advancing during pauses / level-up)
  private songTime = 0;
  private durationSec = DEFAULT_DURATION_SEC;
  private phaseTimes = { ...PHASE_TIMES };
  private lastBeat = -1;
  private lastHalfBeat = -1;
  private lastSixteenth = -1;
  private lastTriplet = -1;
  private nextUid = 1;

  private player!: PlayerState;
  private moveX = 0;
  private moveY = 0;
  private dashTimer = 0;
  private dashOnBeat = false;
  private dashDirX = 1;
  private dashDirY = 0;
  private attackCooldown = 0;
  private hazardTickTimer = 0;
  private lastGrooveGainTime = 0;
  private attackVisual: PlayerAttackVisual = {
    active: false,
    angle: 0,
    arc: BASE_ATTACK_ARC,
    range: BASE_ATTACK_RANGE,
    judgment: null,
    timer: 0,
    maxTimer: ATTACK_ANIM_TIME,
  };
  private orbitals: Array<{ x: number; y: number; radius: number }> = [];
  private orbitalHitTimes = new Map<number, number>();

  private enemies: SimEnemy[] = [];
  private projectiles: SimProjectile[] = [];
  private hazards: SimHazard[] = [];
  private pickups: SimPickup[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];

  private combo = 0;
  private maxCombo = 0;
  private score = 0;
  private kills = 0;
  private perfectHits = 0;
  private goodHits = 0;
  private offHits = 0;
  private lastJudgment: BeatJudgment | null = null;
  private lastJudgmentTime = -999;

  private activeUpgrades: Record<string, number> = {};
  private pendingChoices: UpgradeDefinition[] = [];
  private pendingLevelUps = 0;

  private miniBossSpawned = false;
  private finalBossSpawned = false;
  private finalBossDefeated = false;
  private nextBridgeBossAt = Infinity;
  private activeBoss: SimEnemy | null = null;
  private bossEnragedBySongEnd = false;
  private victoryTimer = -1;
  private encore = false;
  private encoreLevel = 0;
  private encoreStartBeat = 0;
  /** Number of encore bosses spawned so far (drives boss rotation). */
  private encoreBossCursor = 0;
  /** Player movement slow from chopped_drag hits. */
  private playerSlowTimer = 0;

  private beatPulse = 0;
  private trauma = 0;
  private flash = { color: '#ffffff', alpha: 0 };
  private camera: CameraState = { x: 0, y: 0, width: ARENA_WIDTH, height: ARENA_HEIGHT, shakeX: 0, shakeY: 0 };
  private lastHitSfxTime = -1;

  private seenDefs = new Set<string>();
  private listeners = new Set<GameEventListener>();
  private summaryCache: RunSummary | null = null;
  private renderWorld: RenderWorld;

  // ---- Phase C: loadout (fixed for the engine's lifetime)
  private character: PlayableCharacter | null = null;
  private mutatorIds: MutatorId[] = [];
  private mut: MutatorMultipliers = computeMutatorMultipliers([]);
  private meta: MetaBonuses = computeMetaBonuses({});
  private readonly initialCarryOver?: RunCarryOver;

  // ---- Phase C: per-run state
  private synergies: SynergyDefinition[] = [];
  private syn: SynergyTotals = { ...ZERO_SYNERGY };
  private recentJudgments: number[] = [];
  private styleScore = 0;
  private styleRank: StyleRank = 'D';
  private peakStyleRank: StyleRank = 'D';
  private lastStyleActionTime = 0;
  private feverTimer = 0;
  private feverCooldown = 0;
  private feverCount = 0;
  private rerollsLeft = FREE_REROLLS;
  private banishesLeft = FREE_BANISHES;
  private banishedUpgrades = new Set<string>();
  private parries = 0;
  private bossesDefeated = 0;
  private perfectChain = 0;
  private maxPerfectChain = 0;
  /** Extra subgenre modifiers rolled per phase by the Chaos Mods mutator. */
  private chaosMods: SubgenreModifier[] = [];
  private creditsEarned = 0;

  // ---- Phase E: interactive arena objects
  /** Separate RNG so arena objects never perturb the combat RNG sequence. */
  private arenaRng: () => number = mulberry32(0);
  private arenaUid = 1;
  private crates: ArenaCrate[] = [];
  private shrines: BeatShrine[] = [];
  private chests: BossChest[] = [];
  private stageProps: StageProp[] = [];
  private castleTerrain: CastleTerrain | null = null;
  private readonly stageIndex?: number;
  private debugDisableEnemySpawns = false;
  private debugMapOverride: DebugMapOverride = 'auto';
  private debugBiomeOverride: DebugBiomeOverride = 'auto';
  private crateTimer = CRATE_TRICKLE_SEC;
  private shrineTimer = SHRINE_RESPAWN_SEC;
  private vampiricTimer = 0;
  /** Flat Beat Credit bonuses from shrines / boss chests (added to run credits). */
  private bonusCredits = 0;

  constructor(options: GameEngineOptions) {
    this.character = options.characterId ? CHARACTERS[options.characterId as PlayableCharacterId] ?? null : null;
    this.mutatorIds = Array.from(new Set(options.mutators ?? [])).filter((id): id is MutatorId => id in MUTATOR_MAP);
    this.mut = computeMutatorMultipliers(this.mutatorIds);
    this.meta = computeMetaBonuses(options.metaLevels ?? {});
    this.initialCarryOver = options.carryOver;
    this.track = { ...options.track };
    this.settings = {
      crtScanlines: true,
      screenShake: true,
      strictBeatMode: false,
      autoBeatAttack: false,
      masterVolume: 0.8,
      sfxVolume: 0.8,
      musicVolume: 0.7,
      ...options.settings,
    };
    this.audio = options.audio ?? null;
    this.clock = options.clock ?? new BeatClock();
    this.seed = options.seed ?? Math.floor(Math.random() * 0xffffffff);
    this.rng = mulberry32(this.seed);
    this.genre = GENRES[this.track.parentGenre] ?? fallbackGenre(this.track.parentGenre);
    this.stageIndex = options.stageIndex;
    this.debugDisableEnemySpawns = options.debugDisableEnemySpawns ?? false;
    this.debugMapOverride = options.debugMapOverride ?? 'auto';
    this.debugBiomeOverride = options.debugBiomeOverride ?? 'auto';
    this.castleTerrain = this.buildCastleTerrain();
    this.loadContent();
    this.resetState();
    this.renderWorld = this.buildRenderWorld();
  }

  // ===================================================================================
  // Setup
  // ===================================================================================

  private loadContent(): void {
    const g = this.track.parentGenre;
    const enemiesRaw = ENEMIES_BY_GENRE as unknown as Partial<Record<ParentGenreId, EnemyDefinition | EnemyDefinition[]>>;
    const bossesRaw = BOSSES_BY_GENRE as unknown as Partial<Record<ParentGenreId, EnemyDefinition | EnemyDefinition[]>>;
    this.enemyPool = toArray(enemiesRaw?.[g]).filter((e) => !e.isBoss);
    if (this.enemyPool.length === 0) this.enemyPool = fallbackEnemies(g);
    this.bossPool = toArray(bossesRaw?.[g]);
    if (this.bossPool.length === 0) this.bossPool = [fallbackBoss(g)];
    // Keep authored order: boss[0] = Mini-Boss, boss[3] (or last) = Final Boss, the rest rotate in Encore.
    this.bossPool = [...this.bossPool];

    const subs = SUBGENRES as unknown as Partial<Record<SubgenreId, SubgenreModifier>>;
    this.activeMods = this.track.subgenres
      .map((id) => subs?.[id])
      .filter((m): m is SubgenreModifier => !!m);

    const ups = UPGRADES as unknown as UpgradeDefinition[] | Record<string, UpgradeDefinition>;
    this.upgradePool = Array.isArray(ups) ? ups : Object.values(ups ?? {});
    this.upgradeById = new Map(this.upgradePool.map((u) => [u.id, u]));
  }

  private recomputePhaseTimes(): void {
    const mult = clamp(this.mut.bossTimerMult, 0.2, 1.5);
    if (this.durationSec > 200) {
      // Long songs keep brisk 20/55/90s opening pacing, then stretch BRIDGE (with extra mini-bosses)
      // and push FINAL_BOSS to 75% of the song's true length.
      this.phaseTimes = {
        verse: PHASE_TIMES.verse * mult,
        chorus: PHASE_TIMES.chorus * mult,
        miniboss: PHASE_TIMES.miniboss * mult,
        finalBoss: Math.max(PHASE_TIMES.finalBoss, this.durationSec * 0.75) * mult,
      };
      return;
    }
    const finalAt = Math.max(30, Math.min(PHASE_TIMES.finalBoss, this.durationSec * 0.75)) * mult;
    const scale = finalAt / PHASE_TIMES.finalBoss;
    this.phaseTimes = {
      verse: PHASE_TIMES.verse * scale,
      chorus: PHASE_TIMES.chorus * scale,
      miniboss: PHASE_TIMES.miniboss * scale,
      finalBoss: finalAt,
    };
  }

  /** Dynamically updates the active song duration (e.g. once live YouTube/local audio reports its true length). */
  setDuration(durationSec: number): void {
    if (!Number.isFinite(durationSec) || durationSec < 20) return;
    this.durationSec = durationSec;
    this.recomputePhaseTimes();
  }

  /** Called when the backing audio stream finishes so an outro run completes right on the final note. */
  notifySongEnded(): void {
    if (this.status !== 'PLAYING' || this.encore) return;
    if (this.finalBossDefeated && this.victoryTimer < 0) {
      this.victoryTimer = 1.0;
      for (const o of this.enemies) if (!o.dead) this.killEnemy(o, false);
      for (const pr of this.projectiles) if (!pr.fromPlayer) pr.dead = true;
      this.spawnText(this.player.x, this.player.y - 52, 'SONG COMPLETE! VICTORY!', '#ffe14d', 2.2);
      return;
    }
    if (!this.bossEnragedBySongEnd && this.activeBoss && !this.activeBoss.dead) {
      this.bossEnragedBySongEnd = true;
      this.enrage(this.activeBoss, 'ENCORE RAGE!');
    }
  }

  private resetState(): void {
    this.rng = mulberry32(this.seed);
    this.durationSec = this.track.durationSec > 0 ? this.track.durationSec : DEFAULT_DURATION_SEC;
    this.recomputePhaseTimes();
    this.status = 'MENU';
    this.phase = 'INTRO';
    this.time = 0;
    this.songTime = 0;
    this.lastBeat = -1;
    this.lastHalfBeat = -1;
    this.lastSixteenth = -1;
    this.lastTriplet = -1;
    this.nextUid = 1;
    const startHp = this.startingMaxHp();
    const spawnPos = this.castleTerrain
      ? this.castleTerrain.findNearestSafe(this.worldW / 2, this.worldH / 2, PLAYER_RADIUS)
      : { x: this.worldW / 2, y: this.worldH / 2 };
    this.player = {
      x: spawnPos.x,
      y: spawnPos.y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      radius: PLAYER_RADIUS,
      hp: startHp,
      maxHp: startHp,
      xp: 0,
      xpToNext: 10,
      level: 1,
      groove: clamp(this.meta.startingGroove, 0, MAX_GROOVE),
      dashCooldown: 0,
      invulnTimer: 0,
      hitFlashTimer: 0,
      attackAnimTimer: 0,
      facing: 1,
      walkPhase: 0,
    };
    this.moveX = 0;
    this.moveY = 0;
    this.dashTimer = 0;
    this.dashOnBeat = false;
    this.attackCooldown = 0;
    this.hazardTickTimer = 0;
    this.lastGrooveGainTime = 0;
    this.attackVisual.active = false;
    this.attackVisual.timer = 0;
    this.orbitals = [];
    this.orbitalHitTimes.clear();
    this.enemies = [];
    this.projectiles = [];
    this.hazards = [];
    this.pickups = [];
    this.particles = [];
    this.texts = [];
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.kills = 0;
    this.perfectHits = 0;
    this.goodHits = 0;
    this.offHits = 0;
    this.lastJudgment = null;
    this.lastJudgmentTime = -999;
    this.activeUpgrades = {};
    this.pendingChoices = [];
    this.pendingLevelUps = 0;
    this.miniBossSpawned = false;
    this.finalBossSpawned = false;
    this.finalBossDefeated = false;
    this.nextBridgeBossAt = Infinity;
    this.activeBoss = null;
    this.bossEnragedBySongEnd = false;
    this.victoryTimer = -1;
    this.encore = false;
    this.encoreLevel = 0;
    this.encoreStartBeat = 0;
    this.encoreBossCursor = 0;
    this.playerSlowTimer = 0;
    this.beatPulse = 0;
    this.trauma = 0;
    this.flash = { color: '#ffffff', alpha: 0 };
    this.seenDefs.clear();
    this.summaryCache = null;
    this.synergies = [];
    this.syn = { ...ZERO_SYNERGY };
    this.recentJudgments = [];
    this.styleScore = 0;
    this.styleRank = 'D';
    this.peakStyleRank = 'D';
    this.lastStyleActionTime = 0;
    this.feverTimer = 0;
    this.feverCooldown = 0;
    this.feverCount = 0;
    this.rerollsLeft = FREE_REROLLS + Math.max(0, Math.floor(this.meta.relicRerolls));
    this.banishesLeft = FREE_BANISHES + Math.max(0, Math.floor(this.meta.relicBanishes || 0));
    this.banishedUpgrades.clear();
    this.parries = 0;
    this.bossesDefeated = 0;
    this.perfectChain = 0;
    this.maxPerfectChain = 0;
    this.chaosMods = [];
    this.creditsEarned = 0;
    this.arenaRng = mulberry32((this.seed ^ 0x5eed_a7e5) >>> 0);
    this.arenaUid = 1;
    this.crates = [];
    this.shrines = [];
    this.chests = [];
    this.stageProps = buildStageProps(this.genre);
    this.crateTimer = CRATE_TRICKLE_SEC / Math.max(0.5, this.mut.crateSpawnMult ?? 1);
    this.shrineTimer = SHRINE_RESPAWN_SEC;
    this.vampiricTimer = 0;
    this.bonusCredits = 0;
    if (this.initialCarryOver) {
      const co = this.initialCarryOver;
      this.player.level = Math.max(1, co.level);
      this.player.xp = Math.max(0, co.xp);
      this.player.xpToNext = Math.max(10, co.xpToNext);
      this.player.maxHp = Math.max(this.player.maxHp, co.maxHp);
      this.player.hp = Math.min(this.player.maxHp, Math.max(1, Math.round(co.hp + this.player.maxHp * 0.25)));
      this.activeUpgrades = { ...co.activeUpgrades };
      this.score = Math.max(0, co.score);
      this.kills = Math.max(0, co.kills);
      this.maxCombo = Math.max(0, co.maxCombo);
      this.parries = Math.max(0, co.parries);
      this.rerollsLeft = Math.max(0, co.rerollsLeft) + 1;
      this.banishesLeft = Math.max(0, co.banishesLeft);
      this.banishedUpgrades = new Set(co.banishedUpgrades);
      this.synergies = findActiveSynergies(this.activeUpgrades);
      this.recomputeSynergyBonuses();
    }
    this.updateCamera(1, true);
  }

  /** Returns a cloned snapshot of player progression for carrying into the next song. */
  public exportCarryOver(): RunCarryOver {
    return {
      level: this.player.level,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      activeUpgrades: { ...this.activeUpgrades },
      score: this.score,
      kills: this.kills,
      maxCombo: this.maxCombo,
      parries: this.parries,
      rerollsLeft: this.rerollsLeft,
      banishesLeft: this.banishesLeft,
      banishedUpgrades: Array.from(this.banishedUpgrades),
    };
  }

  /** Max HP at run start: DJ Class base (or classic 100) × Glass Cannon + Armor Chassis. */
  private startingMaxHp(): number {
    const base = this.character?.baseHp ?? PLAYER_BASE_HP;
    return Math.max(1, Math.round(base * this.mut.playerHpMult + this.meta.maxHpBonus));
  }

  // ===================================================================================
  // Public API — lifecycle
  // ===================================================================================

  start(): void {
    this.resetState();
    this.status = 'PLAYING';
    // Double Time speeds up the synth tempo; streamed/local audio keeps its real BPM so beats stay in sync.
    const bpm = this.track.source === 'synth' ? this.track.bpm * this.mut.bpmMult : this.track.bpm;
    this.clock.start(bpm, this.track.beatOffsetMs);
    this.lastBeat = this.clock.getBeatIndex();
    this.spawnInitialCrates();
    this.emit({ type: 'start' });
    this.emit({ type: 'phase_change', phase: this.phase });
  }

  restart(): void {
    this.start();
  }

  private get worldW(): number {
    return this.castleTerrain?.worldWidth ?? WORLD_WIDTH;
  }

  private get worldH(): number {
    return this.castleTerrain?.worldHeight ?? WORLD_HEIGHT;
  }

  private buildCastleTerrain(): CastleTerrain | null {
    const seed = {
      key: `${this.track.id}|${this.track.title}|${this.track.artist}`,
      bpm: this.track.bpm,
      durationSec: this.track.durationSec,
      subgenres: this.track.subgenres,
      stageIndex: this.stageIndex,
      genreId: this.genre.id,
    };
    const forcedBiome = this.debugBiomeOverride === 'auto' ? undefined : this.debugBiomeOverride;
    switch (this.debugMapOverride) {
      case 'flat_arena':
        return null;
      case 'battlefield':
      case 'castle_hall':
      case 'castle_dungeon':
        return new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, seed, undefined, this.debugMapOverride, forcedBiome);
      case 'dungeon_citadel':
        return new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, seed, 'citadel', 'castle_dungeon', forcedBiome);
      case 'dungeon_lava_cross':
        return new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, seed, 'lava_cross', 'castle_dungeon', forcedBiome);
      case 'dungeon_twin_bastions':
        return new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, seed, 'twin_bastions', 'castle_dungeon', forcedBiome);
      case 'dungeon_amphitheater':
        return new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, seed, 'amphitheater', 'castle_dungeon', forcedBiome);
      case 'auto':
      default:
        return new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, seed, undefined, undefined, forcedBiome);
    }
  }

  /** Debug: toggle enemy & boss spawning live. */
  setDebugDisableEnemySpawns(disabled: boolean): void {
    this.debugDisableEnemySpawns = disabled;
  }

  /** Debug: clear all active enemies, bosses, enemy projectiles, and enemy hazards. */
  clearAllEnemies(): void {
    this.enemies.length = 0;
    this.activeBoss = null;
    this.projectiles = this.projectiles.filter((p) => p.fromPlayer);
    this.hazards.length = 0;
    this.renderWorld = this.buildRenderWorld();
  }

  /** Debug: switch the active map set / stage / archetype live on any song. */
  setDebugMapOverride(override: DebugMapOverride): void {
    this.debugMapOverride = override;
    this.refreshDebugTerrain();
  }

  /** Debug: switch the active HD-2D world biome live on any song. */
  setDebugBiomeOverride(override: DebugBiomeOverride): void {
    this.debugBiomeOverride = override;
    this.refreshDebugTerrain();
  }

  private refreshDebugTerrain(): void {
    this.castleTerrain = this.buildCastleTerrain();
    if (this.castleTerrain) {
      const clampedX = clamp(this.player.x, 48, this.worldW - 48);
      const clampedY = clamp(this.player.y, 48, this.worldH - 48);
      const safe = this.castleTerrain.findNearestSafe(clampedX, clampedY, this.player.radius);
      this.player.x = safe.x;
      this.player.y = safe.y;
    } else {
      this.player.x = clamp(this.player.x, this.player.radius, this.worldW - this.player.radius);
      this.player.y = clamp(this.player.y, this.player.radius, this.worldH - this.player.radius);
    }
    this.renderWorld = this.buildRenderWorld();
  }

  /** Debug: teleport player to the center spawn point (safe tile). */
  teleportPlayerToCenter(): void {
    const cx = this.worldW / 2;
    const cy = this.worldH / 2;
    if (this.castleTerrain) {
      const safe = this.castleTerrain.findNearestSafe(cx, cy, this.player.radius);
      this.player.x = safe.x;
      this.player.y = safe.y;
    } else {
      this.player.x = cx;
      this.player.y = cy;
    }
    this.renderWorld = this.buildRenderWorld();
  }

  /** Replace the track (e.g. when metadata/BPM changes before starting). */
  setTrack(track: SongTrack): void {
    this.track = { ...track };
    this.genre = GENRES[this.track.parentGenre] ?? fallbackGenre(this.track.parentGenre);
    this.castleTerrain = this.buildCastleTerrain();
    this.loadContent();
    this.resetState();
    this.renderWorld = this.buildRenderWorld();
  }

  setSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.renderWorld.settings = this.settings;
  }

  setAudio(audio: GameAudioHooks | null): void {
    this.audio = audio;
  }

  getClock(): BeatClock {
    return this.clock;
  }

  getTrack(): SongTrack {
    return this.track;
  }

  getStatus(): GameStateSnapshot['status'] {
    return this.status;
  }

  on(listener: GameEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(e: GameEvent): void {
    for (const l of this.listeners) {
      try {
        l(e);
      } catch {
        /* listeners must not break the simulation */
      }
    }
  }

  // ===================================================================================
  // Public API — controls
  // ===================================================================================

  /** Movement intent, each axis -1..1 (normalised internally). */
  move(dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (!Number.isFinite(len) || len < 0.001) {
      this.moveX = 0;
      this.moveY = 0;
      return;
    }
    const s = len > 1 ? 1 / len : 1;
    this.moveX = dx * s;
    this.moveY = dy * s;
  }

  aim(angle: number): void {
    if (!Number.isFinite(angle)) return;
    this.player.aimAngle = wrapAngle(angle);
    this.player.facing = Math.cos(angle) >= 0 ? 1 : -1;
  }

  /** Aim toward a world-space point. */
  aimAt(worldX: number, worldY: number): void {
    this.aim(Math.atan2(worldY - this.player.y, worldX - this.player.x));
  }

  /** Aim toward a point in viewport/screen coordinates (0..ARENA_WIDTH, 0..ARENA_HEIGHT). */
  aimAtScreen(screenX: number, screenY: number): void {
    this.aimAt(screenX + this.camera.x, screenY + this.camera.y);
  }

  triggerAttack(): BeatJudgment | null {
    if (this.status !== 'PLAYING' || this.attackCooldown > 0) return null;
    const { judgment, errorMs } = this.clock.judgeTimingDetailed(this.beatWindowScale());
    this.performAttack(judgment, errorMs);
    return judgment;
  }

  triggerDash(): boolean {
    if (this.mut.noDash) return false;
    if (this.status !== 'PLAYING' || this.player.dashCooldown > 0 || this.dashTimer > 0) return false;
    let dx = this.moveX;
    let dy = this.moveY;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(this.player.aimAngle);
      dy = Math.sin(this.player.aimAngle);
    }
    const len = Math.hypot(dx, dy) || 1;
    this.dashDirX = dx / len;
    this.dashDirY = dy / len;
    this.dashTimer = DASH_TIME;
    this.player.dashCooldown = DASH_COOLDOWN * this.dashCooldownMult();
    this.player.invulnTimer = Math.max(this.player.invulnTimer, DASH_TIME + 0.08);

    // On-beat dash bonus: small groove reward and enables scratch parry.
    const j = this.clock.judgeTiming(this.beatWindowScale());
    this.dashOnBeat = j === 'PERFECT' || j === 'GOOD';
    if (j !== 'OFF') this.addGroove(j === 'PERFECT' ? 4 : 2);

    const lightning = this.upgradeTotal('dash_lightning');
    if (lightning > 0) {
      const startX = this.player.x;
      const startY = this.player.y;
      const endX = clamp(startX + this.dashDirX * DASH_SPEED * DASH_TIME, 0, this.worldW);
      const endY = clamp(startY + this.dashDirY * DASH_SPEED * DASH_TIME, 0, this.worldH);
      const dmg = absAmount(lightning, 25) * this.damageMult();
      const steps = 5;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        this.addHazard({
          kind: 'laser',
          fromPlayer: true,
          x: startX + (endX - startX) * t,
          y: startY + (endY - startY) * t,
          radius: 26,
          maxRadius: 26,
          damagePerTick: dmg,
          slowFactor: 1,
          life: 0.35,
          color: '#9ff6ff',
          ring: false,
          oneShot: true,
        });
      }
    }
    for (let i = 0; i < 10; i++) {
      this.spawnParticle(this.player.x, this.player.y, -this.dashDirX * 120, -this.dashDirY * 120, '#ffffff', 3, 0.3);
    }
    this.audio?.playDash?.();
    this.emit({ type: 'dash' });
    return true;
  }

  triggerBreakBurst(): boolean {
    if (this.status !== 'PLAYING' || this.player.groove < BREAK_BURST_COST) return false;
    this.player.groove = 0;
    const p = this.player;
    const burstMult = this.mut.breakBurstMult ?? 1;
    const burstRadius = BREAK_BURST_RADIUS * burstMult;
    const dmg = 60 * this.damageMult() * burstMult * (1 + Math.min(this.combo, 100) * 0.01);
    this.addHazard({
      kind: 'nova',
      fromPlayer: true,
      x: p.x,
      y: p.y,
      radius: 20,
      maxRadius: burstRadius,
      damagePerTick: 0,
      slowFactor: 1,
      life: 0.6,
      color: this.genre.palette.accent,
      ring: true,
      oneShot: true,
    });
    const r2 = burstRadius * burstRadius;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (dist2(e.x, e.y, p.x, p.y) <= r2 + e.radius * e.radius) {
        const a = Math.atan2(e.y - p.y, e.x - p.x);
        this.damageEnemy(e, dmg, 'PERFECT', Math.cos(a) * 420, Math.sin(a) * 420, true);
      }
    }
    for (const pr of this.projectiles) {
      if (!pr.fromPlayer && dist2(pr.x, pr.y, p.x, p.y) <= r2) pr.dead = true;
    }
    for (const c of this.crates) {
      if (c.hp > 0 && dist2(c.x, c.y, p.x, p.y) <= r2 + c.radius * c.radius) this.damageCrate(c, dmg, null);
    }
    p.invulnTimer = Math.max(p.invulnTimer, 1);
    this.addTrauma(0.7);
    this.flash = { color: this.genre.palette.highlight, alpha: 0.8 };
    this.spawnText(p.x, p.y - 40, 'BREAK BURST!', this.genre.palette.highlight, 1.4);
    for (let i = 0; i < 60; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = 150 + this.rng() * 350;
      this.spawnParticle(p.x, p.y, Math.cos(a) * s, Math.sin(a) * s, this.rng() < 0.5 ? this.genre.palette.accent : this.genre.palette.highlight, 4, 0.8);
    }
    this.audio?.playBreakBurst?.();
    this.emit({ type: 'break_burst' });
    // Groove burst kicks the set into FEVER OVERDRIVE (bypasses the rank cooldown).
    this.activateFever(true);
    return true;
  }

  chooseUpgrade(upgradeId: string): boolean {
    if (this.status !== 'LEVEL_UP') return false;
    const choice = this.pendingChoices.find((u) => u.id === upgradeId);
    if (!choice) return false;
    const stacks = (this.activeUpgrades[choice.id] ?? 0) + 1;
    this.activeUpgrades[choice.id] = stacks;
    this.applyInstantUpgrade(choice);
    this.pendingChoices = [];
    this.emit({ type: 'upgrade_chosen', upgradeId: choice.id, stacks });
    this.checkSynergies();
    this.pendingLevelUps--;
    if (this.pendingLevelUps > 0) {
      this.openLevelUp();
    } else {
      this.pendingLevelUps = 0;
      this.status = 'PLAYING';
    }
    return true;
  }

  /**
   * Relic Reroll: replaces the pending level-up choices, consuming one reroll charge.
   * Returns false when not choosing an upgrade or out of charges.
   */
  rerollUpgrades(): boolean {
    if (this.status !== 'LEVEL_UP' || this.rerollsLeft <= 0) return false;
    const previous = new Set(this.pendingChoices.map((u) => u.id));
    const n = Math.max(1, this.pendingChoices.length);
    // Prefer fresh relics; fall back to any available ones if the pool is nearly exhausted.
    let next = this.rollUpgradeChoices(n, previous);
    if (next.length < n) {
      next = [...next, ...this.rollUpgradeChoices(n - next.length, new Set(next.map((u) => u.id)))];
    }
    if (next.length === 0) return false;
    this.rerollsLeft--;
    this.pendingChoices = next;
    this.emit({ type: 'reroll', choices: [...next], rerollsLeft: this.rerollsLeft });
    return true;
  }

  getRerollsLeft(): number {
    return this.rerollsLeft;
  }

  /**
   * Relic Banish: seals an offered relic out of the drop pool for the rest of the run,
   * consuming one banish charge and replacing that slot with a fresh eligible relic.
   */
  banishUpgrade(index: number): boolean {
    if (this.status !== 'LEVEL_UP' || this.banishesLeft <= 0) return false;
    const banished = this.pendingChoices[index];
    if (!banished) return false;
    this.banishedUpgrades.add(banished.id);
    this.banishesLeft--;
    const exclude = new Set(this.pendingChoices.map((u) => u.id));
    const [replacement] = this.rollUpgradeChoices(1, exclude);
    if (replacement) {
      this.pendingChoices[index] = replacement;
    } else {
      this.pendingChoices.splice(index, 1);
    }
    this.emit({
      type: 'banish',
      upgradeId: banished.id,
      choices: [...this.pendingChoices],
      banishesLeft: this.banishesLeft,
    });
    return true;
  }

  getBanishesLeft(): number {
    return this.banishesLeft;
  }

  /** Synergies that picking `upgradeId` right now would newly complete (for UI highlights). */
  synergiesCompletedBy(upgradeId: string): SynergyDefinition[] {
    if ((this.activeUpgrades[upgradeId] ?? 0) > 0) return [];
    const owned = new Set(this.synergies.map((s) => s.id));
    const hypothetical = { ...this.activeUpgrades, [upgradeId]: 1 };
    return findActiveSynergies(hypothetical).filter((s) => !owned.has(s.id));
  }

  getActiveSynergies(): SynergyDefinition[] {
    return [...this.synergies];
  }

  getCharacter(): PlayableCharacter | null {
    return this.character;
  }

  getMutators(): MutatorId[] {
    return [...this.mutatorIds];
  }

  /** Combined Remix Mutator multipliers (score/credit bonuses etc.). */
  getMutatorMultipliers(): MutatorMultipliers {
    return { ...this.mut };
  }

  getStyleRank(): StyleRank {
    return this.styleRank;
  }

  isFeverActive(): boolean {
    return this.feverTimer > 0;
  }

  /** Beat Credits for the run so far (final once the run has ended). */
  getCreditsEarned(): number {
    if (this.status === 'VICTORY' || this.status === 'GAME_OVER') return this.creditsEarned;
    return this.computeCredits(false);
  }

  togglePause(): void {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
      this.clock.pause();
      this.emit({ type: 'pause', paused: true });
    } else if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      this.clock.resume();
      this.emit({ type: 'pause', paused: false });
    }
  }

  /** After VICTORY, keep playing in endless ENCORE mode. */
  continueEncore(): boolean {
    if (this.status !== 'VICTORY') return false;
    this.status = 'PLAYING';
    this.encore = true;
    this.encoreLevel = 1;
    this.encoreStartBeat = this.clock.getBeatIndex();
    this.victoryTimer = -1;
    this.summaryCache = null;
    this.setPhase('ENCORE');
    this.emit({ type: 'encore', level: this.encoreLevel });
    return true;
  }

  // ===================================================================================
  // Main update
  // ===================================================================================

  /**
   * Advance the simulation.
   * @param dtSec frame delta in seconds
   * @param externalTimeSec optional authoritative song time (e.g. YouTube getCurrentTime())
   */
  update(dtSec: number, externalTimeSec?: number): void {
    const dt = Number.isFinite(dtSec) ? clamp(dtSec, 0, 0.1) : 0;

    if (this.status === 'MENU' || this.status === 'GAME_OVER' || this.status === 'VICTORY') {
      this.updateEffects(dt);
      this.refreshRenderWorld();
      return;
    }
    if (this.status === 'PAUSED') {
      this.clock.update(0, externalTimeSec);
      this.refreshRenderWorld();
      return;
    }

    this.clock.update(dt, externalTimeSec);
    this.songTime = this.clock.getSongTime();

    if (this.status === 'LEVEL_UP') {
      // Music keeps going: keep beat counters in sync but freeze the simulation.
      this.lastBeat = Math.max(this.lastBeat, this.clock.getBeatIndex());
      this.syncSubdivisionCounters();
      this.updateEffects(dt);
      this.refreshRenderWorld();
      return;
    }

    this.time += dt;
    this.updateStyle(dt);
    this.processBeats();
    this.updateDirector();
    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updatePickups(dt);
    this.updateArena(dt);
    this.updateEffects(dt);
    this.updateCamera(dt, false);

    if (this.victoryTimer >= 0) {
      this.victoryTimer -= dt;
      if (this.victoryTimer < 0) this.finishRun(true);
    }
    this.refreshRenderWorld();
  }

  // ===================================================================================
  // Beat processing
  // ===================================================================================

  private syncSubdivisionCounters(): void {
    this.lastHalfBeat = this.clock.getSubdivisionIndex(2);
    this.lastSixteenth = this.clock.getSubdivisionIndex(4);
    this.lastTriplet = this.clock.getSubdivisionIndex(3);
  }

  private processBeats(): void {
    const beat = this.clock.getBeatIndex();
    if (beat < this.lastBeat - 1) {
      // Seek backwards: re-sync without replaying.
      this.lastBeat = beat;
      this.syncSubdivisionCounters();
    }
    const firstNew = Math.max(this.lastBeat + 1, beat - 3);
    for (let b = firstNew; b <= beat; b++) this.onBeat(b);
    this.lastBeat = Math.max(this.lastBeat, beat);

    const half = this.clock.getSubdivisionIndex(2);
    if (half > this.lastHalfBeat) {
      if (half % 2 === 1) this.onOffbeat();
      this.lastHalfBeat = half;
    }
    const six = this.clock.getSubdivisionIndex(4);
    if (six > this.lastSixteenth) {
      for (let s = Math.max(this.lastSixteenth + 1, six - 3); s <= six; s++) this.onSixteenth(s);
      this.lastSixteenth = six;
    }
    const trip = this.clock.getSubdivisionIndex(3);
    if (trip > this.lastTriplet) {
      for (let t = Math.max(this.lastTriplet + 1, trip - 2); t <= trip; t++) this.onTriplet(t);
      this.lastTriplet = trip;
    }
  }

  private onBeat(beat: number): void {
    if (beat < 0) return;
    this.beatPulse = 1;
    this.emit({ type: 'beat', beatIndex: beat });

    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.behaviors.has('trance_pulse')) e.pulseTimer = 0.16;
      if (e.pendingAction || e.stateTimer > 0) continue;
      const cadence = this.effectiveCadence(e);
      if (beat - e.lastActionBeat >= cadence) {
        e.lastActionBeat = beat;
        this.beginAction(e);
      }
    }

    this.spawnWave(beat);

    // Upgrade: bass nova every 4 beats.
    const nova = this.upgradeTotal('bass_nova');
    if (nova > 0 && beat % 4 === 0) {
      this.addHazard({
        kind: 'nova',
        fromPlayer: true,
        x: this.player.x,
        y: this.player.y,
        radius: 10,
        maxRadius: 120 + this.upgradeStacks('bass_nova') * 15,
        damagePerTick: absAmount(nova, 20) * this.damageMult(),
        slowFactor: 1,
        life: 0.45,
        color: this.genre.palette.highlight,
        ring: true,
        oneShot: true,
      });
    }

    if (this.settings.autoBeatAttack && this.status === 'PLAYING') {
      this.attackCooldown = 0;
      this.performAttack('GOOD', 0);
    }

    // Encore escalation.
    if (this.encore && beat > this.encoreStartBeat && (beat - this.encoreStartBeat) % 32 === 0) {
      this.encoreLevel++;
      if (!this.debugDisableEnemySpawns) {
        this.spawnBoss(this.nextEncoreBossDef(), false, 0.5 + this.encoreLevel * 0.25);
      }
      this.emit({ type: 'encore', level: this.encoreLevel });
    }

    // gabber_stomp: periodic high-knockback stomp shockwaves on the kick.
    for (const e of this.enemies) {
      if (e.dead || !e.behaviors.has('gabber_stomp')) continue;
      e.stompCounter++;
      const every = e.isBoss ? (e.enraged ? 1 : 2) : 4;
      if (e.stompCounter >= every) {
        e.stompCounter = 0;
        this.gabberStomp(e);
      }
    }
  }

  // ----------------------------------------------------------------- boss rotation

  /** Mini-Boss is always the first authored boss. */
  private miniBossDef(): EnemyDefinition {
    return this.bossPool[0];
  }

  /** Final Boss is boss[3], or the last boss when fewer than 4 are defined. */
  private finalBossDef(): EnemyDefinition {
    return this.bossPool[Math.min(3, this.bossPool.length - 1)];
  }

  /** Encore rotates boss[1], boss[2], … then wraps around the whole pool. */
  private nextEncoreBossDef(): EnemyDefinition {
    const n = this.bossPool.length;
    const idx = n > 1 ? (1 + this.encoreBossCursor) % n : 0;
    this.encoreBossCursor++;
    return this.bossPool[idx];
  }

  private onOffbeat(): void {
    for (const e of this.enemies) {
      if (e.dead || !e.behaviors.has('offbeat_hop') || e.stateTimer > 0) continue;
      const a = Math.atan2(this.player.y - e.y, this.player.x - e.x) + (this.rng() - 0.5) * 0.8;
      e.vx = Math.cos(a) * e.speed * 3;
      e.vy = Math.sin(a) * e.speed * 3;
      e.stateTimer = 0.14;
    }
  }

  private onSixteenth(step: number): void {
    const s = ((step % 16) + 16) % 16;
    if (s !== 3 && s !== 6 && s !== 11 && s !== 14) return;
    for (const e of this.enemies) {
      if (e.dead || !e.behaviors.has('syncopated_juke') || e.stateTimer > 0) continue;
      const a = Math.atan2(this.player.y - e.y, this.player.x - e.x) + (this.rng() < 0.5 ? 1 : -1) * Math.PI * 0.5;
      e.vx = Math.cos(a) * e.speed * 2.6;
      e.vy = Math.sin(a) * e.speed * 2.6;
      e.stateTimer = 0.1;
    }
  }

  private onTriplet(step: number): void {
    for (const e of this.enemies) {
      if (e.dead || !e.behaviors.has('polyrhythm_wave')) continue;
      // Three-against-four: one bullet per triplet, spiralling.
      if (step % (e.isBoss ? 1 : 3) !== 0) continue;
      const a = step * 0.7 + e.uid;
      this.fireEnemyProjectile(e, a, 150, 0.7, '#c78bff');
    }
  }

  private effectiveCadence(e: SimEnemy): number {
    let raw = e.beatCadence;
    if (e.isBoss) raw /= Math.max(0.5, this.mut.bossAttackRateMult ?? 1);
    if (e.isBoss || e.archetype === 'shooter' || e.archetype === 'sniper' || e.archetype === 'bomber') {
      raw /= Math.max(0.5, this.mut.enemyFireRateMult ?? 1);
    }
    let c = Math.max(1, Math.round(raw));
    if (e.enraged) c = Math.max(1, c - 1);
    return c;
  }

  // ===================================================================================
  // Wave director
  // ===================================================================================

  private setPhase(phase: SongPhase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    this.emit({ type: 'phase_change', phase });
    const label = phase === 'FINAL_BOSS' ? 'FINAL BOSS' : phase;
    this.spawnText(this.player.x, this.player.y - 70, `— ${label} —`, this.genre.palette.highlight, 2);
    if (this.mut.extraChaosMods) this.rollChaosMods();
    if (phase === 'CHORUS' || phase === 'BRIDGE') {
      this.spawnShrine();
      this.shrineTimer = SHRINE_RESPAWN_SEC;
    } else if (phase === 'ENCORE') {
      this.shrineTimer = SHRINE_ENCORE_SEC;
    }
  }

  /** Chaos Mods mutator: re-roll 1–2 random extra subgenre modifiers for the new phase. */
  private rollChaosMods(): void {
    const pool = (Object.values(SUBGENRES) as SubgenreModifier[]).filter(
      (m) => !this.activeMods.some((a) => a.id === m.id),
    );
    this.chaosMods = [];
    const count = this.phase === 'CHORUS' || this.phase === 'ENCORE' || this.phase === 'FINAL_BOSS' ? 2 : 1;
    for (let i = 0; i < count && pool.length > 0; i++) {
      const idx = Math.floor(this.rng() * pool.length);
      this.chaosMods.push(pool[idx]);
      pool.splice(idx, 1);
    }
    if (this.chaosMods.length > 0) {
      const names = this.chaosMods.map((m) => `${m.badgeIcon} ${m.name}`).join(' + ');
      this.spawnText(this.player.x, this.player.y - 92, `CHAOS MOD: ${names}`, '#c78bff', 2.2);
    }
  }

  private updateDirector(): void {
    if (this.encore) return;
    const t = this.songTime;
    const pt = this.phaseTimes;

    if (!this.finalBossSpawned && t >= pt.finalBoss) {
      this.finalBossSpawned = true;
      this.setPhase('FINAL_BOSS');
      if (!this.debugDisableEnemySpawns) {
        this.spawnBoss(this.finalBossDef(), true, 1);
      }
      return;
    }
    if (this.finalBossSpawned) {
      if (this.finalBossDefeated && this.victoryTimer < 0 && t >= this.durationSec) {
        this.victoryTimer = 1.5;
        for (const o of this.enemies) if (!o.dead) this.killEnemy(o, false);
        for (const pr of this.projectiles) if (!pr.fromPlayer) pr.dead = true;
        this.spawnText(this.player.x, this.player.y - 52, 'SONG COMPLETE! VICTORY!', '#ffe14d', 2.2);
        return;
      }
      if (!this.bossEnragedBySongEnd && t >= this.durationSec && this.activeBoss && !this.activeBoss.dead) {
        this.bossEnragedBySongEnd = true;
        this.enrage(this.activeBoss, 'ENCORE RAGE!');
      }
      return;
    }
    if (t >= pt.miniboss) {
      if (!this.miniBossSpawned) {
        this.miniBossSpawned = true;
        this.setPhase('MINIBOSS');
        const def = this.miniBossDef();
        const hpScale = this.bossPool.length > 1 ? 0.8 : 0.5;
        if (!this.debugDisableEnemySpawns) {
          this.spawnBoss(def, false, hpScale);
        }
        this.nextBridgeBossAt = this.durationSec > 240 ? pt.miniboss + 80 : Infinity;
        return;
      }
      const miniAlive = this.enemies.some((e) => e.isBoss && !e.isFinalBoss && !e.dead);
      if (!miniAlive && t >= this.nextBridgeBossAt && t < pt.finalBoss - 30) {
        this.nextBridgeBossAt = t + 85;
        this.setPhase('MINIBOSS');
        if (!this.debugDisableEnemySpawns) {
          this.spawnBoss(this.miniBossDef(), false, 0.95);
        }
        return;
      }
      this.setPhase(miniAlive ? 'MINIBOSS' : 'BRIDGE');
      return;
    }
    if (t >= pt.chorus) this.setPhase('CHORUS');
    else if (t >= pt.verse) this.setPhase('VERSE');
    else this.setPhase('INTRO');
  }

  private spawnWave(beat: number): void {
    if (this.victoryTimer >= 0 || this.debugDisableEnemySpawns) return;
    const cfg = PHASE_CONFIG[this.phase];
    if (beat % cfg.spawnEveryBeats !== 0) return;
    const alive = this.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0);
    const density = clamp(this.mut.spawnDensityMult, 0.25, 4);
    const timeCapBonus = Math.min(12, Math.floor(this.songTime / 45));
    const cap = Math.min(45, Math.round((cfg.cap + timeCapBonus + (this.encore ? this.encoreLevel * 4 : 0)) * density));
    const basePer = cfg.perSpawn + (this.encore ? Math.floor(this.encoreLevel / 2) : 0);
    let per = basePer;
    if (density !== 1) {
      // Fractional densities carry over stochastically so e.g. 1.5x averages out correctly.
      const scaled = basePer * density;
      per = Math.floor(scaled) + (this.rng() < scaled - Math.floor(scaled) ? 1 : 0);
    }
    const count = Math.min(per, cap - alive);
    for (let i = 0; i < count; i++) {
      const def = this.pickEnemyDef(cfg.tierWeights);
      this.spawnEnemy(def, cfg.modChance);
    }
  }

  private pickEnemyDef(weights: [number, number, number]): EnemyDefinition {
    const byTier: EnemyDefinition[][] = [[], [], []];
    for (const d of this.enemyPool) byTier[clamp(d.tier, 1, 3) - 1].push(d);
    const w = weights.map((wt, i) => (byTier[i].length ? wt : 0));
    const total = w[0] + w[1] + w[2];
    if (total <= 0) return this.enemyPool[Math.floor(this.rng() * this.enemyPool.length)];
    let r = this.rng() * total;
    for (let i = 0; i < 3; i++) {
      if (r < w[i]) return byTier[i][Math.floor(this.rng() * byTier[i].length)];
      r -= w[i];
    }
    return byTier[0][0] ?? this.enemyPool[0];
  }

  private spawnPosition(minDist: number): { x: number; y: number } {
    const p = this.player;
    for (let attempt = 0; attempt < 16; attempt++) {
      const a = this.rng() * Math.PI * 2;
      const d = minDist + this.rng() * 120;
      const x = clamp(p.x + Math.cos(a) * d, 42, this.worldW - 42);
      const y = clamp(p.y + Math.sin(a) * d, 42, this.worldH - 42);
      if (this.castleTerrain && this.castleTerrain.isBlockedAt(x, y, 14)) continue;
      if (dist2(x, y, p.x, p.y) >= (minDist * 0.6) ** 2) return { x, y };
    }
    // Fallback: farthest corner (snapped to safe castle floor if active).
    const fx = p.x < this.worldW / 2 ? this.worldW - 64 : 64;
    const fy = p.y < this.worldH / 2 ? this.worldH - 64 : 64;
    return this.castleTerrain ? this.castleTerrain.findNearestSafe(fx, fy, 14) : { x: fx, y: fy };
  }

  private earlyWarmup(floor: number): number {
    return clamp(floor + (this.songTime / 55) * (1 - floor), floor, 1);
  }

  private difficultyScale(): number {
    const base =
      1 +
      this.songTime / 180 +
      Math.max(0, this.songTime - 180) / 300 +
      (this.encore ? this.encoreLevel * 0.35 : 0);
    return base * this.earlyWarmup(0.68);
  }

  private createEnemy(def: EnemyDefinition, x: number, y: number, mods: SubgenreModifier[], hpScale: number): SimEnemy {
    let hpMult = 1;
    let speedMult = 1;
    let damageMult = 1;
    let sizeMult = 1;
    const behaviors = new Set<BehaviorTag>();
    for (const m of mods) {
      hpMult *= m.statMultipliers.hp;
      speedMult *= m.statMultipliers.speed;
      damageMult *= m.statMultipliers.damage;
      sizeMult *= m.statMultipliers.size;
      behaviors.add(m.behaviorTag);
    }
    const hp = def.hp * hpScale * clamp(hpMult, 0.5, 2.5);
    const speedWarmup = def.isBoss ? 1 : this.earlyWarmup(0.8);
    const dmgWarmup = def.isBoss ? 1 : this.earlyWarmup(0.72);
    let speed = def.speed * clamp(speedMult, 0.6, 1.8) * clamp(this.mut.enemySpeedMult, 0.5, 2) * speedWarmup;
    if (def.isBoss) speed *= clamp(this.mut.bossSpeedMult ?? 1, 0.5, 2.5);
    const damage = def.damage * clamp(damageMult, 0.6, 2.2) * clamp(this.mut.enemyDamageMult ?? 1, 0.5, 3) * dmgWarmup;
    const radius = def.radius * clamp(sizeMult, 0.7, 1.6);
    let cadence = Math.max(1, def.beatCadence);
    if (behaviors.has('thrash_flurry')) {
      cadence = Math.max(1, Math.floor(cadence / 2));
      speed *= 1.15;
    }
    const name = mods.length ? `${mods[0].prefix} ${def.name}` : def.name;
    const e: SimEnemy = {
      uid: this.nextUid++,
      defId: def.id,
      name,
      genreId: def.genreId,
      subgenres: mods.map((m) => m.id),
      isBoss: def.isBoss,
      archetype: def.archetype,
      spriteShape: def.spriteShape,
      spriteSeed: def.spriteSeed,
      x,
      y,
      vx: 0,
      vy: 0,
      radius,
      hp: Math.max(1, Math.round(hp)),
      maxHp: Math.max(1, Math.round(hp)),
      speed,
      damage,
      xpValue: def.xpValue,
      beatCadence: cadence,
      lastActionBeat: this.lastBeat + Math.floor(this.rng() * cadence),
      telegraphTimer: 0,
      telegraphAngle: 0,
      hitFlashTimer: 0,
      slowTimer: 0,
      stateTimer: 0,
      phase: this.rng() * Math.PI * 2,
      tint: mods[0]?.colorTint ?? null,
      badgeIcons: mods.map((m) => m.badgeIcon),
      behaviors,
      isFinalBoss: false,
      telegraphing: false,
      enraged: false,
      def,
      dead: false,
      pendingAction: false,
      splitDepth: 0,
      cloned: false,
      dashesQueued: 0,
      trailTimer: 0,
      pulseTimer: 0,
      dodgeCooldown: 0,
      strumQueue: 0,
      strumTimer: 0,
      actionCount: 0,
      bounceAngle: this.rng() * Math.PI * 2,
      orbitDir: this.rng() < 0.5 ? 1 : -1,
      contactCooldown: 0,
      baseSpeed: speed,
      stompCounter: Math.floor(this.rng() * 4),
      glitchTimer: 0.3 + this.rng() * 0.5,
      arcTimer: 0,
      arcAngle: 0,
      arcTurn: 0,
      armorTimer: 0,
      blinkHits: 0,
      blinkCooldown: 0,
      pulseEchoTimer: 0,
      burstEchoTimer: 0,
      summonCooldown: 2 + this.rng() * 2,
    };
    return e;
  }

  private registerEnemy(e: SimEnemy): void {
    this.enemies.push(e);
    if (!this.seenDefs.has(e.defId)) {
      this.seenDefs.add(e.defId);
      this.emit({ type: 'enemy_discovered', defId: e.defId, isBoss: e.isBoss });
    }
    if (e.behaviors.has('orbit_blades')) {
      const n = e.isBoss ? 5 : 3;
      for (let i = 0; i < n; i++) {
        this.projectiles.push({
          uid: this.nextUid++,
          fromPlayer: false,
          x: e.x,
          y: e.y,
          vx: 0,
          vy: 0,
          radius: 7,
          damage: e.damage * 0.6,
          life: 999,
          maxLife: 999,
          color: e.tint ?? '#e0e0ff',
          pierce: 999,
          dead: false,
          orbitOwner: e.uid,
          orbitRadius: e.radius + 26,
          orbitAngle: (i / n) * Math.PI * 2,
          orbitSpeed: 3.2 * e.orbitDir,
        });
      }
    }
  }

  private spawnEnemy(def: EnemyDefinition, modChance: number, at?: { x: number; y: number }): SimEnemy {
    const pos = at ?? this.spawnPosition(440);
    const mods = this.activeMods.filter(() => this.rng() < modChance);
    // Chaos Mods: phase-rolled extra modifiers stack on top (at most 3 total to stay readable).
    for (const m of this.chaosMods) if (mods.length < 3 && this.rng() < 0.6) mods.push(m);
    const e = this.createEnemy(def, pos.x, pos.y, mods, this.difficultyScale());
    this.registerEnemy(e);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.spawnParticle(pos.x, pos.y, Math.cos(a) * 60, Math.sin(a) * 60, e.tint ?? this.genre.palette.accent, 3, 0.4);
    }
    return e;
  }

  private spawnBoss(def: EnemyDefinition, isFinal: boolean, hpScale: number): SimEnemy {
    const pos = this.spawnPosition(300);
    const e = this.createEnemy({ ...def, isBoss: true }, pos.x, pos.y, this.activeMods, hpScale * (1 + this.songTime / 400));
    e.isFinalBoss = isFinal;
    if (!isFinal && def === this.bossPool[this.bossPool.length - 1] && this.bossPool.length === 1) {
      e.radius *= 0.8;
      e.name = `Opening Act: ${e.name}`;
    }
    this.registerEnemy(e);
    if (isFinal || !this.activeBoss || this.activeBoss.dead) this.activeBoss = e;
    this.addTrauma(0.5);
    this.flash = { color: '#ff2050', alpha: 0.45 };
    this.spawnText(pos.x, pos.y - e.radius - 20, e.name.toUpperCase(), '#ff4060', 2.5);
    this.audio?.playBossSpawn?.();
    this.emit({ type: 'boss_spawn', name: e.name, isFinal });
    return e;
  }

  private enrage(e: SimEnemy, label: string): void {
    if (e.enraged) return;
    e.enraged = true;
    e.speed *= 1.25;
    e.baseSpeed = e.speed;
    this.spawnText(e.x, e.y - e.radius - 24, label, '#ff3030', 1.6);
    this.addTrauma(0.35);
  }

  // ===================================================================================
  // Player
  // ===================================================================================

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.attackAnimTimer = Math.max(0, p.attackAnimTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.attackVisual.timer = p.attackAnimTimer;
    this.attackVisual.active = p.attackAnimTimer > 0;

    // Slow from hazards (tar etc.).
    let slow = 1;
    for (const h of this.hazards) {
      if (h.dead || h.fromPlayer || h.slowFactor >= 1) continue;
      if (dist2(h.x, h.y, p.x, p.y) <= (h.radius + p.radius) ** 2) slow = Math.min(slow, h.slowFactor);
    }
    // chopped_drag: lingering slow after being hit by a heavy drag shot.
    this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
    if (this.playerSlowTimer > 0) slow = Math.min(slow, 0.55);

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      if (this.dashTimer <= 0) this.dashOnBeat = false;
      p.vx = this.dashDirX * DASH_SPEED;
      p.vy = this.dashDirY * DASH_SPEED;
      if (this.rng() < 0.6) this.spawnParticle(p.x, p.y, 0, 0, this.genre.palette.highlight, 4, 0.25);
    } else {
      const speed = (this.character?.moveSpeed ?? PLAYER_BASE_SPEED) * this.moveSpeedMult() * slow;
      const tx = this.moveX * speed;
      const ty = this.moveY * speed;
      const k = 1 - Math.exp(-dt * 14);
      p.vx += (tx - p.vx) * k;
      p.vy += (ty - p.vy) * k;
    }
    const nx = clamp(p.x + p.vx * dt, p.radius, this.worldW - p.radius);
    const ny = clamp(p.y + p.vy * dt, p.radius, this.worldH - p.radius);
    if (this.castleTerrain) {
      const prevZ = this.castleTerrain.sampleHeight(p.x, p.y);
      const moved = this.castleTerrain.resolveMove(p.x, p.y, nx, ny, this.dashTimer > 0, p.radius, true);
      if (this.dashTimer <= 0) {
        if (Math.abs(moved.x - p.x) < 0.05 && Math.abs(nx - p.x) > 0.2) p.vx = 0;
        if (Math.abs(moved.y - p.y) < 0.05 && Math.abs(ny - p.y) > 0.2) p.vy = 0;
      }
      p.x = moved.x;
      p.y = moved.y;
      const nextZ = this.castleTerrain.sampleHeight(p.x, p.y);
      if (nextZ < prevZ - 14) {
        // One-way ledge hop clearance nudge + stone dust landing puff
        const md = Math.hypot(p.vx, p.vy) || 1;
        const nudged = this.castleTerrain.resolveMove(
          p.x,
          p.y,
          p.x + (p.vx / md) * 10,
          p.y + (p.vy / md) * 10,
          true,
          p.radius,
          true,
        );
        p.x = nudged.x;
        p.y = nudged.y;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + this.rng() * 0.4;
          this.spawnParticle(p.x, p.y, Math.cos(a) * 34, Math.sin(a) * 24, '#a8a29e', 2.5, 0.28);
        }
      }
      if (this.castleTerrain.isBlockedAt(p.x, p.y, p.radius)) {
        const safe = this.castleTerrain.findNearestSafe(p.x, p.y, p.radius);
        p.x = safe.x;
        p.y = safe.y;
      }
    } else {
      p.x = nx;
      p.y = ny;
    }
    const moving = Math.hypot(p.vx, p.vy);
    if (moving > 10) p.walkPhase = (p.walkPhase + dt * moving * 0.05) % (Math.PI * 2);
    if (Math.abs(this.moveX) > 0.1 && p.attackAnimTimer <= 0) p.facing = this.moveX > 0 ? 1 : -1;

    // Groove decays if idle.
    if (this.time - this.lastGrooveGainTime > 3) p.groove = Math.max(0, p.groove - 2 * dt);

    // Vampiric Arena mutator: drain 1 HP every 2.5s while playing.
    if (this.mut.vampiricArena && this.victoryTimer < 0 && p.hp > 0) {
      this.vampiricTimer += dt;
      while (this.vampiricTimer >= 2.5 && p.hp > 0) {
        this.vampiricTimer -= 2.5;
        p.hp = Math.max(0, p.hp - 1);
        if (p.hp <= 0) {
          this.finishRun(false);
          return;
        }
      }
    }

    this.updateOrbitals();
  }

  private updateOrbitals(): void {
    const upgradeDiscs = this.upgradeStacks('orbital_disc');
    // Scratch Necro's starting disc + synergy evolutions add to the relic discs.
    const n = upgradeDiscs + (this.character?.startingOrbitals ?? 0) + Math.max(0, Math.floor(this.syn.extraOrbitals));
    this.orbitals.length = 0;
    if (n <= 0) return;
    const p = this.player;
    const orbitR = 64 + n * 4;
    const perDisc = upgradeDiscs > 0 ? absAmount(this.upgradeTotal('orbital_disc') / upgradeDiscs, 10) : 10;
    const dmg = perDisc * this.damageMult();
    for (let i = 0; i < n; i++) {
      const a = this.time * 3.4 + (i / n) * Math.PI * 2;
      this.orbitals.push({ x: p.x + Math.cos(a) * orbitR, y: p.y + Math.sin(a) * orbitR, radius: 9 });
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      for (const o of this.orbitals) {
        if (dist2(o.x, o.y, e.x, e.y) <= (o.radius + e.radius) ** 2) {
          const last = this.orbitalHitTimes.get(e.uid) ?? -99;
          if (this.time - last >= 0.35) {
            this.orbitalHitTimes.set(e.uid, this.time);
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            this.damageEnemy(e, dmg, null, Math.cos(a) * 120, Math.sin(a) * 120, false);
          }
          break;
        }
      }
    }
  }

  private performAttack(judgment: BeatJudgment, errorMs: number): void {
    const p = this.player;
    const style = this.character?.weaponStyle;
    this.attackCooldown = ATTACK_COOLDOWN * this.attackCooldownMult();
    p.attackAnimTimer = ATTACK_ANIM_TIME;
    const arc = (this.character?.attackArc ?? BASE_ATTACK_ARC) * this.arcMult();
    const range = (this.character?.attackRange ?? BASE_ATTACK_RANGE) * this.rangeMult();
    this.attackVisual = {
      active: true,
      angle: p.aimAngle,
      arc,
      range,
      judgment,
      timer: ATTACK_ANIM_TIME,
      maxTimer: ATTACK_ANIM_TIME,
      style,
    };
    this.lastJudgment = judgment;
    this.lastJudgmentTime = this.songTime;

    if (judgment === 'OFF' && this.isStrictBeat()) {
      this.offHits++;
      this.combo = 0;
      this.perfectChain = 0;
      // Iron Beat: off-beat misses also bleed Groove.
      if (this.mut.strictBeatWindow) p.groove = Math.max(0, p.groove - 10);
      this.registerStyle('OFF');
      this.spawnText(p.x, p.y - 30, 'MISS', JUDGMENT_COLOR.OFF, 0.6);
      this.audio?.playSlash?.('OFF');
      this.emit({ type: 'miss' });
      this.emit({ type: 'judgment', judgment, combo: this.combo, errorMs });
      return;
    }

    let mult = JUDGMENT_MULT[judgment];
    if (judgment === 'PERFECT') {
      this.perfectHits++;
      this.combo++;
      this.perfectChain++;
      this.maxPerfectChain = Math.max(this.maxPerfectChain, this.perfectChain);
      mult *= 1 + pct(this.upgradeTotal('crit_perfect')) + this.perfectCritBonus();
      this.addScore(50 * (1 + Math.min(this.combo, 100) * 0.02));
    } else if (judgment === 'GOOD') {
      this.goodHits++;
      this.combo++;
      this.perfectChain = 0;
      this.addScore(20 * (1 + Math.min(this.combo, 100) * 0.02));
    } else {
      this.offHits++;
      this.combo = 0;
      this.perfectChain = 0;
    }
    this.addGroove(JUDGMENT_GROOVE[judgment]);
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.registerStyle(judgment);

    const comboBonus = 1 + Math.min(this.combo, 50) * 0.01;
    const dmg = BASE_ATTACK_DAMAGE * this.damageMult() * mult * comboBonus;

    let hitAny = false;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.radius) continue;
      const tolerance = d > 0 ? Math.asin(Math.min(1, e.radius / d)) : Math.PI;
      if (Math.abs(wrapAngle(Math.atan2(dy, dx) - p.aimAngle)) > arc / 2 + tolerance) continue;
      let kb = e.isBoss ? 40 : judgment === 'PERFECT' ? 320 : 220;
      if (style === 'hammer') kb *= e.isBoss ? 1.5 : 2.2; // Subwoofer Hammer: crushing knockback
      const nx = dx / (d || 1);
      const ny = dy / (d || 1);
      this.damageEnemy(e, dmg, judgment, nx * kb, ny * kb, false);
      // Twin Break-Daggers: a second, lighter cross-slash on every hit.
      if (style === 'daggers' && !e.dead) this.damageEnemy(e, dmg * 0.55, judgment, nx * kb * 0.3, ny * kb * 0.3, false);
      hitAny = true;
    }
    for (const c of this.crates) {
      if (c.hp <= 0) continue;
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + c.radius) continue;
      const tolerance = d > 0 ? Math.asin(Math.min(1, c.radius / d)) : Math.PI;
      if (Math.abs(wrapAngle(Math.atan2(dy, dx) - p.aimAngle)) > arc / 2 + tolerance) continue;
      this.damageCrate(c, dmg, judgment);
      hitAny = true;
    }
    if (judgment !== 'OFF') this.chargeShrine();
    this.weaponFlavor(style, judgment, dmg, range);

    // Enemy projectiles can be parried by an on-beat slash.
    if (judgment !== 'OFF') {
      for (const pr of this.projectiles) {
        if (pr.fromPlayer || pr.dead || pr.orbitOwner !== undefined) continue;
        const dx = pr.x - p.x;
        const dy = pr.y - p.y;
        if (dx * dx + dy * dy > range * range) continue;
        if (Math.abs(wrapAngle(Math.atan2(dy, dx) - p.aimAngle)) > arc / 2) continue;
        pr.dead = true;
        this.spawnParticle(pr.x, pr.y, 0, 0, '#ffffff', 5, 0.2);
      }
    }

    const echoStacks = this.upgradeStacks('projectile_echo');
    if (echoStacks > 0 && judgment !== 'OFF') {
      const echoDmg = dmg * Math.max(0.25, pct(this.upgradeTotal('projectile_echo') / echoStacks) || 0.5);
      const spread = 0.18;
      for (let i = 0; i < echoStacks; i++) {
        const a = p.aimAngle + (i - (echoStacks - 1) / 2) * spread;
        this.projectiles.push({
          uid: this.nextUid++,
          fromPlayer: true,
          x: p.x + Math.cos(a) * 20,
          y: p.y + Math.sin(a) * 20,
          vx: Math.cos(a) * 520,
          vy: Math.sin(a) * 520,
          radius: 8,
          damage: echoDmg,
          life: 0.8,
          maxLife: 0.8,
          color: JUDGMENT_COLOR[judgment],
          pierce: 2,
          dead: false,
          hitSet: new Set(),
        });
      }
    }

    // Visuals.
    const color = JUDGMENT_COLOR[judgment];
    this.spawnText(p.x, p.y - 34, judgment === 'OFF' ? 'OFF' : judgment, color, 0.7);
    if (this.combo >= 5 && judgment !== 'OFF' && this.combo % 5 === 0) {
      this.spawnText(p.x, p.y - 54, `${this.combo} COMBO`, this.genre.palette.highlight, 0.9);
    }
    const sparks = judgment === 'PERFECT' ? 14 : judgment === 'GOOD' ? 8 : 4;
    for (let i = 0; i < sparks; i++) {
      const a = p.aimAngle + (this.rng() - 0.5) * arc;
      const s = 120 + this.rng() * 200;
      this.spawnParticle(p.x + Math.cos(a) * range * 0.6, p.y + Math.sin(a) * range * 0.6, Math.cos(a) * s, Math.sin(a) * s, color, 3, 0.3);
    }
    if (hitAny && judgment === 'PERFECT') this.addTrauma(0.04);
    this.audio?.playSlash?.(judgment);
    this.emit({ type: 'judgment', judgment, combo: this.combo, errorMs });
  }

  /** Per-DJ-Class signature effects layered on top of the core beat-slash. */
  private weaponFlavor(style: WeaponStyle | undefined, judgment: BeatJudgment, dmg: number, range: number): void {
    if (!style || judgment === 'OFF') return;
    const p = this.player;
    const ax = Math.cos(p.aimAngle);
    const ay = Math.sin(p.aimAngle);
    const color = this.character?.accentColor ?? JUDGMENT_COLOR[judgment];

    if (style === 'hammer') {
      // Ground slam shockwave at the hammer's impact point.
      this.addHazard({
        kind: 'nova',
        fromPlayer: true,
        x: clamp(p.x + ax * range * 0.6, 0, this.worldW),
        y: clamp(p.y + ay * range * 0.6, 0, this.worldH),
        radius: 12,
        maxRadius: range * (judgment === 'PERFECT' ? 0.9 : 0.65),
        damagePerTick: dmg * 0.45,
        slowFactor: 1,
        life: 0.35,
        color,
        ring: true,
        oneShot: true,
      });
      if (judgment === 'PERFECT') this.addTrauma(0.05);
    } else if (style === 'laser') {
      // Laser Keytar: a long piercing beam down the aim line.
      const speed = 900;
      const life = (range * 2.4) / speed;
      this.projectiles.push({
        uid: this.nextUid++,
        fromPlayer: true,
        x: p.x + ax * 18,
        y: p.y + ay * 18,
        vx: ax * speed,
        vy: ay * speed,
        radius: 7,
        damage: dmg * 0.7,
        life,
        maxLife: life,
        color,
        pierce: judgment === 'PERFECT' ? 8 : 4,
        dead: false,
        hitSet: new Set(),
      });
    } else if (style === 'bomb') {
      // Downbeat Bass-Bombs: explosive AoE at the aim point; downbeats hit harder and wider.
      const downbeat = ((this.clock.getBeatIndex() % 4) + 4) % 4 === 0;
      const big = judgment === 'PERFECT' || downbeat;
      const bx = clamp(p.x + ax * range * 0.75, 0, this.worldW);
      const by = clamp(p.y + ay * range * 0.75, 0, this.worldH);
      this.addHazard({
        kind: 'nova',
        fromPlayer: true,
        x: bx,
        y: by,
        radius: 10,
        maxRadius: big ? 110 : 70,
        damagePerTick: dmg * (big ? 1.1 : 0.7),
        slowFactor: 1,
        life: 0.4,
        color,
        ring: true,
        oneShot: true,
      });
      this.spawnBurst(bx, by, color, big ? 18 : 8);
      if (big) this.addTrauma(0.12);
    }
  }

  private addGroove(amount: number): void {
    if (amount <= 0) return;
    const before = this.player.groove;
    this.player.groove = Math.min(MAX_GROOVE, before + amount * this.grooveGainMult());
    this.lastGrooveGainTime = this.time;
    if (before < BREAK_BURST_COST && this.player.groove >= BREAK_BURST_COST) {
      this.spawnText(this.player.x, this.player.y - 60, 'BREAK READY!', this.genre.palette.accent, 1.2);
    }
  }

  private hurtPlayer(amount: number, sourceX: number, sourceY: number, knockback = 260): boolean {
    const p = this.player;
    if (p.invulnTimer > 0 || this.dashTimer > 0 || amount <= 0 || this.victoryTimer >= 0) return false;
    const dmg = Math.max(1, Math.round(amount));
    p.hp = Math.max(0, p.hp - dmg);
    p.invulnTimer = HURT_INVULN;
    p.hitFlashTimer = 0.25;
    this.combo = 0;
    // Taking a hit tanks Style: two "misses" into the recent-accuracy window.
    this.recentJudgments.push(0, 0);
    while (this.recentJudgments.length > STYLE_RECENT) this.recentJudgments.shift();
    const a = Math.atan2(p.y - sourceY, p.x - sourceX);
    p.vx += Math.cos(a) * knockback;
    p.vy += Math.sin(a) * knockback;
    this.addTrauma(0.2);
    this.flash = { color: '#ff0030', alpha: 0.35 };
    this.spawnText(p.x, p.y - 26, `-${dmg}`, '#ff4060', 0.8);
    this.audio?.playPlayerHurt?.();
    this.emit({ type: 'player_hurt', damage: dmg, hp: p.hp });
    if (p.hp <= 0) this.finishRun(false);
    return true;
  }

  private healPlayer(amount: number): void {
    const p = this.player;
    if (amount <= 0 || p.hp >= p.maxHp) return;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + amount);
    const healed = Math.round(p.hp - before);
    if (healed >= 1) this.spawnText(p.x, p.y - 30, `+${healed}`, '#5dff8a', 0.7);
  }

  private gainXp(amount: number): void {
    const p = this.player;
    p.xp += amount;
    let levels = 0;
    while (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level++;
      p.xpToNext = Math.round(p.xpToNext * 1.22 + 6);
      levels++;
    }
    if (levels > 0) {
      this.pendingLevelUps += levels;
      if (this.status === 'PLAYING') this.openLevelUp();
    }
  }

  private openLevelUp(): void {
    const choices = this.rollUpgradeChoices(3);
    this.audio?.playLevelUp?.();
    if (choices.length === 0) {
      // Everything is maxed: convert to a heal.
      this.healPlayer(this.player.maxHp * 0.3);
      this.pendingLevelUps = 0;
      return;
    }
    this.pendingChoices = choices;
    this.status = 'LEVEL_UP';
    this.moveX = 0;
    this.moveY = 0;
    this.emit({ type: 'level_up', level: this.player.level, choices: [...choices] });
  }

  private rollUpgradeChoices(n: number, exclude?: ReadonlySet<string>): UpgradeDefinition[] {
    const weight: Record<UpgradeDefinition['rarity'], number> = { COMMON: 60, RARE: 28, LEGENDARY: 9 };
    const avail = this.upgradePool.filter(
      (u) =>
        (this.activeUpgrades[u.id] ?? 0) < Math.max(1, u.maxStacks) &&
        !exclude?.has(u.id) &&
        !this.banishedUpgrades.has(u.id),
    );
    const result: UpgradeDefinition[] = [];
    while (result.length < n && avail.length > 0) {
      const total = avail.reduce((s, u) => s + (weight[u.rarity] ?? 30), 0);
      let r = this.rng() * total;
      let idx = 0;
      for (; idx < avail.length - 1; idx++) {
        r -= weight[avail[idx].rarity] ?? 30;
        if (r < 0) break;
      }
      result.push(avail[idx]);
      avail.splice(idx, 1);
    }
    return result;
  }

  private applyInstantUpgrade(u: UpgradeDefinition): void {
    const p = this.player;
    if (u.effectType === 'max_hp') {
      const add = absAmount(u.value, PLAYER_BASE_HP);
      p.maxHp += add;
      p.hp += add;
    } else if (u.effectType === 'heal_hp') {
      this.healPlayer(absAmount(u.value, p.maxHp));
    }
  }

  // ---- upgrade stat helpers
  private upgradeTotal(type: UpgradeEffectType): number {
    let total = 0;
    for (const id in this.activeUpgrades) {
      const def = this.upgradeById.get(id);
      if (def && def.effectType === type) total += def.value * this.activeUpgrades[id];
    }
    return total;
  }

  private upgradeStacks(type: UpgradeEffectType): number {
    let n = 0;
    for (const id in this.activeUpgrades) {
      const def = this.upgradeById.get(id);
      if (def && def.effectType === type) n += this.activeUpgrades[id];
    }
    return n;
  }

  private damageMult(): number {
    const relics = Math.max(0.1, 1 + pct(this.upgradeTotal('damage_pct')) + this.syn.damagePct);
    const loadout = (this.character?.damageMult ?? 1) * this.meta.damageMult * this.mut.playerDamageMult;
    return Math.max(0.1, relics * loadout);
  }
  private arcMult(): number {
    return clamp(1 + pct(this.upgradeTotal('attack_arc')), 0.5, 3.2);
  }
  private rangeMult(): number {
    return clamp(1 + pct(this.upgradeTotal('attack_range')) + this.syn.rangePct, 0.5, 3.5);
  }
  private moveSpeedMult(): number {
    return clamp(1 + pct(this.upgradeTotal('move_speed')), 0.5, 2.5);
  }
  private beatWindowScale(): number {
    const relics = clamp(1 + pct(this.upgradeTotal('beat_window')), 0.5, 2.5);
    const tightSync = 1 + Math.max(0, this.meta.beatWindowMs) / PERFECT_WINDOW_MS;
    const iron = this.mut.strictBeatWindow ? 0.8 : 1;
    return clamp(relics * tightSync * iron, 0.4, 3);
  }
  private dashCooldownMult(): number {
    return clamp(1 - pct(this.upgradeTotal('dash_cooldown')), 0.25, 1);
  }
  private grooveGainMult(): number {
    const relics = Math.max(0, 1 + pct(this.upgradeTotal('groove_gain')) + this.syn.grooveGainPct);
    return relics * (this.character?.grooveGainMult ?? 1) * (this.mut.grooveGainMult ?? 1);
  }
  private magnetRange(): number {
    const necro = this.character?.weaponStyle === 'orbital' ? 1.5 : 1; // Scratch Necro's spectral pull
    return 70 * (1 + pct(this.upgradeTotal('xp_magnet'))) * this.meta.magnetMult * necro;
  }

  // ---- Phase C helpers

  private isStrictBeat(): boolean {
    return this.settings.strictBeatMode || this.mut.strictBeatWindow;
  }

  /** Attack cooldown multiplier from DJ Class weapon weight and FEVER cadence. */
  private attackCooldownMult(): number {
    const style = this.character?.weaponStyle;
    const weight = style === 'daggers' ? 0.7 : style === 'hammer' ? 1.3 : 1;
    return weight / (this.feverTimer > 0 ? FEVER_CADENCE_MULT : 1);
  }

  /** Extra PERFECT crit multiplier from DJ Class, Gold Stylus meta, and synergies. */
  private perfectCritBonus(): number {
    const cls = this.character ? this.character.critPerfectBonus * 0.4 : 0;
    return cls + this.meta.critPerfectBonus + this.syn.critMult;
  }

  /** All score flows through here: Remix Mutator bonus × FEVER multiplier. */
  private addScore(amount: number): void {
    if (!(amount > 0)) return;
    this.score += amount * this.mut.scoreMult * (this.feverTimer > 0 ? FEVER_REWARD_MULT : 1);
  }

  private scaledXp(amount: number): number {
    const mult = this.mut.xpMult * (this.feverTimer > 0 ? FEVER_REWARD_MULT : 1);
    return mult === 1 ? amount : Math.max(1, Math.round(amount * mult));
  }

  /** Records a strike in the recent-accuracy window and refreshes Style Rank. */
  private registerStyle(judgment: BeatJudgment): void {
    this.recentJudgments.push(judgment === 'PERFECT' ? 1 : judgment === 'GOOD' ? 0.55 : 0);
    while (this.recentJudgments.length > STYLE_RECENT) this.recentJudgments.shift();
    this.lastStyleActionTime = this.time;
    this.refreshStyle();
  }

  /** Style score (0..100): half from combo, half from recent beat accuracy, minus idle decay. */
  private computeStyleScore(): number {
    const comboPart = (Math.min(this.combo, 40) / 40) * 50;
    const n = this.recentJudgments.length;
    // Accuracy only counts fully once the window has some history.
    const acc = n > 0 ? this.recentJudgments.reduce((s, v) => s + v, 0) / Math.max(n, 6) : 0;
    const idle = Math.max(0, this.time - this.lastStyleActionTime - STYLE_IDLE_GRACE) * STYLE_IDLE_DECAY;
    return clamp(comboPart + acc * 50 - idle, 0, 100);
  }

  private refreshStyle(): void {
    this.styleScore = this.computeStyleScore();
    const next = styleRankFor(this.styleScore);
    if (next === this.styleRank) return;
    const prev = this.styleRank;
    const up = STYLE_RANKS.indexOf(next) > STYLE_RANKS.indexOf(prev);
    this.styleRank = next;
    if (STYLE_RANKS.indexOf(next) > STYLE_RANKS.indexOf(this.peakStyleRank)) this.peakStyleRank = next;
    this.emit({ type: 'style_rank', rank: next, previous: prev });
    if (up && STYLE_RANKS.indexOf(next) >= 3) {
      this.spawnText(this.player.x, this.player.y - 78, `STYLE ${next}!`, STYLE_RANK_COLOR[next], 1.1);
    }
    if (up && STYLE_RANKS.indexOf(next) >= FEVER_RANK_INDEX) this.activateFever(false);
  }

  private updateStyle(dt: number): void {
    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      if (this.feverTimer > 0 && Math.floor(this.time * 20) % 2 === 0) {
        const a = this.time * 7;
        this.spawnParticle(this.player.x + Math.cos(a) * 18, this.player.y + Math.sin(a) * 18, 0, -40, FEVER_GOLD, 2, 0.4);
      }
      if (this.feverTimer === 0) {
        this.feverCooldown = FEVER_COOLDOWN;
        this.emit({ type: 'fever', active: false });
      }
    } else if (this.feverCooldown > 0) {
      this.feverCooldown = Math.max(0, this.feverCooldown - dt);
      // Still riding S+ when the cooldown ends? Re-ignite.
      if (this.feverCooldown === 0 && STYLE_RANKS.indexOf(this.styleRank) >= FEVER_RANK_INDEX) this.activateFever(false);
    }
    this.refreshStyle();
  }

  /** Enters (or extends) FEVER OVERDRIVE. `forced` = groove burst, ignoring the cooldown. */
  private activateFever(forced: boolean): void {
    if (this.status !== 'PLAYING') return;
    if (!forced && (this.feverTimer > 0 || this.feverCooldown > 0)) return;
    const duration = FEVER_BASE_DURATION * (1 + Math.max(0, this.syn.feverDurationPct));
    const wasActive = this.feverTimer > 0;
    this.feverTimer = Math.max(this.feverTimer, duration);
    this.feverCooldown = 0;
    if (wasActive) return;
    this.feverCount++;
    const p = this.player;
    this.flash = { color: FEVER_GOLD, alpha: 0.5 };
    this.addTrauma(0.3);
    this.spawnText(p.x, p.y - 100, '★ FEVER OVERDRIVE ★', FEVER_GOLD, 2);
    this.spawnText(p.x, p.y - 82, 'x2 SCORE · x2 XP · +35% CADENCE', '#fff6a8', 1.6);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      this.spawnParticle(p.x, p.y, Math.cos(a) * 240, Math.sin(a) * 240, FEVER_GOLD, 3, 0.6);
    }
    this.emit({ type: 'fever', active: true });
  }

  /** Activates any newly-completed Overclocked Relic Synergies. */
  private checkSynergies(): void {
    const owned = new Set(this.synergies.map((s) => s.id));
    const fresh = findActiveSynergies(this.activeUpgrades).filter((s) => !owned.has(s.id));
    if (fresh.length === 0) return;
    const p = this.player;
    fresh.forEach((s, i) => {
      this.synergies.push(s);
      const y = p.y - 110 - i * 22;
      this.spawnText(p.x, y, `${s.icon} SYNERGY: ${s.name.toUpperCase()} ${s.icon}`, s.color, 2.6);
      this.spawnText(p.x, y + 14, `[${s.effectTag}] ${s.bonusDescription}`, '#ffffff', 2.2);
      this.spawnBurst(p.x, p.y, s.color, 40);
      this.emit({ type: 'synergy', id: s.id, name: s.name, icon: s.icon, color: s.color });
    });
    this.recomputeSynergyBonuses();
    this.flash = { color: fresh[0].color, alpha: 0.6 };
    this.addTrauma(0.2);
  }

  private recomputeSynergyBonuses(): void {
    const t: SynergyTotals = { ...ZERO_SYNERGY };
    for (const s of this.synergies) {
      for (const k of Object.keys(t) as (keyof SynergyTotals)[]) t[k] += s.statBonuses[k] ?? 0;
    }
    this.syn = t;
  }

  private computeCredits(victory: boolean): number {
    return this.bonusCredits + computeRunCredits({
      score: this.score,
      kills: this.kills,
      bossesDefeated: this.bossesDefeated,
      victory,
      levelReached: this.player.level,
      mutatorCreditMult: this.mut.creditMult,
      metaCreditMult: this.meta.creditMult,
    });
  }

  // ===================================================================================
  // Enemies
  // ===================================================================================

  private beginAction(e: SimEnemy): void {
    e.pendingAction = true;
    e.telegraphAngle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
    let tele = 0.25;
    switch (e.archetype) {
      case 'dasher':
      case 'teleporter':
        tele = 0.4;
        break;
      case 'sniper':
        tele = 0.75;
        break;
      case 'tank':
      case 'summoner':
        tele = 0.5;
        break;
      case 'chaser':
      case 'bouncer':
        tele = 0.15;
        break;
      default:
        break;
    }
    if (e.behaviors.has('dramatic_slam')) tele = Math.max(tele, 0.65);
    if (e.behaviors.has('taiko_quake')) tele = Math.max(tele, 0.6);
    if (e.behaviors.has('power_charge')) tele = Math.max(tele, 0.55);
    if (e.behaviors.has('thrash_flurry')) tele *= 0.6;
    if (e.isBoss) tele = Math.max(tele, e.enraged ? 0.4 : 0.55);
    e.telegraphTimer = tele;
    e.telegraphing = true;
  }

  private executeAction(e: SimEnemy): void {
    e.pendingAction = false;
    e.telegraphing = false;
    e.actionCount++;
    const p = this.player;
    const aim = e.telegraphAngle;
    const toPlayer = Math.atan2(p.y - e.y, p.x - e.x);
    const d = Math.sqrt(dist2(e.x, e.y, p.x, p.y));

    if (e.isBoss) {
      this.bossAction(e, toPlayer);
    } else {
      switch (e.archetype) {
        case 'chaser':
          if (d < 220) this.startDash(e, toPlayer, 2.2, 0.22);
          break;
        case 'shooter':
        case 'orbiter':
          this.fireEnemyProjectile(e, toPlayer, 210, 1);
          break;
        case 'dasher':
          this.startDash(e, aim, 3.4, 0.35);
          break;
        case 'bomber':
          this.addHazard({
            kind: 'nova',
            fromPlayer: false,
            x: e.x,
            y: e.y,
            radius: 6,
            maxRadius: 70,
            damagePerTick: e.damage,
            slowFactor: 1,
            life: 0.6,
            color: '#ff8a3d',
            ring: false,
            oneShot: true,
          });
          break;
        case 'summoner':
          this.summonMinions(e, 2);
          break;
        case 'sniper':
          this.fireEnemyProjectile(e, aim, 520, 1.3, '#ff3050', 5);
          break;
        case 'tank':
          this.startDash(e, toPlayer, 2, 0.5);
          break;
        case 'teleporter': {
          const a = this.rng() * Math.PI * 2;
          const r = 100 + this.rng() * 50;
          this.spawnBurst(e.x, e.y, e.tint ?? '#b080ff', 10);
          e.x = clamp(p.x + Math.cos(a) * r, e.radius, this.worldW - e.radius);
          e.y = clamp(p.y + Math.sin(a) * r, e.radius, this.worldH - e.radius);
          this.spawnBurst(e.x, e.y, e.tint ?? '#b080ff', 10);
          break;
        }
        case 'bouncer':
          e.bounceAngle = toPlayer + (this.rng() - 0.5) * 0.6;
          break;
      }
    }
    this.executeBehaviors(e, toPlayer);
  }

  private executeBehaviors(e: SimEnemy, toPlayer: number): void {
    const b = e.behaviors;
    if (b.size === 0) return;
    if (b.has('acid_pool')) {
      this.fireEnemyProjectile(e, toPlayer, 190, 1, '#9dff3d', 7, 'acid');
    }
    if (b.has('double_dash')) {
      if (e.stateTimer <= 0) this.startDash(e, toPlayer, 3, 0.2);
      e.dashesQueued = 1;
    }
    if (b.has('bass_ring')) {
      this.addHazard({
        kind: 'wobble',
        fromPlayer: false,
        x: e.x,
        y: e.y,
        radius: e.radius,
        maxRadius: e.isBoss ? 340 : 190,
        damagePerTick: e.damage * 0.8,
        slowFactor: 1,
        life: 1.1,
        color: '#7b5cff',
        ring: true,
        oneShot: true,
      });
    }
    if (b.has('trance_pulse')) {
      this.addHazard({
        kind: 'nova',
        fromPlayer: false,
        x: e.x,
        y: e.y,
        radius: e.radius,
        maxRadius: e.radius + 60,
        damagePerTick: e.damage * 0.5,
        slowFactor: 1,
        life: 0.4,
        color: '#4dfff3',
        ring: true,
        oneShot: true,
      });
    }
    if (b.has('doom_tar') && (e.isBoss || this.rng() < 0.5)) {
      this.spawnTar(e.x, e.y, e.isBoss ? 120 : 75);
    }
    if (b.has('trap_burst')) {
      for (const off of [-0.32, 0, 0.32]) this.fireEnemyProjectile(e, toPlayer + off, 240, 0.8, '#ff5ad1');
    }
    if (b.has('shockwave')) {
      this.addHazard({
        kind: 'nova',
        fromPlayer: false,
        x: e.x,
        y: e.y,
        radius: e.radius,
        maxRadius: e.isBoss ? 260 : 150,
        damagePerTick: e.damage,
        slowFactor: 1,
        life: 0.55,
        color: '#ffd23d',
        ring: true,
        oneShot: true,
      });
    }
    if (b.has('prism_shot')) {
      const colors = ['#ff4040', '#ffb340', '#fff940', '#40ff7a', '#40b8ff'];
      for (let i = 0; i < 5; i++) {
        this.fireEnemyProjectile(e, toPlayer + (i - 2) * 0.22, 200, 0.7, colors[i]);
      }
    }
    if (b.has('rapid_strum')) {
      e.strumQueue = e.isBoss ? 6 : 4;
      e.strumTimer = 0;
    }
    if (b.has('star_barrage')) {
      const n = e.isBoss ? 12 : 8;
      const offset = (e.actionCount % 2) * (Math.PI / n);
      for (let i = 0; i < n; i++) this.fireEnemyProjectile(e, offset + (i / n) * Math.PI * 2, 170, 0.6, '#fff07a');
    }
    if (b.has('dramatic_slam')) {
      this.addHazard({
        kind: 'nova',
        fromPlayer: false,
        x: e.x,
        y: e.y,
        radius: e.radius,
        maxRadius: e.radius + (e.isBoss ? 200 : 110),
        damagePerTick: e.damage * 1.4,
        slowFactor: 1,
        life: 0.5,
        color: '#ffffff',
        ring: false,
        oneShot: true,
      });
      this.addTrauma(e.isBoss ? 0.5 : 0.12);
    }
    if (b.has('pixel_scatter') && e.isBoss) {
      for (let i = 0; i < 6; i++) this.fireEnemyProjectile(e, this.rng() * Math.PI * 2, 160, 0.5, '#7dff9a', 5);
    }

    // ---- Extended subgenre behaviours ------------------------------------------------
    if (b.has('vapor_slow') && (e.isBoss || this.rng() < 0.6)) {
      const n = e.isBoss ? 2 : 1;
      for (let i = 0; i < n; i++) this.spawnVaporHaze(e, toPlayer + (i - (n - 1) / 2) * 0.9);
    }
    if (b.has('cyber_laser')) {
      const len = e.isBoss ? 560 : 320;
      this.spawnLaserLine(e, toPlayer, len);
      if (e.isBoss) {
        // Crossed second beam: boxes in sideways dodges.
        this.spawnLaserLine(e, toPlayer + (e.actionCount % 2 ? 0.5 : -0.5), len * 0.8);
        if (e.enraged) this.spawnLaserLine(e, toPlayer + Math.PI, len * 0.6);
      }
    }
    if (b.has('euro_drift') && e.arcTimer <= 0) {
      const side = this.rng() < 0.5 ? 1 : -1;
      e.arcTimer = e.isBoss ? 0.9 : 0.7;
      // Start off-axis and sweep through the player's position.
      e.arcAngle = toPlayer - side * 0.95;
      e.arcTurn = (side * 1.9) / e.arcTimer;
      e.trailTimer = 0;
    }
    if (b.has('dungeon_summon') && e.summonCooldown <= 0 && (e.isBoss || this.rng() < 0.35)) {
      e.summonCooldown = e.isBoss ? 4 : 6;
      this.summonDungeonAdds(e, e.isBoss ? 3 : 1);
    }
    if (b.has('flamenco_burst')) {
      this.flamencoBurst(e, 0);
      e.burstEchoTimer = Math.max(0.08, this.clock.getBeatDurationSec() / 4);
    }
    if (b.has('riddim_pulse')) {
      this.riddimRing(e);
      e.pulseEchoTimer = Math.max(0.08, this.clock.getBeatDurationSec() / 4);
    }
    if (b.has('chopped_drag')) {
      const n = e.isBoss ? 3 : 1;
      for (let i = 0; i < n; i++) this.fireDragShot(e, toPlayer + (i - (n - 1) / 2) * 0.35);
    }
    if (b.has('taiko_quake') && (e.isBoss || e.actionCount % 2 === 0)) {
      this.taikoQuake(e);
    }
    if (b.has('power_charge')) {
      const tp = Math.atan2(this.player.y - e.y, this.player.x - e.x);
      this.startDash(e, tp, e.isBoss ? 3.6 : 4.2, e.isBoss ? 0.6 : 0.5);
      e.armorTimer = (e.isBoss ? 0.6 : 0.5) + 0.15;
      e.dashesQueued = 0;
      this.spawnText(e.x, e.y - e.radius - 10, 'CHARGE!', '#ffb13d', 0.6);
      for (let i = 0; i < 6; i++) {
        const a = tp + Math.PI + (this.rng() - 0.5) * 1.2;
        this.spawnParticle(e.x, e.y, Math.cos(a) * 120, Math.sin(a) * 120, '#c9a27a', 4, 0.4);
      }
    }
  }

  // ----------------------------------------------------------------- extended behaviour helpers

  private aliveEnemyCount(): number {
    let n = 0;
    for (const e of this.enemies) if (!e.dead) n++;
    return n;
  }

  /** Current wave-director cap (phase cap + encore bonus), clamped to the hard summon ceiling. */
  private enemyCap(): number {
    const cfg = PHASE_CONFIG[this.phase];
    return Math.min(60, cfg.cap + (this.encore ? this.encoreLevel * 4 : 0));
  }

  private gabberStomp(e: SimEnemy): void {
    this.addHazard({
      kind: 'nova',
      fromPlayer: false,
      x: e.x,
      y: e.y,
      radius: e.radius,
      maxRadius: e.radius + (e.isBoss ? 230 : 120),
      damagePerTick: e.damage * 0.7,
      slowFactor: 1,
      life: 0.45,
      color: '#ff2a2a',
      ring: true,
      oneShot: true,
      knockback: e.isBoss ? 720 : 560,
    });
    this.addTrauma(e.isBoss ? 0.35 : 0.15);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.spawnParticle(e.x, e.y, Math.cos(a) * 160, Math.sin(a) * 160, '#ff5050', 3, 0.3);
    }
  }

  private spawnVaporHaze(e: SimEnemy, angle: number): void {
    const drift = 28 + this.rng() * 22;
    const r = e.isBoss ? 95 : 60;
    this.addHazard({
      kind: 'acid',
      fromPlayer: false,
      x: e.x + Math.cos(angle) * (e.radius + 30),
      y: e.y + Math.sin(angle) * (e.radius + 30),
      radius: r * 0.4,
      maxRadius: r,
      damagePerTick: 0,
      slowFactor: 0.5,
      life: e.isBoss ? 7 : 5,
      color: '#ff9ce6',
      ring: false,
      oneShot: false,
      driftX: Math.cos(angle) * drift,
      driftY: Math.sin(angle) * drift,
    });
  }

  /** Telegraphed thin laser: a chain of dots that arm after a short warning. */
  private spawnLaserLine(e: SimEnemy, angle: number, length: number): void {
    const spacing = 18;
    const count = Math.max(4, Math.floor(length / spacing));
    if (this.hazards.length + count > 175) return;
    const warn = e.enraged ? 0.45 : 0.6;
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    for (let i = 1; i <= count; i++) {
      const x = e.x + cx * (e.radius + i * spacing);
      const y = e.y + cy * (e.radius + i * spacing);
      if (x < -20 || y < -20 || x > this.worldW + 20 || y > this.worldH + 20) break;
      this.addHazard({
        kind: 'laser',
        fromPlayer: false,
        x,
        y,
        radius: 2,
        maxRadius: 2,
        damagePerTick: e.damage * 0.9,
        slowFactor: 1,
        life: warn + 0.3,
        color: '#3df4ff',
        ring: false,
        oneShot: true,
        armTimer: warn,
        armedRadius: 9,
      });
    }
  }

  private summonDungeonAdds(e: SimEnemy, count: number): void {
    const cap = this.enemyCap();
    let room = cap - this.aliveEnemyCount();
    if (room <= 0) return;
    const minis = this.enemyPool.filter((d) => d.spriteShape === 'skull' || d.spriteShape === 'slime');
    const tier1 = this.enemyPool.filter((d) => d.tier === 1);
    const pool = minis.length ? minis : tier1.length ? tier1 : this.enemyPool;
    if (pool.length === 0) return;
    let spawned = 0;
    for (let i = 0; i < count && room > 0; i++, room--) {
      const def = pool[Math.floor(this.rng() * pool.length)];
      const a = (i / count) * Math.PI * 2 + this.rng();
      const x = clamp(e.x + Math.cos(a) * (e.radius + 26), 20, this.worldW - 20);
      const y = clamp(e.y + Math.sin(a) * (e.radius + 26), 20, this.worldH - 20);
      // No mods on adds so summons never chain-summon.
      const add = this.createEnemy({ ...def, isBoss: false }, x, y, [], 0.6);
      add.radius *= 0.75;
      add.damage *= 0.7;
      add.xpValue = Math.max(1, Math.floor(add.xpValue / 2));
      add.name = `Summoned ${def.name}`;
      add.tint = '#7a6aa8';
      this.registerEnemy(add);
      this.spawnBurst(x, y, '#7a6aa8', 8);
      spawned++;
    }
    if (spawned > 0) this.spawnText(e.x, e.y - e.radius - 14, 'RISE!', '#b9a8ff', 0.7);
  }

  private flamencoBurst(e: SimEnemy, phaseOffset: number): void {
    const n = e.isBoss ? (e.enraged ? 18 : 14) : 8;
    const off = phaseOffset + (e.actionCount % 2) * (Math.PI / n);
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      // Petal pairs: a fast fire bullet and a slower, slightly curved petal.
      this.fireEnemyProjectile(e, a, 200, 0.55, '#ff4f6d', 5);
      if (e.isBoss) this.fireEnemyProjectile(e, a + 0.08, 140, 0.45, '#ffb347', 4);
    }
  }

  private riddimRing(e: SimEnemy): void {
    this.addHazard({
      kind: 'wobble',
      fromPlayer: false,
      x: e.x,
      y: e.y,
      radius: e.radius,
      maxRadius: e.radius + (e.isBoss ? 230 : 120),
      damagePerTick: e.damage * 0.6,
      slowFactor: 1,
      life: 0.5,
      color: '#3dff9b',
      ring: true,
      oneShot: true,
    });
  }

  private fireDragShot(e: SimEnemy, angle: number): void {
    if (this.projectiles.length > MAX_ENEMY_PROJECTILES) return;
    const life = 5.5;
    const dragSpeed = 150 * Math.max(0.5, this.mut.enemyProjectileSpeedMult ?? 1);
    this.projectiles.push({
      uid: this.nextUid++,
      fromPlayer: false,
      x: e.x + Math.cos(angle) * e.radius,
      y: e.y + Math.sin(angle) * e.radius,
      vx: Math.cos(angle) * dragSpeed,
      vy: Math.sin(angle) * dragSpeed,
      radius: e.isBoss ? 13 : 10,
      damage: e.damage * 0.9,
      life,
      maxLife: life,
      color: '#8a4dff',
      pierce: 0,
      dead: false,
      drag: 0.9,
      minSpeed: 18,
      slowOnHit: 1.6,
    });
  }

  private taikoQuake(e: SimEnemy): void {
    const big = e.isBoss ? 520 : 260;
    this.addHazard({
      kind: 'nova',
      fromPlayer: false,
      x: e.x,
      y: e.y,
      radius: e.radius,
      maxRadius: e.radius + big,
      damagePerTick: e.damage * 1.2,
      slowFactor: 1,
      life: e.isBoss ? 1.3 : 0.9,
      color: '#ffcf5a',
      ring: true,
      oneShot: true,
      knockback: 420,
    });
    // Inner rumble ring trailing the main wave.
    this.addHazard({
      kind: 'wobble',
      fromPlayer: false,
      x: e.x,
      y: e.y,
      radius: e.radius,
      maxRadius: e.radius + big * 0.55,
      damagePerTick: e.damage * 0.5,
      slowFactor: 1,
      life: e.isBoss ? 1.6 : 1.1,
      color: '#c46a2a',
      ring: true,
      oneShot: true,
    });
    this.addTrauma(e.isBoss ? 0.7 : 0.35);
    this.flash = { color: '#ffcf5a', alpha: Math.max(this.flash.alpha, e.isBoss ? 0.25 : 0.1) };
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.spawnParticle(e.x, e.y, Math.cos(a) * 220, Math.sin(a) * 220, '#a0703a', 4, 0.5);
    }
  }

  /** glitch_blink: after enough hits, blink to the player's flank or back. */
  private glitchBlink(e: SimEnemy): void {
    const p = this.player;
    const sides = [Math.PI / 2, -Math.PI / 2, Math.PI];
    const a = p.aimAngle + sides[Math.floor(this.rng() * sides.length)];
    const r = 90 + this.rng() * 40;
    this.spawnBurst(e.x, e.y, '#00ffd0', 10);
    e.x = clamp(p.x + Math.cos(a) * r, e.radius, this.worldW - e.radius);
    e.y = clamp(p.y + Math.sin(a) * r, e.radius, this.worldH - e.radius);
    e.vx = 0;
    e.vy = 0;
    e.stateTimer = 0;
    this.spawnBurst(e.x, e.y, '#ff00aa', 10);
    this.spawnText(e.x, e.y - e.radius - 10, 'BLINK', '#00ffd0', 0.5);
  }

  private bossAction(e: SimEnemy, toPlayer: number): void {
    const step = e.actionCount % 4;
    const enr = e.enraged ? 1 : 0;
    switch (step) {
      case 0: {
        const n = 12 + enr * 6;
        const off = this.rng() * Math.PI;
        for (let i = 0; i < n; i++) this.fireEnemyProjectile(e, off + (i / n) * Math.PI * 2, 170, 0.8, this.genre.palette.accent, 8);
        break;
      }
      case 1: {
        const n = 5 + enr * 2;
        for (let i = 0; i < n; i++) this.fireEnemyProjectile(e, toPlayer + (i - (n - 1) / 2) * 0.16, 260, 0.9, '#ff4060', 7);
        break;
      }
      case 2:
        if (this.enemies.length < 40) this.summonMinions(e, 3 + enr);
        else this.startDash(e, toPlayer, 3, 0.45);
        break;
      default:
        this.startDash(e, toPlayer, 2.6, 0.4);
        this.addHazard({
          kind: 'nova',
          fromPlayer: false,
          x: e.x,
          y: e.y,
          radius: e.radius,
          maxRadius: e.radius + 170,
          damagePerTick: e.damage,
          slowFactor: 1,
          life: 0.7,
          color: this.genre.palette.highlight,
          ring: true,
          oneShot: true,
        });
        this.addTrauma(0.3);
        break;
    }
  }

  private startDash(e: SimEnemy, angle: number, speedMult: number, duration: number): void {
    e.vx = Math.cos(angle) * e.speed * speedMult;
    e.vy = Math.sin(angle) * e.speed * speedMult;
    e.stateTimer = duration;
  }

  private summonMinions(e: SimEnemy, count: number): void {
    const tier1 = this.enemyPool.filter((d) => d.tier === 1);
    const pool = tier1.length ? tier1 : this.enemyPool;
    for (let i = 0; i < count; i++) {
      if (this.enemies.length >= 45) break;
      const a = (i / count) * Math.PI * 2 + this.rng();
      const at = {
        x: clamp(e.x + Math.cos(a) * (e.radius + 30), 20, this.worldW - 20),
        y: clamp(e.y + Math.sin(a) * (e.radius + 30), 20, this.worldH - 20),
      };
      const m = this.spawnEnemy(pool[Math.floor(this.rng() * pool.length)], 0.2, at);
      m.xpValue = Math.max(1, Math.floor(m.xpValue / 2));
    }
  }

  private fireEnemyProjectile(
    e: SimEnemy,
    angle: number,
    speed: number,
    dmgMult: number,
    color?: string,
    radius = 6,
    hazard?: SubgenreId,
  ): void {
    if (this.projectiles.length > MAX_ENEMY_PROJECTILES) return;
    const life = 3.2;
    const projSpeed = speed * Math.max(0.5, this.mut.enemyProjectileSpeedMult ?? 1);
    this.projectiles.push({
      uid: this.nextUid++,
      fromPlayer: false,
      x: e.x + Math.cos(angle) * e.radius,
      y: e.y + Math.sin(angle) * e.radius,
      vx: Math.cos(angle) * projSpeed,
      vy: Math.sin(angle) * projSpeed,
      radius,
      damage: e.damage * dmgMult,
      life,
      maxLife: life,
      color: color ?? e.tint ?? this.genre.palette.accent,
      pierce: 0,
      spawnsHazard: hazard,
      dead: false,
    });
  }

  private spawnTar(x: number, y: number, r: number): void {
    this.addHazard({
      kind: 'tar',
      fromPlayer: false,
      x,
      y,
      radius: r * 0.4,
      maxRadius: r,
      damagePerTick: 2,
      slowFactor: 0.45,
      life: 6,
      color: '#2a1a0e',
      ring: false,
      oneShot: false,
    });
  }

  private spawnAcid(x: number, y: number, r: number, dmg: number): void {
    this.addHazard({
      kind: 'acid',
      fromPlayer: false,
      x,
      y,
      radius: r * 0.5,
      maxRadius: r,
      damagePerTick: Math.max(3, dmg),
      slowFactor: 0.85,
      life: 4,
      color: '#9dff3d',
      ring: false,
      oneShot: false,
    });
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    if (this.castleTerrain) {
      this.castleTerrain.updateFlowField(p.x, p.y);
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.pulseTimer = Math.max(0, e.pulseTimer - dt);
      e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);
      e.contactCooldown = Math.max(0, e.contactCooldown - dt);
      e.armorTimer = Math.max(0, e.armorTimer - dt);
      e.blinkCooldown = Math.max(0, e.blinkCooldown - dt);
      e.summonCooldown = Math.max(0, e.summonCooldown - dt);
      e.phase += dt * 4;

      // Boss phase 2.
      if (e.isBoss && !e.enraged && e.hp < e.maxHp * 0.5) this.enrage(e, 'ENRAGED!');

      // Telegraph → action.
      if (e.pendingAction) {
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          e.telegraphTimer = 0;
          this.executeAction(e);
        }
      }

      // Rapid strum queue.
      if (e.strumQueue > 0) {
        e.strumTimer -= dt;
        if (e.strumTimer <= 0) {
          e.strumTimer = 0.08;
          e.strumQueue--;
          const a = Math.atan2(p.y - e.y, p.x - e.x) + (this.rng() - 0.5) * 0.15;
          this.fireEnemyProjectile(e, a, 300, 0.45, '#ffcf6b', 4);
        }
      }

      // riddim_pulse: second ring of the double pulse, a 16th after the first.
      if (e.pulseEchoTimer > 0) {
        e.pulseEchoTimer -= dt;
        if (e.pulseEchoTimer <= 0) this.riddimRing(e);
      }
      // flamenco_burst: offset follow-up burst (rasgueado flourish).
      if (e.burstEchoTimer > 0) {
        e.burstEchoTimer -= dt;
        if (e.burstEchoTimer <= 0 && (e.isBoss || e.enraged || e.actionCount % 2 === 0)) {
          this.flamencoBurst(e, Math.PI / 16);
        }
      }

      // breakcore_glitch: erratic micro-teleports and twitch dashes.
      if (e.behaviors.has('breakcore_glitch')) {
        e.glitchTimer -= dt;
        if (e.glitchTimer <= 0) {
          e.glitchTimer = (e.isBoss ? 0.18 : 0.25) + this.rng() * 0.45;
          if (this.rng() < 0.6) {
            const ga = this.rng() * Math.PI * 2;
            const gr = 14 + this.rng() * 26;
            this.spawnParticle(e.x, e.y, 0, 0, '#ff2bd6', 3, 0.2);
            e.x = clamp(e.x + Math.cos(ga) * gr, e.radius, this.worldW - e.radius);
            e.y = clamp(e.y + Math.sin(ga) * gr, e.radius, this.worldH - e.radius);
            this.spawnParticle(e.x, e.y, 0, 0, '#2bf6ff', 3, 0.2);
          } else if (e.stateTimer <= 0 && e.arcTimer <= 0) {
            const ta = Math.atan2(p.y - e.y, p.x - e.x) + (this.rng() - 0.5) * 2.4;
            this.startDash(e, ta, 2.8, 0.08);
          }
        }
      }

      // euro_drift: high-speed sweeping arc charge leaving flames.
      if (e.arcTimer > 0) {
        e.arcTimer -= dt;
        e.arcAngle += e.arcTurn * dt;
        const v = e.baseSpeed * (e.isBoss ? 3 : 3.4);
        e.vx = Math.cos(e.arcAngle) * v;
        e.vy = Math.sin(e.arcAngle) * v;
        e.stateTimer = Math.max(e.stateTimer, 0.02);
        e.trailTimer -= dt;
        if (e.trailTimer <= 0) {
          e.trailTimer = 0.06;
          this.addHazard({
            kind: 'flame',
            fromPlayer: false,
            x: e.x,
            y: e.y,
            radius: 12,
            maxRadius: 15,
            damagePerTick: e.damage * 0.4,
            slowFactor: 1,
            life: 1.4,
            color: '#ff7a1a',
            ring: false,
            oneShot: false,
          });
        }
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const toP = Math.atan2(dy, dx);
      let speed = e.speed * (e.slowTimer > 0 ? 0.5 : 1) * (e.pulseTimer > 0 ? 1.9 : 1);
      if (e.pendingAction && (e.archetype === 'dasher' || e.archetype === 'sniper' || e.isBoss)) speed *= 0.2;

      if (e.stateTimer > 0) {
        // Dashing / hopping — ballistic motion.
        e.stateTimer -= dt;
        if (e.stateTimer <= 0 && e.dashesQueued > 0) {
          e.dashesQueued--;
          this.startDash(e, toP, 3, 0.2);
        }
      } else {
        let tx = 0;
        let ty = 0;
        const nav =
          this.castleTerrain && e.archetype !== 'bouncer'
            ? this.castleTerrain.getFlowDirection(e.x, e.y, p.x, p.y)
            : { x: dx / d, y: dy / d, obstructed: false, pathDist: d };
        if (nav.obstructed && e.archetype !== 'bouncer') {
          tx = nav.x * speed;
          ty = nav.y * speed;
        } else {
          switch (e.archetype) {
            case 'shooter': {
              const want = 220;
              const s = d > want + 30 ? 1 : d < want - 30 ? -1 : 0;
              const fx = s > 0 ? nav.x : dx / d;
              const fy = s > 0 ? nav.y : dy / d;
              tx = fx * speed * s + (-dy / d) * speed * 0.3 * e.orbitDir;
              ty = fy * speed * s + (dx / d) * speed * 0.3 * e.orbitDir;
              break;
            }
            case 'sniper': {
              const want = 330;
              const s = d > want + 40 ? 1 : d < want - 40 ? -1 : 0;
              const fx = s > 0 ? nav.x : dx / d;
              const fy = s > 0 ? nav.y : dy / d;
              tx = fx * speed * s;
              ty = fy * speed * s;
              break;
            }
            case 'orbiter': {
              const want = 160;
              const radial = clamp((d - want) / 60, -1, 1);
              const fx = radial > 0 ? nav.x : dx / d;
              const fy = radial > 0 ? nav.y : dy / d;
              tx = (fx * radial + (-dy / d) * e.orbitDir) * speed;
              ty = (fy * radial + (dx / d) * e.orbitDir) * speed;
              break;
            }
            case 'summoner': {
              const want = 260;
              const s = d > want + 40 ? 1 : d < want - 40 ? -1 : 0.25 * e.orbitDir;
              const fx = s > 0 ? nav.x : dx / d;
              const fy = s > 0 ? nav.y : dy / d;
              tx = fx * speed * s;
              ty = fy * speed * s;
              break;
            }
            case 'bouncer':
              tx = Math.cos(e.bounceAngle) * speed * 1.3;
              ty = Math.sin(e.bounceAngle) * speed * 1.3;
              break;
            default: {
              // chaser, dasher, bomber, tank, teleporter
              const want = e.isBoss ? 150 : 0;
              const s = d > want ? 1 : -0.4;
              const fx = s > 0 ? nav.x : dx / d;
              const fy = s > 0 ? nav.y : dy / d;
              tx = fx * speed * s;
              ty = fy * speed * s;
            }
          }
        }
        if (e.behaviors.has('drift_flame') && !nav.obstructed) {
          const side = Math.sin(this.time * 2 + e.uid) * speed * 0.9;
          tx += (-dy / d) * side;
          ty += (dx / d) * side;
        }
        // Separation.
        const sepScale = nav.obstructed ? 0.4 : 1;
        for (const o of this.enemies) {
          if (o === e || o.dead) continue;
          const ox = e.x - o.x;
          const oy = e.y - o.y;
          const rr = e.radius + o.radius;
          const dd = ox * ox + oy * oy;
          if (dd < rr * rr && dd > 0.01) {
            const dl = Math.sqrt(dd);
            const push = ((rr - dl) / rr) * 120 * sepScale;
            tx += (ox / dl) * push;
            ty += (oy / dl) * push;
          }
        }
        const k = 1 - Math.exp(-dt * (nav.obstructed ? 11 : 6));
        e.vx += (tx - e.vx) * k;
        e.vy += (ty - e.vy) * k;
      }

      const nx = clamp(e.x + e.vx * dt, e.radius, this.worldW - e.radius);
      const ny = clamp(e.y + e.vy * dt, e.radius, this.worldH - e.radius);
      if (this.castleTerrain) {
        const navSlide =
          e.archetype !== 'bouncer' ? this.castleTerrain.getFlowDirection(e.x, e.y, p.x, p.y) : null;
        const moved = this.castleTerrain.resolveMove(e.x, e.y, nx, ny, false, Math.min(e.radius, 12), true);
        if (Math.abs(moved.x - e.x) < 0.05 && Math.abs(nx - e.x) > 0.2) {
          if (e.archetype === 'bouncer') {
            e.vx = -e.vx;
            e.bounceAngle = Math.PI - e.bounceAngle;
          } else {
            e.vx = 0;
            if (navSlide && Math.abs(navSlide.y) > 0.15) {
              e.vy = Math.sign(navSlide.y) * Math.max(Math.abs(e.vy), speed * 0.85);
            }
          }
        }
        if (Math.abs(moved.y - e.y) < 0.05 && Math.abs(ny - e.y) > 0.2) {
          if (e.archetype === 'bouncer') {
            e.vy = -e.vy;
            e.bounceAngle = -e.bounceAngle;
          } else {
            e.vy = 0;
            if (navSlide && Math.abs(navSlide.x) > 0.15) {
              e.vx = Math.sign(navSlide.x) * Math.max(Math.abs(e.vx), speed * 0.85);
            }
          }
        }
        e.x = moved.x;
        e.y = moved.y;
      } else {
        e.x = nx;
        e.y = ny;
        // Walls.
        if (e.x < e.radius || e.x > this.worldW - e.radius) {
          e.x = clamp(e.x, e.radius, this.worldW - e.radius);
          e.vx = -e.vx;
          if (e.archetype === 'bouncer') e.bounceAngle = Math.PI - e.bounceAngle;
        }
        if (e.y < e.radius || e.y > this.worldH - e.radius) {
          e.y = clamp(e.y, e.radius, this.worldH - e.radius);
          e.vy = -e.vy;
          if (e.archetype === 'bouncer') e.bounceAngle = -e.bounceAngle;
        }
      }

      // Trails.
      if (e.behaviors.has('neon_trail') || e.behaviors.has('drift_flame')) {
        e.trailTimer -= dt;
        if (e.trailTimer <= 0 && Math.hypot(e.vx, e.vy) > 20) {
          const neon = e.behaviors.has('neon_trail');
          e.trailTimer = neon ? 0.18 : 0.3;
          this.addHazard({
            kind: neon ? 'laser' : 'flame',
            fromPlayer: false,
            x: e.x,
            y: e.y,
            radius: neon ? 10 : 16,
            maxRadius: neon ? 10 : 18,
            damagePerTick: e.damage * 0.4,
            slowFactor: 1,
            life: neon ? 1.2 : 1.6,
            color: neon ? '#ff3fd8' : '#ff7a1a',
            ring: false,
            oneShot: false,
          });
        }
      }

      // Gloom drain aura.
      if (e.behaviors.has('gloom_drain')) {
        const auraR = e.radius + (e.isBoss ? 160 : 90);
        if (d < auraR) {
          p.groove = Math.max(0, p.groove - 8 * dt);
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * dt);
          if (this.rng() < dt * 8) this.spawnParticle(p.x, p.y, (e.x - p.x) * 1.5, (e.y - p.y) * 1.5, '#5a3d8a', 3, 0.5);
        }
      }

      // Contact damage.
      if (d < e.radius + p.radius && e.contactCooldown <= 0) {
        e.contactCooldown = 0.5;
        const charging = e.armorTimer > 0 && e.behaviors.has('power_charge');
        this.hurtPlayer(e.damage * (charging ? 1.5 : 1), e.x, e.y, charging ? 560 : undefined);
      }
    }

    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
  }

  /**
   * @param judgment null for passive damage sources (orbitals, hazards, projectiles)
   */
  private damageEnemy(e: SimEnemy, amount: number, judgment: BeatJudgment | null, kx: number, ky: number, unblockable: boolean): void {
    if (e.dead || amount <= 0) return;
    let dmg = amount;
    if (!unblockable && judgment !== 'PERFECT') {
      if (e.behaviors.has('blur_dodge') && e.dodgeCooldown <= 0 && this.rng() < 0.25) {
        e.dodgeCooldown = 1;
        const a = Math.atan2(ky, kx) + (this.rng() < 0.5 ? 1 : -1) * Math.PI * 0.5;
        e.x = clamp(e.x + Math.cos(a) * 60, e.radius, this.worldW - e.radius);
        e.y = clamp(e.y + Math.sin(a) * 60, e.radius, this.worldH - e.radius);
        this.spawnText(e.x, e.y - e.radius - 8, 'BLUR', '#b8c6ff', 0.5);
        return;
      }
      if (e.behaviors.has('gear_armor')) {
        dmg *= 0.5;
        if (this.rng() < 0.3) this.spawnText(e.x, e.y - e.radius - 8, 'ARMOR', '#c0c0c0', 0.4);
      }
    }
    // power_charge: armoured while bull-rushing (PERFECT hits pierce half of it).
    const charging = e.armorTimer > 0 && e.behaviors.has('power_charge');
    if (charging) {
      dmg *= judgment === 'PERFECT' ? 0.65 : 0.3;
      if (this.rng() < 0.3) this.spawnText(e.x, e.y - e.radius - 8, 'ARMORED', '#ffb13d', 0.4);
    }
    e.hp -= dmg;
    e.hitFlashTimer = 0.12;
    const kbScale = charging ? 0 : e.isBoss ? 0.15 : e.archetype === 'tank' ? 0.4 : 1;
    e.vx += kx * kbScale;
    e.vy += ky * kbScale;
    const crit = judgment === 'PERFECT';
    this.spawnText(e.x + (this.rng() - 0.5) * 14, e.y - e.radius - 4, `${Math.round(dmg)}`, crit ? '#ffe14d' : '#ffffff', 0.6);
    for (let i = 0; i < (crit ? 6 : 3); i++) {
      const a = Math.atan2(ky, kx) + (this.rng() - 0.5) * 1.4;
      const s = 60 + this.rng() * 140;
      this.spawnParticle(e.x, e.y, Math.cos(a) * s, Math.sin(a) * s, e.tint ?? this.genre.palette.accent, 3, 0.35);
    }
    if (this.time - this.lastHitSfxTime > 0.04) {
      this.lastHitSfxTime = this.time;
      this.audio?.playHit?.();
    }

    const steal = pct(this.upgradeTotal('lifesteal')) + this.syn.lifestealPct;
    if (steal > 0 && judgment !== null) this.healPlayer(dmg * steal * 0.25);

    if (e.behaviors.has('break_clone') && !e.cloned && e.hp > 0 && e.hp < e.maxHp * 0.5) {
      e.cloned = true;
      const clone = this.createEnemy(e.def, e.x + 30, e.y + 30, [], 1);
      clone.hp = Math.max(1, Math.round(e.hp));
      clone.maxHp = clone.hp;
      clone.cloned = true;
      clone.isBoss = false;
      clone.name = `${e.name} (Clone)`;
      clone.tint = e.tint;
      clone.radius = e.radius * (e.isBoss ? 0.6 : 0.9);
      clone.damage = e.damage * 0.7;
      clone.xpValue = Math.ceil(e.xpValue / 3);
      this.registerEnemy(clone);
      this.spawnBurst(clone.x, clone.y, '#ffffff', 10);
      this.spawnText(e.x, e.y - e.radius - 18, 'BREAK CLONE!', '#ffffff', 0.8);
    }

    // glitch_blink: after enough hits, blink to a flank (with cooldown). Only direct/projectile
    // hits count — damage-over-time ticks (zero knockback, no judgment) don't.
    if (e.behaviors.has('glitch_blink') && e.hp > 0 && (judgment !== null || kx !== 0 || ky !== 0)) {
      e.blinkHits++;
      if (e.blinkHits >= (e.isBoss ? 3 : 2) && e.blinkCooldown <= 0) {
        e.blinkHits = 0;
        e.blinkCooldown = e.isBoss ? (e.enraged ? 2.5 : 3.5) : 2.5;
        this.glitchBlink(e);
      }
    }

    if (e.hp <= 0) this.killEnemy(e, true, judgment === 'PERFECT');
  }

  private killEnemy(e: SimEnemy, rewards: boolean, wasPerfect = false): void {
    if (e.dead) return;
    e.dead = true;
    e.hp = 0;
    this.spawnBurst(e.x, e.y, e.tint ?? this.genre.palette.accent, e.isBoss ? 60 : 12);
    for (const pr of this.projectiles) if (pr.orbitOwner === e.uid) pr.dead = true;

    if (rewards) {
      this.kills++;
      if (e.isBoss) this.bossesDefeated++;
      if (wasPerfect && this.mut.vampiricArena && this.player.hp > 0) this.healPlayer(2);
      this.addScore(Math.round(e.xpValue * 10 * (1 + Math.min(this.combo, 100) * 0.05) * (e.isBoss ? 5 : 1)));
      const orbs = e.isBoss ? 12 : 1;
      for (let i = 0; i < orbs; i++) {
        const a = this.rng() * Math.PI * 2;
        const r = e.isBoss ? 20 + this.rng() * 60 : 0;
        this.addPickup('xp', e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, Math.max(1, Math.round(e.xpValue / orbs)));
      }
      const roll = this.rng();
      if (e.isBoss || roll < 0.03) this.addPickup('heal', e.x + 10, e.y, e.isBoss ? 40 : 15);
      else if (roll < 0.08) this.addPickup('groove', e.x - 10, e.y, 20);

      // On-death behaviours.
      if (e.behaviors.has('acid_pool')) this.spawnAcid(e.x, e.y, e.radius * 2.5, e.damage * 0.5);
      if (e.behaviors.has('doom_tar')) this.spawnTar(e.x, e.y, e.radius * 4);
      if (e.behaviors.has('pixel_scatter')) {
        for (let i = 0; i < 8; i++) this.fireEnemyProjectile(e, (i / 8) * Math.PI * 2, 150, 0.4, '#7dff9a', 4);
      }
      if (e.behaviors.has('shadow_split') && e.splitDepth < 1 && !e.isBoss) {
        for (const side of [-1, 1]) {
          const half = this.createEnemy(e.def, e.x + side * 16, e.y, [], 1);
          half.maxHp = Math.max(1, Math.round(e.maxHp * 0.35));
          half.hp = half.maxHp;
          half.radius = e.radius * 0.7;
          half.speed = e.speed * 1.2;
          half.damage = e.damage * 0.6;
          half.xpValue = Math.max(1, Math.floor(e.xpValue / 2));
          half.splitDepth = e.splitDepth + 1;
          half.name = `${e.name} Shade`;
          half.tint = '#3a2a5a';
          half.vx = side * 160;
          this.registerEnemy(half);
        }
      }
      this.emit({ type: 'enemy_killed', defId: e.defId, isBoss: e.isBoss });
    }

    if (e.isBoss) {
      this.addTrauma(0.8);
      this.flash = { color: '#ffffff', alpha: 0.7 };
      this.spawnText(e.x, e.y - 40, 'BOSS DOWN!', '#ffe14d', 2);
      if (this.activeBoss === e) {
        this.activeBoss = this.enemies.find((o) => o.isBoss && !o.dead && o !== e) ?? null;
      }
      this.emit({ type: 'boss_defeated', name: e.name, isFinal: e.isFinalBoss });
      // Mini-Bosses (and every Encore boss) drop a spinning PS1 Memory-Card chest.
      if (rewards && (!e.isFinalBoss || this.encore)) this.dropBossChest(e.x, e.y);
      if (e.isFinalBoss && !this.encore) {
        this.finalBossDefeated = true;
        for (const pr of this.projectiles) if (!pr.fromPlayer) pr.dead = true;
        if (this.songTime >= this.durationSec - 1) {
          // Song is at its end: clear the stage and celebrate briefly before VICTORY.
          this.victoryTimer = 1.5;
          for (const o of this.enemies) if (!o.dead && o !== e) this.killEnemy(o, false);
        } else {
          this.spawnText(this.player.x, this.player.y - 52, 'BOSS DOWN! RIDE THE OUTRO!', '#ffe14d', 2.2);
        }
      }
    }
  }

  // ===================================================================================
  // Projectiles / hazards / pickups
  // ===================================================================================

  private updateProjectiles(dt: number): void {
    const p = this.player;
    const ownerMap = new Map<number, SimEnemy>();
    for (const e of this.enemies) ownerMap.set(e.uid, e);

    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      if (pr.orbitOwner !== undefined) {
        const owner = ownerMap.get(pr.orbitOwner);
        if (!owner || owner.dead) {
          pr.dead = true;
          continue;
        }
        pr.orbitAngle = (pr.orbitAngle ?? 0) + (pr.orbitSpeed ?? 3) * dt;
        const r = pr.orbitRadius ?? owner.radius + 24;
        const nx = owner.x + Math.cos(pr.orbitAngle) * r;
        const ny = owner.y + Math.sin(pr.orbitAngle) * r;
        pr.vx = (nx - pr.x) / Math.max(dt, 1e-4);
        pr.vy = (ny - pr.y) / Math.max(dt, 1e-4);
        pr.x = nx;
        pr.y = ny;
      } else {
        if (pr.drag) {
          const sp = Math.hypot(pr.vx, pr.vy);
          const min = pr.minSpeed ?? 0;
          if (sp > min && sp > 0) {
            const next = Math.max(min, sp * Math.exp(-pr.drag * dt));
            pr.vx *= next / sp;
            pr.vy *= next / sp;
          }
        }
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
      }

      if (pr.life <= 0 || pr.x < -40 || pr.y < -40 || pr.x > this.worldW + 40 || pr.y > this.worldH + 40) {
        this.expireProjectile(pr);
        continue;
      }

      if (pr.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dead || pr.hitSet?.has(e.uid)) continue;
          if (dist2(pr.x, pr.y, e.x, e.y) <= (pr.radius + e.radius) ** 2) {
            pr.hitSet?.add(e.uid);
            const len = Math.hypot(pr.vx, pr.vy) || 1;
            this.damageEnemy(e, pr.damage, null, (pr.vx / len) * 120, (pr.vy / len) * 120, false);
            if (pr.pierce-- <= 0) {
              pr.dead = true;
              break;
            }
          }
        }
        if (!pr.dead) {
          for (const c of this.crates) {
            if (c.hp <= 0 || pr.hitSet?.has(-c.uid)) continue;
            if (dist2(pr.x, pr.y, c.x, c.y) > (pr.radius + c.radius) ** 2) continue;
            // Negative ids keep crate hits separate from enemy uids in the shared hit set.
            pr.hitSet?.add(-c.uid);
            this.damageCrate(c, pr.damage, null);
            if (pr.pierce-- <= 0) {
              pr.dead = true;
              break;
            }
          }
        }
      } else {
        const parryRadius = (p.radius + pr.radius + 18) * (this.meta.parryRadiusMult || 1);
        if (this.dashTimer > 0 && this.dashOnBeat && dist2(pr.x, pr.y, p.x, p.y) <= parryRadius * parryRadius) {
          pr.fromPlayer = true;
          pr.vx = -pr.vx * 1.65;
          pr.vy = -pr.vy * 1.65;
          pr.damage = Math.max(18, Math.round(pr.damage * 2.5));
          pr.color = '#fde047';
          pr.life = Math.max(pr.life, 1.4);
          pr.pierce = Math.max(pr.pierce, 1);
          pr.orbitOwner = undefined;
          pr.hitSet = new Set();
          this.parries++;
          this.addGroove(12 + (this.meta.parryGrooveBonus || 0));
          this.addScore(150);
          this.registerStyle('PERFECT');
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + (this.rng() - 0.5) * 0.4;
            const s = 90 + this.rng() * 140;
            this.spawnParticle(pr.x, pr.y, Math.cos(a) * s, Math.sin(a) * s, '#fde047', 2 + this.rng() * 2, 0.35 + this.rng() * 0.15);
          }
          this.spawnText(p.x, p.y - 34, 'PARRY!', '#fde047', 0.9);
          this.emit({ type: 'parry', x: pr.x, y: pr.y });
        } else if (dist2(pr.x, pr.y, p.x, p.y) <= (pr.radius + p.radius) ** 2) {
          if (p.invulnTimer <= 0 && this.dashTimer <= 0) {
            const hit = this.hurtPlayer(pr.damage, pr.x, pr.y);
            if (hit && pr.slowOnHit) {
              this.playerSlowTimer = Math.max(this.playerSlowTimer, pr.slowOnHit);
              this.spawnText(p.x, p.y - 40, 'DRAGGED', '#8a4dff', 0.6);
            }
            if (pr.orbitOwner === undefined) this.expireProjectile(pr);
          }
        }
      }
    }
    if (this.projectiles.some((pr) => pr.dead)) this.projectiles = this.projectiles.filter((pr) => !pr.dead);
  }

  private expireProjectile(pr: SimProjectile): void {
    if (pr.dead) return;
    pr.dead = true;
    if (pr.spawnsHazard) {
      const kind = HAZARD_FOR_SUBGENRE[pr.spawnsHazard];
      if (kind === 'acid') this.spawnAcid(pr.x, pr.y, 42, pr.damage * 0.4);
      else if (kind === 'tar') this.spawnTar(pr.x, pr.y, 70);
      else if (kind) {
        this.addHazard({
          kind,
          fromPlayer: pr.fromPlayer,
          x: pr.x,
          y: pr.y,
          radius: 20,
          maxRadius: 40,
          damagePerTick: pr.damage * 0.4,
          slowFactor: 1,
          life: 1.5,
          color: pr.color,
          ring: kind === 'wobble',
          oneShot: kind === 'wobble',
        });
      }
    }
  }

  private addHazard(h: Omit<SimHazard, 'uid' | 'dead' | 'hitSet' | 'hitPlayer' | 'maxLife'> & { maxLife?: number }): void {
    if (this.hazards.length > 180) {
      // Drop the oldest non-player hazard to bound cost.
      const idx = this.hazards.findIndex((z) => !z.fromPlayer);
      if (idx >= 0) this.hazards.splice(idx, 1);
    }
    this.hazards.push({
      ...h,
      uid: this.nextUid++,
      maxLife: h.maxLife ?? h.life,
      dead: false,
      hitSet: new Set(),
      hitPlayer: false,
    });
  }

  private hazardOverlaps(h: SimHazard, x: number, y: number, r: number): boolean {
    const d = Math.sqrt(dist2(h.x, h.y, x, y));
    if (h.ring) return Math.abs(d - h.radius) <= r + 10;
    return d <= h.radius + r;
  }

  private updateHazards(dt: number): void {
    const p = this.player;
    this.hazardTickTimer -= dt;
    let tickDamage = 0;
    let tickX = p.x;
    let tickY = p.y;

    for (const h of this.hazards) {
      if (h.dead) continue;
      h.life -= dt;
      if (h.life <= 0) {
        h.dead = true;
        continue;
      }
      if (h.driftX || h.driftY) {
        h.x = clamp(h.x + (h.driftX ?? 0) * dt, 0, this.worldW);
        h.y = clamp(h.y + (h.driftY ?? 0) * dt, 0, this.worldH);
      }
      // Telegraphed hazards stay thin and harmless until armed.
      if (h.armTimer !== undefined && h.armTimer > 0) {
        h.armTimer -= dt;
        if (h.armTimer > 0) continue;
        if (h.armedRadius !== undefined) {
          h.radius = h.armedRadius;
          h.maxRadius = h.armedRadius;
        }
      }
      const t = 1 - h.life / h.maxLife;
      // Ring & nova hazards expand over their life; zones grow quickly then hold.
      if (h.ring || h.kind === 'nova') h.radius = h.maxRadius * Math.min(1, 0.1 + t * 1.05);
      else h.radius = Math.min(h.maxRadius, h.radius + h.maxRadius * dt * 3);

      if (h.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (h.oneShot && h.hitSet.has(e.uid)) continue;
          if (!this.hazardOverlaps(h, e.x, e.y, e.radius)) continue;
          if (h.oneShot) {
            h.hitSet.add(e.uid);
            const a = Math.atan2(e.y - h.y, e.x - h.x);
            this.damageEnemy(e, h.damagePerTick, null, Math.cos(a) * 200, Math.sin(a) * 200, true);
          } else {
            this.damageEnemy(e, h.damagePerTick * dt, null, 0, 0, true);
          }
          if (h.slowFactor < 1) e.slowTimer = 0.3;
        }
        for (const c of this.crates) {
          if (c.hp <= 0 || !this.hazardOverlaps(h, c.x, c.y, c.radius)) continue;
          if (h.oneShot) {
            h.crateHits ??= new Set();
            if (h.crateHits.has(c.uid)) continue;
            h.crateHits.add(c.uid);
            this.damageCrate(c, h.damagePerTick, null);
          } else {
            this.damageCrate(c, h.damagePerTick * dt, null);
          }
        }
      } else if (h.damagePerTick > 0 && this.hazardOverlaps(h, p.x, p.y, p.radius)) {
        if (h.oneShot) {
          if (!h.hitPlayer && p.invulnTimer <= 0 && this.dashTimer <= 0) {
            h.hitPlayer = true;
            this.hurtPlayer(h.damagePerTick, h.x, h.y, h.knockback);
          }
        } else if (h.damagePerTick > tickDamage) {
          tickDamage = h.damagePerTick;
          tickX = h.x;
          tickY = h.y;
        }
      }
    }
    if (this.hazardTickTimer <= 0) {
      this.hazardTickTimer = 0.5;
      if (tickDamage > 0) this.hurtPlayer(tickDamage, tickX, tickY);
    }
    if (this.hazards.some((h) => h.dead)) this.hazards = this.hazards.filter((h) => !h.dead);
  }

  private addPickup(kind: Pickup['kind'], x: number, y: number, value: number): void {
    if (this.pickups.length > 300) {
      // Merge into the oldest xp orb to bound count.
      const old = this.pickups.find((pk) => pk.kind === 'xp');
      if (old && kind === 'xp') {
        old.value += value;
        return;
      }
    }
    this.pickups.push({
      uid: this.nextUid++,
      kind,
      x: clamp(x, 10, this.worldW - 10),
      y: clamp(y, 10, this.worldH - 10),
      value,
      life: 30,
      dead: false,
      magnetized: false,
    });
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const magnet = this.magnetRange();
    const collectR = p.radius + 10;
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      pk.life -= dt;
      if (pk.life <= 0) {
        pk.dead = true;
        continue;
      }
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const d = Math.hypot(dx, dy);
      if (d < magnet || pk.magnetized || this.victoryTimer >= 0) pk.magnetized = true;
      if (pk.magnetized && d > 0.01) {
        const s = Math.min(d / dt, 380 + (magnet - Math.min(d, magnet)) * 2);
        pk.x += (dx / d) * s * dt;
        pk.y += (dy / d) * s * dt;
      }
      if (d <= collectR) {
        pk.dead = true;
        if (pk.kind === 'xp') {
          this.addScore(pk.value);
          this.gainXp(this.scaledXp(pk.value));
        } else if (pk.kind === 'heal') {
          this.healPlayer(pk.value);
        } else {
          this.addGroove(pk.value);
        }
      }
    }
    if (this.pickups.some((pk) => pk.dead)) this.pickups = this.pickups.filter((pk) => !pk.dead);
  }

  // ===================================================================================
  // Phase E — Interactive arena objects
  // ===================================================================================

  /** Live arena objects (engine-owned arrays; treat as read-only). */
  getArenaObjects(): ArenaObjectsView {
    return { crates: this.crates, shrines: this.shrines, chests: this.chests, stageProps: this.stageProps };
  }

  /** Flat Beat Credits banked from Beat Shrines and Boss Chests this run. */
  getBonusCredits(): number {
    return this.bonusCredits;
  }

  private spawnInitialCrates(): void {
    const mult = Math.max(0.5, this.mut.crateSpawnMult ?? 1);
    const n = Math.round((CRATE_INITIAL_MIN + Math.floor(this.arenaRng() * (CRATE_INITIAL_MAX - CRATE_INITIAL_MIN + 1))) * mult);
    for (let i = 0; i < n; i++) this.spawnCrate();
  }

  private spawnCrate(): ArenaCrate | null {
    const cap = Math.round(CRATE_CAP * Math.max(0.5, this.mut.crateSpawnMult ?? 1));
    if (this.crates.length >= cap) return null;
    const p = this.player;
    for (let attempt = 0; attempt < 16; attempt++) {
      const a = this.arenaRng() * Math.PI * 2;
      const d = 170 + this.arenaRng() * 380;
      const x = clamp(p.x + Math.cos(a) * d, 90, this.worldW - 90);
      const y = clamp(p.y + Math.sin(a) * d, 90, this.worldH - 90);
      if (this.castleTerrain && this.castleTerrain.isBlockedAt(x, y, 14)) continue;
      if (dist2(x, y, p.x, p.y) < 150 * 150) continue;
      if (this.crates.some((c) => dist2(c.x, c.y, x, y) < 70 * 70)) continue;
      if (this.shrines.some((s) => dist2(s.x, s.y, x, y) < (s.radius + 40) ** 2)) continue;
      if (this.chests.some((ch) => dist2(ch.x, ch.y, x, y) < 50 * 50)) continue;
      const boombox = this.arenaRng() < 0.3;
      const maxHp = boombox ? 24 : 16;
      const crate: ArenaCrate = {
        uid: this.arenaUid++,
        variant: boombox ? 'boombox' : 'crate',
        x,
        y,
        radius: boombox ? 13 : 12,
        hp: maxHp,
        maxHp,
        hitFlashTimer: 0,
        bobPhase: this.arenaRng() * Math.PI * 2,
      };
      this.crates.push(crate);
      return crate;
    }
    return null;
  }

  private damageCrate(c: ArenaCrate, amount: number, judgment: BeatJudgment | null): void {
    if (c.hp <= 0 || !(amount > 0)) return;
    c.hp -= amount;
    c.hitFlashTimer = 0.12;
    for (let i = 0; i < 3; i++) {
      const a = this.arenaRng() * Math.PI * 2;
      this.spawnParticle(c.x, c.y - 4, Math.cos(a) * 90, Math.sin(a) * 90 - 40, '#c08a4a', 2, 0.25);
    }
    if (c.hp <= 0) {
      // Hazard / projectile / burst hits have no strike judgment: use the beat timing right now.
      const j = judgment ?? this.clock.judgeTiming(this.beatWindowScale());
      this.shatterCrate(c, j === 'PERFECT');
    }
  }

  private shatterCrate(c: ArenaCrate, perfect: boolean): void {
    c.hp = 0;
    const mult = perfect ? 2 : 1;
    const r = this.arenaRng();
    const boombox = c.variant === 'boombox';
    let drop: Pickup['kind'];
    if (r < (boombox ? 0.5 : 0.25)) {
      drop = 'groove';
      this.addPickup('groove', c.x, c.y, 20 * mult);
    } else if (r < (boombox ? 0.7 : 0.5)) {
      drop = 'heal';
      this.addPickup('heal', c.x, c.y, 12 * mult);
    } else {
      drop = 'xp';
      const shards = 3 * mult;
      for (let i = 0; i < shards; i++) {
        const a = (i / shards) * Math.PI * 2;
        this.addPickup('xp', c.x + Math.cos(a) * 12, c.y + Math.sin(a) * 12, 2);
      }
    }
    this.addScore(15 * mult);
    const n = perfect ? 40 : 18;
    for (let i = 0; i < n; i++) {
      const a = this.arenaRng() * Math.PI * 2;
      const sp = 80 + this.arenaRng() * (perfect ? 320 : 200);
      // Confetti mixed with black vinyl shards.
      const shard = i % 4 === 0;
      const color = shard ? '#15121c' : CRATE_CONFETTI[Math.floor(this.arenaRng() * CRATE_CONFETTI.length)];
      this.spawnParticle(c.x, c.y - 4, Math.cos(a) * sp, Math.sin(a) * sp - 60, color, shard ? 3 : 2, 0.5 + this.arenaRng() * 0.4);
    }
    this.spawnText(c.x, c.y - 22, perfect ? 'PERFECT SMASH! x2' : 'SMASH!', perfect ? JUDGMENT_COLOR.PERFECT : '#ffffff', 0.9);
    this.addTrauma(perfect ? 0.04 : 0.02);
    this.emit({ type: 'crate_shattered', uid: c.uid, perfect, drop });
  }

  private spawnShrine(): BeatShrine | null {
    if (this.victoryTimer >= 0 || this.shrines.some((s) => !s.completed)) return null;
    const p = this.player;
    const mx = 220;
    const my = 180;
    let x = clamp(p.x, mx, this.worldW - mx);
    let y = clamp(p.y, my, this.worldH - my);
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = this.arenaRng() * Math.PI * 2;
      const d = 180 + this.arenaRng() * 160;
      const cx = clamp(p.x + Math.cos(a) * d, mx, this.worldW - mx);
      const cy = clamp(p.y + Math.sin(a) * d, my, this.worldH - my);
      x = cx;
      y = cy;
      if (!this.crates.some((c) => c.hp > 0 && dist2(c.x, c.y, cx, cy) < (SHRINE_RADIUS + 20) ** 2)) break;
    }
    const shrine: BeatShrine = {
      uid: this.arenaUid++,
      x,
      y,
      radius: SHRINE_RADIUS,
      charge: 0,
      required: SHRINE_REQUIRED_HITS,
      life: SHRINE_LIFE_SEC,
      maxLife: SHRINE_LIFE_SEC,
      completed: false,
      pulseTimer: 0.6,
    };
    this.shrines.push(shrine);
    this.spawnText(p.x, p.y - 116, '✦ BEAT SHRINE AWAKENS ✦', FEVER_GOLD, 2);
    this.spawnText(x, y - 50, 'STAND IN · HIT ON BEAT x4', '#fff6a8', 2.2);
    this.emit({ type: 'shrine_spawn', uid: shrine.uid, x, y });
    return shrine;
  }

  /** An on-beat strike while standing inside an active shrine ring fills one pip. */
  private chargeShrine(): void {
    const p = this.player;
    for (const s of this.shrines) {
      if (s.completed || dist2(p.x, p.y, s.x, s.y) > s.radius * s.radius) continue;
      s.charge = Math.min(s.required, s.charge + 1);
      s.pulseTimer = 0.35;
      this.spawnText(s.x, s.y - 46, `SHRINE ${s.charge}/${s.required}`, FEVER_GOLD, 0.9);
      const pipA = -Math.PI / 2 + ((s.charge - 1) / s.required) * Math.PI * 2;
      const px = s.x + Math.cos(pipA) * s.radius;
      const py = s.y + Math.sin(pipA) * s.radius;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        this.spawnParticle(px, py, Math.cos(a) * 90, Math.sin(a) * 90, FEVER_GOLD, 2, 0.4);
      }
      this.audio?.playHit?.();
      this.emit({ type: 'shrine_charge', uid: s.uid, charge: s.charge, required: s.required });
      if (s.charge >= s.required) this.completeShrine(s);
      return;
    }
  }

  private completeShrine(s: BeatShrine): void {
    s.completed = true;
    s.life = 1.2;
    s.pulseTimer = 1.2;
    this.addHazard({
      kind: 'nova',
      fromPlayer: true,
      x: s.x,
      y: s.y,
      radius: 20,
      maxRadius: 320,
      damagePerTick: 40 * this.damageMult(),
      slowFactor: 1,
      life: 0.75,
      color: FEVER_GOLD,
      ring: true,
      oneShot: true,
    });
    this.bonusCredits += SHRINE_CREDITS;
    this.healPlayer(SHRINE_HEAL);
    this.flash = { color: FEVER_GOLD, alpha: 0.65 };
    this.addTrauma(0.5);
    this.spawnText(s.x, s.y - 64, '★ BEAT SHRINE COMPLETE ★', FEVER_GOLD, 2.2);
    this.spawnText(s.x, s.y - 48, `+${SHRINE_CREDITS} CREDITS · +${SHRINE_HEAL} HP · BONUS RELIC`, '#fff6a8', 2);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const sp = 260 + this.arenaRng() * 120;
      this.spawnParticle(s.x, s.y, Math.cos(a) * sp, Math.sin(a) * sp, i % 3 === 0 ? '#ffffff' : FEVER_GOLD, 3, 0.8);
    }
    this.emit({ type: 'shrine_complete', uid: s.uid });
    this.activateFever(true);
    this.openBonusDraft();
  }

  private dropBossChest(x: number, y: number): void {
    const chest: BossChest = {
      uid: this.arenaUid++,
      x: clamp(x, 40, this.worldW - 40),
      y: clamp(y, 40, this.worldH - 40),
      radius: 14,
      age: 0,
      collected: false,
    };
    this.chests.push(chest);
    this.spawnText(chest.x, chest.y - 34, 'MEMORY CARD DROPPED!', FEVER_GOLD, 2);
    this.emit({ type: 'chest_drop', uid: chest.uid, x: chest.x, y: chest.y });
  }

  private collectChest(ch: BossChest): void {
    ch.collected = true;
    const p = this.player;
    this.bonusCredits += CHEST_CREDITS;
    this.healPlayer(CHEST_HEAL);
    const before = p.groove;
    p.groove = Math.min(MAX_GROOVE, p.groove + CHEST_GROOVE);
    if (before < BREAK_BURST_COST && p.groove >= BREAK_BURST_COST) {
      this.spawnText(p.x, p.y - 60, 'BREAK READY!', this.genre.palette.accent, 1.2);
    }
    this.flash = { color: FEVER_GOLD, alpha: 0.55 };
    this.addTrauma(0.35);
    this.spawnText(ch.x, ch.y - 40, '★ MEMORY CARD SAVED ★', FEVER_GOLD, 2.2);
    this.spawnText(ch.x, ch.y - 26, `+${CHEST_CREDITS} CREDITS · +${CHEST_HEAL} HP · +${CHEST_GROOVE} GROOVE`, '#fff6a8', 2);
    for (let i = 0; i < 56; i++) {
      const a = this.arenaRng() * Math.PI * 2;
      const sp = 120 + this.arenaRng() * 300;
      this.spawnParticle(ch.x, ch.y, Math.cos(a) * sp, Math.sin(a) * sp - 80, i % 4 === 0 ? '#ffffff' : FEVER_GOLD, 3, 0.9);
    }
    this.emit({ type: 'chest_collected', uid: ch.uid });
    this.openBonusDraft();
  }

  /**
   * Bonus Relic draft (shrines / boss chests). Guarantees at least one RARE or LEGENDARY
   * choice when one is still available. Queues behind an already-open draft.
   */
  private openBonusDraft(): void {
    if (this.status !== 'PLAYING') {
      if (this.status === 'LEVEL_UP') this.pendingLevelUps++;
      return;
    }
    const choices = this.rollUpgradeChoices(3);
    if (choices.length === 0) {
      this.healPlayer(this.player.maxHp * 0.3);
      return;
    }
    const isRare = (u: UpgradeDefinition) => u.rarity === 'RARE' || u.rarity === 'LEGENDARY';
    if (!choices.some(isRare)) {
      const ids = new Set(choices.map((u) => u.id));
      const rares = this.upgradePool.filter(
        (u) => isRare(u) && !ids.has(u.id) && (this.activeUpgrades[u.id] ?? 0) < Math.max(1, u.maxStacks),
      );
      if (rares.length > 0) choices[choices.length - 1] = rares[Math.floor(this.arenaRng() * rares.length)];
    }
    this.audio?.playLevelUp?.();
    this.pendingLevelUps++;
    this.pendingChoices = choices;
    this.status = 'LEVEL_UP';
    this.moveX = 0;
    this.moveY = 0;
    this.emit({ type: 'level_up', level: this.player.level, choices: [...choices] });
  }

  private updateArena(dt: number): void {
    const p = this.player;
    // Crates.
    for (const c of this.crates) c.hitFlashTimer = Math.max(0, c.hitFlashTimer - dt);
    if (this.crates.some((c) => c.hp <= 0)) this.crates = this.crates.filter((c) => c.hp > 0);
    this.crateTimer -= dt;
    if (this.crateTimer <= 0) {
      this.crateTimer = CRATE_TRICKLE_SEC / Math.max(0.5, this.mut.crateSpawnMult ?? 1);
      if (this.victoryTimer < 0) {
        const n = 1 + (this.arenaRng() < 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) this.spawnCrate();
      }
    }

    // Shrines.
    for (const s of this.shrines) {
      s.pulseTimer = Math.max(0, s.pulseTimer - dt);
      s.life -= dt;
      if (s.life <= 0 && !s.completed) this.spawnText(s.x, s.y - 40, 'SHRINE FADED', '#9a8fb0', 1);
    }
    if (this.shrines.some((s) => s.life <= 0)) this.shrines = this.shrines.filter((s) => s.life > 0);
    const shrinePhase = this.phase === 'CHORUS' || this.phase === 'BRIDGE' || this.phase === 'ENCORE';
    if (shrinePhase && this.victoryTimer < 0 && !this.shrines.some((s) => !s.completed)) {
      this.shrineTimer -= dt;
      if (this.shrineTimer <= 0) {
        this.spawnShrine();
        this.shrineTimer = this.phase === 'ENCORE' ? SHRINE_ENCORE_SEC : SHRINE_RESPAWN_SEC;
      }
    }

    // Boss chests.
    for (const ch of this.chests) {
      if (ch.collected) continue;
      ch.age += dt;
      if (this.arenaRng() < dt * 10) {
        const a = this.arenaRng() * Math.PI * 2;
        const color = this.arenaRng() < 0.5 ? '#ffffff' : FEVER_GOLD;
        this.spawnParticle(ch.x + Math.cos(a) * 12, ch.y - 6 + Math.sin(a) * 10, 0, -30, color, 1, 0.5);
      }
      const reach = p.radius + ch.radius + 12;
      if (ch.age >= CHEST_PICKUP_DELAY && this.status === 'PLAYING' && dist2(p.x, p.y, ch.x, ch.y) <= reach * reach) {
        this.collectChest(ch);
      }
    }
    if (this.chests.some((ch) => ch.collected)) this.chests = this.chests.filter((ch) => !ch.collected);
  }

  // ===================================================================================
  // Effects / camera
  // ===================================================================================

  private spawnParticle(x: number, y: number, vx: number, vy: number, color: string, size: number, life: number): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({ x, y, vx, vy, size, color, life, maxLife: life });
  }

  private spawnBurst(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = 60 + this.rng() * 220;
      this.spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, color, 2 + this.rng() * 3, 0.4 + this.rng() * 0.4);
    }
  }

  private spawnText(x: number, y: number, text: string, color: string, life: number): void {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    this.texts.push({ x, y, vy: -40, text, color, life, maxLife: life });
  }

  private addTrauma(v: number): void {
    this.trauma = Math.min(0.85, this.trauma + v);
  }

  private updateEffects(dt: number): void {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 1 - Math.min(1, dt * 3);
      pt.vy *= 1 - Math.min(1, dt * 3);
      pt.life -= dt;
    }
    if (this.particles.some((pt) => pt.life <= 0)) this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const t of this.texts) {
      t.y += t.vy * dt;
      t.vy *= 1 - Math.min(1, dt * 2);
      t.life -= dt;
    }
    if (this.texts.some((t) => t.life <= 0)) this.texts = this.texts.filter((t) => t.life > 0);
    this.beatPulse = Math.max(0, this.beatPulse - dt * 4);
    this.trauma = Math.max(0, this.trauma - dt * 2.8);
    this.flash.alpha = Math.max(0, this.flash.alpha - dt * 2.5);
  }

  private updateCamera(_dt: number, _snap: boolean): void {
    const p = this.player;
    const minCamX = 220 - ARENA_WIDTH / 2;
    const maxCamX = this.worldW - 220 - ARENA_WIDTH / 2;
    const minCamY = 130 - ARENA_HEIGHT / 2;
    const maxCamY = this.worldH - 130 - ARENA_HEIGHT / 2;
    this.camera.x = clamp(p.x - ARENA_WIDTH / 2, minCamX, maxCamX);
    this.camera.y = clamp(p.y - ARENA_HEIGHT / 2, minCamY, maxCamY);
    if (this.settings.screenShake && this.trauma > 0) {
      const s = this.trauma * this.trauma * 4.5;
      this.camera.shakeX = Math.sin(this.time * 71.3) * Math.cos(this.time * 23.1) * s;
      this.camera.shakeY = Math.cos(this.time * 63.7) * Math.sin(this.time * 31.9) * s;
    } else {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }
  }

  // ===================================================================================
  // Run end
  // ===================================================================================

  private finishRun(victory: boolean): void {
    if (this.status === 'VICTORY' || this.status === 'GAME_OVER') return;
    this.status = victory ? 'VICTORY' : 'GAME_OVER';
    this.victoryTimer = -1;
    this.moveX = 0;
    this.moveY = 0;
    this.summaryCache = null;
    if (this.feverTimer > 0) {
      this.feverTimer = 0;
      this.emit({ type: 'fever', active: false });
    }
    // An encore run already cleared the track, so it keeps the victory bonus.
    this.creditsEarned = this.computeCredits(victory || this.encore);
    const summary = this.getRunSummary();
    this.emit(victory ? { type: 'victory', summary } : { type: 'game_over', summary });
  }

  getRunSummary(): RunSummary {
    if (this.summaryCache) return this.summaryCache;
    const total = this.perfectHits + this.goodHits + this.offHits;
    const summary: RunSummary = {
      id: `run_${Date.now().toString(36)}_${Math.floor(this.rng() * 1e6).toString(36)}`,
      timestamp: Date.now(),
      trackTitle: this.track.title,
      parentGenre: this.track.parentGenre,
      subgenres: [...this.track.subgenres],
      victory: this.status === 'VICTORY',
      score: Math.round(this.score),
      kills: this.kills,
      maxCombo: this.maxCombo,
      accuracyPct: total > 0 ? Math.round(((this.perfectHits + this.goodHits * 0.5) / total) * 1000) / 10 : 0,
      durationSec: Math.round(this.songTime),
      levelReached: this.player.level,
      characterId: this.character?.id,
      mutators: [...this.mutatorIds],
      creditsEarned: this.getCreditsEarned(),
      peakStyleRank: this.peakStyleRank,
      synergies: this.synergies.map((s) => s.id),
      bossesDefeated: this.bossesDefeated,
      feverCount: this.feverCount,
      maxPerfectChain: this.maxPerfectChain,
      parries: this.parries,
    };
    if (this.status === 'VICTORY' || this.status === 'GAME_OVER') this.summaryCache = summary;
    return summary;
  }

  /** Enemy definition ids encountered this run (for Bestiary discovery). */
  getEncounteredEnemyIds(): string[] {
    return [...this.seenDefs];
  }

  // ===================================================================================
  // Views
  // ===================================================================================

  getSnapshot(): GameStateSnapshot {
    const boss = this.activeBoss && !this.activeBoss.dead ? this.activeBoss : null;
    const markers: SongTimelineMarker[] = [
      { timeSec: this.phaseTimes.chorus, kind: 'spike', label: 'CHORUS SPIKE' },
      { timeSec: this.phaseTimes.miniboss, kind: 'miniboss', label: 'MINI-BOSS' },
    ];
    if (this.durationSec > 240) {
      for (let t = this.phaseTimes.miniboss + 80; t < this.phaseTimes.finalBoss - 30; t += 85) {
        markers.push({ timeSec: t, kind: 'miniboss', label: 'BRIDGE BOSS' });
      }
    }
    markers.push({ timeSec: this.phaseTimes.finalBoss, kind: 'final_boss', label: 'FINAL BOSS' });
    const songTimeline: SongTimelineView = {
      durationSec: this.durationSec,
      verseSec: this.phaseTimes.verse,
      chorusSec: this.phaseTimes.chorus,
      minibossSec: this.phaseTimes.miniboss,
      finalBossSec: this.phaseTimes.finalBoss,
      markers,
    };
    return {
      status: this.status,
      track: this.durationSec === this.track.durationSec ? this.track : { ...this.track, durationSec: this.durationSec },
      elapsedSec: this.songTime,
      phase: this.phase,
      beatIndex: this.clock.getBeatIndex(),
      beatProgress: this.clock.getBeatProgress(),
      lastJudgment: this.lastJudgment,
      lastJudgmentTime: this.lastJudgmentTime,
      combo: this.combo,
      maxCombo: this.maxCombo,
      score: Math.round(this.score),
      kills: this.kills,
      perfectHits: this.perfectHits,
      goodHits: this.goodHits,
      offHits: this.offHits,
      player: { ...this.player },
      activeUpgrades: { ...this.activeUpgrades },
      pendingUpgradeChoices: [...this.pendingChoices],
      activeBoss: boss ? this.toEnemyEntity(boss) : null,
      enemyCount: this.enemies.length,
      styleRank: this.styleRank,
      styleScore: this.styleScore,
      feverActive: this.feverTimer > 0,
      feverTimer: this.feverTimer,
      activeSynergies: this.synergies.map((s) => s.id),
      rerollsLeft: this.rerollsLeft,
      banishesLeft: this.banishesLeft,
      parries: this.parries,
      perfectChain: this.perfectChain,
      characterId: this.character?.id,
      mutators: [...this.mutatorIds],
      creditsEarned: this.getCreditsEarned(),
      arena: this.getArenaObjects(),
      songTimeline,
    };
  }

  private toEnemyEntity(e: SimEnemy): EnemyEntity {
    return {
      uid: e.uid,
      defId: e.defId,
      name: e.name,
      genreId: e.genreId,
      subgenres: [...e.subgenres],
      isBoss: e.isBoss,
      archetype: e.archetype,
      spriteShape: e.spriteShape,
      spriteSeed: e.spriteSeed,
      x: e.x,
      y: e.y,
      vx: e.vx,
      vy: e.vy,
      radius: e.radius,
      hp: e.hp,
      maxHp: e.maxHp,
      speed: e.speed,
      damage: e.damage,
      xpValue: e.xpValue,
      beatCadence: e.beatCadence,
      lastActionBeat: e.lastActionBeat,
      telegraphTimer: e.telegraphTimer,
      telegraphAngle: e.telegraphAngle,
      hitFlashTimer: e.hitFlashTimer,
      slowTimer: e.slowTimer,
      stateTimer: e.stateTimer,
      phase: e.phase,
    };
  }

  /**
   * Live render view. Arrays/objects are the engine's own (no copying) — treat as read-only.
   * The returned object is stable; its fields are refreshed every `update()`.
   */
  getRenderWorld(): RenderWorld {
    return this.renderWorld;
  }

  private buildRenderWorld(): RenderWorld {
    return {
      arenaWidth: ARENA_WIDTH,
      arenaHeight: ARENA_HEIGHT,
      worldWidth: this.worldW,
      worldHeight: this.worldH,
      camera: this.camera,
      time: this.time,
      songTime: this.songTime,
      beatIndex: this.clock.getBeatIndex(),
      beatProgress: this.clock.getBeatProgress(),
      beatPulse: this.beatPulse,
      phase: this.phase,
      status: this.status,
      genre: this.genre,
      track: this.track,
      player: this.player,
      playerDashing: this.dashTimer > 0,
      playerAttack: this.attackVisual,
      orbitals: this.orbitals,
      enemies: this.enemies,
      projectiles: this.projectiles,
      hazards: this.hazards,
      pickups: this.pickups,
      particles: this.particles,
      floatingTexts: this.texts,
      groove: this.player.groove,
      combo: this.combo,
      lastJudgment: this.lastJudgment,
      screenFlash: this.flash,
      activeBoss: this.activeBoss && !this.activeBoss.dead ? this.activeBoss : null,
      settings: this.settings,
      crates: this.crates,
      shrines: this.shrines,
      chests: this.chests,
      stageProps: this.stageProps,
      feverActive: this.feverTimer > 0,
      castleTerrain: this.castleTerrain ?? undefined,
    };
  }

  private refreshRenderWorld(): void {
    const w = this.renderWorld;
    w.camera = this.camera;
    w.time = this.time;
    w.songTime = this.songTime;
    w.beatIndex = this.clock.getBeatIndex();
    w.beatProgress = this.clock.getBeatProgress();
    w.beatPulse = this.beatPulse;
    w.phase = this.phase;
    w.status = this.status;
    w.genre = this.genre;
    w.track = this.track;
    w.player = this.player;
    w.playerDashing = this.dashTimer > 0;
    w.playerAttack = this.attackVisual;
    w.orbitals = this.orbitals;
    w.enemies = this.enemies;
    w.projectiles = this.projectiles;
    w.hazards = this.hazards;
    w.pickups = this.pickups;
    w.particles = this.particles;
    w.floatingTexts = this.texts;
    w.groove = this.player.groove;
    w.combo = this.combo;
    w.lastJudgment = this.lastJudgment;
    w.screenFlash = this.flash;
    w.activeBoss = this.activeBoss && !this.activeBoss.dead ? this.activeBoss : null;
    w.settings = this.settings;
    w.crates = this.crates;
    w.shrines = this.shrines;
    w.chests = this.chests;
    w.stageProps = this.stageProps;
    w.feverActive = this.feverTimer > 0;
    w.castleTerrain = this.castleTerrain ?? undefined;
  }
}
