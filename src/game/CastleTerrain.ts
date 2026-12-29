export const CASTLE_TILE = 32;
export const CASTLE_TIER_H = 26;

export type CastleLayoutArchetype = 'citadel' | 'lava_cross' | 'twin_bastions' | 'amphitheater';

export interface CastleSongSeed {
  key: string;
  bpm: number;
  durationSec?: number;
  subgenres?: string[];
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

export type CastleProp3DKind =
  | 'sarcophagus'
  | 'obelisk'
  | 'altar'
  | 'anvil'
  | 'statue_knight'
  | 'iron_cage'
  | 'stone_bench'
  | 'gothic_arch'
  | 'banner_3d'
  | 'gravestone'
  | 'barrel_cluster'
  | 'weapon_rack_3d'
  | 'candelabra'
  | 'crystal_pedestal'
  | 'war_table'
  | 'supply_cart'
  | 'carpet_runner'
  | 'pipe_organ'
  | 'cauldron'
  | 'bookshelf_tome'
  | 'war_drum'
  | 'treasure_hoard';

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

const METAL_GENRES = new Set([
  'metal',
  'deathmetal',
  'blackmetal',
  'doommetal',
  'power_metal',
  'thrash_metal',
  'melodeath',
  'sludge',
  'numetal',
  'mathcore',
  'blackgaze',
]);

export function isMetalCastleGenre(genreId: string): boolean {
  return METAL_GENRES.has(genreId);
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

  constructor(
    readonly worldWidth = 1600,
    readonly worldHeight = 1080,
    songSeed?: CastleSongSeed,
    forcedArchetype?: CastleLayoutArchetype,
  ) {
    this.cols = Math.max(24, Math.ceil(worldWidth / CASTLE_TILE));
    this.rows = Math.max(18, Math.ceil(worldHeight / CASTLE_TILE));
    this.tiers = new Int8Array(this.cols * this.rows);
    this.bridges = new Uint8Array(this.cols * this.rows);
    this.ramps = new Array(this.cols * this.rows).fill(null);
    this.layoutSeed = hashSongSeed(songSeed);
    const rng = mulberry32(this.layoutSeed || 1337);
    this.archetype = forcedArchetype ?? (songSeed ? ARCHETYPES[this.layoutSeed % ARCHETYPES.length] : 'citadel');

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
      this.props3d.push({
        kind,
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

    const shuffle = <T>(arr: T[]): T[] => {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    };

    // Always light the north outer wall
    for (const tx of [12, 20, 29, 37]) {
      addTorch(tx, 1.15, CASTLE_TIER_H * 1.65);
    }
    addTorch(2.5, 1.3, CASTLE_TIER_H * 1.65);
    addTorch(46.5, 1.3, CASTLE_TIER_H * 1.65);
    addTorch(2.2, 31.2, 14);
    addTorch(46.8, 31.2, 14);

    if (this.archetype === 'lava_cross') {
      // Volcanic Cross-Keep: raised central keep surrounded by 4 lava quadrants & 4 wide bridges
      setRect(0, 0, this.cols - 1, this.rows - 1, 1);
      setRect(9, 7, 40, 26, -2);
      setRect(16, 11, 33, 22, 1);
      setRect(19, 1, 30, 3, 2);

      // North & South bridges (z = 0) + ramps
      for (let x = 23; x <= 26; x++) {
        for (let y = 7; y <= 10; y++) this.bridges[y * this.cols + x] = 1;
        this.ramps[6 * this.cols + x] = { from: 0, to: 1, dir: 'N' };
        this.ramps[11 * this.cols + x] = { from: 0, to: 1, dir: 'S' };
        this.ramps[4 * this.cols + x] = { from: 1, to: 2, dir: 'N' };

        for (let y = 23; y <= 26; y++) this.bridges[y * this.cols + x] = 1;
        this.ramps[22 * this.cols + x] = { from: 0, to: 1, dir: 'N' };
        this.ramps[27 * this.cols + x] = { from: 0, to: 1, dir: 'S' };
      }
      // West & East bridges (z = 0) + ramps
      for (let y = 15; y <= 17; y++) {
        for (let x = 9; x <= 15; x++) this.bridges[y * this.cols + x] = 1;
        this.ramps[y * this.cols + 8] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * this.cols + 16] = { from: 0, to: 1, dir: 'E' };

        for (let x = 34; x <= 40; x++) this.bridges[y * this.cols + x] = 1;
        this.ramps[y * this.cols + 33] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * this.cols + 41] = { from: 0, to: 1, dir: 'E' };
      }

      addPillar(17, 12, 'tower');
      addPillar(32, 12, 'tower');
      addPillar(17, 21, 'tower');
      addPillar(32, 21, 'tower');
      addPillar(19, 2, 'tower');
      addPillar(30, 2, 'tower');

      addBrazier(21, 13);
      addBrazier(28, 13);
      addBrazier(21, 20);
      addBrazier(28, 20);
      addBrazier(21, 5);
      addBrazier(28, 5);
      addBrazier(6, 14);
      addBrazier(43, 14);

      addParapet(16, 22.0, 22, 22.0, 1, 13, 'x');
      addParapet(27, 22.0, 33, 22.0, 1, 13, 'x');
      addParapet(16, 6.0, 22, 6.0, 1, 13, 'x');
      addParapet(27, 6.0, 33, 6.0, 1, 13, 'x');

      addTorch(19, 23.0, CASTLE_TIER_H * 0.55);
      addTorch(30, 23.0, CASTLE_TIER_H * 0.55);
      addTorch(1.4, 15.0, CASTLE_TIER_H + 14);
      addTorch(47.6, 15.0, CASTLE_TIER_H + 14);

      addProp3D('carpet_runner', 24.5, 16.5, 64, 140, 1.5, false, true);
      addProp3D('altar', 24.5, 1.8, 56, 26, 24);
      addProp3D('candelabra', 20.5, 2.5, 16, 16, 36);
      addProp3D('candelabra', 28.5, 2.5, 16, 16, 36);
      addProp3D('crystal_pedestal', 19.5, 13.5, 20, 20, 34);
      addProp3D('crystal_pedestal', 29.5, 19.5, 20, 20, 34);
      addProp3D('treasure_hoard', 12.5, 4.2, 34, 20, 16);
      addProp3D('anvil', 36.5, 4.2, 32, 20, 16);
      addProp3D('bookshelf_tome', 3.5, 3.2, 42, 16, 34);
      addProp3D('pipe_organ', 45.5, 3.2, 44, 20, 44);
      addProp3D('cauldron', 4.5, 30.2, 26, 26, 20);
      addProp3D('war_drum', 44.5, 30.2, 30, 24, 22);
      addProp3D('statue_knight', 4.0, 21.0, 26, 26, 48);
      addProp3D('statue_knight', 45.0, 21.0, 26, 26, 48);
      return;
    }

    if (this.archetype === 'twin_bastions') {
      // Twin Battlement Stronghold flanking twin central lava canyons & a wide central bridge plaza
      setRect(0, 0, this.cols - 1, this.rows - 1, 0);
      setRect(1, 1, 15, this.rows - 2, 1);
      setRect(34, 1, this.cols - 2, this.rows - 2, 1);
      setRect(1, 12, 6, 21, 2);
      setRect(43, 12, 48, 21, 2);
      setRect(19, 6, 30, 12, -2);
      setRect(19, 21, 30, 27, -2);

      // Wide central bridge stairs + North/South side stairs into both bastions
      for (let y = 15; y <= 18; y++) {
        this.ramps[y * this.cols + 15] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * this.cols + 34] = { from: 0, to: 1, dir: 'E' };
      }
      for (const y of [3, 4, 29, 30]) {
        this.ramps[y * this.cols + 15] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * this.cols + 34] = { from: 0, to: 1, dir: 'E' };
      }
      for (let y = 15; y <= 18; y++) {
        this.ramps[y * this.cols + 7] = { from: 1, to: 2, dir: 'W' };
        this.ramps[y * this.cols + 42] = { from: 1, to: 2, dir: 'E' };
      }

      addPillar(15, 13, 'tower');
      addPillar(15, 20, 'tower');
      addPillar(34, 13, 'tower');
      addPillar(34, 20, 'tower');
      addPillar(7, 12, 'column');
      addPillar(42, 12, 'column');

      addBrazier(17, 14);
      addBrazier(32, 14);
      addBrazier(17, 19);
      addBrazier(32, 19);
      addBrazier(9, 13);
      addBrazier(40, 13);
      addBrazier(24, 3);
      addBrazier(24, 30);

      addParapet(19, 5.0, 30, 5.0, 0, 11, 'x');
      addParapet(19, 28.0, 30, 28.0, 0, 11, 'x');

      addTorch(1.4, 16.5, CASTLE_TIER_H * 2 + 12);
      addTorch(47.6, 16.5, CASTLE_TIER_H * 2 + 12);

      addProp3D('carpet_runner', 24.5, 16.5, 180, 56, 1.5, false, true);
      addProp3D('gothic_arch', 24.5, 16.5, 144, 18, 58, true);
      addProp3D('altar', 3.5, 16.5, 36, 48, 22);
      addProp3D('pipe_organ', 45.5, 16.5, 44, 24, 44);
      addProp3D('bookshelf_tome', 4.0, 3.2, 42, 16, 34);
      addProp3D('treasure_hoard', 45.0, 3.2, 34, 20, 16);
      addProp3D('cauldron', 4.5, 30.2, 26, 26, 20);
      addProp3D('war_drum', 44.5, 30.2, 30, 24, 22);
      addProp3D('weapon_rack_3d', 11.0, 8.0, 32, 14, 24);
      addProp3D('barrel_cluster', 38.0, 8.0, 28, 24, 18);
      addProp3D('sarcophagus', 11.0, 25.0, 44, 24, 18);
      addProp3D('iron_cage', 38.0, 25.0, 26, 26, 36);
      addProp3D('banner_3d', 17.5, 13.5, 12, 10, 36);
      addProp3D('banner_3d', 31.5, 13.5, 12, 10, 36);
      return;
    }

