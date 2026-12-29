import type { SceneryKind } from '../data/worldBiomes';
import type { SongTerrainProfile } from '../types/game';

export const TERRAIN_TILE = 32;
export const TERRAIN_TIER_H = 26;

export interface TerrainRamp {
  from: number;
  to: number;
  dir: 'N' | 'S';
}

export interface WorldLandmark {
  x: number;
  y: number;
  z: number;
  kind: SceneryKind;
  scale: number;
  seed: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Dramatic 6-tier (-2 to +3, 26px/step) Octopath-style terraced heightmap sculpted
 * from a song's audio frequency envelope (or deterministic seed fallback).
 * Tier -2 chasms are scenic non-lethal barriers crossed via bridges or dashing.
 */
export class TerrainHeightmap {
  readonly cols: number;
  readonly rows: number;
  readonly tiers: Int8Array;
  readonly bridges: Uint8Array;
  readonly ramps: (TerrainRamp | null)[];
  readonly landmarks: WorldLandmark[] = [];

  constructor(
    readonly worldWidth: number,
    readonly worldHeight: number,
    seed: number,
    profile?: SongTerrainProfile,
    sceneryKinds: SceneryKind[] = ['castle_tower', 'brazier'],
  ) {
    this.cols = Math.max(12, Math.ceil(worldWidth / TERRAIN_TILE));
    this.rows = Math.max(10, Math.ceil(worldHeight / TERRAIN_TILE));
    this.tiers = new Int8Array(this.cols * this.rows);
    this.bridges = new Uint8Array(this.cols * this.rows);
    this.ramps = new Array(this.cols * this.rows).fill(null);

    const rng = mulberry32(seed ^ 0x9e3779b9);
    const spawnCol = Math.floor(this.cols * 0.5);
    const spawnRow = Math.floor(this.rows * 0.5);

    // Derive hill/peak parameters & valley channel from song profile or seed
    let bassEnergy = 0.65;
    let midEnergy = 0.68;
    let highEnergy = 0.6;
    if (profile && profile.bass.length > 0) {
      bassEnergy = profile.bass.reduce((a, b) => a + b, 0) / profile.bass.length;
      midEnergy = profile.mids.reduce((a, b) => a + b, 0) / profile.mids.length;
      highEnergy = profile.highs.reduce((a, b) => a + b, 0) / profile.highs.length;
    }

    const peakScale = 0.85 + Math.min(0.45, (midEnergy + highEnergy) * 0.32);
    const valleyScale = 0.9 + Math.min(0.55, bassEnergy * 0.55);

    const peaks = [
      { x: 0.14 + rng() * 0.12, y: 0.18 + rng() * 0.18, amp: (3.2 + rng() * 0.7) * peakScale, sx: 0.17, sy: 0.21 },
      { x: 0.74 + rng() * 0.14, y: 0.18 + rng() * 0.20, amp: (3.0 + rng() * 0.8) * peakScale, sx: 0.17, sy: 0.21 },
      { x: 0.42 + rng() * 0.16, y: 0.12 + rng() * 0.10, amp: (2.6 + rng() * 0.7) * peakScale, sx: 0.22, sy: 0.16 },
      { x: 0.16 + rng() * 0.16, y: 0.76 + rng() * 0.12, amp: (2.1 + rng() * 0.6) * peakScale, sx: 0.17, sy: 0.16 },
      { x: 0.72 + rng() * 0.16, y: 0.76 + rng() * 0.12, amp: (2.2 + rng() * 0.6) * peakScale, sx: 0.17, sy: 0.16 },
    ];

    const valleySide = rng() < 0.5 ? 0.32 + rng() * 0.08 : 0.60 + rng() * 0.08;
    const valleyWave = 1.4 + rng() * 1.1;
    const valleyPhase = rng() * Math.PI * 2;

    for (let y = 0; y < this.rows; y++) {
      const v = y / Math.max(1, this.rows - 1);
      for (let x = 0; x < this.cols; x++) {
        const u = x / Math.max(1, this.cols - 1);
        let h = -0.25;
        for (const pk of peaks) {
          const dx = (u - pk.x) / pk.sx;
          const dy = (v - pk.y) / pk.sy;
          h += pk.amp * Math.exp(-(dx * dx + dy * dy));
        }

        const valleyU = valleySide + Math.sin(v * Math.PI * valleyWave + valleyPhase) * 0.08;
        const distV = Math.abs(u - valleyU);
        if (v > 0.24 && v < 0.94) {
          h -= 1.85 * valleyScale * Math.exp(-(distV * distV) / (0.068 * 0.068));
        }

        h += 0.28 * Math.sin(u * 12 + valleyPhase) * Math.cos(v * 8);

        let tier = Math.round(h);
        if (tier < -2) tier = -2;
        if (tier > 3) tier = 3;

        // Protect spawn clearing at center so combat always starts cleanly on Tier 0
        if (Math.hypot(x - spawnCol, y - spawnRow) <= 3.6) tier = 0;
        // Keep outer 1-tile perimeter walkable (>= 0)
        if (x === 0 || y === 0 || x === this.cols - 1 || y === this.rows - 1) {
          if (tier < 0) tier = 0;
        }
        this.tiers[y * this.cols + x] = tier;
      }
    }

    // Majority filter to remove 1-tile noise specks
    const smooth = new Int8Array(this.tiers);
    for (let y = 1; y < this.rows - 1; y++) {
      for (let x = 1; x < this.cols - 1; x++) {
        if (Math.hypot(x - spawnCol, y - spawnRow) <= 3.6) continue;
        const counts = new Map<number, number>();
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const tv = this.tiers[(y + dy) * this.cols + (x + dx)];
            counts.set(tv, (counts.get(tv) ?? 0) + 1);
          }
        }
        let bestV = this.tiers[y * this.cols + x];
        let bestC = 0;
        for (const [tv, c] of counts) {
          if (c > bestC) {
            bestC = c;
            bestV = tv;
          }
        }
        if (bestC >= 5) smooth[y * this.cols + x] = bestV;
      }
    }
    this.tiers.set(smooth);

