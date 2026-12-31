import { describe, expect, it } from 'vitest';
import {
  CASTLE_HALL_HEIGHT,
  CASTLE_HALL_WIDTH,
  CASTLE_MAX_HEIGHT,
  CASTLE_MAX_WIDTH,
  CASTLE_STAGE_LABELS,
  CASTLE_STAGE_ORDER,
  CASTLE_TIER_H,
  CASTLE_TILE,
  CastleTerrain,
  isMetalCastleGenre,
} from '../src/game/CastleTerrain';

describe('CastleTerrain architectural collision & elevation', () => {
  it('identifies all Metal-family genres for the Obsidian Castle biome', () => {
    expect(isMetalCastleGenre('metal')).toBe(true);
    expect(isMetalCastleGenre('deathmetal')).toBe(true);
    expect(isMetalCastleGenre('techno')).toBe(false);
    expect(isMetalCastleGenre('citypop')).toBe(false);
  });

  it('strictly blocks walking straight up sheer cliff walls from courtyard to north dais', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    // Col 13, Row 8 is courtyard (Tier 0); Row 7 is sheer North Dais cliff (Tier +1)
    const x = 13.5 * CASTLE_TILE;
    const fromY = 8.3 * CASTLE_TILE;
    const toY = 7.6 * CASTLE_TILE;
    expect(ct.getTierAt(x, fromY)).toBe(0);
    expect(ct.getTierAt(x, toY)).toBe(1);
    expect(ct.canMove(x, fromY, x, toY, false)).toBe(false);

    // resolveMove slides horizontally along the cliff edge without climbing onto Tier +1
    const slid = ct.resolveMove(x, fromY, x + 12, toY, false);
    expect(slid.x).toBe(x + 12);
    expect(slid.y).toBeGreaterThanOrEqual(8 * CASTLE_TILE);
    expect(ct.getTierAt(slid.x, slid.y)).toBe(0);
  });

  it('allows ascending the grand central staircase cleanly from Tier 0 to Tier +1 and Tier +2', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    // Col 17 is in the 4-tile-wide grand central staircase (cols 16..19, rows 6..7)
    const x = 17.5 * CASTLE_TILE;
    const yCourtyard = 8.1 * CASTLE_TILE;
    const yStairBot = 7.8 * CASTLE_TILE;
    const yStairMid = 7.0 * CASTLE_TILE;
    const yDais = 5.8 * CASTLE_TILE;

    expect(ct.canMove(x, yCourtyard, x, yStairBot, false)).toBe(true);
    expect(ct.canMove(x, yStairBot, x, yStairMid, false)).toBe(true);
    expect(ct.canMove(x, yStairMid, x, yDais, false)).toBe(true);
    expect(ct.sampleHeight(x, yDais)).toBe(CASTLE_TIER_H);

    // Dragon Throne staircase (row 3) reaches Tier +2
    expect(ct.sampleHeight(x, 2.5 * CASTLE_TILE)).toBe(CASTLE_TIER_H * 2);
  });

  it('blocks walking AND dashing into the lava moat while allowing solid bridge traversal', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    // Left lava moat is cols 5..7, rows 9..20; bridge is rows 13..15
    const xMoat = 6.5 * CASTLE_TILE;
    const yMoat = 11.5 * CASTLE_TILE;
    const xBank = 8.5 * CASTLE_TILE;
    expect(ct.isChasm(xMoat, yMoat)).toBe(true);
    expect(ct.canMove(xBank, yMoat, xMoat, yMoat, false)).toBe(false);
    expect(ct.canMove(xBank, yMoat, xMoat, yMoat, true)).toBe(false);

    // Bridge at row 14 is walkable at z = 0
    const yBridge = 14.5 * CASTLE_TILE;
    expect(ct.isChasm(xMoat, yBridge)).toBe(false);
    expect(ct.sampleHeight(xMoat, yBridge)).toBe(0);
    expect(ct.canMove(xBank, yBridge, xMoat, yBridge, false)).toBe(true);
  });

  it('prevents high-speed dash tunneling through parapets and unsticks blocked positions', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    // Parapet along North Dais overlook at col 13, row 7.5
    const x = 13.5 * CASTLE_TILE;
    const yOutside = 8.4 * CASTLE_TILE; // courtyard (Tier 0)
    const yAcross = 6.0 * CASTLE_TILE; // dash straight north across parapet + cliff
    const res = ct.resolveMove(x, yOutside, x, yAcross, true, 11);
    expect(res.y).toBeGreaterThan(7.8 * CASTLE_TILE);
    expect(ct.isBlockedAt(res.x, res.y, 11)).toBe(false);

    // Unstick if starting inside a chasm/blocked tile
    const unstuck = ct.resolveMove(6.5 * CASTLE_TILE, 11.5 * CASTLE_TILE, 6.5 * CASTLE_TILE, 11.5 * CASTLE_TILE, false, 11);
    expect(ct.isBlockedAt(unstuck.x, unstuck.y, 11)).toBe(false);
  });

  it('blocks walking into 3D stone tower and 3D architectural prop footprints', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    const tower = ct.pillars[0];
    expect(ct.canMove(tower.x + 35, tower.y, tower.x + 5, tower.y, false)).toBe(false);
    const prop = ct.props3d.find((p) => !p.walkableCenter && !p.nonBlocking)!;
    expect(ct.isBlockedAt(prop.x, prop.y, 11)).toBe(true);
    expect(ct.canMove(prop.x + 40, prop.y, prop.x, prop.y, true, 11)).toBe(false);
  });

  it('allows walking closely south of pillars and flags entities behind 3D terrain as occluded', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    // Courtyard column at (12, 11)
    const col = ct.pillars.find((p) => p.kind === 'column' && Math.abs(p.x - 12.5 * CASTLE_TILE) < 2)!;
    // Standing 20px south of column center is walkable and not occluded
    expect(ct.isBlockedAt(col.x, col.y + 20, 11)).toBe(false);
    expect(ct.isOccludedBy3D(col.x, col.y + 20, col.baseZ)).toBe(false);
    // Standing 24px north (behind) the column is occluded by the 3D column
    expect(ct.isOccludedBy3D(col.x, col.y - 24, col.baseZ)).toBe(true);
  });

  it('allows walking cleanly through the center of gothic arches while blocking their stone piers and new 3D props', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    const arch = ct.props3d.find((p) => p.kind === 'gothic_arch')!;
    expect(arch).toBeDefined();
    expect(ct.isBlockedAt(arch.x, arch.y, 11)).toBe(false);
    expect(ct.isBlockedAt(arch.x - arch.w * 0.5 + 9, arch.y, 11)).toBe(true);
    expect(ct.isBlockedAt(arch.x + arch.w * 0.5 - 9, arch.y, 11)).toBe(true);

    for (const kind of ['statue_knight', 'iron_cage', 'stone_bench'] as const) {
      const prop = ct.props3d.find((p) => p.kind === kind)!;
      expect(prop).toBeDefined();
      expect(ct.isBlockedAt(prop.x, prop.y, 11)).toBe(true);
    }
  });

  it('allows one-way Pokemon-style ledge hopping down onto valid lower terrain but never up cliffs or into lava', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    // West battlement southern open ledge: col 2, row 20 (Tier +1) -> row 21 (Tier 0)
    const x = 2.5 * CASTLE_TILE;
    const yTop = 20.6 * CASTLE_TILE;
    const yBot = 21.4 * CASTLE_TILE;
    expect(ct.getTierAt(x, yTop)).toBe(1);
    expect(ct.getTierAt(x, yBot)).toBe(0);

    // Player (allowDrop = true) can walk or dash down off the open ledge
    expect(ct.canMove(x, yTop, x, yBot, false, 11, true)).toBe(true);
    expect(ct.canMove(x, yTop, x, yBot, true, 11, true)).toBe(true);
    // Player still cannot climb or dash back UP that cliff
    expect(ct.canMove(x, yBot, x, yTop, false, 11, true)).toBe(false);
    expect(ct.canMove(x, yBot, x, yTop, true, 11, true)).toBe(false);
    // Player still cannot hop down into the lava moat
    expect(ct.canMove(3.5 * CASTLE_TILE, 11.5 * CASTLE_TILE, 6.5 * CASTLE_TILE, 11.5 * CASTLE_TILE, true, 11, true)).toBe(false);
  });

  it('keeps crimson carpet runners walkable while blocking solid non-stone 3D props', () => {
    const ct = new CastleTerrain(1600, 1080);
    const carpet = ct.props3d.find((p) => p.kind === 'carpet_runner')!;
    expect(carpet).toBeDefined();
    expect(ct.isBlockedAt(carpet.x, carpet.y, 11)).toBe(false);

    for (const kind of [
      'barrel_cluster',
      'weapon_rack_3d',
      'candelabra',
      'crystal_pedestal',
      'war_table',
      'supply_cart',
      'pipe_organ',
      'cauldron',
      'bookshelf_tome',
      'war_drum',
      'treasure_hoard',
    ] as const) {
      const prop = ct.props3d.find((p) => p.kind === kind)!;
      expect(prop).toBeDefined();
      expect(ct.isBlockedAt(prop.x, prop.y, 11)).toBe(true);
    }
    const solidCount = ct.props3d.filter((p) => !p.nonBlocking).length;
    expect(solidCount).toBeLessThanOrEqual(28);
  });

  it('keeps all staircase top/bottom landings, bridge entrances, and ledge-drop zones unobstructed', () => {
    const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    const clearTiles: Array<[number, number]> = [
      // Grand central staircase bottom (row 8) and top (row 5)
      [16.5, 8.5], [17.5, 8.5], [18.5, 8.5], [19.5, 8.5],
      [16.5, 5.5], [17.5, 5.5], [18.5, 5.5], [19.5, 5.5],
      // Left & right side staircases bottom (row 8) and top (row 5)
      [9.5, 8.5], [10.5, 8.5], [9.5, 5.5], [10.5, 5.5],
      [25.5, 8.5], [26.5, 8.5], [25.5, 5.5], [26.5, 5.5],
      // Dragon Throne staircase top (row 2) and bottom (row 4)
      [16.5, 2.5], [17.5, 2.5], [18.5, 2.5], [19.5, 2.5],
      [16.5, 4.5], [17.5, 4.5], [18.5, 4.5], [19.5, 4.5],
      // West & East bridge staircases & courtyard entrances (rows 13..15)
      [3.5, 13.5], [3.5, 14.5], [3.5, 15.5],
      [8.5, 13.5], [8.5, 14.5], [8.5, 15.5],
      [27.5, 13.5], [27.5, 14.5], [27.5, 15.5],
      [32.5, 13.5], [32.5, 14.5], [32.5, 15.5],
      // SW & SE battlement ledge-hop landing zones
      [2.5, 21.4], [3.5, 21.4], [32.5, 21.4], [33.5, 21.4],
    ];
    for (const [tx, ty] of clearTiles) {
      expect(ct.isBlockedAt(tx * CASTLE_TILE, ty * CASTLE_TILE, 11)).toBe(false);
    }
  });

  it('generates deterministic, distinct Castle layouts per song across all 4 archetypes', () => {
    const a1 = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, { key: 'metallica|Master of Puppets', bpm: 168, durationSec: 517, subgenres: ['thrash_metal'] });
    const a2 = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, { key: 'metallica|Master of Puppets', bpm: 168, durationSec: 517, subgenres: ['thrash_metal'] });
    const b = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, { key: 'judas|Painkiller', bpm: 196, durationSec: 366, subgenres: ['power_metal'] });

    expect(a1.layoutSeed).toBe(a2.layoutSeed);
    expect(a1.archetype).toBe(a2.archetype);
    expect(a1.layoutSeed).not.toBe(b.layoutSeed);

    for (const arch of ['citadel', 'lava_cross', 'twin_bastions', 'amphitheater'] as const) {
      const ct = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, { key: `test|${arch}`, bpm: 140 }, arch);
      expect(ct.archetype).toBe(arch);
      // Spawn at world center (576, 416) must always be walkable
      expect(ct.isBlockedAt(576, 416, 11)).toBe(false);
      // Keep prop count lean and ensure ramps/braziers exist
      expect(ct.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);
      expect(ct.braziers.length, `${arch} brazier count`).toBe(8);
      expect(ct.ramps.some((r) => r !== null)).toBe(true);
    }
  });

  it('progresses sequentially through the 3 Metal Castle stages via stageIndex and enforces 1152x832 max size', () => {
    expect(CASTLE_STAGE_ORDER).toEqual(['battlefield', 'castle_hall', 'castle_dungeon']);
    expect(new CastleTerrain().stage).toBe('castle_dungeon');
    expect(new CastleTerrain().archetype).toBe('citadel');

    for (let idx = 0; idx < 3; idx++) {
      const expectedStage = CASTLE_STAGE_ORDER[idx];
      expect(CASTLE_STAGE_LABELS[expectedStage]).toBeTruthy();

      // Even if larger dimensions are requested, all 3 designs clamp to 1152x832
      const ctA = new CastleTerrain(1600, 1080, { key: 'song-alpha', bpm: 150, stageIndex: idx });
      const ctB = new CastleTerrain(1600, 1080, { key: 'song-beta-completely-different', bpm: 185, stageIndex: idx });

      expect(ctA.stage).toBe(expectedStage);
      expect(ctB.stage).toBe(expectedStage);
      expect(ctA.worldWidth).toBe(CASTLE_MAX_WIDTH);
      expect(ctA.worldHeight).toBe(CASTLE_MAX_HEIGHT);
      expect(ctA.layoutSeed).not.toBe(ctB.layoutSeed);

      // Safe player spawn at (576, 416) and lean solid prop count
      expect(ctA.isBlockedAt(576, 416, 11)).toBe(false);
      expect(ctB.isBlockedAt(576, 416, 11)).toBe(false);
      expect(ctA.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);
      expect(ctB.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);

      if (expectedStage === 'castle_hall') {
        // Grand Castle Hall has no indoor lava chasm
        let hasLava = false;
        for (let i = 0; i < ctA.tiers.length; i++) {
          if (ctA.tiers[i] <= -2) hasLava = true;
        }
        expect(hasLava).toBe(false);
      }
    }

    // Battlefield gatehouse stairs (row 3, x = 15..20) and Tier +2 landing (row 2.5, x = 17.5) are walkable up to the closed portcullis
    const bf = new CastleTerrain(1600, 1080, { key: 'gate-check', bpm: 168, stageIndex: 0 });
    expect(bf.ramps[3 * bf.cols + 17]).toEqual({ from: 1, to: 2, dir: 'N' });
    expect(bf.isBlockedAt(17.5 * CASTLE_TILE, 3.5 * CASTLE_TILE, 11)).toBe(false);
    expect(bf.isBlockedAt(17.5 * CASTLE_TILE, 2.5 * CASTLE_TILE, 11)).toBe(false);

    // Compact Grand Castle Hall (1152x832) has safe center spawn and zero lava
    const hall = new CastleTerrain(CASTLE_HALL_WIDTH, CASTLE_HALL_HEIGHT, { key: 'compact-hall', bpm: 148, stageIndex: 1 });
    expect(hall.worldWidth).toBe(1152);
    expect(hall.worldHeight).toBe(832);
    expect(hall.isBlockedAt(576, 416, 11)).toBe(false);
    expect(hall.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);

    // Footprint cliff collision stops cleanly outside sheer cliff faces without clipping into them
    const cliffY = 8 * CASTLE_TILE; // South face of Royal Dais (rows 1..7 are Tier +1)
    const testX = 11.5 * CASTLE_TILE; // Col 11 is dais (Tier +1), outside stairs
    const approach = hall.resolveMove(testX, cliffY + 24, testX, cliffY + 2, false, 10);
    expect(approach.y).toBeGreaterThanOrEqual(cliffY + 5);
  });

  it('auto-generates all 3 map designs across song seeds and produces playable connected maps', () => {
    const stagesSeen = new Set<string>();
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

    for (let i = 0; i < 24; i++) {
      const ct = new CastleTerrain(1600, 1080, { key: `auto-song-${i}`, bpm: 100 + i * 5 });
      stagesSeen.add(ct.stage);
      expect(ct.worldWidth).toBeLessThanOrEqual(CASTLE_MAX_WIDTH);
      expect(ct.worldHeight).toBeLessThanOrEqual(CASTLE_MAX_HEIGHT);
      expect(ct.isBlockedAt(576, 416, 11)).toBe(false);
      expect(ct.props3d.filter((p) => !p.walkableCenter && !p.nonBlocking).length).toBeLessThanOrEqual(24);
      // Center spawn can navigate via BFS to a walkable south-quadrant spot
      const southSpot = ct.findNearestSafe(576, 680, 11);
      expect(walkTo(ct, 576, 416, southSpot.x, southSpot.y, 220)).toBe(true);
    }

    expect(stagesSeen.has('battlefield')).toBe(true);
    expect(stagesSeen.has('castle_hall')).toBe(true);
    expect(stagesSeen.has('castle_dungeon')).toBe(true);
  });

  it('steers enemies via BFS flow field up/down stairs and over bridges without getting stuck', () => {
    const walkTo = (ct: CastleTerrain, sx: number, sy: number, tx: number, ty: number, maxSteps = 260) => {
      let x = sx;
      let y = sy;
      for (let i = 0; i < maxSteps; i++) {
        if (Math.hypot(tx - x, ty - y) < 24) return true;
        const dir = ct.getFlowDirection(x, y, tx, ty);
        const next = ct.resolveMove(x, y, x + dir.x * 6, y + dir.y * 6, false, 10);
        x = next.x;
        y = next.y;
      }
      return Math.hypot(tx - x, ty - y) < 24;
    };

    // 1. Battlefield: cross moat wooden drawbridge + climb barbican stairs
    const bf = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, { key: 'Master of Puppets', bpm: 168, stageIndex: 0 });
    expect(walkTo(bf, 560, 560, 560, 150)).toBe(true);

    // 2. Grand Castle Hall: climb Grand + Throne stairs, then descend back down
    const hall = new CastleTerrain(CASTLE_HALL_WIDTH, CASTLE_HALL_HEIGHT, { key: 'Hallowed Be Thy Name', bpm: 148, stageIndex: 1 });
    expect(walkTo(hall, 576, 560, 560, 80)).toBe(true);
    expect(walkTo(hall, 560, 80, 576, 560)).toBe(true);

    // 3. Lava Cross Dungeon: cross South lava bridge + climb stairs to central keep
    const lc = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT, { key: 'Holy Wars', bpm: 166 }, 'lava_cross', 'castle_dungeon');
    expect(walkTo(lc, 576, 720, 576, 416)).toBe(true);

    // 4. Battlefield river obstruction: enemy near river across from player (within shooter range)
    // detects obstruction and routes along the bank over the wooden bridge instead of stalling in water
    let riverPair: { ex: number; ey: number; px: number; py: number; edgeX: number; edgeY: number; axis: 'x' | 'y' } | null = null;
    for (let cy = 8; cy < bf.rows - 4 && !riverPair; cy++) {
      for (let cx = 6; cx < bf.cols - 6 && !riverPair; cx++) {
        const wx = (cx + 0.5) * CASTLE_TILE;
        const wy = (cy + 0.5) * CASTLE_TILE;
        if (!bf.isChasm(wx, wy)) continue;
        for (const span of [1.5, 2.5]) {
          if (!bf.isBlockedAt(wx - CASTLE_TILE * span, wy, 10) && !bf.isBlockedAt(wx + CASTLE_TILE * span, wy, 10)) {
            riverPair = {
              ex: wx - CASTLE_TILE * span,
              ey: wy,
              px: wx + CASTLE_TILE * span,
              py: wy,
              edgeX: wx - CASTLE_TILE * 0.55,
              edgeY: wy,
              axis: 'x',
            };
            break;
          }
          if (!bf.isBlockedAt(wx, wy - CASTLE_TILE * span, 10) && !bf.isBlockedAt(wx, wy + CASTLE_TILE * span, 10)) {
            riverPair = {
              ex: wx,
              ey: wy - CASTLE_TILE * span,
              px: wx,
              py: wy + CASTLE_TILE * span,
              edgeX: wx,
              edgeY: wy - CASTLE_TILE * 0.55,
              axis: 'y',
            };
            break;
          }
        }
      }
    }
    expect(riverPair).not.toBeNull();
    if (riverPair) {
      const nav = bf.getFlowDirection(riverPair.ex, riverPair.ey, riverPair.px, riverPair.py);
      expect(nav.obstructed).toBe(true);
      expect(walkTo(bf, riverPair.ex, riverPair.ey, riverPair.px, riverPair.py, 360)).toBe(true);

      // Edge-of-riverbank fallback never steers straight into the river
      const edgeNav = bf.getFlowDirection(riverPair.edgeX, riverPair.edgeY, riverPair.px, riverPair.py);
      expect(edgeNav.obstructed).toBe(true);
      if (riverPair.axis === 'x') expect(edgeNav.x).toBeLessThan(0.95);
      else expect(edgeNav.y).toBeLessThan(0.95);
    }

    // 5. One-way ledge drop: enemy on SW battlement (Tier +1) can drop down open ledge to reach player below
    const ctDrop = new CastleTerrain(CASTLE_MAX_WIDTH, CASTLE_MAX_HEIGHT);
    const dropWalk = (sx: number, sy: number, tx: number, ty: number) => {
      let x = sx;
      let y = sy;
      for (let i = 0; i < 120; i++) {
        if (Math.hypot(tx - x, ty - y) < 24) return true;
        const dir = ctDrop.getFlowDirection(x, y, tx, ty);
        const next = ctDrop.resolveMove(x, y, x + dir.x * 6, y + dir.y * 6, false, 10, true);
        x = next.x;
        y = next.y;
      }
      return Math.hypot(tx - x, ty - y) < 24;
    };
    expect(dropWalk(2.5 * CASTLE_TILE, 19.5 * CASTLE_TILE, 2.5 * CASTLE_TILE, 21.5 * CASTLE_TILE)).toBe(true);

    // 6. Sideways (W/E) stairs bordered by a raised Tier +1 terrace never trap entities hugging the upper lip
    let stairX = 0;
    let stairY = 0;
    let stairDir: 'W' | 'E' = 'W';
    for (let cy = 2; cy < bf.rows - 2 && !stairX; cy++) {
      for (let cx = 2; cx < bf.cols - 2 && !stairX; cx++) {
        const ramp = bf.ramps[cy * bf.cols + cx];
        if (!ramp || (ramp.dir !== 'W' && ramp.dir !== 'E')) continue;
        const northIdx = (cy - 1) * bf.cols + cx;
        if (bf.tiers[northIdx] >= 1 && !bf.ramps[northIdx]) {
          stairX = (cx + 0.5) * CASTLE_TILE;
          stairY = cy * CASTLE_TILE + 2;
          stairDir = ramp.dir;
        }
      }
    }
    expect(stairX).toBeGreaterThan(0);
    // Start on upper half of the sideways stair hugging the northern Tier +1 lip, then descend and step south
    const startX = stairDir === 'W' ? stairX - 8 : stairX + 8;
    const stepX = stairDir === 'W' ? 6 : -6;
    let sx = startX;
    let sy = stairY;
    for (let i = 0; i < 8; i++) {
      const moved = bf.resolveMove(sx, sy, sx + stepX, sy, false, 10);
      sx = moved.x;
      sy = moved.y;
    }
    expect(Math.abs(sx - startX)).toBeGreaterThan(36);
    const stepSouth = bf.resolveMove(sx, sy, sx, sy + 12, false, 10);
    expect(stepSouth.y).toBeGreaterThan(sy + 8);
  });

  it('smoothly corner-slides around braziers and 3D props with zero doodad overlaps across all stages', () => {
    const stages = [
      new CastleTerrain(1600, 1080, { key: 'Master of Puppets', bpm: 168, stageIndex: 0 }),
      new CastleTerrain(CASTLE_HALL_WIDTH, CASTLE_HALL_HEIGHT, { key: 'Hallowed Be Thy Name', bpm: 148, stageIndex: 1 }),
      new CastleTerrain(1600, 1080, { key: 'Master of Puppets', bpm: 168 }, 'citadel', 'castle_dungeon'),
      new CastleTerrain(1600, 1080, { key: 'Holy Wars', bpm: 166 }, 'lava_cross', 'castle_dungeon'),
      new CastleTerrain(1600, 1080, { key: 'Painkiller', bpm: 196 }, 'twin_bastions', 'castle_dungeon'),
      new CastleTerrain(1600, 1080, { key: 'Angel of Death', bpm: 210 }, 'amphitheater', 'castle_dungeon'),
    ];

    for (const ct of stages) {
      for (const b of ct.braziers) {
        for (const pr of ct.props3d) {
          if (pr.nonBlocking || pr.walkableCenter) continue;
          const overlapX = Math.abs(b.x - pr.x) < pr.w * 0.5 + 10;
          const overlapY = Math.abs(b.y - pr.y) < pr.d * 0.5 + 10;
          expect(overlapX && overlapY).toBe(false);
        }
      }
    }

    // Walking cardinally into the off-center edge of a brazier glides around it smoothly
    const bf = stages[0];
    const b = bf.braziers[0];
    let bx = b.x - 24;
    let by = b.y + 8;
    for (let i = 0; i < 18; i++) {
      const m = bf.resolveMove(bx, by, bx + 4, by, false, 10, true);
      bx = m.x;
      by = m.y;
    }
    expect(bx).toBeGreaterThan(b.x + 8);
    expect(by).toBeGreaterThan(b.y + 10);

    // Walking cardinally into the off-center corner of a solid 3D prop slides around it
    const prop = bf.props3d.find((p) => p.kind === 'war_drum')!;
    let px = prop.x - prop.w * 0.5 - 14;
    let py = prop.y + prop.d * 0.5 - 1;
    for (let i = 0; i < 20; i++) {
      const m = bf.resolveMove(px, py, px + 4, py, false, 10, true);
      px = m.x;
      py = m.y;
    }
    expect(px).toBeGreaterThan(prop.x);

    // Walking dead-center into a wide parapet stops cleanly without jitter
    const ct = stages[2];
    const deadCenter = ct.resolveMove(13.5 * CASTLE_TILE, 8.4 * CASTLE_TILE, 13.5 * CASTLE_TILE, 7.0 * CASTLE_TILE, false, 10);
    expect(deadCenter.x).toBeCloseTo(13.5 * CASTLE_TILE, 3);
  });

  it('keeps both ends of every staircase flush and traversable in both directions across all stages and archetypes', () => {
    const seeds = [
      { key: 'Master of Puppets', bpm: 168 },
      { key: 'Iron Man', bpm: 150 },
      { key: 'Painkiller', bpm: 196 },
      { key: 'Holy Wars', bpm: 166 },
    ];
    const maps: CastleTerrain[] = [];
    for (const s of seeds) {
      maps.push(new CastleTerrain(1600, 1080, { ...s, stageIndex: 0 }));
      maps.push(new CastleTerrain(CASTLE_HALL_WIDTH, CASTLE_HALL_HEIGHT, { ...s, stageIndex: 1 }));
      maps.push(new CastleTerrain(1600, 1080, { ...s, stageIndex: 2 }));
    }
    for (const arch of ['citadel', 'lava_cross', 'twin_bastions', 'amphitheater'] as const) {
      maps.push(new CastleTerrain(1600, 1080, { key: 'Master of Puppets', bpm: 168 }, arch, 'castle_dungeon'));
    }

    for (const ct of maps) {
      for (let cy = 1; cy < ct.rows - 1; cy++) {
        for (let cx = 1; cx < ct.cols - 1; cx++) {
          const r = ct.ramps[cy * ct.cols + cx];
          if (!r) continue;
          const [ldx, ldy, hdx, hdy] =
            r.dir === 'N' ? [0, 1, 0, -1] : r.dir === 'S' ? [0, -1, 0, 1] : r.dir === 'W' ? [1, 0, -1, 0] : [-1, 0, 1, 0];
          const lowIdx = (cy + ldy) * ct.cols + (cx + ldx);
          const highIdx = (cy + hdy) * ct.cols + (cx + hdx);

          if (ct.ramps[lowIdx]?.dir !== r.dir) {
            const lowT = ct.bridges[lowIdx] === 1 ? 0 : ct.tiers[lowIdx];
            expect(lowT).toBe(r.from);
            const x0 = (cx + ldx + 0.5) * CASTLE_TILE;
            const y0 = (cy + ldy + 0.5) * CASTLE_TILE;
            const x1 = (cx + 0.5) * CASTLE_TILE;
            const y1 = (cy + 0.5) * CASTLE_TILE;
            const bx0 = x0 + (x1 - x0) * 0.45;
            const by0 = y0 + (y1 - y0) * 0.45;
            const bx1 = x0 + (x1 - x0) * 0.55;
            const by1 = y0 + (y1 - y0) * 0.55;
            expect(ct.canMove(bx0, by0, bx1, by1, false, 10)).toBe(true);
            expect(ct.canMove(bx1, by1, bx0, by0, false, 10)).toBe(true);
          }
          if (ct.ramps[highIdx]?.dir !== r.dir) {
            const highT = ct.bridges[highIdx] === 1 ? 0 : ct.tiers[highIdx];
            expect(highT).toBe(r.to);
            const x0 = (cx + 0.5) * CASTLE_TILE;
            const y0 = (cy + 0.5) * CASTLE_TILE;
            const x1 = (cx + hdx + 0.5) * CASTLE_TILE;
            const y1 = (cy + hdy + 0.5) * CASTLE_TILE;
            const bx0 = x0 + (x1 - x0) * 0.45;
            const by0 = y0 + (y1 - y0) * 0.45;
            const bx1 = x0 + (x1 - x0) * 0.55;
            const by1 = y0 + (y1 - y0) * 0.55;
            expect(ct.canMove(bx0, by0, bx1, by1, false, 10)).toBe(true);
            expect(ct.canMove(bx1, by1, bx0, by0, false, 10)).toBe(true);
          }
        }
      }
    }
  });
});
