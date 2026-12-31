import { buildCyberGridTerrain } from './biomes/cyberGridLayouts';
import { buildNeonTokyoTerrain } from './biomes/neonTokyoLayouts';
import {
  WORLD_BIOMES,
  resolveWorldBiome,
  type CastleProp3DKind,
  type CastleStageTheme,
  type WorldBiomeId,
} from './WorldBiomes';

export {
  WORLD_BIOMES,
  resolveWorldBiome,
  type CastleProp3DKind,
  type CastleStageTheme,
  type WorldBiomeId,
};

export const CASTLE_TILE = 32;
export const CASTLE_TIER_H = 26;
export const CASTLE_MAX_WIDTH = 1152;
export const CASTLE_MAX_HEIGHT = 832;
export const CASTLE_HALL_WIDTH = CASTLE_MAX_WIDTH;
export const CASTLE_HALL_HEIGHT = CASTLE_MAX_HEIGHT;

export type CastleLayoutArchetype = 'citadel' | 'lava_cross' | 'twin_bastions' | 'amphitheater';

/** 3-stage Metal Castle progression: storm the gates, conquer the hall, descend into the dungeon. */
export const CASTLE_STAGE_ORDER: readonly CastleStageTheme[] = ['battlefield', 'castle_hall', 'castle_dungeon'];

export const CASTLE_STAGE_LABELS: Record<CastleStageTheme, string> = {
  battlefield: 'BATTLEFIELD GATES',
  castle_hall: 'GRAND CASTLE HALL',
  castle_dungeon: 'OBSIDIAN DUNGEON',
};

export interface CastleSongSeed {
  key: string;
  bpm: number;
  durationSec?: number;
  subgenres?: string[];
  genreId?: string;
  /** Campaign stage index (0 = battlefield, 1 = castle hall, 2 = dungeon; wraps modulo 3). */
  stageIndex?: number;
}

export interface CastleRamp {
  from: number;
  to: number;
  dir: 'N' | 'S' | 'W' | 'E';
}

export interface CastlePillar {
  x: number;
  y: number;
  baseZ: number;
  w: number;
  d: number;
  h: number;
  radius: number;
  kind: 'tower' | 'column';
}

export interface CastleBrazier {
  x: number;
  y: number;
  z: number;
}

export interface CastleParapet {
  x: number;
  y: number;
  baseZ: number;
  w: number;
  d: number;
  h: number;
  merlons: 'x' | 'y';
}

export interface CastleTorch {
  x: number;
  y: number;
  z: number;
}

export type CastleDoodadKind = 'skeleton' | 'banner' | 'skull_pile' | 'weapon_rack';

export interface CastleDoodad {
  kind: CastleDoodadKind;
  x: number;
  y: number;
  z: number;
  seed: number;
}

export interface CastleProp3D {
  kind: CastleProp3DKind;
  x: number;
  y: number;
  baseZ: number;
  w: number;
  d: number;
  h: number;
  walkableCenter?: boolean;
  nonBlocking?: boolean;
}

export function isMetalCastleGenre(genreId: string): boolean {
  return resolveWorldBiome(genreId) === 'metal_castle';
}

const ARCHETYPES: CastleLayoutArchetype[] = ['citadel', 'lava_cross', 'twin_bastions', 'amphitheater'];