    if (this.archetype === 'amphitheater') {
      // Sunken Lava Colosseum: raised perimeter Tier +1 ring around sunken Tier 0 combat pit
      setRect(0, 0, this.cols - 1, this.rows - 1, 1);
      setRect(12, 9, 37, 24, 0);
      setRect(9, 8, 11, 25, -2);
      setRect(38, 8, 40, 25, -2);
      setRect(18, 1, 31, 4, 2);

      // Bridges across flanking lava trenches
      for (let y = 15; y <= 18; y++) {
        for (let x = 9; x <= 11; x++) this.bridges[y * this.cols + x] = 1;
        for (let x = 38; x <= 40; x++) this.bridges[y * this.cols + x] = 1;
        this.ramps[y * this.cols + 8] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * this.cols + 12] = { from: 0, to: 1, dir: 'E' };
        this.ramps[y * this.cols + 37] = { from: 0, to: 1, dir: 'W' };
        this.ramps[y * this.cols + 41] = { from: 0, to: 1, dir: 'E' };
      }
      // North & South colosseum stairs + Dragon Throne stairs
      for (let x = 23; x <= 26; x++) {
        for (let y = 7; y <= 8; y++) this.ramps[y * this.cols + x] = { from: 0, to: 1, dir: 'N' };
        for (let y = 25; y <= 26; y++) this.ramps[y * this.cols + x] = { from: 0, to: 1, dir: 'S' };
        for (let y = 4; y <= 5; y++) this.ramps[y * this.cols + x] = { from: 1, to: 2, dir: 'N' };
      }

