import { describe, expect, it } from 'vitest';
import { extractTerrainProfileFromPcm } from '../src/audio/BpmAnalyzer';
import { GENRES } from '../src/data/genres';
import { getWorldBiome, WORLD_BIOMES } from '../src/data/worldBiomes';
import { TERRAIN_TIER_H, TERRAIN_TILE, TerrainHeightmap } from '../src/game/TerrainHeightmap';

describe('16 HD-2D World Biomes & 6-tier song-driven TerrainHeightmap', () => {
  it('maps all 140 genres in GENRES to valid WorldBiome definitions', () => {
    const ids = Object.keys(GENRES);
    expect(ids.length).toBeGreaterThanOrEqual(140);
    for (const id of ids) {
      const biome = getWorldBiome(id);
      expect(WORLD_BIOMES[biome.id]).toBeDefined();
      expect(biome.sceneryKinds.length).toBeGreaterThan(0);
    }
    expect(getWorldBiome('metal').id).toBe('obsidian_castle');
    expect(getWorldBiome('techno').id).toBe('neon_cyber_grid');
    expect(getWorldBiome('citypop').id).toBe('shinjuku_1980s');
    expect(getWorldBiome('jazz').id).toBe('noir_speakeasy');
  });

  it('extracts 64 normalized frequency-band slices from PCM audio', () => {
    const sr = 22050;
    const pcm = new Float32Array(sr * 4);
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = Math.sin((2 * Math.PI * 90 * i) / sr) * (0.2 + 0.8 * (i / pcm.length));
    }
    const profile = extractTerrainProfileFromPcm(pcm, sr);
    expect(profile.bass).toHaveLength(64);
    expect(profile.mids).toHaveLength(64);
    expect(profile.highs).toHaveLength(64);
    expect(profile.dynamicRange).toBeGreaterThan(0);
    for (const v of [...profile.bass, ...profile.mids, ...profile.highs]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('sculpts dramatic hills, valleys, flat center spawn, bridges, and safe landmarks', () => {
    const hm = new TerrainHeightmap(1600, 1080, 42, undefined, ['castle_tower', 'brazier']);
    let maxTier = -99;
    let minTier = 99;
    for (let i = 0; i < hm.tiers.length; i++) {
      if (hm.tiers[i] > maxTier) maxTier = hm.tiers[i];
      if (hm.tiers[i] < minTier) minTier = hm.tiers[i];
    }
    expect(maxTier).toBeGreaterThanOrEqual(2);
    expect(minTier).toBeLessThanOrEqual(-1);

    // Center spawn must stay flat at Tier 0 and walkable
    expect(hm.getTierAt(800, 540)).toBe(0);
    expect(hm.sampleHeight(800, 540)).toBe(0);
    expect(hm.isWalkable(800, 540)).toBe(true);

    // Scenic landmarks never spawn inside chasms
    expect(hm.landmarks.length).toBeGreaterThan(6);
    for (const lm of hm.landmarks) {
      expect(hm.isWalkable(lm.x, lm.y)).toBe(true);
      expect(lm.z).toBeGreaterThanOrEqual(-TERRAIN_TIER_H);
    }

    // Any bridge tile over a chasm is walkable at elevation >= 0
    for (let y = 0; y < hm.rows; y++) {
      for (let x = 0; x < hm.cols; x++) {
        if (hm.bridges[y * hm.cols + x] === 1) {
          const wx = (x + 0.5) * TERRAIN_TILE;
          const wy = (y + 0.5) * TERRAIN_TILE;
          expect(hm.isWalkable(wx, wy)).toBe(true);
          expect(hm.sampleHeight(wx, wy)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});