    // Iterative |Δtier| <= 1 terracing relaxation
    for (let iter = 0; iter < 4; iter++) {
      for (let y = 0; y < this.rows; y++) {
        for (let x = 0; x < this.cols; x++) {
          if (Math.hypot(x - spawnCol, y - spawnRow) <= 3.0) continue;
          const idx = y * this.cols + x;
          const cur = this.tiers[idx];
          let maxNbr = cur;
          if (x > 0) maxNbr = Math.max(maxNbr, this.tiers[idx - 1]);
          if (x < this.cols - 1) maxNbr = Math.max(maxNbr, this.tiers[idx + 1]);
          if (y > 0) maxNbr = Math.max(maxNbr, this.tiers[idx - this.cols]);
          if (y < this.rows - 1) maxNbr = Math.max(maxNbr, this.tiers[idx + this.cols]);
          if (maxNbr - cur > 1) this.tiers[idx] = maxNbr - 1;
        }
      }
    }

    // Carve 2-tile-wide south-facing stairs/ramps across natural tier steps
    for (let y = 1; y < this.rows - 1; y++) {
      for (let x = 1; x < this.cols - 2; x++) {
        const idx = y * this.cols + x;
        const h = this.tiers[idx];
        const s = this.tiers[idx + this.cols];
        if (h - s === 1 && this.tiers[idx + 1] === h && this.tiers[idx + this.cols + 1] === s) {
          if ((x + y * 3) % 6 === 0) {
            this.ramps[idx] = { from: s, to: h, dir: 'N' };
            this.ramps[idx + 1] = { from: s, to: h, dir: 'N' };
          }
        }
      }
    }

    // Span narrow -2 chasm channels with suspended horizontal bridges
    for (let y = 4; y < this.rows - 3; y += 5) {
      let leftBank = -1;
      for (let x = 0; x < this.cols; x++) {
        if (this.tiers[y * this.cols + x] > -2) {
          if (leftBank >= 0 && x - leftBank >= 2 && x - leftBank <= 8) {
            for (let bx = leftBank + 1; bx < x; bx++) {
              this.bridges[y * this.cols + bx] = 1;
              if (y + 1 < this.rows - 1 && this.tiers[(y + 1) * this.cols + bx] <= -2) {
                this.bridges[(y + 1) * this.cols + bx] = 1;
              }
            }
          }
          leftBank = x;
        }
      }
    }

