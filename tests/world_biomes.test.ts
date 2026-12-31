import { describe, expect, it, vi } from 'vitest';
import { GENRE_LIST } from '../src/data/genres';
import {
  CASTLE_MAX_HEIGHT,
  CASTLE_MAX_WIDTH,
  CASTLE_STAGE_ORDER,
  CASTLE_TILE,
  CastleTerrain,
} from '../src/game/CastleTerrain';
import {
  GENRE_TO_BIOME,
  WORLD_BIOME_IDS,
  WORLD_BIOMES,
  getWorldStageLabel,
  resolveWorldBiome,
} from '../src/game/WorldBiomes';
import {
  getCastleFloorTexture,
  getCastleStairTexture,
  getCastleWallTexture,
} from '../src/graphics/CastleTextures';

describe('All 10 HD-2D World Biomes & 140 Parent Genres', () => {
  it('maps every single one of the 140 parent genres explicitly to one of the 10 world biomes', () => {
    expect(GENRE_LIST.length).toBe(140);
    expect(WORLD_BIOME_IDS.length).toBe(10);

    for (const genre of GENRE_LIST) {
      const biome = GENRE_TO_BIOME[genre.id];
      expect(biome, `Missing GENRE_TO_BIOME mapping for ${genre.id}`).toBeDefined();
      expect(WORLD_BIOME_IDS).toContain(biome);
      expect(resolveWorldBiome(genre.id)).toBe(biome);
    }
  });

  it('builds playable, collision-safe maps within 1152x832 across all 10 biomes x 3 stages + 4 climax archetypes', () => {
    const walkTo = (ct: CastleTerrain, sx: number, sy: number, tx: number, ty: number, maxSteps = 220) => {
      let x = sx;
      let y = sy;
      for (let i = 0; i < maxSteps; i++) {
        if (Math.hypot(tx - x, ty - y) < 28) return true;
        const dir = ct.getFlowDirection(x, y, tx, ty);
        const next = ct.resolveMove(x, y, x + dir.x * 6, y + dir.y * 6, false, 10, true);
        x = next.x;
        y = next.y;
      }
      return Math.hypot(tx - x, ty - y) < 28;
    };

    for (const biome of WORLD_BIOME_IDS) {
      const theme = WORLD_BIOMES[biome];
      expect(theme.name).toBeTruthy();

      for (let stageIdx = 0; stageIdx < CASTLE_STAGE_ORDER.length; stageIdx++) {
        const stage = CASTLE_STAGE_ORDER[stageIdx];
        expect(getWorldStageLabel(biome, stage)).toBeTruthy();

        const ct = new CastleTerrain(
          1600,
          1080,
          { key: `biome-test|${biome}|${stage}`, bpm: 135, stageIndex: stageIdx },
          undefined,
          undefined,
          biome,
        );
        expect(ct.biome).toBe(biome);
        expect(ct.stage).toBe(stage);
        expect(ct.worldWidth).toBe(CASTLE_MAX_WIDTH);
        expect(ct.worldHeight).toBe(CASTLE_MAX_HEIGHT);

        // Safe center spawn & <= 24 solid props
        expect(ct.isBlockedAt(576, 416, 11)).toBe(false);
        expect(ct.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);

        // Zero brazier-to-prop overlaps
        for (const b of ct.braziers) {
          for (const pr of ct.props3d) {
            if (pr.nonBlocking || pr.walkableCenter) continue;
            const overlapX = Math.abs(b.x - pr.x) < pr.w * 0.5 + 10;
            const overlapY = Math.abs(b.y - pr.y) < pr.d * 0.5 + 10;
            expect(overlapX && overlapY).toBe(false);
          }
        }

        // Bidirectional flush stairs
        for (let cy = 1; cy < ct.rows - 1; cy++) {
          for (let cx = 1; cx < ct.cols - 1; cx++) {
            const r = ct.ramps[cy * ct.cols + cx];
            if (!r) continue;
            const [ldx, ldy] = r.dir === 'N' ? [0, 1] : r.dir === 'S' ? [0, -1] : r.dir === 'W' ? [1, 0] : [-1, 0];
            const lowIdx = (cy + ldy) * ct.cols + (cx + ldx);
            if (ct.ramps[lowIdx]?.dir !== r.dir) {
              const lowT = ct.bridges[lowIdx] === 1 ? 0 : ct.tiers[lowIdx];
              expect(lowT).toBe(r.from);
            }
          }
        }

        // Connected BFS reachability from center spawn to south quadrant
        const southSpot = ct.findNearestSafe(576, 680, 11);
        expect(walkTo(ct, 576, 416, southSpot.x, southSpot.y)).toBe(true);

        // Procedural floor/wall/stair texture generation succeeds for every biome x stage
        const hadDoc = typeof globalThis.document !== 'undefined';
        if (!hadDoc) {
          const fakeCtx = new Proxy(
            {},
            {
              get: (_t, prop) => {
                if (prop === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
                if (prop === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
                return () => {};
              },
              set: (_t, prop) => {
                if (prop === 'globalCompositeOperation') {
                  throw new Error('globalCompositeOperation is forbidden in CastleTextures.ts (use clearRect + fillRect)');
                }
                return true;
              },
            },
          );
          (globalThis as unknown as { document: unknown }).document = {
            createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }),
          };
        }
        try {
          expect(getCastleFloorTexture(stage, biome)).toBeDefined();
          expect(getCastleWallTexture(stage, biome)).toBeDefined();
          expect(getCastleStairTexture(stage, biome)).toBeDefined();
        } finally {
          if (!hadDoc) delete (globalThis as unknown as { document?: unknown }).document;
        }
      }
    }
  });

  it('builds bespoke Cyber Grid layouts across all 3 stages and all 4 Mainframe Core archetypes', () => {
    const walkTo = (ct: CastleTerrain, sx: number, sy: number, tx: number, ty: number, maxSteps = 260) => {
      let x = sx;
      let y = sy;
      for (let i = 0; i < maxSteps; i++) {
        if (Math.hypot(tx - x, ty - y) < 28) return true;
        const dir = ct.getFlowDirection(x, y, tx, ty);
        const next = ct.resolveMove(x, y, x + dir.x * 6, y + dir.y * 6, false, 10, true);
        x = next.x;
        y = next.y;
      }
      return Math.hypot(tx - x, ty - y) < 28;
    };

    const variants: Array<{ stage?: 'battlefield' | 'castle_hall' | 'castle_dungeon'; arch?: 'citadel' | 'lava_cross' | 'twin_bastions' | 'amphitheater' }> = [
      { stage: 'battlefield' },
      { stage: 'castle_hall' },
      { stage: 'castle_dungeon', arch: 'citadel' },
      { stage: 'castle_dungeon', arch: 'lava_cross' },
      { stage: 'castle_dungeon', arch: 'twin_bastions' },
      { stage: 'castle_dungeon', arch: 'amphitheater' },
    ];

    for (const v of variants) {
      const ct = new CastleTerrain(
        CASTLE_MAX_WIDTH,
        CASTLE_MAX_HEIGHT,
        { key: `cyber|${v.stage}|${v.arch ?? 'auto'}`, bpm: 132 },
        v.arch,
        v.stage,
        'cyber_grid',
      );
      expect(ct.biome).toBe('cyber_grid');
      expect(ct.isBlockedAt(576, 416, 11)).toBe(false);
      expect(ct.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);
      expect(ct.braziers.length).toBeLessThanOrEqual(8);

      // Should use bespoke cyber props rather than medieval stone/wood castle props
      expect(
        ct.props3d.some((p) =>
          [
            'server_rack',
            'holo_pylon',
            'laser_gate',
            'light_barrier',
            'data_terminal',
            'relay_mast',
            'data_shard',
          ].includes(p.kind),
        ),
      ).toBe(true);
      expect(ct.props3d.some((p) => p.kind === 'relay_mast' && !p.nonBlocking)).toBe(true);
      expect(ct.props3d.some((p) => p.kind === 'data_shard' && p.nonBlocking === true)).toBe(true);

      if (v.stage === 'castle_hall') {
        for (let i = 0; i < ct.tiers.length; i++) {
          expect(ct.tiers[i]).toBeGreaterThanOrEqual(0);
        }
      }

      // Every solid prop sits on valid flat tiles
      for (const pr of ct.props3d) {
        if (!pr.nonBlocking) {
          expect(ct.isProp3DPlacementValid(pr), `Invalid Cyber prop ${pr.kind} in ${v.stage}/${v.arch}`).toBe(true);
        }
      }

      // Corner-to-center BFS reachability
      const corner = ct.findNearestSafe(160, 160, 11);
      expect(walkTo(ct, 576, 416, corner.x, corner.y)).toBe(true);
    }
  });

  it('builds bespoke Neon Tokyo layouts across 3 stages + 4 rooftop archetypes', () => {
    const walkTo = (ct: CastleTerrain, sx: number, sy: number, tx: number, ty: number, maxSteps = 260) => {
      let x = sx;
      let y = sy;
      for (let i = 0; i < maxSteps; i++) {
        if (Math.hypot(tx - x, ty - y) < 28) return true;
        const dir = ct.getFlowDirection(x, y, tx, ty);
        const next = ct.resolveMove(x, y, x + dir.x * 6, y + dir.y * 6, false, 10, true);
        x = next.x;
        y = next.y;
      }
      return Math.hypot(tx - x, ty - y) < 28;
    };

    const castleAndCyberKinds = new Set([
      'sarcophagus', 'obelisk', 'altar', 'anvil', 'statue_knight', 'iron_cage',
      'stone_bench', 'gothic_arch', 'banner_3d', 'gravestone', 'barrel_cluster',
      'weapon_rack_3d', 'candelabra', 'crystal_pedestal', 'war_table', 'supply_cart',
      'carpet_runner', 'pipe_organ', 'cauldron', 'bookshelf_tome', 'war_drum',
      'treasure_hoard', 'palisade', 'siege_tent', 'portcullis_gate', 'catapult',
      'barricade', 'battering_ram', 'campfire', 'broken_wagon',
      'server_rack', 'holo_pylon', 'laser_gate', 'light_barrier',
      'data_terminal', 'relay_mast', 'data_shard',
    ]);

    const tokyoHeroKinds = new Set([
      'torii_arch', 'vending_machine', 'arcade_cab', 'yatai_stall', 'neon_billboard', 'street_lamp',
      'sakura_tree', 'garden_planter', 'shrine_hall',
    ]);

    const variants: Array<{
      stage?: 'battlefield' | 'castle_hall' | 'castle_dungeon';
      arch?: 'citadel' | 'lava_cross' | 'twin_bastions' | 'amphitheater';
    }> = [
      { stage: 'battlefield' },
      { stage: 'castle_hall' },
      { stage: 'castle_dungeon', arch: 'citadel' },
      { stage: 'castle_dungeon', arch: 'lava_cross' },
      { stage: 'castle_dungeon', arch: 'twin_bastions' },
      { stage: 'castle_dungeon', arch: 'amphitheater' },
    ];

    for (const v of variants) {
      const ct = new CastleTerrain(
        CASTLE_MAX_WIDTH,
        CASTLE_MAX_HEIGHT,
        { key: `tokyo|${v.stage}|${v.arch ?? 'auto'}`, bpm: 128 },
        v.arch,
        v.stage,
        'neon_tokyo',
      );
      expect(ct.biome).toBe('neon_tokyo');
      expect(ct.isBlockedAt(576, 416, 11)).toBe(false);
      expect(ct.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);
      expect(ct.braziers.length).toBeLessThanOrEqual(8);

      // Zero carpet runners and zero castle/cyber props
      expect(ct.props3d.some((p) => p.kind === 'carpet_runner')).toBe(false);
      for (const pr of ct.props3d) {
        expect(castleAndCyberKinds.has(pr.kind), `Unexpected non-Tokyo prop ${pr.kind}`).toBe(false);
      }

      // At least 3 distinct Tokyo hero kinds, solid neon_billboard, nonBlocking chochin_lantern
      const distinctTokyo = new Set(ct.props3d.map((p) => p.kind).filter((k) => tokyoHeroKinds.has(k)));
      expect(distinctTokyo.size).toBeGreaterThanOrEqual(3);
      if (v.stage !== 'battlefield') {
        expect(ct.props3d.some((p) => p.kind === 'neon_billboard' && !p.nonBlocking)).toBe(true);
      }
      expect(ct.props3d.some((p) => p.kind === 'chochin_lantern' && p.nonBlocking === true)).toBe(true);

      // Zero brazier-to-prop overlaps
      for (const b of ct.braziers) {
        for (const pr of ct.props3d) {
          if (pr.nonBlocking || pr.walkableCenter) continue;
          const overlapX = Math.abs(b.x - pr.x) < pr.w * 0.5 + 10;
          const overlapY = Math.abs(b.y - pr.y) < pr.d * 0.5 + 10;
          expect(overlapX && overlapY, `Brazier overlap with ${pr.kind} in ${v.stage}/${v.arch}`).toBe(false);
        }
      }

      // Bidirectional flush ramps
      for (let cy = 1; cy < ct.rows - 1; cy++) {
        for (let cx = 1; cx < ct.cols - 1; cx++) {
          const r = ct.ramps[cy * ct.cols + cx];
          if (!r) continue;
          const [ldx, ldy] = r.dir === 'N' ? [0, 1] : r.dir === 'S' ? [0, -1] : r.dir === 'W' ? [1, 0] : [-1, 0];
          const lowIdx = (cy + ldy) * ct.cols + (cx + ldx);
          if (ct.ramps[lowIdx]?.dir !== r.dir) {
            const lowT = ct.bridges[lowIdx] === 1 ? 0 : ct.tiers[lowIdx];
            expect(lowT, `Flush ramp mismatch at (${cx},${cy}) dir=${r.dir} in ${v.stage}/${v.arch}`).toBe(r.from);
          }
        }
      }

      if (v.stage === 'castle_hall') {
        for (let i = 0; i < ct.tiers.length; i++) {
          expect(ct.tiers[i]).toBeGreaterThanOrEqual(0);
        }
      }

      // Every solid prop sits on valid flat tiles
      for (const pr of ct.props3d) {
        if (!pr.nonBlocking) {
          expect(ct.isProp3DPlacementValid(pr), `Invalid Tokyo prop ${pr.kind} in ${v.stage}/${v.arch}`).toBe(true);
        }
      }

      // Corner-to-center BFS reachability
      const corner = ct.findNearestSafe(160, 160, 11);
      expect(walkTo(ct, 576, 416, corner.x, corner.y)).toBe(true);
    }

    // Verify both Battlefield Variant A (even seed&1) and Variant B (odd seed&1) have bridges over -2 cells,
    // centered shrine_hall, two walkable torii_arch gates, and every solid prop passing isProp3DPlacementValid
    let seenEven = false;
    let seenOdd = false;
    for (let i = 0; i < 64 && (!seenEven || !seenOdd); i++) {
      const ct = new CastleTerrain(
        CASTLE_MAX_WIDTH,
        CASTLE_MAX_HEIGHT,
        { key: `tokyo-canal-seed-${i}`, bpm: 120 },
        undefined,
        'battlefield',
        'neon_tokyo',
      );
      let bridgesOverCanal = 0;
      for (let j = 0; j < ct.tiers.length; j++) {
        if (ct.bridges[j] === 1 && ct.tiers[j] === -2) bridgesOverCanal++;
      }
      expect(bridgesOverCanal).toBeGreaterThan(0);
      expect(ct.isBlockedAt(576, 416, 11)).toBe(false);
      expect(ct.props3d.some((p) => p.kind === 'shrine_hall')).toBe(true);
      expect(ct.props3d.filter((p) => p.kind === 'torii_arch' && p.walkableCenter).length).toBe(2);
      for (const pr of ct.props3d) {
        if (!pr.nonBlocking) {
          expect(ct.isProp3DPlacementValid(pr), `Invalid Shrine prop ${pr.kind} (seed ${ct.layoutSeed})`).toBe(true);
        }
      }
      // Verify flush ramps on both variants
      for (let cy = 1; cy < ct.rows - 1; cy++) {
        for (let cx = 1; cx < ct.cols - 1; cx++) {
          const r = ct.ramps[cy * ct.cols + cx];
          if (!r) continue;
          const [ldx, ldy] = r.dir === 'N' ? [0, 1] : r.dir === 'S' ? [0, -1] : r.dir === 'W' ? [1, 0] : [-1, 0];
          const lowIdx = (cy + ldy) * ct.cols + (cx + ldx);
          if (ct.ramps[lowIdx]?.dir !== r.dir) {
            const lowT = ct.bridges[lowIdx] === 1 ? 0 : ct.tiers[lowIdx];
            expect(lowT).toBe(r.from);
          }
        }
      }
      if ((ct.layoutSeed & 1) === 0) seenEven = true;
      else seenOdd = true;
    }
    expect(seenEven).toBe(true);
    expect(seenOdd).toBe(true);

    // Palette assertions: warm amber at [1], cool cyan/sakura pink at [0]/[2], 128px floor tile span
    const nt = WORLD_BIOMES.neon_tokyo;
    expect(nt.stageLabels).toEqual({
      battlefield: 'HIDDEN CITY SHRINE',
      castle_hall: 'TOWER STREET PLAZA',
      castle_dungeon: 'SKYLINE HELIPAD GARDEN',
    });
    expect(nt.floorTileSpan).toBe(128);
    expect(nt.lightSigma).toBe(130);
    expect(nt.chasmMode).toEqual({ battlefield: 5, castle_hall: 5, castle_dungeon: 6 });
    expect(nt.ambient.castle_hall).toEqual([0.60, 0.57, 0.63]);
    const pal = nt.lightPalette!;
    expect(pal[1][0]).toBeGreaterThan(pal[1][1]);
    expect(pal[1][1]).toBeGreaterThan(pal[1][2]);
    expect(pal[0][2]).toBeGreaterThan(pal[0][1]);
    expect(pal[2][0] > pal[2][1] && pal[2][2] > pal[2][1]).toBe(true);

    // Regression guards for metal_castle and cyber_grid
    expect(WORLD_BIOMES.metal_castle.chasmMode).toEqual({ battlefield: 1, castle_hall: 1, castle_dungeon: 0 });
    expect(WORLD_BIOMES.metal_castle.floorTileSpan).toBeUndefined();
    expect(WORLD_BIOMES.cyber_grid.chasmMode).toEqual({ battlefield: 2, castle_hall: 2, castle_dungeon: 2 });
    expect(WORLD_BIOMES.cyber_grid.floorTileSpan).toBe(128);
    expect(WORLD_BIOMES.cyber_grid.lightSigma).toBe(130);
  });

  it('enforces Neon Tokyo Pass 4 story arc, floor purity, rooftop drama, and helipad pads', async () => {
    // Plaza outdoor puddle mode with zero chasm cells
    expect(WORLD_BIOMES.neon_tokyo.chasmMode.castle_hall).toBe(5);
    const hall = new CastleTerrain(
      CASTLE_MAX_WIDTH,
      CASTLE_MAX_HEIGHT,
      { key: 'tokyo-hall-pass4', bpm: 128 },
      undefined,
      'castle_hall',
      'neon_tokyo',
    );
    for (let i = 0; i < hall.tiers.length; i++) {
      expect(hall.tiers[i]).toBeGreaterThanOrEqual(0);
    }

    // Per-stage Pass 4 prop requirements
    const shrine = new CastleTerrain(
      CASTLE_MAX_WIDTH,
      CASTLE_MAX_HEIGHT,
      { key: 'tokyo-shrine-pass4', bpm: 128 },
      undefined,
      'battlefield',
      'neon_tokyo',
    );
    expect(shrine.props3d.some((p) => p.kind === 'torii_arch')).toBe(true);
    expect(shrine.props3d.filter((p) => p.kind === 'sakura_tree').length).toBeGreaterThanOrEqual(4);

    expect(hall.props3d.some((p) => p.kind === 'torii_arch')).toBe(false);
    expect(hall.props3d.filter((p) => p.kind === 'garden_planter').length).toBeGreaterThanOrEqual(4);
    expect(hall.props3d.filter((p) => p.kind === 'sakura_tree').length).toBeGreaterThanOrEqual(1);

    // Helper: compute max axis-aligned flat, ramp-free rectangle containing spawn tile (18,13)
    const maxFlatSpawnPad = (ct: CastleTerrain): { w: number; h: number } => {
      const sx = 18;
      const sy = 13;
      const t0 = ct.tiers[sy * ct.cols + sx];
      const ok = (x: number, y: number): boolean => {
        if (x < 0 || x >= ct.cols || y < 0 || y >= ct.rows) return false;
        const idx = y * ct.cols + x;
        return ct.tiers[idx] === t0 && ct.ramps[idx] === null;
      };
      let bestW = 0;
      let bestH = 0;
      for (let x0 = sx; x0 >= 0 && ok(x0, sy); x0--) {
        for (let x1 = sx; x1 < ct.cols && ok(x1, sy); x1++) {
          let y0 = sy;
          while (y0 - 1 >= 0) {
            let rowOk = true;
            for (let x = x0; x <= x1; x++) if (!ok(x, y0 - 1)) { rowOk = false; break; }
            if (!rowOk) break;
            y0--;
          }
          let y1 = sy;
          while (y1 + 1 < ct.rows) {
            let rowOk = true;
            for (let x = x0; x <= x1; x++) if (!ok(x, y1 + 1)) { rowOk = false; break; }
            if (!rowOk) break;
            y1++;
          }
          const w = x1 - x0 + 1;
          const h = y1 - y0 + 1;
          if (w >= 6 && h >= 6 && w * h > bestW * bestH) {
            bestW = w;
            bestH = h;
          }
        }
      }
      return { w: bestW, h: bestH };
    };

    // Every S3 archetype: >= 1 sakura_tree, >= 2 garden_planter, >= 6x6 flat ramp-free spawn pad
    for (const arch of ['citadel', 'twin_bastions', 'lava_cross', 'amphitheater'] as const) {
      const ct = new CastleTerrain(
        CASTLE_MAX_WIDTH,
        CASTLE_MAX_HEIGHT,
        { key: `tokyo-pass4-arch|${arch}`, bpm: 128 },
        arch,
        'castle_dungeon',
        'neon_tokyo',
      );
      expect(ct.props3d.filter((p) => p.kind === 'sakura_tree').length, `${arch} sakura_tree count`).toBeGreaterThanOrEqual(1);
      expect(ct.props3d.filter((p) => p.kind === 'garden_planter').length, `${arch} garden_planter count`).toBeGreaterThanOrEqual(2);
      const pad = maxFlatSpawnPad(ct);
      expect(pad.w, `${arch} helipad spawn pad width >= 6`).toBeGreaterThanOrEqual(6);
      expect(pad.h, `${arch} helipad spawn pad height >= 6`).toBeGreaterThanOrEqual(6);
    }

    // Count distinct bridge spans (connected components of bridges === 1)
    const countBridgeSpans = (ct: CastleTerrain): number => {
      const seen = new Uint8Array(ct.cols * ct.rows);
      let spans = 0;
      for (let y = 0; y < ct.rows; y++) {
        for (let x = 0; x < ct.cols; x++) {
          const i = y * ct.cols + x;
          if (ct.bridges[i] !== 1 || seen[i]) continue;
          spans++;
          const q: number[] = [i];
          seen[i] = 1;
          while (q.length > 0) {
            const cur = q.pop()!;
            const cx = cur % ct.cols;
            const cy = (cur - cx) / ct.cols;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = cx + dx;
              const ny = cy + dy;
              if (nx < 0 || nx >= ct.cols || ny < 0 || ny >= ct.rows) continue;
              const ni = ny * ct.cols + nx;
              if (ct.bridges[ni] === 1 && !seen[ni]) {
                seen[ni] = 1;
                q.push(ni);
              }
            }
          }
        }
      }
      return spans;
    };

    // Rooftop drama: >= 25% chasm in rows 2-20, >= 4 bridge spans, citadel (18,13) raised
    for (const arch of ['citadel', 'twin_bastions'] as const) {
      const ct = new CastleTerrain(
        CASTLE_MAX_WIDTH,
        CASTLE_MAX_HEIGHT,
        { key: `tokyo-pass2|${arch}`, bpm: 128 },
        arch,
        'castle_dungeon',
        'neon_tokyo',
      );
      let chasmCells = 0;
      let totalCells = 0;
      for (let y = 2; y <= 20; y++) {
        for (let x = 0; x < ct.cols; x++) {
          totalCells++;
          const idx = y * ct.cols + x;
          if (ct.tiers[idx] === -2 && ct.bridges[idx] !== 1) chasmCells++;
        }
      }
      expect(
        chasmCells / totalCells,
        `${arch} chasm fraction in rows 2-20`,
      ).toBeGreaterThanOrEqual(arch === 'twin_bastions' ? 0.34 : 0.25);
      expect(countBridgeSpans(ct), `${arch} skywalk spans`).toBeGreaterThanOrEqual(4);
      if (arch === 'citadel') {
        expect(ct.tiers[13 * ct.cols + 18]).toBe(1);
      }
    }

    // Floor purity: capture every fillStyle painted onto each Neon Tokyo repeating floor
    const parseColor = (style: string): [number, number, number, number] | null => {
      const s = style.trim().toLowerCase();
      if (s.startsWith('#')) {
        const hex = s.slice(1);
        if (hex.length === 3) {
          return [
            parseInt(hex[0] + hex[0], 16),
            parseInt(hex[1] + hex[1], 16),
            parseInt(hex[2] + hex[2], 16),
            1,
          ];
        }
        if (hex.length === 6) {
          return [
            parseInt(hex.slice(0, 2), 16),
            parseInt(hex.slice(2, 4), 16),
            parseInt(hex.slice(4, 6), 16),
            1,
          ];
        }
        if (hex.length === 8) {
          return [
            parseInt(hex.slice(0, 2), 16),
            parseInt(hex.slice(2, 4), 16),
            parseInt(hex.slice(4, 6), 16),
            parseInt(hex.slice(6, 8), 16) / 255,
          ];
        }
      }
      const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
      if (m) {
        return [
          Number(m[1]),
          Number(m[2]),
          Number(m[3]),
          m[4] !== undefined ? Number(m[4]) : 1,
        ];
      }
      return null;
    };

    vi.resetModules();
    const freshTextures = await import('../src/graphics/CastleTextures');
    const hadDoc = typeof globalThis.document !== 'undefined';
    const prevDoc = (globalThis as unknown as { document?: unknown }).document;
    const recorded: Array<[number, number, number, number]> = [];
    let currentStyle = '#000000';
    const recordingCtx = new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === 'fillStyle') return currentStyle;
          if (prop === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
          if (prop === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
          if (prop === 'fillRect' || prop === 'fill') {
            return () => {
              const rgba = parseColor(currentStyle);
              if (rgba) recorded.push(rgba);
            };
          }
          return () => {};
        },
        set: (_t, prop, val) => {
          if (prop === 'globalCompositeOperation') {
            throw new Error('globalCompositeOperation is forbidden in CastleTextures.ts');
          }
          if (prop === 'fillStyle' && typeof val === 'string') {
            currentStyle = val;
            const rgba = parseColor(val);
            if (rgba) recorded.push(rgba);
          }
          return true;
        },
      },
    );
    (globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => recordingCtx }),
    };
    try {
      const limits: Record<'battlefield' | 'castle_hall' | 'castle_dungeon', number> = {
        battlefield: 0.30,
        castle_hall: 0.30,
        castle_dungeon: 0.36,
      };
      for (const stage of ['battlefield', 'castle_hall', 'castle_dungeon'] as const) {
        recorded.length = 0;
        freshTextures.getCastleFloorTexture(stage, 'neon_tokyo');
        expect(recorded.length, `Expected recorded fills for ${stage}`).toBeGreaterThan(0);

        let lumaSum = 0;
        for (const [r, g, b, a] of recorded) {
          expect(a, `No emissive alpha < 0.5 in ${stage}`).toBeGreaterThanOrEqual(0.5);
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          const isYellow = sat > 90 && r > 180 && b < 110;
          const isGold = r > 150 && g > 110 && b < 90;
          const isCyan = sat > 90 && g > 180 && b > 180 && r < 120;
          expect(isYellow, `No yellow accent in ${stage}: rgba(${r},${g},${b},${a})`).toBe(false);
          expect(isGold, `No gold pixel in ${stage}: rgba(${r},${g},${b},${a})`).toBe(false);
          expect(isCyan, `No cyan accent in ${stage}: rgba(${r},${g},${b},${a})`).toBe(false);
          lumaSum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        }
        const meanLuma = lumaSum / recorded.length;
        expect(meanLuma, `${stage} mean luma <= ${limits[stage]}`).toBeLessThanOrEqual(limits[stage]);
      }
    } finally {
      if (hadDoc) (globalThis as unknown as { document: unknown }).document = prevDoc;
      else delete (globalThis as unknown as { document?: unknown }).document;
    }
  });

  it('enforces Neon Tokyo Pass 3 wall atlas shape, band 0 purity, and human-scale prop footprints', async () => {
    const expectedProps: Record<string, { w: number; d: number; h: number }> = {
      vending_machine: { w: 20, d: 14, h: 32 },
      arcade_cab: { w: 18, d: 22, h: 32 },
      yatai_stall: { w: 48, d: 30, h: 44 },
      street_lamp: { w: 10, d: 10, h: 64 },
      neon_billboard: { w: 18, d: 18, h: 112 },
      neon_bollard: { w: 10, d: 10, h: 15 },
      torii_arch: { w: 128, d: 16, h: 80 },
    };

    const configs: Array<{
      stage: 'battlefield' | 'castle_hall' | 'castle_dungeon';
      seed: string;
      archetype?: 'citadel' | 'lava_cross' | 'twin_bastions' | 'amphitheater';
    }> = [
      { stage: 'battlefield', seed: 'tokyo-p3|bf|0' },
      { stage: 'battlefield', seed: 'tokyo-p3|bf|1' },
      { stage: 'castle_hall', seed: 'tokyo-p3|hall|0' },
      { stage: 'castle_dungeon', seed: 'tokyo-p3|dg|citadel', archetype: 'citadel' },
      { stage: 'castle_dungeon', seed: 'tokyo-p3|dg|lava_cross', archetype: 'lava_cross' },
      { stage: 'castle_dungeon', seed: 'tokyo-p3|dg|twin', archetype: 'twin_bastions' },
      { stage: 'castle_dungeon', seed: 'tokyo-p3|dg|amphitheater', archetype: 'amphitheater' },
    ];

    for (const cfg of configs) {
      const layout = new CastleTerrain(
        CASTLE_MAX_WIDTH,
        CASTLE_MAX_HEIGHT,
        { key: cfg.seed, bpm: 128 },
        cfg.archetype,
        cfg.stage,
        'neon_tokyo',
      );
      const label = `${cfg.stage}/${cfg.archetype ?? cfg.seed}`;
      expect(
        layout.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length,
        `${label} solid <= 24`,
      ).toBeLessThanOrEqual(24);
      for (const p of layout.props3d) {
        if (p.kind === 'sakura_tree') {
          expect(Math.abs(p.w - 24), `${label} sakura_tree.w=${p.w}`).toBeLessThanOrEqual(2);
          expect(Math.abs(p.d - 24), `${label} sakura_tree.d=${p.d}`).toBeLessThanOrEqual(2);
          expect(p.h, `${label} sakura_tree.h >= 60`).toBeGreaterThanOrEqual(60);
          expect(Boolean(p.nonBlocking), `${label} sakura_tree is solid`).toBe(false);
        } else if (p.kind === 'garden_planter') {
          const isRect = Math.abs(p.w - 36) <= 2 && Math.abs(p.d - 18) <= 2;
          const isSquare = Math.abs(p.w - 24) <= 2 && Math.abs(p.d - 24) <= 2;
          expect(isRect || isSquare, `${label} garden_planter footprint ${p.w}x${p.d}`).toBe(true);
          expect(p.h, `${label} garden_planter.h in 16-20`).toBeGreaterThanOrEqual(16);
          expect(p.h, `${label} garden_planter.h in 16-20`).toBeLessThanOrEqual(20);
          expect(Boolean(p.nonBlocking), `${label} garden_planter is solid`).toBe(false);
        }
        const exp = expectedProps[p.kind];
        if (!exp) continue;
        expect(Math.abs(p.w - exp.w), `${label} ${p.kind}.w=${p.w} vs ${exp.w}`).toBeLessThanOrEqual(2);
        expect(Math.abs(p.d - exp.d), `${label} ${p.kind}.d=${p.d} vs ${exp.d}`).toBeLessThanOrEqual(2);
        expect(Math.abs(p.h - exp.h), `${label} ${p.kind}.h=${p.h} vs ${exp.h}`).toBeLessThanOrEqual(2);
      }
      // Arcade cab banks keep at least a 24u aisle between adjacent cabinets
      const cabs = layout.props3d.filter((p) => p.kind === 'arcade_cab');
      for (let i = 0; i < cabs.length; i++) {
        for (let j = i + 1; j < cabs.length; j++) {
          const dx = Math.abs(cabs[i].x - cabs[j].x);
          const dy = Math.abs(cabs[i].y - cabs[j].y);
          if (dy < 4 && dx > 0) {
            expect(dx - (cabs[i].w + cabs[j].w) * 0.5, `${label} arcade cab aisle`).toBeGreaterThanOrEqual(24);
          }
        }
      }
    }

    const parseColor = (raw: string): [number, number, number, number] | null => {
      const s = raw.trim().toLowerCase();
      if (s.startsWith('#')) {
        const hex = s.slice(1);
        if (hex.length === 3) {
          return [
            parseInt(hex[0] + hex[0], 16),
            parseInt(hex[1] + hex[1], 16),
            parseInt(hex[2] + hex[2], 16),
            1,
          ];
        }
        if (hex.length === 6) {
          return [
            parseInt(hex.slice(0, 2), 16),
            parseInt(hex.slice(2, 4), 16),
            parseInt(hex.slice(4, 6), 16),
            1,
          ];
        }
      }
      const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
      if (m) {
        return [
          Number(m[1]),
          Number(m[2]),
          Number(m[3]),
          m[4] !== undefined ? Number(m[4]) : 1,
        ];
      }
      return null;
    };

    vi.resetModules();
    const freshTextures = await import('../src/graphics/CastleTextures');
    const hadDoc = typeof globalThis.document !== 'undefined';
    const prevDoc = (globalThis as unknown as { document?: unknown }).document;
    const rects: Array<{ x: number; y: number; w: number; h: number; rgba: [number, number, number, number] }> = [];
    let currentStyle = '#000000';
    const recordingCtx = new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === 'fillStyle') return currentStyle;
          if (prop === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
          if (prop === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
          if (prop === 'fillRect') {
            return (x: number, y: number, w: number, h: number) => {
              const rgba = parseColor(currentStyle);
              if (rgba) rects.push({ x, y, w, h, rgba });
            };
          }
          return () => {};
        },
        set: (_t, prop, val) => {
          if (prop === 'globalCompositeOperation') {
            throw new Error('globalCompositeOperation is forbidden in CastleTextures.ts');
          }
          if (prop === 'fillStyle' && typeof val === 'string') {
            currentStyle = val;
          }
          return true;
        },
      },
    );
    (globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => recordingCtx }),
    };
    try {
      for (const stage of ['battlefield', 'castle_hall', 'castle_dungeon'] as const) {
        rects.length = 0;
        const tex = freshTextures.getCastleWallTexture(stage, 'neon_tokyo');
        expect(tex.width, `${stage} wall atlas width`).toBe(128);
        expect(tex.height, `${stage} wall atlas height`).toBe(512);
        expect(rects.length, `Expected recorded fillRects for ${stage} wall atlas`).toBeGreaterThan(0);

        const band0Emissive = rects.filter((r) => r.y < 40 && r.rgba[3] < 0.5);
        const maxAllowed = stage === 'castle_hall' ? 1 : 0;
        expect(
          band0Emissive.length,
          `${stage} Band 0 (rows 0-40) emissive rect count <= ${maxAllowed}`,
        ).toBeLessThanOrEqual(maxAllowed);
      }
    } finally {
      if (hadDoc) (globalThis as unknown as { document: unknown }).document = prevDoc;
      else delete (globalThis as unknown as { document?: unknown }).document;
    }
  });

  it('prevents solid 3D doodads from spawning at the tops or bottoms of stairs across all biomes', () => {
    for (const biome of WORLD_BIOME_IDS) {
      for (const stage of CASTLE_STAGE_ORDER) {
        const archs = stage === 'castle_dungeon' ? (['citadel', 'lava_cross', 'twin_bastions', 'amphitheater'] as const) : ([undefined] as const);
        for (const arch of archs) {
          const ct = new CastleTerrain(
            CASTLE_MAX_WIDTH,
            CASTLE_MAX_HEIGHT,
            { key: `stair-clear|${biome}|${stage}|${arch ?? 'std'}`, bpm: 128 },
            arch,
            stage,
            biome,
          );
          for (const pr of ct.props3d) {
            if (pr.nonBlocking || pr.kind === 'carpet_runner' || pr.kind === 'portcullis_gate') continue;
            expect(
              ct.isProp3DPlacementValid(pr),
              `${biome}/${stage}/${arch ?? 'std'} prop ${pr.kind} at (${pr.x},${pr.y}) invalid or on stair landing`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it('enforces max map size, safe brazier/parapet placement, and wide Neon Tokyo lava_cross skywalks', () => {
    for (const biome of ['metal_castle', 'cyber_grid', 'neon_tokyo'] as const) {
      for (const stage of CASTLE_STAGE_ORDER) {
        const archs = stage === 'castle_dungeon' ? (['citadel', 'lava_cross', 'twin_bastions', 'amphitheater'] as const) : ([undefined] as const);
        for (const arch of archs) {
          const ct = new CastleTerrain(
            CASTLE_MAX_WIDTH,
            CASTLE_MAX_HEIGHT,
            { key: `safety|${biome}|${stage}|${arch ?? 'std'}`, bpm: 132 },
            arch,
            stage,
            biome,
          );
          expect(ct.worldWidth, `${biome}/${stage}/${arch ?? 'std'} width`).toBeLessThanOrEqual(CASTLE_MAX_WIDTH);
          expect(ct.worldHeight, `${biome}/${stage}/${arch ?? 'std'} height`).toBeLessThanOrEqual(CASTLE_MAX_HEIGHT);

          for (const b of ct.braziers) {
            const tx = Math.floor(b.x / CASTLE_TILE);
            const ty = Math.floor(b.y / CASTLE_TILE);
            const idx = ty * ct.cols + tx;
            expect(tx).toBeGreaterThanOrEqual(0);
            expect(tx).toBeLessThan(ct.cols);
            expect(ty).toBeGreaterThanOrEqual(0);
            expect(ty).toBeLessThan(ct.rows);
            expect(ct.tiers[idx], `${biome}/${stage}/${arch ?? 'std'} brazier on chasm`).toBeGreaterThan(-2);
            expect(ct.bridges[idx], `${biome}/${stage}/${arch ?? 'std'} brazier on bridge`).toBe(0);
            expect(ct.ramps[idx], `${biome}/${stage}/${arch ?? 'std'} brazier on ramp`).toBeNull();
            expect(ct.isStairLandingCell(tx, ty), `${biome}/${stage}/${arch ?? 'std'} brazier on stair landing`).toBe(false);
          }

          if (biome === 'cyber_grid' || biome === 'neon_tokyo') {
            expect(ct.braziers.length, `${biome}/${stage}/${arch ?? 'std'} brazier count`).toBe(8);
          }

          for (const pw of ct.parapets) {
            const hw = Math.max(1, pw.w * 0.5 - 2);
            const hd = Math.max(1, pw.d * 0.5 - 2);
            const tx0 = Math.floor((pw.x - hw) / CASTLE_TILE);
            const tx1 = Math.floor((pw.x + hw) / CASTLE_TILE);
            const ty0 = Math.floor((pw.y - hd) / CASTLE_TILE);
            const ty1 = Math.floor((pw.y + hd) / CASTLE_TILE);
            for (let ty = ty0; ty <= ty1; ty++) {
              for (let tx = tx0; tx <= tx1; tx++) {
                const idx = ty * ct.cols + tx;
                expect(ct.bridges[idx], `${biome}/${stage}/${arch ?? 'std'} parapet on bridge`).toBe(0);
                expect(ct.ramps[idx], `${biome}/${stage}/${arch ?? 'std'} parapet on ramp`).toBeNull();
                expect(ct.isStairLandingCell(tx, ty), `${biome}/${stage}/${arch ?? 'std'} parapet on stair landing`).toBe(false);
              }
            }
          }
        }
      }
    }

    const lavaCross = new CastleTerrain(
      CASTLE_MAX_WIDTH,
      CASTLE_MAX_HEIGHT,
      { key: 'tokyo-lavacross-wide', bpm: 128 },
      'lava_cross',
      'castle_dungeon',
      'neon_tokyo',
    );
    for (let y = 11; y <= 14; y++) {
      expect(lavaCross.bridges[y * lavaCross.cols + 13]).toBe(1);
      expect(lavaCross.bridges[y * lavaCross.cols + 22]).toBe(1);
      expect(lavaCross.ramps[y * lavaCross.cols + 12]).not.toBeNull();
      expect(lavaCross.ramps[y * lavaCross.cols + 23]).not.toBeNull();
    }
    for (const pw of lavaCross.parapets) {
      const tx0 = Math.floor((pw.x - pw.w * 0.5 + 2) / CASTLE_TILE);
      const tx1 = Math.floor((pw.x + pw.w * 0.5 - 2) / CASTLE_TILE);
      expect(tx0 <= 12 && tx1 >= 12).toBe(false);
      expect(tx0 <= 23 && tx1 >= 23).toBe(false);
    }
  });
});