function hashSongSeed(seed?: CastleSongSeed): number {
  if (!seed) return 0;
  const raw = `${seed.key}|${Math.round(seed.bpm)}|${Math.round(seed.durationSec ?? 180)}|${(seed.subgenres ?? []).join(',')}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StageBuilders {
  rng: () => number;
  pick: <T>(arr: readonly T[]) => T;
  mirrorX: (tx: number) => number;
  setRect: (x0: number, y0: number, x1: number, y1: number, tier: number) => void;
  setRamp: (x: number, y: number, from: number, to: number, dir: CastleRamp['dir']) => void;
  setBridge: (x: number, y: number) => void;
  addPillar: (tx: number, ty: number, kind: 'tower' | 'column') => void;
  addBrazier: (tx: number, ty: number) => void;
  addParapet: (tx0: number, ty0: number, tx1: number, ty1: number, baseTier: number, h: number, merlons: 'x' | 'y') => void;
  addTorch: (tx: number, ty: number, z: number) => void;
  addCarpetSpan: (x0Tile: number, y0Tile: number, x1Tile: number, y1Tile: number) => void;
  addProp3D: (
    kind: CastleProp3DKind,
    tx: number,
    ty: number,
    w: number,
    d: number,
    h: number,
    walkableCenter?: boolean,
    nonBlocking?: boolean,
  ) => void;
}

export function resolveCastleStage(
  songSeed?: CastleSongSeed,
  forcedArchetype?: CastleLayoutArchetype,
  forcedStage?: CastleStageTheme,
): CastleStageTheme {
  if (forcedStage) return forcedStage;
  if (songSeed?.stageIndex !== undefined) {
    return CASTLE_STAGE_ORDER[((Math.trunc(songSeed.stageIndex) % 3) + 3) % 3];
  }
  if (forcedArchetype) return 'castle_dungeon';
  if (songSeed) {
    const layoutSeed = hashSongSeed(songSeed);
    return CASTLE_STAGE_ORDER[(layoutSeed >>> 4) % 3];
  }
  return 'castle_dungeon';
}

/**
 * Architectural Octopath-style Cindervault Obsidian Citadel terrain:
 * Generates deterministic, song-driven Castle layouts (citadel, lava_cross, twin_bastions, amphitheater)
 * with strict cliff collision, one-way ledge hopping, lava moats, bridges, and non-stone 3D focal props.
 */
export class CastleTerrain {
  readonly cols: number;
  readonly rows: number;
  readonly tiers: Int8Array;
  readonly bridges: Uint8Array;
  readonly ramps: (CastleRamp | null)[];
  readonly pillars: CastlePillar[] = [];
  readonly braziers: CastleBrazier[] = [];
  readonly parapets: CastleParapet[] = [];
  readonly torches: CastleTorch[] = [];
  readonly doodads: CastleDoodad[] = [];
  readonly props3d: CastleProp3D[] = [];
  readonly layoutSeed: number;
  readonly archetype: CastleLayoutArchetype;
  readonly stage: CastleStageTheme;
  readonly biome: WorldBiomeId;
  private readonly cellWalkable: Uint8Array;
  private readonly flowDist: Int16Array;
  private readonly flowQueue: Int32Array;
  private walkableReady = false;
  private flowGoalCol = -1;
  private flowGoalRow = -1;
  readonly worldWidth: number;
  readonly worldHeight: number;

  constructor(
    worldWidth = CASTLE_MAX_WIDTH,
    worldHeight = CASTLE_MAX_HEIGHT,
    songSeed?: CastleSongSeed,
    forcedArchetype?: CastleLayoutArchetype,
    forcedStage?: CastleStageTheme,
    forcedBiome?: WorldBiomeId,
  ) {
    this.worldWidth = Math.min(worldWidth, CASTLE_MAX_WIDTH);
    this.worldHeight = Math.min(worldHeight, CASTLE_MAX_HEIGHT);
    this.cols = Math.max(24, Math.ceil(this.worldWidth / CASTLE_TILE));
    this.rows = Math.max(18, Math.ceil(this.worldHeight / CASTLE_TILE));
    this.tiers = new Int8Array(this.cols * this.rows);
    this.bridges = new Uint8Array(this.cols * this.rows);
    this.ramps = new Array(this.cols * this.rows).fill(null);
    this.cellWalkable = new Uint8Array(this.cols * this.rows);
    this.flowDist = new Int16Array(this.cols * this.rows);
    this.flowQueue = new Int32Array(this.cols * this.rows);
    this.layoutSeed = hashSongSeed(songSeed);
    const rng = mulberry32(this.layoutSeed || 1337);
    this.archetype = forcedArchetype ?? (songSeed ? ARCHETYPES[this.layoutSeed % ARCHETYPES.length] : 'citadel');
    this.stage = resolveCastleStage(songSeed, forcedArchetype, forcedStage);
    this.biome = forcedBiome ?? (songSeed?.genreId ? resolveWorldBiome(songSeed.genreId) : 'metal_castle');

    const setRect = (x0: number, y0: number, x1: number, y1: number, tier: number) => {
      for (let y = Math.max(0, y0); y <= Math.min(this.rows - 1, y1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(this.cols - 1, x1); x++) {
          this.tiers[y * this.cols + x] = tier;
        }
      }
    };

    const addPillar = (tx: number, ty: number, kind: 'tower' | 'column') => {
      const idx = this.clampCell(tx, ty);
      const baseZ = this.tiers[idx] * CASTLE_TIER_H;
      this.pillars.push({
        x: (tx + 0.5) * CASTLE_TILE,
        y: (ty + 0.5) * CASTLE_TILE,
        baseZ,
        w: kind === 'tower' ? 38 : 24,
        d: kind === 'tower' ? 38 : 24,
        h: kind === 'tower' ? 66 : 44,
        radius: kind === 'tower' ? 18 : 12,
        kind,
      });
    };

    const addBrazier = (tx: number, ty: number) => {
      const idx = this.clampCell(Math.floor(tx), Math.floor(ty));
      this.braziers.push({
        x: (tx + 0.5) * CASTLE_TILE,
        y: (ty + 0.5) * CASTLE_TILE,
        z: this.tiers[idx] * CASTLE_TIER_H,
      });
    };

    const addParapet = (tx0: number, ty0: number, tx1: number, ty1: number, baseTier: number, h: number, merlons: 'x' | 'y') => {
      const w = (tx1 - tx0 + 1) * CASTLE_TILE;
      const d = (ty1 - ty0 + 1) * CASTLE_TILE;
      this.parapets.push({
        x: (tx0 + tx1 + 1) * 0.5 * CASTLE_TILE,
        y: (ty0 + ty1 + 1) * 0.5 * CASTLE_TILE,
        baseZ: baseTier * CASTLE_TIER_H,
        w: merlons === 'x' ? w : 10,
        d: merlons === 'y' ? d : 10,
        h,
        merlons,
      });
    };

    const addTorch = (tx: number, ty: number, z: number) => {
      this.torches.push({
        x: (tx + 0.5) * CASTLE_TILE,
        y: ty * CASTLE_TILE,
        z,
      });
    };

    const addProp3D = (
      kind: CastleProp3DKind,
      tx: number,
      ty: number,
      w: number,
      d: number,
      h: number,
      walkableCenter = false,
      nonBlocking = false,
    ) => {
      const idx = this.clampCell(Math.floor(tx), Math.floor(ty));
      const swappedKind = WORLD_BIOMES[this.biome].propSwap[kind] ?? kind;
      this.props3d.push({
        kind: swappedKind,
        x: (tx + 0.5) * CASTLE_TILE,
        y: (ty + 0.5) * CASTLE_TILE,
        baseZ: this.tiers[idx] * CASTLE_TIER_H,
        w,
        d,
        h,
        walkableCenter,
        nonBlocking,
      });
    };

    const addCarpetSpan = (x0Tile: number, y0Tile: number, x1Tile: number, y1Tile: number) => {
      let x0 = x0Tile;
      let y0 = y0Tile;
      let x1 = x1Tile;
      let y1 = y1Tile;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const pad = 0.45;
      const maxLen = 8.5;
      if (dy >= dx) {
        // N-S runner: pad ends & cap max length
        const span = Math.min(maxLen, Math.max(1.2, dy - pad * 2));
        const mid = (y0 + y1) * 0.5;
        y0 = mid - span * 0.5;
        y1 = mid + span * 0.5;
      } else {
        // E-W runner: pad ends & cap max length
        const span = Math.min(maxLen, Math.max(1.2, dx - pad * 2));
        const mid = (x0 + x1) * 0.5;
        x0 = mid - span * 0.5;
        x1 = mid + span * 0.5;
      }
      const tx = Math.floor((x0 + x1) * 0.5);
      const ty = Math.floor((y0 + y1) * 0.5);
      const idx = this.clampCell(tx, ty);
      this.props3d.push({
        kind: 'carpet_runner',
        x: (x0 + x1) * 0.5 * CASTLE_TILE,
        y: (y0 + y1) * 0.5 * CASTLE_TILE,
        baseZ: this.tiers[idx] * CASTLE_TIER_H,
        w: Math.max(8, (x1 - x0) * CASTLE_TILE),
        d: Math.max(8, (y1 - y0) * CASTLE_TILE),
        h: 1.5,
        walkableCenter: false,
        nonBlocking: true,
      });
    };

    const shuffle = <T>(arr: T[]): T[] => {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    };

    const setRamp = (x: number, y: number, from: number, to: number, dir: CastleRamp['dir']) => {
      if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
      this.ramps[y * this.cols + x] = { from, to, dir };
    };
    const setBridge = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
      this.bridges[y * this.cols + x] = 1;
    };
    const mirrorX = (tx: number) => this.cols - 1 - tx;
    const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];

    const builders: StageBuilders = {
      rng,
      pick,
      mirrorX,
      setRect,
      setRamp,
      setBridge,
      addPillar,
      addBrazier,
      addParapet,
      addTorch,
      addCarpetSpan,
      addProp3D,
    };

    (() => {
      if (this.biome === 'cyber_grid') {
        buildCyberGridTerrain({
          cols: this.cols,
          rows: this.rows,
          stage: this.stage,
          archetype: this.archetype,
          layoutSeed: this.layoutSeed,
          bridges: this.bridges,
          ramps: this.ramps,
          builders,
        });
        return;
      }
      if (this.biome === 'neon_tokyo') {
        buildNeonTokyoTerrain({
          cols: this.cols,
          rows: this.rows,
          stage: this.stage,
          archetype: this.archetype,
          layoutSeed: this.layoutSeed,
          bridges: this.bridges,
          ramps: this.ramps,
          builders,
        });
        return;
      }
      if (this.stage === 'battlefield') {
        this.buildBattlefield(builders);
        return;
      }
      if (this.stage === 'castle_hall') {
        this.buildCastleHall(builders);
        return;
      }

    // =========================================================================
    // Stage 3: Obsidian Castle Dungeon (4 song-driven archetypes, compact 36x26)
    // =========================================================================
    const C = this.cols;
    const R = this.rows;
    const cx = Math.floor(C / 2);

    // Always light the north outer wall & south corners
    for (const tx of [7, cx - 4, cx + 3, C - 8]) {
      addTorch(tx, 1.15, CASTLE_TIER_H * 1.65);
    }
    addTorch(2.2, 1.3, CASTLE_TIER_H * 1.65);
    addTorch(C - 3.2, 1.3, CASTLE_TIER_H * 1.65);
    addTorch(2.0, R - 2.2, 14);
    addTorch(C - 3.0, R - 2.2, 14);

    if (this.archetype === 'lava_cross') {
      // Volcanic Cross-Keep: raised central keep surrounded by 4 lava quadrants & 4 wide bridges
      setRect(0, 0, C - 1, R - 1, 1);
      setRect(6, 6, C - 7, R - 6, -2);
      setRect(11, 9, C - 12, R - 9, 1);
      setRect(cx - 4, 1, cx + 3, 3, 2);

      // North & South bridges (z = 0) + ramps
      for (let x = cx - 2; x <= cx + 1; x++) {
        for (let y = 6; y <= 8; y++) this.bridges[y * C + x] = 1;
        this.ramps[5 * C + x] = { from: 0, to: 1, dir: 'N' };
        this.ramps[9 * C + x] = { from: 0, to: 1, dir: 'S' };
        this.ramps[4 * C + x] = { from: 1, to: 2, dir: 'N' };

        for (let y = R - 8; y <= R - 6; y++) this.bridges[y * C + x] = 1;
        this.ramps[(R - 9) * C + x] = { from: 0, to: 1, dir: 'N' };
        this.ramps[(R - 5) * C + x] = { from: 0, to: 1, dir: 'S' };
      }
      // West & East bridges (z = 0) + ramps
      for (let y = 11; y <= 13; y++) {
        for (let x = 6; x <= 10; x++) this.bridges[y * C + x] = 1;
        this.ramps[y * C + 5] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * C + 11] = { from: 0, to: 1, dir: 'E' };

        for (let x = C - 11; x <= C - 7; x++) this.bridges[y * C + x] = 1;
        this.ramps[y * C + (C - 12)] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * C + (C - 6)] = { from: 0, to: 1, dir: 'E' };
      }

      addPillar(12, 10, 'tower');
      addPillar(C - 13, 10, 'tower');
      addPillar(12, R - 10, 'tower');
      addPillar(C - 13, R - 10, 'tower');
      addPillar(cx - 4, 2, 'tower');
      addPillar(cx + 3, 2, 'tower');

      addBrazier(15, 11);
      addBrazier(C - 16, 11);
      addBrazier(15, R - 11);
      addBrazier(C - 16, R - 11);
      addBrazier(cx - 3, 5);
      addBrazier(cx + 2, 5);
      addBrazier(2.5, 12);
      addBrazier(C - 3.5, 12);

      addParapet(11, R - 9.0, cx - 3, R - 9.0, 1, 13, 'x');
      addParapet(cx + 2, R - 9.0, C - 12, R - 9.0, 1, 13, 'x');
      addParapet(11, 5.0, cx - 3, 5.0, 1, 13, 'x');
      addParapet(cx + 2, 5.0, C - 12, 5.0, 1, 13, 'x');

      addTorch(cx - 4, R - 8.0, CASTLE_TIER_H * 0.55);
      addTorch(cx + 3, R - 8.0, CASTLE_TIER_H * 0.55);
      addTorch(1.4, 12.0, CASTLE_TIER_H + 14);
      addTorch(C - 2.4, 12.0, CASTLE_TIER_H + 14);

      addCarpetSpan(cx - 1.2, 10.0, cx + 1.2, R - 9.0);
      addProp3D('altar', cx - 0.5, 1.8, 56, 26, 24);
      addProp3D('candelabra', cx - 5.2, 2.5, 16, 16, 36);
      addProp3D('candelabra', cx + 4.2, 2.5, 16, 16, 36);
      addProp3D('crystal_pedestal', 13.5, 11.5, 20, 20, 34);
      addProp3D('crystal_pedestal', C - 14.5, R - 11.5, 20, 20, 34);
      addProp3D('treasure_hoard', 9.0, 3.2, 34, 20, 16);
      addProp3D('anvil', C - 10.0, 3.2, 32, 20, 16);
      addProp3D('bookshelf_tome', 3.0, 2.6, 42, 16, 34);
      addProp3D('pipe_organ', C - 4.0, 2.6, 44, 20, 44);
      addProp3D('cauldron', 3.5, R - 2.8, 26, 26, 20);
      addProp3D('war_drum', C - 4.5, R - 2.8, 30, 24, 22);
      addProp3D('statue_knight', 3.2, 17.5, 26, 26, 48);
      addProp3D('statue_knight', C - 4.2, 17.5, 26, 26, 48);
      return;
    }

    if (this.archetype === 'twin_bastions') {
      // Twin Battlement Stronghold flanking twin central lava canyons & a wide central bridge plaza
      setRect(0, 0, C - 1, R - 1, 0);
      setRect(1, 1, 10, R - 2, 1);
      setRect(C - 11, 1, C - 2, R - 2, 1);
      setRect(1, 9, 4, 16, 2);
      setRect(C - 5, 9, C - 2, 16, 2);
      setRect(12, 5, C - 13, 9, -2);
      setRect(12, 16, C - 13, R - 6, -2);

      // Wide central bridge stairs + North/South side stairs into both bastions
      for (let y = 11; y <= 14; y++) {
        this.ramps[y * C + 10] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * C + (C - 11)] = { from: 0, to: 1, dir: 'E' };
      }
      for (const y of [2, 3, R - 4, R - 3]) {
        this.ramps[y * C + 10] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * C + (C - 11)] = { from: 0, to: 1, dir: 'E' };
      }
      for (let y = 11; y <= 14; y++) {
        this.ramps[y * C + 5] = { from: 1, to: 2, dir: 'W' };
        this.ramps[y * C + (C - 6)] = { from: 1, to: 2, dir: 'E' };
      }

      addPillar(10, 10, 'tower');
      addPillar(10, 15, 'tower');
      addPillar(C - 11, 10, 'tower');
      addPillar(C - 11, 15, 'tower');
      addPillar(5, 9, 'column');
      addPillar(C - 6, 9, 'column');

      addBrazier(12, 11);
      addBrazier(C - 13, 11);
      addBrazier(12, 14);
      addBrazier(C - 13, 14);
      addBrazier(7, 10);
      addBrazier(C - 8, 10);
      addBrazier(cx - 0.5, 2.5);
      addBrazier(cx - 0.5, R - 3.5);

      addParapet(12, 4.0, C - 13, 4.0, 0, 11, 'x');
      addParapet(12, R - 5.0, C - 13, R - 5.0, 0, 11, 'x');

      addTorch(1.4, 12.5, CASTLE_TIER_H * 2 + 12);
      addTorch(C - 2.4, 12.5, CASTLE_TIER_H * 2 + 12);

      addCarpetSpan(11.0, 11.6, C - 11.0, 14.4);
      addProp3D('gothic_arch', cx - 0.5, 12.5, 144, 18, 58, true);
      addProp3D('altar', 2.5, 12.5, 36, 48, 22);
      addProp3D('pipe_organ', C - 3.5, 12.5, 44, 24, 44);
      addProp3D('bookshelf_tome', 3.0, 2.6, 42, 16, 34);
      addProp3D('treasure_hoard', C - 4.0, 2.6, 34, 20, 16);
      addProp3D('cauldron', 3.5, R - 2.8, 26, 26, 20);
      addProp3D('war_drum', C - 4.5, R - 2.8, 30, 24, 22);
      addProp3D('weapon_rack_3d', 7.5, 6.0, 32, 14, 24);
      addProp3D('barrel_cluster', C - 8.5, 6.0, 28, 24, 18);
      addProp3D('sarcophagus', 7.5, R - 6.0, 44, 24, 18);
      addProp3D('iron_cage', C - 8.5, R - 6.0, 26, 26, 36);
      addProp3D('banner_3d', 14.0, 10.2, 12, 10, 36);
      addProp3D('banner_3d', C - 15.0, 10.2, 12, 10, 36);
      return;
    }

    if (this.archetype === 'amphitheater') {
      // Sunken Lava Colosseum: raised perimeter Tier +1 ring around sunken Tier 0 combat pit
      setRect(0, 0, C - 1, R - 1, 1);
      setRect(9, 7, C - 10, R - 7, 0);
      setRect(6, 6, 8, R - 6, -2);
      setRect(C - 9, 6, C - 7, R - 6, -2);
      setRect(cx - 4, 1, cx + 3, 3, 2);

      // Bridges across flanking lava trenches
      for (let y = 11; y <= 14; y++) {
        for (let x = 6; x <= 8; x++) this.bridges[y * C + x] = 1;
        for (let x = C - 9; x <= C - 7; x++) this.bridges[y * C + x] = 1;
        this.ramps[y * C + 5] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * C + (C - 6)] = { from: 0, to: 1, dir: 'E' };
      }
      // North & South colosseum stairs + Dragon Throne stairs
      for (let x = cx - 2; x <= cx + 1; x++) {
        for (let y = 5; y <= 6; y++) this.ramps[y * C + x] = { from: 0, to: 1, dir: 'N' };
        for (let y = R - 6; y <= R - 5; y++) this.ramps[y * C + x] = { from: 0, to: 1, dir: 'S' };
        for (let y = 3; y <= 4; y++) this.ramps[y * C + x] = { from: 1, to: 2, dir: 'N' };
      }

      addPillar(11, 9, 'column');
      addPillar(C - 12, 9, 'column');
      addPillar(11, R - 9, 'column');
      addPillar(C - 12, R - 9, 'column');
      addPillar(cx - 4, 2, 'tower');
      addPillar(cx + 3, 2, 'tower');

      addBrazier(15, 8);
      addBrazier(C - 16, 8);
      addBrazier(15, R - 8);
      addBrazier(C - 16, R - 8);
      addBrazier(11, 13);
      addBrazier(C - 12, 13);
      addBrazier(cx - 3, 4.5);
      addBrazier(cx + 2, 4.5);

      addParapet(10, 6.0, cx - 3, 6.0, 1, 14, 'x');
      addParapet(cx + 2, 6.0, C - 11, 6.0, 1, 14, 'x');
      addTorch(13, 7.05, CASTLE_TIER_H * 0.55);
      addTorch(C - 14, 7.05, CASTLE_TIER_H * 0.55);

      addCarpetSpan(cx - 1.2, 7.0, cx + 1.2, R - 7.0);
      addProp3D('altar', cx - 0.5, 1.8, 56, 26, 24);
      addProp3D('candelabra', cx - 5.2, 2.5, 16, 16, 36);
      addProp3D('candelabra', cx + 4.2, 2.5, 16, 16, 36);
      addProp3D('statue_knight', 3.0, 12.5, 26, 26, 48);
      addProp3D('statue_knight', C - 4.0, 12.5, 26, 26, 48);
      addProp3D('bookshelf_tome', 3.0, 2.6, 42, 16, 34);
      addProp3D('pipe_organ', C - 4.0, 2.6, 44, 20, 44);
      addProp3D('cauldron', 3.5, R - 2.8, 26, 26, 20);
      addProp3D('war_drum', C - 4.5, R - 2.8, 30, 24, 22);
      addProp3D('treasure_hoard', cx + 5.5, 4.8, 34, 20, 16);
      addProp3D('anvil', cx - 6.5, 4.8, 32, 20, 16);
      addProp3D('war_table', 11.5, R - 2.8, 48, 22, 16);
      addProp3D('supply_cart', C - 12.5, R - 2.8, 44, 24, 20);
      return;
    }

    // =========================================================================
    // Default / Song-Seeded 'citadel' Archetype (compact 36x26)
    // =========================================================================
    const bridgeStart = songSeed ? [12, 13, 14][Math.floor(rng() * 3)] : 13;
    const leftStairX = songSeed && rng() > 0.5 ? 10 : 9;
    const rightStairX = mirrorX(leftStairX + 1);

    // 1. Base courtyard (Tier 0)
    setRect(0, 0, C - 1, R - 1, 0);

    // 2. North Citadel Dais & West/East Battlement Walks (Tier +1)
    setRect(1, 1, C - 2, 7, 1);
    setRect(1, 8, 4, 20, 1);
    setRect(C - 5, 8, C - 2, 20, 1);

    // 3. Dragon Throne Balcony (Tier +2)
    setRect(cx - 5, 1, cx + 4, 3, 2);

    // 4. Flanking Lava Moats (Tier -2)
    setRect(5, 9, 7, 20, -2);
    setRect(C - 8, 9, C - 6, 20, -2);

    // 5. Solid 3-tile-wide Stone Bridges across both moats
    for (let y = bridgeStart; y <= bridgeStart + 2; y++) {
      for (let x = 5; x <= 7; x++) this.bridges[y * C + x] = 1;
      for (let x = C - 8; x <= C - 6; x++) this.bridges[y * C + x] = 1;
      this.ramps[y * C + 4] = { from: 0, to: 1, dir: 'W' };
      this.ramps[y * C + (C - 5)] = { from: 0, to: 1, dir: 'E' };
    }

    // 6. Grand Central Staircase (Tier 0 -> +1) & Side Staircases
    for (let y = 6; y <= 7; y++) {
      for (let x = cx - 2; x <= cx + 1; x++) this.ramps[y * C + x] = { from: 0, to: 1, dir: 'N' };
      for (let x = leftStairX; x <= leftStairX + 1; x++) this.ramps[y * C + x] = { from: 0, to: 1, dir: 'N' };
      for (let x = rightStairX; x <= rightStairX + 1; x++) this.ramps[y * C + x] = { from: 0, to: 1, dir: 'N' };
    }

    // 7. Dragon Throne Staircase (Tier +1 -> +2)
    for (let y = 3; y <= 3; y++) {
      for (let x = cx - 2; x <= cx + 1; x++) this.ramps[y * C + x] = { from: 1, to: 2, dir: 'N' };
    }

    // 8. Architectural 3D Stone Towers & Battlement Columns
    addPillar(cx - 5, 1.5, 'tower');
    addPillar(cx + 4, 1.5, 'tower');
    addPillar(5, 2, 'tower');
    addPillar(C - 6, 2, 'tower');
    addPillar(cx - 3, 7, 'column');
    addPillar(cx + 2, 7, 'column');
    addPillar(9, 13, 'column');
    addPillar(9, 17, 'column');
    addPillar(C - 10, 13, 'column');
    addPillar(C - 10, 17, 'column');
    addPillar(12, 11, 'column');
    addPillar(C - 13, 11, 'column');
    addPillar(12, 19, 'column');
    addPillar(C - 13, 19, 'column');

    // 9. 8 Flickering Firelight Braziers
    addBrazier(cx - 3.5, 8.8);
    addBrazier(cx + 2.5, 8.8);
    addBrazier(cx - 3.6, 3.8);
    addBrazier(cx + 2.6, 3.8);
    addBrazier(9.5, bridgeStart - 1);
    addBrazier(C - 10.5, bridgeStart - 1);
    addBrazier(13, 21);
    addBrazier(C - 14, 21);

    // 10. 3D Crenellated Battlement Parapets
    addParapet(5, 7.0, leftStairX - 1, 7.0, 1, 15, 'x');
    addParapet(leftStairX + 2, 7.0, cx - 3, 7.0, 1, 15, 'x');
    addParapet(cx + 2, 7.0, rightStairX - 1, 7.0, 1, 15, 'x');
    addParapet(rightStairX + 2, 7.0, C - 6, 7.0, 1, 15, 'x');
    addParapet(cx - 5, 3.0, cx - 3, 3.0, 2, 14, 'x');
    addParapet(cx + 2, 3.0, cx + 4, 3.0, 2, 14, 'x');
    addParapet(7.75, 9, 7.75, bridgeStart - 1, 0, 12, 'y');
    addParapet(7.75, bridgeStart + 3, 7.75, 20, 0, 12, 'y');
    addParapet(C - 8.75, 9, C - 8.75, bridgeStart - 1, 0, 12, 'y');
    addParapet(C - 8.75, bridgeStart + 3, C - 8.75, 20, 0, 12, 'y');

    // 11. Wall-mounted Torches
    for (const tx of [7, 12, 15, C - 16, C - 13, C - 8]) {
      addTorch(tx, 8.05, CASTLE_TIER_H * 0.55);
    }
    addTorch(1.4, 12.0, CASTLE_TIER_H + 14);
    addTorch(1.4, 18.0, CASTLE_TIER_H + 14);
    addTorch(C - 2.4, 12.0, CASTLE_TIER_H + 14);
    addTorch(C - 2.4, 18.0, CASTLE_TIER_H + 14);

    // 12. Curated 3D Focal Props
    addCarpetSpan(cx - 1.2, 8.0, cx + 1.2, R - 1.5);
    addCarpetSpan(cx - 1.2, 4.0, cx + 1.2, 6.0);
    addProp3D('gothic_arch', cx - 0.5, 5.0, 168, 18, 58, true);
    addProp3D('altar', cx - 0.5, 1.15, 56, 22, 24);
    addProp3D('candelabra', cx - 4.0, 1.6, 16, 16, 36);
    addProp3D('candelabra', cx + 3.0, 1.6, 16, 16, 36);
    addProp3D('banner_3d', cx - 4.2, 8.2, 12, 10, 36);
    addProp3D('banner_3d', cx + 3.2, 8.2, 12, 10, 36);

    const flankKinds: Array<[CastleProp3DKind, number, number, number]> = songSeed
      ? shuffle([
          ['sarcophagus', 44, 24, 18],
          ['iron_cage', 26, 26, 36],
          ['barrel_cluster', 28, 24, 18],
          ['weapon_rack_3d', 32, 14, 24],
        ])
      : [
          ['sarcophagus', 44, 24, 18],
          ['iron_cage', 26, 26, 36],
          ['barrel_cluster', 28, 24, 18],
          ['weapon_rack_3d', 32, 14, 24],
        ];
    const flankSlots: Array<[number, number]> = [
      [11.0, 17.5],
      [11.5, 9.8],
      [C - 12.0, 17.5],
      [C - 12.5, 9.8],
    ];
    flankKinds.forEach(([k, w, d, h], i) => addProp3D(k, flankSlots[i][0], flankSlots[i][1], w, d, h));

    addProp3D('anvil', 12.5, 4.8, 32, 20, 16);
    addProp3D('treasure_hoard', C - 13.5, 4.8, 34, 20, 16);
    addProp3D('obelisk', 7.5, 4.8, 22, 22, 46);
    addProp3D('obelisk', C - 8.5, 4.8, 22, 22, 46);

    addProp3D('statue_knight', 2.6, 11.5, 26, 26, 48);
    addProp3D('statue_knight', C - 3.6, 11.5, 26, 26, 48);
    addProp3D('crystal_pedestal', 2.6, 18.0, 20, 20, 34);
    addProp3D('crystal_pedestal', C - 3.6, 18.0, 20, 20, 34);

    const cornerFocal: Array<[CastleProp3DKind, number, number, number]> = songSeed
      ? shuffle([
          ['bookshelf_tome', 42, 16, 34],
          ['pipe_organ', 44, 20, 44],
          ['cauldron', 26, 26, 20],
          ['war_drum', 30, 24, 22],
        ])
      : [
          ['bookshelf_tome', 42, 16, 34],
          ['pipe_organ', 44, 20, 44],
          ['cauldron', 26, 26, 20],
          ['war_drum', 30, 24, 22],
        ];
    const cornerSlots: Array<[number, number]> = [
      [3.0, 2.6],
      [C - 4.0, 2.6],
      [3.5, R - 2.8],
      [C - 4.5, R - 2.8],
    ];
    cornerFocal.forEach(([k, w, d, h], i) => addProp3D(k, cornerSlots[i][0], cornerSlots[i][1], w, d, h));

    addProp3D('war_table', 3.5, 5.6, 48, 22, 16);
    addProp3D('supply_cart', 7.5, R - 2.8, 44, 24, 20);
    addProp3D('stone_bench', C - 8.5, R - 2.8, 44, 14, 12);
    })();
    this.sanitizeRamps();
    this.sanitizeProps3D();
    this.sanitizeBraziers();
    this.sanitizeParapets();
  }

  /**
   * Returns true if `(tx, ty)` is a non-ramp cell immediately at the top or bottom
   * landing of any orthogonal ramp, so doodads never spawn blocking stair entries/exits.
   */
  public isStairLandingCell(tx: number, ty: number): boolean {
    if (tx < 0 || tx >= this.cols || ty < 0 || ty >= this.rows) return false;
    const idx = ty * this.cols + tx;
    if (this.ramps[idx] !== null) return false;
    if (ty > 0) {
      const rN = this.ramps[(ty - 1) * this.cols + tx];
      if (rN && (rN.dir === 'N' || rN.dir === 'S')) return true;
    }
    if (ty + 1 < this.rows) {
      const rS = this.ramps[(ty + 1) * this.cols + tx];
      if (rS && (rS.dir === 'N' || rS.dir === 'S')) return true;
    }
    if (tx > 0) {
      const rW = this.ramps[ty * this.cols + (tx - 1)];
      if (rW && (rW.dir === 'E' || rW.dir === 'W')) return true;
    }
    if (tx + 1 < this.cols) {
      const rE = this.ramps[ty * this.cols + (tx + 1)];
      if (rE && (rE.dir === 'E' || rE.dir === 'W')) return true;
    }
    return false;
  }

  /**
   * Validates that a 3D prop's solid footprint sits strictly on flat, in-bounds,
   * non-chasm, non-bridge, non-ramp, non-stair-landing tiles matching `pr.baseZ`.
   */
  public isProp3DPlacementValid(pr: CastleProp3D): boolean {
    if (pr.nonBlocking || pr.kind === 'carpet_runner' || pr.kind === 'portcullis_gate') {
      return true;
    }

    const isBoxValid = (cx: number, cy: number, w: number, d: number): boolean => {
      const hw = Math.max(1, w * 0.5 - 2);
      const hd = Math.max(1, d * 0.5 - 2);
      const tx0 = Math.floor((cx - hw) / CASTLE_TILE);
      const tx1 = Math.floor((cx + hw) / CASTLE_TILE);
      const ty0 = Math.floor((cy - hd) / CASTLE_TILE);
      const ty1 = Math.floor((cy + hd) / CASTLE_TILE);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (tx < 0 || tx >= this.cols || ty < 0 || ty >= this.rows) return false;
          const idx = ty * this.cols + tx;
          if (
            this.tiers[idx] < 0 ||
            this.bridges[idx] !== 0 ||
            this.ramps[idx] !== null ||
            this.isStairLandingCell(tx, ty) ||
            this.tiers[idx] * CASTLE_TIER_H !== pr.baseZ
          ) {
            return false;
          }
        }
      }
      return true;
    };

    if (pr.walkableCenter) {
      return (
        isBoxValid(pr.x - pr.w / 2 + 9, pr.y, 18, pr.d) &&
        isBoxValid(pr.x + pr.w / 2 - 9, pr.y, 18, pr.d)
      );
    }
    return isBoxValid(pr.x, pr.y, pr.w, pr.d);
  }

  private sanitizeProps3D(): void {
    let write = 0;
    for (let i = 0; i < this.props3d.length; i++) {
      const pr = this.props3d[i];
      if (this.isProp3DPlacementValid(pr)) {
        this.props3d[write++] = pr;
      }
    }
    this.props3d.length = write;
  }

  private sanitizeBraziers(): void {
    let write = 0;
    for (let i = 0; i < this.braziers.length; i++) {
      const b = this.braziers[i];
      const tx = Math.floor(b.x / CASTLE_TILE);
      const ty = Math.floor(b.y / CASTLE_TILE);
      if (tx < 0 || tx >= this.cols || ty < 0 || ty >= this.rows) continue;
      const idx = ty * this.cols + tx;
      if (
        this.tiers[idx] <= -2 ||
        this.bridges[idx] !== 0 ||
        this.ramps[idx] !== null ||
        this.isStairLandingCell(tx, ty)
      ) {
        continue;
      }
      this.braziers[write++] = b;
    }
    this.braziers.length = write;
  }

  private sanitizeParapets(): void {
    let write = 0;
    for (let i = 0; i < this.parapets.length; i++) {
      const pw = this.parapets[i];
      const hw = Math.max(1, pw.w * 0.5 - 2);
      const hd = Math.max(1, pw.d * 0.5 - 2);
      const tx0 = Math.floor((pw.x - hw) / CASTLE_TILE);
      const tx1 = Math.floor((pw.x + hw) / CASTLE_TILE);
      const ty0 = Math.floor((pw.y - hd) / CASTLE_TILE);
      const ty1 = Math.floor((pw.y + hd) / CASTLE_TILE);
      let valid = true;
      for (let ty = ty0; ty <= ty1 && valid; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          if (tx < 0 || tx >= this.cols || ty < 0 || ty >= this.rows) {
            valid = false;
            break;
          }
          const idx = ty * this.cols + tx;
          if (
            this.bridges[idx] !== 0 ||
            this.ramps[idx] !== null ||
            this.isStairLandingCell(tx, ty)
          ) {
            valid = false;
            break;
          }
        }
      }
      if (valid) {
        this.parapets[write++] = pw;
      }
    }
    this.parapets.length = write;
  }

  /**
   * Ensures every contiguous ramp run connects valid walkable tiers cleanly on both ends
   * (clearing invalid flat/inverted/chasm-adjacent ramps and syncing from/to tiers).
   */
  private sanitizeRamps(): void {
    const stepFor = (dir: CastleRamp['dir']): [number, number] =>
      dir === 'N' ? [0, -1] : dir === 'S' ? [0, 1] : dir === 'W' ? [-1, 0] : [1, 0];

    const visited = new Uint8Array(this.cols * this.rows);
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        const startIdx = cy * this.cols + cx;
        if (visited[startIdx]) continue;
        const r = this.ramps[startIdx];
        if (!r) continue;

        const [hdx, hdy] = stepFor(r.dir);
        const ldx = -hdx;
        const ldy = -hdy;

        // Walk back to the low start of this contiguous ramp run
        let sx = cx;
        let sy = cy;
        while (
          sx + ldx >= 0 &&
          sx + ldx < this.cols &&
          sy + ldy >= 0 &&
          sy + ldy < this.rows &&
          this.ramps[(sy + ldy) * this.cols + (sx + ldx)]?.dir === r.dir
        ) {
          sx += ldx;
          sy += ldy;
        }

        // Collect all cells in the contiguous ramp run toward the high end
        const run: number[] = [];
        let ex = sx;
        let ey = sy;
        while (
          ex >= 0 &&
          ex < this.cols &&
          ey >= 0 &&
          ey < this.rows &&
          this.ramps[ey * this.cols + ex]?.dir === r.dir
        ) {
          const idx = ey * this.cols + ex;
          visited[idx] = 1;
          run.push(idx);
          ex += hdx;
          ey += hdy;
        }

        const lowX = sx + ldx;
        const lowY = sy + ldy;
        const highX = ex;
        const highY = ey;
        if (
          lowX < 0 ||
          lowX >= this.cols ||
          lowY < 0 ||
          lowY >= this.rows ||
          highX < 0 ||
          highX >= this.cols ||
          highY < 0 ||
          highY >= this.rows
        ) {
          for (const idx of run) this.ramps[idx] = null;
          continue;
        }

        const lowIdx = lowY * this.cols + lowX;
        const highIdx = highY * this.cols + highX;
        const lowT = this.bridges[lowIdx] === 1 ? 0 : this.tiers[lowIdx];
        const highT = this.bridges[highIdx] === 1 ? 0 : this.tiers[highIdx];

        if (lowT <= -2 || highT <= -2 || lowT >= highT) {
          for (const idx of run) this.ramps[idx] = null;
        } else if (r.from !== lowT || r.to !== highT) {
          for (const idx of run) {
            this.ramps[idx] = { from: lowT, to: highT, dir: r.dir };
          }
        }
      }
    }
  }

  // ===========================================================================
  // Stage 1: Battlefield Outside the Castle Gate (compact 36x26)
  // ===========================================================================
  private buildBattlefield(b: StageBuilders): void {
    const { rng, pick, mirrorX, setRect, setRamp, setBridge, addPillar, addBrazier, addParapet, addTorch, addProp3D } = b;
    const C = this.cols;
    const R = this.rows;
    const cx = Math.floor(C / 2);

    // Song-driven variation
    const moatY0 = pick([9, 10]);
    const moatY1 = moatY0 + 1;
    const ridgeY0 = pick([13, 14]);
    const ridgeY1 = ridgeY0 + 5;
    const wx1 = pick([4, 5]); // West ridge east edge (ramp column)
    const ex0 = mirrorX(wx1);
    const sideBridgeX = pick([5, 6]);
    const bridgeMode = pick(['both', 'west', 'east'] as const);
    const riverX = pick([8, 9]);
    const riverMode = pick(['both', 'west', 'east'] as const);
    const thirdTentWest = rng() < 0.5;

    // 1. War-torn dirt battlefield (Tier 0)
    setRect(0, 0, C - 1, R - 1, 0);

    // 2. Towering north Castle Wall & Gatehouse rampart (Tier +2, rows 0..2)
    setRect(0, 0, C - 1, 2, 2);

    // 3. Barbican apron before the closed castle gate (Tier +1, rows 3..6) with earthen slopes + gatehouse stairs
    setRect(cx - 7, 3, cx + 6, 6, 1);
    for (let x = cx - 3; x <= cx + 2; x++) {
      setRamp(x, 3, 1, 2, 'N'); // barbican apron -> closed portcullis threshold (Tier +2)
      setRamp(x, 6, 0, 1, 'N');
    }
    for (const y of [4, 5]) {
      setRamp(cx - 7, y, 0, 1, 'E');
      setRamp(cx + 6, y, 0, 1, 'W');
    }

    // 4. Outer moat extending all the way to the map edges (Tier -2)
    setRect(0, moatY0, C - 1, moatY1, -2);

    // 5. Tributary rivers flowing seamlessly from the moat south to the map edge (Tier -2)
    if (riverMode !== 'east') {
      setRect(riverX, moatY1 + 1, riverX + 1, R - 1, -2);
    }
    if (riverMode !== 'west') {
      setRect(mirrorX(riverX + 1), moatY1 + 1, mirrorX(riverX), R - 1, -2);
    }

    // 6. Wooden bridges across the moat & tributary rivers
    for (let y = moatY0; y <= moatY1; y++) {
      for (let x = cx - 2; x <= cx + 1; x++) setBridge(x, y);
      if (bridgeMode !== 'east') for (let x = sideBridgeX; x <= sideBridgeX + 2; x++) setBridge(x, y);
      if (bridgeMode !== 'west') for (let x = mirrorX(sideBridgeX + 2); x <= mirrorX(sideBridgeX); x++) setBridge(x, y);
    }
    for (const by of [15, 16, 21, 22]) {
      if (riverMode !== 'east') {
        for (let x = riverX; x <= riverX + 1; x++) setBridge(x, by);
      }
      if (riverMode !== 'west') {
        for (let x = mirrorX(riverX + 1); x <= mirrorX(riverX); x++) setBridge(x, by);
      }
    }

    // 7. Flanking earthen battlefield ridges (Tier +1) with N/S/E/W earthen ramps
    setRect(1, ridgeY0, wx1, ridgeY1, 1);
    setRect(ex0, ridgeY0, C - 2, ridgeY1, 1);
    for (let y = ridgeY0 + 1; y <= ridgeY0 + 3; y++) {
      setRamp(wx1, y, 0, 1, 'W');
      setRamp(ex0, y, 0, 1, 'E');
    }
    for (let x = 2; x <= 3; x++) {
      setRamp(x, ridgeY1, 0, 1, 'N');
      setRamp(mirrorX(x), ridgeY1, 0, 1, 'N');
      setRamp(x, ridgeY0, 0, 1, 'S');
      setRamp(mirrorX(x), ridgeY0, 0, 1, 'S');
    }

    // 8. Corner & flanking gatehouse towers flush with the castle wall
    addPillar(2, 1.5, 'tower');
    addPillar(cx - 5, 1.5, 'tower');
    addPillar(cx + 4, 1.5, 'tower');
    addPillar(C - 3, 1.5, 'tower');

    // 9. Continuous castle wall parapets flanking the gatehouse + barbican edge
    addParapet(1, 2.2, cx - 6, 2.2, 2, 24, 'x');
    addParapet(cx + 5, 2.2, C - 2, 2.2, 2, 24, 'x');
    addParapet(cx - 7, 6.0, cx - 4, 6.0, 1, 12, 'x');
    addParapet(cx + 3, 6.0, cx + 6, 6.0, 1, 12, 'x');

    // 10. Field campfires / gate braziers (8)
    addBrazier(cx - 4.5, 4.5);
    addBrazier(cx + 3.5, 4.5);
    addBrazier(cx - 3.5, moatY1 + 1.5);
    addBrazier(cx + 2.5, moatY1 + 1.5);
    addBrazier(6.5, R - 4.0);
    addBrazier(C - 7.5, R - 4.0);
    addBrazier(cx - 0.5, 17.0);
    addBrazier(cx - 0.5, R - 3.5);

    // 11. Castle wall torches
    for (const tx of [4, 8, C - 9, C - 5]) addTorch(tx, 3.02, CASTLE_TIER_H * 1.6);
    addTorch(cx - 5, 2.95, CASTLE_TIER_H * 1.85);
    addTorch(cx + 4, 2.95, CASTLE_TIER_H * 1.85);
    addTorch(cx - 6, 7.05, CASTLE_TIER_H * 0.55);
    addTorch(cx + 5, 7.05, CASTLE_TIER_H * 0.55);

    // 12. Closed portcullis gate flush against the north castle wall + siege approach
    addProp3D('portcullis_gate', cx - 0.5, 1.15, 128, 22, 72, false);
    addProp3D('banner_3d', cx - 6.5, 1.6, 12, 10, 36);
    addProp3D('banner_3d', cx + 5.5, 1.6, 12, 10, 36);
    addProp3D('battering_ram', cx - 0.5, 14.5, 34, 48, 28);
    addProp3D('war_drum', cx - 2.8, 21.5, 30, 24, 22);

    // 13. Flanking field barricades & wrecked supply wagons
    addProp3D('barricade', 4.0, 6.2, 44, 16, 24);
    addProp3D('barricade', C - 5.0, 6.2, 44, 16, 24);
    addProp3D('broken_wagon', 13.0, 14.5, 42, 26, 20);
    addProp3D('broken_wagon', C - 14.0, 17.5, 42, 26, 20);

    // 14. Palisades along the moat bank and southern camp line
    addProp3D('palisade', 12.5, moatY1 + 2.0, 76, 14, 34);
    addProp3D('palisade', C - 13.5, moatY1 + 2.0, 76, 14, 34);
    addProp3D('palisade', 6.5, R - 2.2, 76, 14, 34);
    addProp3D('palisade', C - 7.5, R - 2.2, 76, 14, 34);

    // 15. Siege camp: tents, catapults, weapon rack & campfires
    addProp3D('siege_tent', 4.0, R - 3.5, 52, 44, 44);
    addProp3D('siege_tent', C - 5.0, R - 3.5, 52, 44, 44);
    addProp3D('siege_tent', thirdTentWest ? 13.5 : C - 14.5, R - 3.5, 52, 44, 44);
    addProp3D('catapult', 2.1, ridgeY0 + 2.5, 38, 34, 34);
    addProp3D('catapult', mirrorX(2.1), ridgeY0 + 2.5, 38, 34, 34);
    addProp3D('campfire', 6.5, ridgeY1 + 1.8, 22, 22, 12);
    addProp3D('campfire', C - 7.5, ridgeY1 + 1.8, 22, 22, 12);
    addProp3D('weapon_rack_3d', thirdTentWest ? C - 14.5 : 13.5, 19.5, 32, 14, 24);

    // 17. Battlefield debris (purely decorative)
    let seed = this.layoutSeed;
    const nextSeed = () => (seed = (Math.imul(seed ^ 0x9e3779b9, 2654435761) >>> 0));
    this.doodads.push(
      { kind: 'skeleton', x: 13 * CASTLE_TILE, y: 16 * CASTLE_TILE, z: 0, seed: nextSeed() },
      { kind: 'skeleton', x: (C - 13) * CASTLE_TILE, y: 19 * CASTLE_TILE, z: 0, seed: nextSeed() },
      { kind: 'banner', x: 6 * CASTLE_TILE, y: (R - 5) * CASTLE_TILE, z: 0, seed: nextSeed() },
      { kind: 'banner', x: (C - 6) * CASTLE_TILE, y: (R - 5) * CASTLE_TILE, z: 0, seed: nextSeed() },
      { kind: 'skull_pile', x: 9 * CASTLE_TILE, y: 5.5 * CASTLE_TILE, z: 0, seed: nextSeed() },
      { kind: 'weapon_rack', x: (C - 9) * CASTLE_TILE, y: 5.5 * CASTLE_TILE, z: 0, seed: nextSeed() },
    );
  }

  // ===========================================================================
  // Stage 2: Grand Castle Hall (no lava — every tier >= 0)
  // ===========================================================================
  private buildCastleHall(b: StageBuilders): void {
    const { rng, pick, mirrorX, setRect, setRamp, addPillar, addBrazier, addParapet, addTorch, addCarpetSpan, addProp3D } = b;
    const C = this.cols;
    const R = this.rows;
    const cx = Math.floor(C / 2);

    // Song-driven variation (compact Grand Castle Hall with 100% stair-accessible tiers)
    const wingX1 = pick([5, 6]);
    const wingY0 = 9;
    const wingY1 = R - 5;
    const wingMid = Math.floor((wingY0 + wingY1) / 2);
    const stairY1 = wingY0 + 1;
    const stairY2 = Math.max(stairY1 + 4, wingY1 - 3);
    const colX = cx - 7;
    const colStep = pick([4, 5]);
    const benchRow1 = Math.min(R - 7, 13);
    const benchRow2 = Math.min(R - 3, benchRow1 + 5);
    const organWest = rng() < 0.5;

    // 1. Polished nave floor (Tier 0)
    setRect(0, 0, C - 1, R - 1, 0);

    // 2. Royal Dais (Tier +1) and Throne platform (Tier +2)
    setRect(cx - 9, 1, cx + 8, 7, 1);
    setRect(cx - 4, 1, cx + 3, 3, 2);

    // 3. Wide grand stairs (nave -> dais) & throne stairs (dais -> throne)
    for (let x = cx - 4; x <= cx + 3; x++) {
      setRamp(x, 6, 0, 1, 'N');
      setRamp(x, 7, 0, 1, 'N');
    }
    for (let x = cx - 2; x <= cx + 1; x++) setRamp(x, 4, 1, 2, 'N');

    // 4. West & East gallery wings (Tier +1) — fully accessible via E/W & South stairs
    setRect(1, wingY0, wingX1, wingY1, 1);
    setRect(mirrorX(wingX1), wingY0, C - 2, wingY1, 1);
    for (const sy of [stairY1, stairY2]) {
      for (let y = sy; y <= sy + 2 && y < wingY1; y++) {
        setRamp(wingX1, y, 0, 1, 'W');
        setRamp(mirrorX(wingX1), y, 0, 1, 'E');
      }
    }
    for (let x = 2; x <= Math.min(4, wingX1 - 1); x++) {
      setRamp(x, wingY1, 0, 1, 'N');
      setRamp(mirrorX(x), wingY1, 0, 1, 'N');
    }

    // 5. Interior colonnade
    for (let y = 10; y <= R - 4; y += colStep) {
      addPillar(colX, y, 'column');
      addPillar(mirrorX(colX), y, 'column');
    }

    // 6. Dais balustrade parapets (flush along the south cliff lip)
    addParapet(cx - 9, 7.35, cx - 5, 7.35, 1, 12, 'x');
    addParapet(cx + 4, 7.35, cx + 8, 7.35, 1, 12, 'x');

    // 7. Warm hall braziers (8)
    addBrazier(cx - 4.5, 9.8);
    addBrazier(cx + 3.5, 9.8);
    addBrazier(cx - 6.5, 4.8);
    addBrazier(cx + 5.5, 4.8);
    addBrazier(cx - 4.5, R - 3.5);
    addBrazier(cx + 3.5, R - 3.5);
    addBrazier(2.8, wingMid - 1);
    addBrazier(mirrorX(2.8), wingMid - 1);

    // 8. Wall torches
    for (const tx of [4, 7, C - 8, C - 5]) addTorch(tx, 1.15, CASTLE_TIER_H * 1.2);
    for (const tx of [cx - 8, cx - 6, cx + 5, cx + 7]) addTorch(tx, 8.05, CASTLE_TIER_H * 0.55);
    addTorch(cx - 3, 1.15, CASTLE_TIER_H * 2 + 14);
    addTorch(cx + 2, 1.15, CASTLE_TIER_H * 2 + 14);
    addTorch(1.4, wingMid, CASTLE_TIER_H + 14);
    addTorch(C - 2.4, wingMid, CASTLE_TIER_H + 14);
    addTorch(cx - 6, R - 1.4, 14);
    addTorch(cx + 5, R - 1.4, 14);

    // 9. Non-intersecting crimson-and-gold carpet runners with padded stair clearance & max length
    addCarpetSpan(cx - 1.2, 8.0, cx + 1.2, Math.min(R - 3, 17.0));
    addCarpetSpan(cx - 1.2, 5.0, cx + 1.2, 6.0);

    // 10. Gothic arches over the nave (walk-through)
    addProp3D('gothic_arch', cx - 0.5, 10.5, 190, 18, 60, true);
    addProp3D('gothic_arch', cx - 0.5, R - 4.5, 190, 18, 60, true);

    // 11. Royal throne & treasury
    addProp3D('altar', cx - 0.5, 1.6, 56, 26, 28);
    addProp3D('treasure_hoard', cx - 3.5, 2.0, 34, 20, 16);
    addProp3D('treasure_hoard', cx + 2.5, 2.0, 34, 20, 16);
    addProp3D('candelabra', cx - 5.0, 3.6, 16, 16, 36);
    addProp3D('candelabra', cx + 4.0, 3.6, 16, 16, 36);
    addProp3D('pipe_organ', organWest ? cx - 7.5 : cx + 6.5, 2.0, 44, 20, 44);
    addProp3D('banner_3d', cx - 7.5, 5.5, 12, 10, 36);
    addProp3D('banner_3d', cx + 6.5, 5.5, 12, 10, 36);

    // 12. Knight statues guarding the grand stairs
    addProp3D('statue_knight', cx - 5.5, 8.6, 26, 26, 48);
    addProp3D('statue_knight', cx + 4.5, 8.6, 26, 26, 48);

    // 13. Nave pews
    for (const ry of [benchRow1, benchRow2]) {
      addProp3D('stone_bench', cx - 4.5, ry, 44, 14, 12);
      addProp3D('stone_bench', cx + 3.5, ry, 44, 14, 12);
    }

    // 14. North-corner libraries
    addProp3D('bookshelf_tome', 3.0, 1.2, 42, 16, 34);
    addProp3D('bookshelf_tome', C - 4.0, 1.2, 42, 16, 34);

    // 15. Gallery wings
    addProp3D('war_table', 3.0, wingMid, 44, 20, 16);
    addProp3D('statue_knight', 2.8, wingY0 + 0.6, 26, 26, 48);
    addProp3D('statue_knight', mirrorX(2.8), wingY0 + 0.6, 26, 26, 48);
    addProp3D('candelabra', 2.5, wingMid + 3, 16, 16, 36);
    addProp3D('candelabra', mirrorX(2.5), wingMid + 3, 16, 16, 36);
  }

  private clampCell(cx: number, cy: number): number {
    const x = cx < 0 ? 0 : cx >= this.cols ? this.cols - 1 : cx;
    const y = cy < 0 ? 0 : cy >= this.rows ? this.rows - 1 : cy;
    return y * this.cols + x;
  }

  getTierAt(wx: number, wy: number): number {
    const cx = Math.floor(wx / CASTLE_TILE);
    const cy = Math.floor(wy / CASTLE_TILE);
    return this.tiers[this.clampCell(cx, cy)];
  }

  isChasm(wx: number, wy: number): boolean {
    const cx = Math.floor(wx / CASTLE_TILE);
    const cy = Math.floor(wy / CASTLE_TILE);
    const idx = this.clampCell(cx, cy);
    return this.tiers[idx] <= -2 && this.bridges[idx] === 0;
  }

  sampleHeight(wx: number, wy: number): number {
    const cx = Math.floor(wx / CASTLE_TILE);
    const cy = Math.floor(wy / CASTLE_TILE);
    const idx = this.clampCell(cx, cy);
    if (this.bridges[idx] === 1) return 0;

    const ramp = this.ramps[idx];
    if (ramp) {
      if (ramp.dir === 'N') {
        const baseRow = this.ramps[this.clampCell(cx, cy - 1)]?.dir === 'N' ? cy - 1 : cy;
        const depth = this.ramps[this.clampCell(cx, baseRow + 1)]?.dir === 'N' ? 2 : 1;
        const localY = Math.max(0, Math.min(1, (wy - baseRow * CASTLE_TILE) / (CASTLE_TILE * depth)));
        const t = 1 - localY;
        return (ramp.from + (ramp.to - ramp.from) * t) * CASTLE_TIER_H;
      }
      if (ramp.dir === 'S') {
        const baseRow = this.ramps[this.clampCell(cx, cy - 1)]?.dir === 'S' ? cy - 1 : cy;
        const depth = this.ramps[this.clampCell(cx, baseRow + 1)]?.dir === 'S' ? 2 : 1;
        const localY = Math.max(0, Math.min(1, (wy - baseRow * CASTLE_TILE) / (CASTLE_TILE * depth)));
        return (ramp.from + (ramp.to - ramp.from) * localY) * CASTLE_TIER_H;
      }
      if (ramp.dir === 'W') {
        const localX = Math.max(0, Math.min(1, (wx - cx * CASTLE_TILE) / CASTLE_TILE));
        return (ramp.from + (ramp.to - ramp.from) * (1 - localX)) * CASTLE_TIER_H;
      }
      const localX = Math.max(0, Math.min(1, (wx - cx * CASTLE_TILE) / CASTLE_TILE));
      return (ramp.from + (ramp.to - ramp.from) * localX) * CASTLE_TIER_H;
    }

    const tier = this.tiers[idx];
    return tier <= -2 ? -2.2 * CASTLE_TIER_H : tier * CASTLE_TIER_H;
  }

  isBlockedAt(wx: number, wy: number, radius = 10): boolean {
    if (
      wx < CASTLE_TILE + radius ||
      wx > this.worldWidth - CASTLE_TILE - radius ||
      wy < CASTLE_TILE + radius ||
      wy > this.worldHeight - CASTLE_TILE - radius
    ) {
      return true;
    }
    const r = Math.min(radius, 7);
    const bevelR = Math.max(2, r - 2);
    const zHere = this.sampleHeight(wx, wy);
    for (const p of this.pillars) {
      if (Math.abs(wx - p.x) < p.w * 0.5 + bevelR && Math.abs(wy - p.y) < p.d * 0.5 + bevelR) {
        return true;
      }
    }
    for (const pw of this.parapets) {
      if (Math.abs(zHere - pw.baseZ) > 18) continue;
      if (Math.abs(wx - pw.x) < pw.w * 0.5 + bevelR && Math.abs(wy - pw.y) < pw.d * 0.5 + bevelR) {
        return true;
      }
    }
    for (const b of this.braziers) {
      if (Math.abs(zHere - b.z) > 18) continue;
      if (Math.hypot(wx - b.x, wy - b.y) < 7 + bevelR) {
        return true;
      }
    }
    for (const pr of this.props3d) {
      if (pr.nonBlocking) continue;
      if (pr.h <= 18 && Math.abs(zHere - pr.baseZ) > 18) continue;
      if (pr.walkableCenter) {
        // Walkable gothic arch: only left & right stone piers collide
        const pierHalfW = 9;
        const leftPierX = pr.x - pr.w * 0.5 + pierHalfW;
        const rightPierX = pr.x + pr.w * 0.5 - pierHalfW;
        if (Math.abs(wy - pr.y) < pr.d * 0.5 + bevelR) {
          if (Math.abs(wx - leftPierX) < pierHalfW + bevelR || Math.abs(wx - rightPierX) < pierHalfW + bevelR) {
            return true;
          }
        }
      } else if (Math.abs(wx - pr.x) < pr.w * 0.5 + bevelR && Math.abs(wy - pr.y) < pr.d * 0.5 + bevelR) {
        return true;
      }
    }
    const cr = radius * 0.6;
    if (
      this.isChasm(wx, wy) ||
      this.isChasm(wx - cr, wy) ||
      this.isChasm(wx + cr, wy) ||
      this.isChasm(wx, wy - cr) ||
      this.isChasm(wx, wy + cr)
    ) {
      return true;
    }
    return false;
  }

  /**
   * Returns true when a world-space point (wx, wy, wz) is visually behind a taller
   * 3D pillar, parapet, or architectural prop from the 40° HD-2D camera angle.
   */
  isOccludedBy3D(wx: number, wy: number, wz: number): boolean {
    const checkBoxes = (
      items: ReadonlyArray<{ x: number; y: number; baseZ: number; w: number; d: number; h: number; nonBlocking?: boolean }>,
    ) => {
      for (const box of items) {
        if (box.nonBlocking) continue;
        if (Math.abs(wx - box.x) >= box.w * 0.5 + 5) continue;
        const dy = box.y + box.d * 0.5 - wy;
        if (dy <= 1) continue;
        const topZ = box.baseZ + box.h;
        if (topZ <= wz + 4) continue;
        if (dy < (topZ - wz) * 1.19 + box.d * 0.25) return true;
      }
      return false;
    };
    return checkBoxes(this.pillars) || checkBoxes(this.parapets) || checkBoxes(this.props3d);
  }

  canMove(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    _isDashing = false,
    radius = 10,
    allowDrop = false,
  ): boolean {
    if (this.isBlockedAt(toX, toY, radius)) return false;
    const zFrom = this.sampleHeight(fromX, fromY);
    const zTo = this.sampleHeight(toX, toY);
    if (allowDrop) {
      // One-way ledge hop: allow dropping down onto valid lower terrain, never climbing up sheer cliffs
      if (zTo - zFrom > 13) return false;
    } else {
      // Strict cliff collision: only staircases/ramps/bridges allow transitions
      if (Math.abs(zTo - zFrom) > 13) return false;
    }
    // Directional footprint check against sheer higher cliffs so approaching a cliff stops cleanly
    // while sliding along sideways stairs or stepping away from a side wall never traps the entity
    const cr = Math.min(radius * 0.6, 6);
    const moveDx = toX - fromX;
    const moveDy = toY - fromY;
    if (
      (moveDx < 0 && this.sampleHeight(toX - cr, toY) > zFrom + 13) ||
      (moveDx > 0 && this.sampleHeight(toX + cr, toY) > zFrom + 13) ||
      (moveDy < 0 && this.sampleHeight(toX, toY - cr) > zFrom + 13) ||
      (moveDy > 0 && this.sampleHeight(toX, toY + cr) > zFrom + 13)
    ) {
      return false;
    }
    return true;
  }

  resolveMove(
    oldX: number,
    oldY: number,
    newX: number,
    newY: number,
    isDashing = false,
    radius = 10,
    allowDrop = false,
  ): { x: number; y: number } {
    if (this.isBlockedAt(oldX, oldY, radius)) {
      return this.findNearestSafe(oldX, oldY, radius);
    }
    const dist = Math.hypot(newX - oldX, newY - oldY);
    const steps = Math.max(1, Math.ceil(dist / 4));
    const stepDx = (newX - oldX) / steps;
    const stepDy = (newY - oldY) / steps;
    let curX = oldX;
    let curY = oldY;
    let exactX = true;
    let exactY = true;
    for (let i = 1; i <= steps; i++) {
      const tx = curX + stepDx;
      const ty = curY + stepDy;
      if (this.canMove(curX, curY, tx, ty, isDashing, radius, allowDrop)) {
        curX = tx;
        curY = ty;
      } else {
        let movedX = false;
        let movedY = false;
        if (Math.abs(stepDx) > 0.001 && this.canMove(curX, curY, tx, curY, isDashing, radius, allowDrop)) {
          curX = tx;
          movedX = true;
        } else {
          exactX = false;
        }
        if (Math.abs(stepDy) > 0.001 && this.canMove(curX, curY, curX, ty, isDashing, radius, allowDrop)) {
          curY = ty;
          movedY = true;
        } else {
          exactY = false;
        }
        if (!movedX && !movedY) {
          exactX = false;
          exactY = false;
          // Gentle corner-sliding around circular braziers, prop corners, and stair edges
          const slide = Math.min(Math.hypot(stepDx, stepDy) * 0.85, 3.2);
          const probe = 10;
          if (Math.abs(stepDx) >= Math.abs(stepDy) && Math.abs(stepDx) > 0.05) {
            const canPos = this.canMove(curX, curY, tx, curY + slide, isDashing, radius, false);
            const canNeg = this.canMove(curX, curY, tx, curY - slide, isDashing, radius, false);
            if (canPos && !canNeg) {
              curX = tx;
              curY += slide;
            } else if (canNeg && !canPos) {
              curX = tx;
              curY -= slide;
            } else if (!canPos && !canNeg) {
              const openPos =
                this.canMove(curX, curY, curX, curY + slide, isDashing, radius, false) &&
                !this.isBlockedAt(tx, curY + probe, radius);
              const openNeg =
                this.canMove(curX, curY, curX, curY - slide, isDashing, radius, false) &&
                !this.isBlockedAt(tx, curY - probe, radius);
              if (openPos && !openNeg) curY += slide;
              else if (openNeg && !openPos) curY -= slide;
            }
          } else if (Math.abs(stepDy) > 0.05) {
            const canPos = this.canMove(curX, curY, curX + slide, ty, isDashing, radius, false);
            const canNeg = this.canMove(curX, curY, curX - slide, ty, isDashing, radius, false);
            if (canPos && !canNeg) {
              curX += slide;
              curY = ty;
            } else if (canNeg && !canPos) {
              curX -= slide;
              curY = ty;
            } else if (!canPos && !canNeg) {
              const openPos =
                this.canMove(curX, curY, curX + slide, curY, isDashing, radius, false) &&
                !this.isBlockedAt(curX + probe, ty, radius);
              const openNeg =
                this.canMove(curX, curY, curX - slide, curY, isDashing, radius, false) &&
                !this.isBlockedAt(curX - probe, ty, radius);
              if (openPos && !openNeg) curX += slide;
              else if (openNeg && !openPos) curX -= slide;
            }
          }
        }
      }
    }
    return { x: exactX ? newX : curX, y: exactY ? newY : curY };
  }

  findNearestSafe(wx: number, wy: number, radius = 10): { x: number; y: number } {
    if (!this.isBlockedAt(wx, wy, radius)) return { x: wx, y: wy };
    const z0 = this.sampleHeight(wx, wy);
    const dirs8 = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.7071, 0.7071],
      [-0.7071, 0.7071],
      [0.7071, -0.7071],
      [-0.7071, -0.7071],
    ] as const;
    for (const dist of [2, 4, 6, 9, 12, 16]) {
      for (const [dx, dy] of dirs8) {
        const px = wx + dx * dist;
        const py = wy + dy * dist;
        if (!this.isBlockedAt(px, py, radius) && Math.abs(this.sampleHeight(px, py) - z0) <= 13) {
          return { x: px, y: py };
        }
      }
    }
    const cx = Math.floor(wx / CASTLE_TILE);
    const cy = Math.floor(wy / CASTLE_TILE);
    for (let r = 1; r <= 10; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const tx = Math.max(1, Math.min(this.cols - 2, cx + dx));
          const ty = Math.max(1, Math.min(this.rows - 2, cy + dy));
          const px = (tx + 0.5) * CASTLE_TILE;
          const py = (ty + 0.5) * CASTLE_TILE;
          if (!this.isBlockedAt(px, py, radius)) return { x: px, y: py };
        }
      }
    }
    return { x: this.worldWidth * 0.5, y: this.worldHeight * 0.58 };
  }

  private ensureWalkableGrid(): void {
    if (this.walkableReady) return;
    this.walkableReady = true;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const wx = (x + 0.5) * CASTLE_TILE;
        const wy = (y + 0.5) * CASTLE_TILE;
        this.cellWalkable[y * this.cols + x] = this.isBlockedAt(wx, wy, 8) ? 0 : 1;
      }
    }
  }

  private canStepCell(ax: number, ay: number, bx: number, by: number): boolean {
    if (ax < 0 || ay < 0 || ax >= this.cols || ay >= this.rows) return false;
    if (bx < 0 || by < 0 || bx >= this.cols || by >= this.rows) return false;
    if (this.cellWalkable[ay * this.cols + ax] === 0) return false;
    if (this.cellWalkable[by * this.cols + bx] === 0) return false;
    const zA = this.sampleHeight((ax + 0.5) * CASTLE_TILE, (ay + 0.5) * CASTLE_TILE);
    const zB = this.sampleHeight((bx + 0.5) * CASTLE_TILE, (by + 0.5) * CASTLE_TILE);
    if (zB - zA > 13) return false;
    // Never climb sideways off the middle of a ramp onto a higher cliff; exit along the ramp axis first
    const rA = this.ramps[ay * this.cols + ax];
    if (rA && zB > zA + 2) {
      const dx = bx - ax;
      const dy = by - ay;
      const along =
        (rA.dir === 'N' && dy < 0) ||
        (rA.dir === 'S' && dy > 0) ||
        (rA.dir === 'W' && dx < 0) ||
        (rA.dir === 'E' && dx > 0);
      if (!along) return false;
    }
    const midX = (ax + bx + 1) * 0.5 * CASTLE_TILE;
    const midY = (ay + by + 1) * 0.5 * CASTLE_TILE;
    return !this.isBlockedAt(midX, midY, 5);
  }

  /**
   * Computes a cached BFS distance field from (targetX, targetY) across all walkable
   * tiles, stairs, and bridges so enemies navigate around cliffs, rivers, and walls.
   */
  updateFlowField(targetX: number, targetY: number): void {
    this.ensureWalkableGrid();
    let gc = Math.max(0, Math.min(this.cols - 1, Math.floor(targetX / CASTLE_TILE)));
    let gr = Math.max(0, Math.min(this.rows - 1, Math.floor(targetY / CASTLE_TILE)));
    if (this.cellWalkable[gr * this.cols + gc] === 0) {
      let found = false;
      for (let rad = 1; rad <= 3 && !found; rad++) {
        for (let dy = -rad; dy <= rad && !found; dy++) {
          for (let dx = -rad; dx <= rad && !found; dx++) {
            const nx = Math.max(0, Math.min(this.cols - 1, gc + dx));
            const ny = Math.max(0, Math.min(this.rows - 1, gr + dy));
            if (this.cellWalkable[ny * this.cols + nx] === 1) {
              gc = nx;
              gr = ny;
              found = true;
            }
          }
        }
      }
    }
    if (gc === this.flowGoalCol && gr === this.flowGoalRow) return;
    this.flowGoalCol = gc;
    this.flowGoalRow = gr;
    this.flowDist.fill(-1);

    const startIdx = gr * this.cols + gc;
    this.flowDist[startIdx] = 0;
    let head = 0;
    let tail = 0;
    this.flowQueue[tail++] = startIdx;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;

    while (head < tail) {
      const idx = this.flowQueue[head++];
      const cx = idx % this.cols;
      const cy = Math.floor(idx / this.cols);
      const nextDist = this.flowDist[idx] + 1;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
        const nIdx = ny * this.cols + nx;
        if (this.flowDist[nIdx] !== -1) continue;
        // Step from neighbor (nx, ny) -> current (cx, cy)
        if (!this.canStepCell(nx, ny, cx, cy)) continue;
        this.flowDist[nIdx] = nextDist;
        this.flowQueue[tail++] = nIdx;
      }
    }
  }

  private hasDirectPath(ax: number, ay: number, bx: number, by: number): boolean {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(dist / 12));
    let prevX = ax;
    let prevY = ay;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      if (!this.canMove(prevX, prevY, px, py, false, 8, true)) return false;
      prevX = px;
      prevY = py;
    }
    return true;
  }

  /**
   * Returns a normalized steering vector from (wx, wy) toward (targetX, targetY)
   * following stairs, bridges, and walkable corridors, along with obstruction metadata.
   */
  getFlowDirection(
    wx: number,
    wy: number,
    targetX: number,
    targetY: number,
  ): { x: number; y: number; obstructed: boolean; pathDist: number } {
    this.updateFlowField(targetX, targetY);
    const dxDirect = targetX - wx;
    const dyDirect = targetY - wy;
    const directLen = Math.hypot(dxDirect, dyDirect) || 1;
    const directClear = this.hasDirectPath(wx, wy, targetX, targetY);

    const cx = Math.max(0, Math.min(this.cols - 1, Math.floor(wx / CASTLE_TILE)));
    const cy = Math.max(0, Math.min(this.rows - 1, Math.floor(wy / CASTLE_TILE)));
    const curDist = this.flowDist[cy * this.cols + cx];
    const pathDist = curDist >= 0 ? curDist * CASTLE_TILE : directLen;
    const obstructed = !directClear || (curDist >= 0 && pathDist > directLen * 1.25 + CASTLE_TILE);

    if (
      (cx === this.flowGoalCol && cy === this.flowGoalRow) ||
      (directClear && directLen <= CASTLE_TILE * 2.5)
    ) {
      return { x: dxDirect / directLen, y: dyDirect / directLen, obstructed: false, pathDist: directLen };
    }

    let bestDist = Infinity;
    let bestTie = Infinity;
    let bestX = targetX;
    let bestY = targetY;
    let found = false;

    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0) continue;
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
        const d = this.flowDist[ny * this.cols + nx];
        if (d < 0) continue;
        if (ox !== 0 && oy !== 0) {
          if (
            !this.canStepCell(cx, cy, cx + ox, cy) ||
            !this.canStepCell(cx, cy, cx, cy + oy) ||
            !this.canStepCell(cx + ox, cy, nx, ny) ||
            !this.canStepCell(cx, cy + oy, nx, ny)
          ) {
            continue;
          }
        } else if (!this.canStepCell(cx, cy, nx, ny)) {
          continue;
        }
        const tx = (nx + 0.5) * CASTLE_TILE;
        const ty = (ny + 0.5) * CASTLE_TILE;
        const tie = Math.hypot(targetX - tx, targetY - ty);
        if (d < bestDist || (d === bestDist && tie < bestTie)) {
          bestDist = d;
          bestTie = tie;
          bestX = tx;
          bestY = ty;
          found = true;
        }
      }
    }

    if (!found) {
      let bestCanMoveDist = Infinity;
      let bestCanMoveTie = Infinity;
      let canMoveX = targetX;
      let canMoveY = targetY;
      let foundCanMove = false;

      let bestAnyDist = Infinity;
      let bestAnyTie = Infinity;
      let anyX = targetX;
      let anyY = targetY;
      let foundAny = false;

      for (let rad = 1; rad <= 4; rad++) {
        for (let oy = -rad; oy <= rad; oy++) {
          for (let ox = -rad; ox <= rad; ox++) {
            if (Math.max(Math.abs(ox), Math.abs(oy)) !== rad) continue;
            const nx = cx + ox;
            const ny = cy + oy;
            if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
            const d = this.flowDist[ny * this.cols + nx];
            if (d < 0) continue;
            const tx = (nx + 0.5) * CASTLE_TILE;
            const ty = (ny + 0.5) * CASTLE_TILE;
            const tie = Math.hypot(tx - wx, ty - wy);
            if (this.canMove(wx, wy, tx, ty, false, 8, true)) {
              if (d < bestCanMoveDist || (d === bestCanMoveDist && tie < bestCanMoveTie)) {
                bestCanMoveDist = d;
                bestCanMoveTie = tie;
                canMoveX = tx;
                canMoveY = ty;
                foundCanMove = true;
              }
            }
            if (d < bestAnyDist || (d === bestAnyDist && tie < bestAnyTie)) {
              bestAnyDist = d;
              bestAnyTie = tie;
              anyX = tx;
              anyY = ty;
              foundAny = true;
            }
          }
        }
        if (foundCanMove || foundAny) break;
      }

      if (foundCanMove) {
        const sx = canMoveX - wx;
        const sy = canMoveY - wy;
        const sl = Math.hypot(sx, sy) || 1;
        return { x: sx / sl, y: sy / sl, obstructed: true, pathDist: bestCanMoveDist * CASTLE_TILE };
      }
      if (foundAny) {
        const sx = anyX - wx;
        const sy = anyY - wy;
        const sl = Math.hypot(sx, sy) || 1;
        return { x: sx / sl, y: sy / sl, obstructed: true, pathDist: bestAnyDist * CASTLE_TILE };
      }
      return { x: dxDirect / directLen, y: dyDirect / directLen, obstructed: !directClear, pathDist: directLen };
    }
    const sx = bestX - wx;
    const sy = bestY - wy;
    const sl = Math.hypot(sx, sy) || 1;
    return { x: sx / sl, y: sy / sl, obstructed, pathDist };
  }
}