    // Place scenic buildings, towers, arches, neon signs, lamps & props on peaks/edges
    const targetLandmarks = 18;
    let attempts = 0;
    while (this.landmarks.length < targetLandmarks && attempts < 220) {
      attempts++;
      const tx = 2 + Math.floor(rng() * (this.cols - 4));
      const ty = 1 + Math.floor(rng() * (this.rows - 3));
      const idx = ty * this.cols + tx;
      if (this.tiers[idx] <= -2 || this.ramps[idx] || this.bridges[idx]) continue;
      if (Math.hypot(tx - spawnCol, ty - spawnRow) < 4.8) continue;

      const wx = (tx + 0.5) * TERRAIN_TILE;
      const wy = (ty + 0.5) * TERRAIN_TILE;
      if (this.landmarks.some((l) => Math.hypot(l.x - wx, l.y - wy) < 155)) continue;

      const isPeakOrBack = this.tiers[idx] >= 2 || ty <= 3;
      const pool = sceneryKinds.length > 0 ? sceneryKinds : (['castle_tower', 'brazier'] as SceneryKind[]);
      const kind = isPeakOrBack && rng() < 0.7 ? pool[0] : pool[Math.floor(rng() * pool.length)];

      this.landmarks.push({
        x: wx,
        y: wy,
        z: this.tiers[idx] * TERRAIN_TIER_H,
        kind,
        scale: isPeakOrBack ? 1.05 + rng() * 0.25 : 0.9 + rng() * 0.2,
        seed: Math.floor(rng() * 10000),
      });
    }
  }

  private clampCell(cx: number, cy: number): number {
    const x = cx < 0 ? 0 : cx >= this.cols ? this.cols - 1 : cx;
    const y = cy < 0 ? 0 : cy >= this.rows ? this.rows - 1 : cy;
    return y * this.cols + x;
  }

  getTierAt(wx: number, wy: number): number {
    const cx = Math.floor(wx / TERRAIN_TILE);
    const cy = Math.floor(wy / TERRAIN_TILE);
    return this.tiers[this.clampCell(cx, cy)];
  }

  isChasm(wx: number, wy: number): boolean {
    const cx = Math.floor(wx / TERRAIN_TILE);
    const cy = Math.floor(wy / TERRAIN_TILE);
    const idx = this.clampCell(cx, cy);
    return this.tiers[idx] <= -2 && this.bridges[idx] === 0;
  }

  isWalkable(wx: number, wy: number): boolean {
    return !this.isChasm(wx, wy);
  }

  sampleHeight(wx: number, wy: number): number {
    const cx = Math.floor(wx / TERRAIN_TILE);
    const cy = Math.floor(wy / TERRAIN_TILE);
    const idx = this.clampCell(cx, cy);
    if (this.bridges[idx] === 1) return Math.max(0, this.tiers[idx] * TERRAIN_TIER_H);
    const ramp = this.ramps[idx];
    if (ramp) {
      const localY = Math.max(0, Math.min(1, (wy - cy * TERRAIN_TILE) / TERRAIN_TILE));
      const t = ramp.dir === 'N' ? 1 - localY : localY;
      return (ramp.from + (ramp.to - ramp.from) * t) * TERRAIN_TIER_H;
    }
    const tier = this.tiers[idx];
    return tier <= -2 ? -2.2 * TERRAIN_TIER_H : tier * TERRAIN_TIER_H;
  }

  findNearestSafe(wx: number, wy: number): { x: number; y: number } {
    if (this.isWalkable(wx, wy)) return { x: wx, y: wy };
    const scx = Math.floor(wx / TERRAIN_TILE);
    const scy = Math.floor(wy / TERRAIN_TILE);
    for (let r = 1; r <= 6; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const idx = this.clampCell(scx + dx, scy + dy);
          if (this.tiers[idx] > -2 || this.bridges[idx] === 1) {
            return {
              x: (Math.max(0, Math.min(this.cols - 1, scx + dx)) + 0.5) * TERRAIN_TILE,
              y: (Math.max(0, Math.min(this.rows - 1, scy + dy)) + 0.5) * TERRAIN_TILE,
            };
          }
        }
      }
    }
    return { x: this.worldWidth * 0.5, y: this.worldHeight * 0.5 };
  }
}
