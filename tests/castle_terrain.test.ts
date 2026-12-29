import { describe, expect, it } from 'vitest';
import { CASTLE_TIER_H, CASTLE_TILE, CastleTerrain, isMetalCastleGenre } from '../src/game/CastleTerrain';

describe('CastleTerrain architectural collision & elevation', () => {
  it('identifies all Metal-family genres for the Obsidian Castle biome', () => {
    expect(isMetalCastleGenre('metal')).toBe(true);
    expect(isMetalCastleGenre('deathmetal')).toBe(true);
    expect(isMetalCastleGenre('techno')).toBe(false);
    expect(isMetalCastleGenre('citypop')).toBe(false);
  });

  it('strictly blocks walking straight up sheer cliff walls from courtyard to north dais', () => {
    const ct = new CastleTerrain(1600, 1080);
    // Col 18, Row 11 is courtyard (Tier 0); Row 10 is sheer North Dais cliff (Tier +1)
    const x = 18.5 * CASTLE_TILE;
    const fromY = 11.3 * CASTLE_TILE;
    const toY = 10.6 * CASTLE_TILE;
    expect(ct.getTierAt(x, fromY)).toBe(0);
    expect(ct.getTierAt(x, toY)).toBe(1);
    expect(ct.canMove(x, fromY, x, toY, false)).toBe(false);

    // resolveMove slides horizontally along the cliff edge without climbing onto Tier +1
    const slid = ct.resolveMove(x, fromY, x + 12, toY, false);
    expect(slid.x).toBe(x + 12);
    expect(slid.y).toBeGreaterThanOrEqual(11 * CASTLE_TILE);
    expect(ct.getTierAt(slid.x, slid.y)).toBe(0);
  });

  it('allows ascending the grand central staircase cleanly from Tier 0 to Tier +1 and Tier +2', () => {
    const ct = new CastleTerrain(1600, 1080);
    // Col 24 is in the 4-tile-wide grand central staircase (cols 23..26, rows 9..10)
    const x = 24.5 * CASTLE_TILE;
    const yCourtyard = 11.1 * CASTLE_TILE;
    const yStairBot = 10.8 * CASTLE_TILE;
    const yStairMid = 10.0 * CASTLE_TILE;
    const yDais = 8.8 * CASTLE_TILE;

    expect(ct.canMove(x, yCourtyard, x, yStairBot, false)).toBe(true);
    expect(ct.canMove(x, yStairBot, x, yStairMid, false)).toBe(true);
    expect(ct.canMove(x, yStairMid, x, yDais, false)).toBe(true);
    expect(ct.sampleHeight(x, yDais)).toBe(CASTLE_TIER_H);

    // Dragon Throne staircase (rows 4..5) reaches Tier +2
    expect(ct.sampleHeight(x, 3.5 * CASTLE_TILE)).toBe(CASTLE_TIER_H * 2);
  });

  it('blocks walking AND dashing into the lava moat while allowing solid bridge traversal', () => {
    const ct = new CastleTerrain(1600, 1080);
    // Left lava moat is cols 8..12, rows 13..26; bridge is rows 18..20
    const xMoat = 10.5 * CASTLE_TILE;
    const yMoat = 15.5 * CASTLE_TILE;
    const xBank = 13.5 * CASTLE_TILE;
    expect(ct.isChasm(xMoat, yMoat)).toBe(true);
    expect(ct.canMove(xBank, yMoat, xMoat, yMoat, false)).toBe(false);
    expect(ct.canMove(xBank, yMoat, xMoat, yMoat, true)).toBe(false);

    // Bridge at row 19 is walkable at z = 0
    const yBridge = 19.5 * CASTLE_TILE;
    expect(ct.isChasm(xMoat, yBridge)).toBe(false);
    expect(ct.sampleHeight(xMoat, yBridge)).toBe(0);
    expect(ct.canMove(xBank, yBridge, xMoat, yBridge, false)).toBe(true);
  });

  it('prevents high-speed dash tunneling through parapets and unsticks blocked positions', () => {
    const ct = new CastleTerrain(1600, 1080);
    // Parapet along North Dais overlook at col 19, row 10.35 (y ~ 347)
    const x = 19.5 * CASTLE_TILE;
    const yOutside = 11.4 * CASTLE_TILE; // courtyard (Tier 0)
    const yAcross = 9.0 * CASTLE_TILE; // 76px dash straight north across parapet + cliff
    const res = ct.resolveMove(x, yOutside, x, yAcross, true, 11);
    expect(res.y).toBeGreaterThan(10.8 * CASTLE_TILE);
    expect(ct.isBlockedAt(res.x, res.y, 11)).toBe(false);

    // Unstick if starting inside a chasm/blocked tile
    const unstuck = ct.resolveMove(10.5 * CASTLE_TILE, 15.5 * CASTLE_TILE, 10.5 * CASTLE_TILE, 15.5 * CASTLE_TILE, false, 11);
    expect(ct.isBlockedAt(unstuck.x, unstuck.y, 11)).toBe(false);
  });

  it('blocks walking into 3D stone tower and 3D architectural prop footprints', () => {
    const ct = new CastleTerrain(1600, 1080);
    const tower = ct.pillars[0];
    expect(ct.canMove(tower.x + 35, tower.y, tower.x + 5, tower.y, false)).toBe(false);
    const prop = ct.props3d.find((p) => !p.walkableCenter && !p.nonBlocking)!;
    expect(ct.isBlockedAt(prop.x, prop.y, 11)).toBe(true);
    expect(ct.canMove(prop.x + 40, prop.y, prop.x, prop.y, true, 11)).toBe(false);
  });

  it('allows walking closely south of pillars and flags entities behind 3D terrain as occluded', () => {
    const ct = new CastleTerrain(1600, 1080);
    // Courtyard column at (17, 14) -> x = 560, y = 464, w = 24, d = 24, h = 44
    const col = ct.pillars.find((p) => p.kind === 'column' && Math.abs(p.x - 17.5 * CASTLE_TILE) < 2)!;
    // Standing 20px south of column center (just outside d/2 + 7 = 19) is walkable and not occluded
    expect(ct.isBlockedAt(col.x, col.y + 20, 11)).toBe(false);
    expect(ct.isOccludedBy3D(col.x, col.y + 20, col.baseZ)).toBe(false);
    // Standing 24px north (behind) the column is occluded by the 3D column
    expect(ct.isOccludedBy3D(col.x, col.y - 24, col.baseZ)).toBe(true);
  });

  it('allows walking cleanly through the center of gothic arches while blocking their stone piers and new 3D props', () => {
    const ct = new CastleTerrain(1600, 1080);
    const arch = ct.props3d.find((p) => p.kind === 'gothic_arch')!;
    expect(arch).toBeDefined();
    expect(ct.isBlockedAt(arch.x, arch.y, 11)).toBe(false);
    expect(ct.isBlockedAt(arch.x - arch.w * 0.5 + 11, arch.y, 11)).toBe(true);
    expect(ct.isBlockedAt(arch.x + arch.w * 0.5 - 11, arch.y, 11)).toBe(true);

    for (const kind of ['statue_knight', 'iron_cage', 'stone_bench'] as const) {
      const prop = ct.props3d.find((p) => p.kind === kind)!;
      expect(prop).toBeDefined();
      expect(ct.isBlockedAt(prop.x, prop.y, 11)).toBe(true);
    }
  });

  it('allows one-way Pokemon-style ledge hopping down onto valid lower terrain but never up cliffs or into lava', () => {
    const ct = new CastleTerrain(1600, 1080);
    // West battlement southern open ledge: col 4, row 27 (Tier +1) -> row 28 (Tier 0)
    const x = 4.5 * CASTLE_TILE;
    const yTop = 27.6 * CASTLE_TILE;
    const yBot = 28.4 * CASTLE_TILE;
    expect(ct.getTierAt(x, yTop)).toBe(1);
    expect(ct.getTierAt(x, yBot)).toBe(0);

    // Player (allowDrop = true) can walk or dash down off the open ledge
    expect(ct.canMove(x, yTop, x, yBot, false, 11, true)).toBe(true);
    expect(ct.canMove(x, yTop, x, yBot, true, 11, true)).toBe(true);
    // Player still cannot climb or dash back UP that cliff
    expect(ct.canMove(x, yBot, x, yTop, false, 11, true)).toBe(false);
    expect(ct.canMove(x, yBot, x, yTop, true, 11, true)).toBe(false);
    // Player still cannot hop down into the lava moat
    expect(ct.canMove(7.5 * CASTLE_TILE, 15.5 * CASTLE_TILE, 10.5 * CASTLE_TILE, 15.5 * CASTLE_TILE, true, 11, true)).toBe(false);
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
    const ct = new CastleTerrain(1600, 1080);
    const clearTiles: Array<[number, number]> = [
      // Grand central staircase bottom (row 11) and top (row 8)
      [23.5, 11.5], [24.5, 11.5], [25.5, 11.5], [26.5, 11.5],
      [23.5, 8.5], [24.5, 8.5], [25.5, 8.5], [26.5, 8.5],
      // Left & right side staircases bottom (row 11) and top (row 8)
      [14.5, 11.5], [15.5, 11.5], [14.5, 8.5], [15.5, 8.5],
      [34.5, 11.5], [35.5, 11.5], [34.5, 8.5], [35.5, 8.5],
      // Dragon Throne staircase top (row 3) and bottom (row 6)
      [23.5, 3.5], [24.5, 3.5], [25.5, 3.5], [26.5, 3.5],
      [23.5, 6.5], [24.5, 6.5], [25.5, 6.5], [26.5, 6.5],
      // West & East bridge staircases & courtyard entrances (rows 18..20)
      [6.5, 18.5], [6.5, 19.5], [6.5, 20.5],
      [13.5, 18.5], [13.5, 19.5], [13.5, 20.5],
      [36.5, 18.5], [36.5, 19.5], [36.5, 20.5],
      [43.5, 18.5], [43.5, 19.5], [43.5, 20.5],
      // SW & SE battlement ledge-hop landing zones
      [4.5, 28.4], [5.5, 28.4], [43.5, 28.4], [44.5, 28.4],
    ];
    for (const [tx, ty] of clearTiles) {
      expect(ct.isBlockedAt(tx * CASTLE_TILE, ty * CASTLE_TILE, 11)).toBe(false);
    }
  });

  it('generates deterministic, distinct Castle layouts per song across all 4 archetypes', () => {
    const a1 = new CastleTerrain(1600, 1080, { key: 'metallica|Master of Puppets', bpm: 168, durationSec: 517, subgenres: ['thrash_metal'] });
    const a2 = new CastleTerrain(1600, 1080, { key: 'metallica|Master of Puppets', bpm: 168, durationSec: 517, subgenres: ['thrash_metal'] });
    const b = new CastleTerrain(1600, 1080, { key: 'judas|Painkiller', bpm: 196, durationSec: 366, subgenres: ['power_metal'] });

    expect(a1.layoutSeed).toBe(a2.layoutSeed);
    expect(a1.archetype).toBe(a2.archetype);
    expect(a1.layoutSeed).not.toBe(b.layoutSeed);

    for (const arch of ['citadel', 'lava_cross', 'twin_bastions', 'amphitheater'] as const) {
      const ct = new CastleTerrain(1600, 1080, { key: `test|${arch}`, bpm: 140 }, arch);
      expect(ct.archetype).toBe(arch);
      // Spawn at world center (800, 540) must always be walkable
      expect(ct.isBlockedAt(800, 540, 11)).toBe(false);
      // Keep prop count lean and ensure ramps/braziers exist
      expect(ct.props3d.filter((p) => !p.nonBlocking).length).toBeLessThanOrEqual(28);
      expect(ct.braziers.length).toBe(8);
      expect(ct.ramps.some((r) => r !== null)).toBe(true);
    }
  });
});