      addPillar(14, 11, 'column');
      addPillar(35, 11, 'column');
      addPillar(14, 22, 'column');
      addPillar(35, 22, 'column');
      addPillar(18, 2, 'tower');
      addPillar(31, 2, 'tower');

      addBrazier(21, 10);
      addBrazier(28, 10);
      addBrazier(21, 23);
      addBrazier(28, 23);
      addBrazier(15, 16);
      addBrazier(34, 16);
      addBrazier(21, 5);
      addBrazier(28, 5);

      addParapet(13, 8.0, 22, 8.0, 1, 14, 'x');
      addParapet(27, 8.0, 36, 8.0, 1, 14, 'x');
      addTorch(17, 9.05, CASTLE_TIER_H * 0.55);
      addTorch(32, 9.05, CASTLE_TIER_H * 0.55);

      addProp3D('carpet_runner', 24.5, 16.5, 64, 210, 1.5, false, true);
      addProp3D('altar', 24.5, 1.9, 56, 26, 24);
      addProp3D('candelabra', 20.5, 2.5, 16, 16, 36);
      addProp3D('candelabra', 28.5, 2.5, 16, 16, 36);
      addProp3D('statue_knight', 4.0, 15.0, 26, 26, 48);
      addProp3D('statue_knight', 45.0, 15.0, 26, 26, 48);
      addProp3D('bookshelf_tome', 3.5, 3.2, 42, 16, 34);
      addProp3D('pipe_organ', 45.5, 3.2, 44, 20, 44);
      addProp3D('cauldron', 4.5, 30.2, 26, 26, 20);
      addProp3D('war_drum', 44.5, 30.2, 30, 24, 22);
      addProp3D('treasure_hoard', 31.0, 6.2, 34, 20, 16);
      addProp3D('anvil', 18.0, 6.2, 32, 20, 16);
      addProp3D('war_table', 16.5, 29.5, 48, 22, 16);
      addProp3D('supply_cart', 32.5, 29.5, 44, 24, 20);
      return;
    }

    // =========================================================================
    // Default / Song-Seeded 'citadel' Archetype
    // =========================================================================
    const bridgeStart = songSeed ? [16, 18, 20][Math.floor(rng() * 3)] : 18;
    const leftStairX = songSeed && rng() > 0.5 ? 15 : 14;
    const rightStairX = songSeed && rng() > 0.5 ? 33 : 34;

    // 1. Base courtyard (Tier 0)
    setRect(0, 0, this.cols - 1, this.rows - 1, 0);

    // 2. North Citadel Dais & West/East Battlement Walks (Tier +1)
    setRect(1, 1, this.cols - 2, 10, 1);
    setRect(1, 11, 7, 27, 1);
    setRect(42, 11, 48, 27, 1);

    // 3. Dragon Throne Balcony (Tier +2)
    setRect(18, 1, 31, 5, 2);

    // 4. Flanking Lava Moats (Tier -2)
    setRect(8, 13, 12, 26, -2);
    setRect(37, 13, 41, 26, -2);

    // 5. Solid 3-tile-wide Stone Bridges across both moats
    for (let y = bridgeStart; y <= bridgeStart + 2; y++) {
      for (let x = 8; x <= 12; x++) this.bridges[y * this.cols + x] = 1;
      for (let x = 37; x <= 41; x++) this.bridges[y * this.cols + x] = 1;
      this.ramps[y * this.cols + 7] = { from: 0, to: 1, dir: 'W' };
      this.ramps[y * this.cols + 42] = { from: 0, to: 1, dir: 'E' };
    }

    // 6. Grand Central Staircase (Tier 0 -> +1) & Side Staircases
    for (let y = 9; y <= 10; y++) {
      for (let x = 23; x <= 26; x++) this.ramps[y * this.cols + x] = { from: 0, to: 1, dir: 'N' };
      for (let x = leftStairX; x <= leftStairX + 1; x++) this.ramps[y * this.cols + x] = { from: 0, to: 1, dir: 'N' };
      for (let x = rightStairX; x <= rightStairX + 1; x++) this.ramps[y * this.cols + x] = { from: 0, to: 1, dir: 'N' };
    }

    // 7. Dragon Throne Staircase (Tier +1 -> +2)
    for (let y = 4; y <= 5; y++) {
      for (let x = 23; x <= 26; x++) this.ramps[y * this.cols + x] = { from: 1, to: 2, dir: 'N' };
    }

    // 8. Architectural 3D Stone Towers & Battlement Columns
    addPillar(18, 2, 'tower');
    addPillar(31, 2, 'tower');
    addPillar(7, 3, 'tower');
    addPillar(42, 3, 'tower');
    addPillar(22, 10, 'column');
    addPillar(27, 10, 'column');
    addPillar(13, 17, 'column');
    addPillar(13, 21, 'column');
    addPillar(36, 17, 'column');
    addPillar(36, 21, 'column');
    addPillar(17, 14, 'column');
    addPillar(32, 14, 'column');
    addPillar(17, 25, 'column');
    addPillar(32, 25, 'column');

    // 9. 8 Flickering Firelight Braziers
    addBrazier(21.5, 11.8);
    addBrazier(27.5, 11.8);
    addBrazier(21.4, 4.8);
    addBrazier(27.6, 4.8);
    addBrazier(14.2, bridgeStart - 1);
    addBrazier(34.8, bridgeStart - 1);
    addBrazier(18, 26);
    addBrazier(31, 26);

    // 10. 3D Crenellated Battlement Parapets
    addParapet(8, 10.0, leftStairX - 1, 10.0, 1, 15, 'x');
    addParapet(leftStairX + 2, 10.0, 22, 10.0, 1, 15, 'x');
    addParapet(27, 10.0, rightStairX - 1, 10.0, 1, 15, 'x');
    addParapet(rightStairX + 2, 10.0, 41, 10.0, 1, 15, 'x');
    addParapet(18, 5.0, 22, 5.0, 2, 14, 'x');
    addParapet(27, 5.0, 31, 5.0, 2, 14, 'x');
    addParapet(12.75, 13, 12.75, bridgeStart - 1, 0, 12, 'y');
    addParapet(12.75, bridgeStart + 3, 12.75, 26, 0, 12, 'y');
    addParapet(36.25, 13, 36.25, bridgeStart - 1, 0, 12, 'y');
    addParapet(36.25, bridgeStart + 3, 36.25, 26, 0, 12, 'y');

    // 11. Wall-mounted Torches
    for (const tx of [10, 16, 20, 29, 33, 39]) {
      addTorch(tx, 11.05, CASTLE_TIER_H * 0.55);
    }
    addTorch(1.4, 15.0, CASTLE_TIER_H + 14);
    addTorch(1.4, 23.0, CASTLE_TIER_H + 14);
    addTorch(47.6, 15.0, CASTLE_TIER_H + 14);
    addTorch(47.6, 23.0, CASTLE_TIER_H + 14);

    // 12. Curated 3D Focal Props (shuffled across wings/corners when songSeed is present)
    addProp3D('carpet_runner', 24.5, 16.5, 68, 280, 1.5, false, true);
    addProp3D('carpet_runner', 24.5, 6.8, 60, 68, 1.5, false, true);
    addProp3D('gothic_arch', 24.5, 7.4, 164, 18, 58, true);
    addProp3D('altar', 24.5, 1.9, 56, 26, 24);
    addProp3D('candelabra', 20.5, 2.8, 16, 16, 36);
    addProp3D('candelabra', 28.5, 2.8, 16, 16, 36);
    addProp3D('banner_3d', 20.2, 11.2, 12, 10, 36);
    addProp3D('banner_3d', 28.8, 11.2, 12, 10, 36);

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
      [15.5, 22.5],
      [16.5, 13.5],
      [33.5, 22.5],
      [32.5, 13.5],
    ];
    flankKinds.forEach(([k, w, d, h], i) => addProp3D(k, flankSlots[i][0], flankSlots[i][1], w, d, h));

    addProp3D('anvil', 18.0, 6.8, 32, 20, 16);
    addProp3D('treasure_hoard', 31.0, 6.8, 34, 20, 16);
    addProp3D('obelisk', 10.5, 6.2, 22, 22, 46);
    addProp3D('obelisk', 38.5, 6.2, 22, 22, 46);

    addProp3D('statue_knight', 4.0, 15.0, 26, 26, 48);
    addProp3D('statue_knight', 45.0, 15.0, 26, 26, 48);
    addProp3D('crystal_pedestal', 4.0, 23.0, 20, 20, 34);
    addProp3D('crystal_pedestal', 45.0, 23.0, 20, 20, 34);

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
      [3.5, 3.2],
      [45.5, 3.2],
      [4.5, 30.2],
      [44.5, 30.2],
    ];
    cornerFocal.forEach(([k, w, d, h], i) => addProp3D(k, cornerSlots[i][0], cornerSlots[i][1], w, d, h));

    addProp3D('war_table', 4.2, 6.5, 48, 22, 16);
    addProp3D('candelabra', 42.5, 5.8, 16, 16, 36);
    addProp3D('supply_cart', 9.2, 30.2, 44, 24, 20);
    addProp3D('stone_bench', 39.5, 30.2, 44, 14, 12);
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
    for (const p of this.pillars) {
      if (Math.abs(wx - p.x) < p.w * 0.5 + r && Math.abs(wy - p.y) < p.d * 0.5 + r) {
        return true;
      }
    }
    for (const pw of this.parapets) {
      if (Math.abs(wx - pw.x) < pw.w * 0.5 + r && Math.abs(wy - pw.y) < pw.d * 0.5 + r) {
        return true;
      }
    }
    for (const b of this.braziers) {
      if (Math.hypot(wx - b.x, wy - b.y) < 10 + r) {
        return true;
      }
    }
    for (const pr of this.props3d) {
      if (pr.nonBlocking) continue;
      if (pr.walkableCenter) {
        // Walkable gothic arch: only left & right stone piers collide
        const pierHalfW = 11;
        const leftPierX = pr.x - pr.w * 0.5 + pierHalfW;
        const rightPierX = pr.x + pr.w * 0.5 - pierHalfW;
        if (Math.abs(wy - pr.y) < pr.d * 0.5 + r) {
          if (Math.abs(wx - leftPierX) < pierHalfW + r || Math.abs(wx - rightPierX) < pierHalfW + r) {
            return true;
          }
        }
      } else if (Math.abs(wx - pr.x) < pr.w * 0.5 + r && Math.abs(wy - pr.y) < pr.d * 0.5 + r) {
        return true;
      }
    }
    const cr = radius * 0.65;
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
      return zTo - zFrom <= 13;
    }
    // Strict cliff collision: only staircases/ramps/bridges allow transitions
    return Math.abs(zTo - zFrom) <= 13;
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
    let curX = oldX;
    let curY = oldY;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const tx = oldX + (newX - oldX) * t;
      const ty = oldY + (newY - oldY) * t;
      if (this.canMove(curX, curY, tx, ty, isDashing, radius, allowDrop)) {
        curX = tx;
        curY = ty;
      } else {
        if (this.canMove(curX, curY, tx, curY, isDashing, radius, allowDrop)) curX = tx;
        if (this.canMove(curX, curY, curX, ty, isDashing, radius, allowDrop)) curY = ty;
      }
    }
    return { x: curX, y: curY };
  }

  findNearestSafe(wx: number, wy: number, radius = 10): { x: number; y: number } {
    if (!this.isBlockedAt(wx, wy, radius)) return { x: wx, y: wy };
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
}
