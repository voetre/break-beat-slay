import type {
  CastleLayoutArchetype,
  CastleRamp,
  CastleStageTheme,
  StageBuilders,
} from '../CastleTerrain';

export interface NeonTokyoLayoutContext {
  cols: number;
  rows: number;
  stage: CastleStageTheme;
  archetype: CastleLayoutArchetype;
  layoutSeed: number;
  bridges: Uint8Array;
  ramps: Array<CastleRamp | null>;
  builders: StageBuilders;
}

/**
 * 100% bespoke Neon Tokyo Pass 4 layouts across all 3 stages and all 4 rooftop
 * archetypes. Zero castle geometry and zero `carpet_runner` spans.
 * Braziers are always placed in order: 4 warm lights first (indices 0-3),
 * then 4 cool neon bollards (indices 4-7).
 */
export function buildNeonTokyoTerrain(ctx: NeonTokyoLayoutContext): void {
  const { stage } = ctx;
  if (stage === 'battlefield') {
    buildHiddenCityShrine(ctx);
    return;
  }
  if (stage === 'castle_hall') {
    buildTowerStreetPlaza(ctx);
    return;
  }
  buildSkylineHelipadGarden(ctx);
}

// =============================================================================
// Stage 1: HIDDEN CITY SHRINE (battlefield)
// Torii approach over arched vermilion bridges across a dark canal (mode 5)
// to a raised shrine dais with a second torii, sakura groves, stone lanterns,
// festival stalls, and cheeky edge vending machines.
// =============================================================================
function buildHiddenCityShrine(ctx: NeonTokyoLayoutContext): void {
  const { cols: C, rows: R, layoutSeed, builders } = ctx;
  const { setRect, setRamp, setBridge, addBrazier, addTorch, addProp3D } = builders;
  const twinPonds = (layoutSeed & 1) === 1;

  // Base tier 0 precinct & stone sando promenade
  setRect(0, 0, C - 1, R - 1, 0);

  // Centered raised Shrine Sanctum Dais (tier +1) with flush 4-wide north stairs at x 16-19, row 8
  setRect(10, 2, 25, 7, 1);
  for (let x = 16; x <= 19; x++) {
    setRect(x, 8, x, 8, 1);
    setRamp(x, 8, 0, 1, 'N'); // low y=9 (tier 0) -> high y=7 (tier 1)
  }

  // Centered Shrine Hall focal structure on flat Tier +1 dais tiles, clear of row 8 stairs
  addProp3D('shrine_hall', 17.5, 3.8, 112, 44, 64);

  // Shared dais framing: 2 sakura trees, 2 garden planters, wall lanterns
  addProp3D('sakura_tree', 12.0, 4.5, 24, 24, 68);
  addProp3D('sakura_tree', 23.0, 4.5, 24, 24, 68);
  addProp3D('garden_planter', 12.5, 6.2, 36, 18, 18);
  addProp3D('garden_planter', 22.5, 6.2, 36, 18, 18);
  addTorch(14.0, 2.0, 38);
  addTorch(21.0, 2.0, 38);

  if (!twinPonds) {
    // --- Variant A: Front Koi Canal ---
    setRect(1, 16, 34, 18, -2); // horizontal koi canal (mode 5)

    // 3 arched vermilion bridges across rows 16-18
    for (let x = 6; x <= 8; x++) {
      for (let y = 16; y <= 18; y++) setBridge(x, y);
    }
    for (let x = 16; x <= 19; x++) {
      for (let y = 16; y <= 18; y++) setBridge(x, y);
    }
    for (let x = 27; x <= 29; x++) {
      for (let y = 16; y <= 18; y++) setBridge(x, y);
    }

    // Two flat-grounded walkable torii gates strictly on flat Tier 0 flagstones (spawn 18,13 clear)
    addProp3D('torii_arch', 17.5, 20.5, 128, 16, 80, true);
    addProp3D('torii_arch', 17.5, 10.2, 128, 16, 80, true);

    // Remaining 4 sakura trees (6 total)
    addProp3D('sakura_tree', 7.0, 10.5, 24, 24, 68);
    addProp3D('sakura_tree', 28.0, 10.5, 24, 24, 68);
    addProp3D('sakura_tree', 6.0, 21.0, 24, 24, 68);
    addProp3D('sakura_tree', 29.0, 21.0, 24, 24, 68);

    // 2 courtyard garden planters (4 total)
    addProp3D('garden_planter', 12.5, 11.5, 36, 18, 18);
    addProp3D('garden_planter', 22.5, 11.5, 36, 18, 18);

    // 2 festival yatai stalls on the south promenade
    addProp3D('yatai_stall', 11.5, 22.4, 48, 30, 44);
    addProp3D('yatai_stall', 23.5, 22.4, 48, 30, 44);

    // 2 edge vending machines tucked against SW / SE edges
    addProp3D('vending_machine', 2.2, 22.8, 20, 14, 32);
    addProp3D('vending_machine', 32.8, 22.8, 20, 14, 32);

    // 6 non-blocking chochin lanterns over bridges and torii approach
    addProp3D('chochin_lantern', 7.0, 17.0, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 17.5, 17.0, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 28.0, 17.0, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 17.5, 20.5, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 17.5, 10.2, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 17.5, 6.2, 12, 12, 18, false, true);

    // 4 warm stone toro lanterns FIRST (lights 0-3)
    addBrazier(14.8, 15.0);
    addBrazier(20.2, 15.0);
    addBrazier(14.5, 9.0);
    addBrazier(20.5, 9.0);

    // 4 cool neon bollards SECOND (lights 4-7)
    addBrazier(3.0, 9.0);
    addBrazier(32.0, 9.0);
    addBrazier(3.2, 20.5);
    addBrazier(31.8, 20.5);
  } else {
    // --- Variant B: Twin Flanking Koi Ponds ---
    setRect(7, 9, 10, 18, -2); // west koi pond (mode 5)
    setRect(25, 9, 28, 18, -2); // east koi pond (mode 5)

    // Arched vermilion bridges at y 11-12 and y 16-17 on both ponds
    for (const [y0, y1] of [
      [11, 12],
      [16, 17],
    ] as const) {
      for (let y = y0; y <= y1; y++) {
        for (let x = 7; x <= 10; x++) setBridge(x, y);
        for (let x = 25; x <= 28; x++) setBridge(x, y);
      }
    }

    // Two flat-grounded walkable torii gates strictly on flat Tier 0 flagstones (spawn 18,13 clear)
    addProp3D('torii_arch', 17.5, 20.2, 128, 16, 80, true);
    addProp3D('torii_arch', 17.5, 10.2, 128, 16, 80, true);

    // Remaining 4 sakura trees framing outer pond edges & south promenade (6 total)
    addProp3D('sakura_tree', 4.0, 11.5, 24, 24, 68);
    addProp3D('sakura_tree', 31.0, 11.5, 24, 24, 68);
    addProp3D('sakura_tree', 5.0, 21.0, 24, 24, 68);
    addProp3D('sakura_tree', 30.0, 21.0, 24, 24, 68);

    // 2 sando garden planters flanking central causeway (4 total)
    addProp3D('garden_planter', 13.0, 14.2, 36, 18, 18);
    addProp3D('garden_planter', 22.0, 14.2, 36, 18, 18);

    // 2 festival yatai stalls on the south promenade
    addProp3D('yatai_stall', 11.5, 22.4, 48, 30, 44);
    addProp3D('yatai_stall', 23.5, 22.4, 48, 30, 44);

    // 2 edge vending machines tucked against west / east city edges
    addProp3D('vending_machine', 2.2, 18.0, 20, 14, 32);
    addProp3D('vending_machine', 32.8, 18.0, 20, 14, 32);

    // 6 non-blocking chochin lanterns over bridges and torii approach
    addProp3D('chochin_lantern', 8.5, 11.5, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 26.5, 11.5, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 8.5, 16.5, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 26.5, 16.5, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 17.5, 20.2, 12, 12, 18, false, true);
    addProp3D('chochin_lantern', 17.5, 10.2, 12, 12, 18, false, true);

    // 4 warm stone toro lanterns FIRST (lights 0-3)
    addBrazier(14.5, 9.0);
    addBrazier(20.5, 9.0);
    addBrazier(13.0, 18.5);
    addBrazier(22.0, 18.5);

    // 4 cool neon bollards SECOND (lights 4-7)
    addBrazier(3.5, 6.5);
    addBrazier(31.5, 6.5);
    addBrazier(3.2, 22.5);
    addBrazier(31.8, 22.5);
  }
}

// =============================================================================
// Stage 2: TOWER STREET PLAZA (castle_hall)
// Outdoor granite forecourt at the foot of the Shinjuku tower.
// ZERO chasm (all tiers >= 0), NO torii, wide entrance steps up to lobby terrace.
// =============================================================================
function buildTowerStreetPlaza(ctx: NeonTokyoLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, addPillar, addBrazier, addTorch, addProp3D } = builders;

  // ZERO chasm: outdoor granite plaza at tier 0
  setRect(0, 0, C - 1, R - 1, 0);

  // North lobby terrace (tier +1)
  setRect(2, 1, 33, 5, 1);

  // Framed W & E covered arcade walkways (tier +1) to keep the plaza compact
  setRect(0, 1, 3, R - 2, 1);
  setRect(C - 4, 1, C - 1, R - 2, 1);
  for (let y = 11; y <= 14; y++) {
    setRamp(3, y, 0, 1, 'W'); // low x=4 (tier 0), high x=2 (tier 1)
    setRamp(C - 4, y, 0, 1, 'E'); // low x=31 (tier 0), high x=33 (tier 1)
  }

  // Grand entrance steps spanning x 11-24, row 6 (low y=7 tier 0 -> high y=5 tier 1)
  for (let x = 11; x <= 24; x++) {
    setRect(x, 6, x, 6, 1);
    setRamp(x, 6, 0, 1, 'N');
  }

  // 4 fluted concrete lobby columns on the upper terrace
  addPillar(6, 3, 'column');
  addPillar(13, 3, 'column');
  addPillar(22, 3, 'column');
  addPillar(29, 3, 'column');

  // 6 garden planter beds (36x18x18, solid), clear of spawn & stair landings
  addProp3D('garden_planter', 7.5, 10.0, 36, 18, 18);
  addProp3D('garden_planter', 27.5, 10.0, 36, 18, 18);
  addProp3D('garden_planter', 11.0, 15.0, 36, 18, 18);
  addProp3D('garden_planter', 24.0, 15.0, 36, 18, 18);
  addProp3D('garden_planter', 7.5, 19.0, 36, 18, 18);
  addProp3D('garden_planter', 27.5, 19.0, 36, 18, 18);

  // 2 street sakura accents
  addProp3D('sakura_tree', 6.0, 22.5, 24, 24, 68);
  addProp3D('sakura_tree', 29.0, 22.5, 24, 24, 68);

  // 4 street lamps
  addProp3D('street_lamp', 13.0, 9.5, 10, 10, 64);
  addProp3D('street_lamp', 22.0, 9.5, 10, 10, 64);
  addProp3D('street_lamp', 13.0, 18.0, 10, 10, 64);
  addProp3D('street_lamp', 22.0, 18.0, 10, 10, 64);

  // 2 vending machines on raised covered side walkways
  addProp3D('vending_machine', 1.8, 8.5, 20, 14, 32);
  addProp3D('vending_machine', 33.2, 8.5, 20, 14, 32);

  // 4 arcade cabs under W/E side awnings (tier +1)
  addProp3D('arcade_cab', 1.7, 17.0, 18, 22, 32);
  addProp3D('arcade_cab', 1.7, 19.5, 18, 22, 32);
  addProp3D('arcade_cab', 33.3, 17.0, 18, 22, 32);
  addProp3D('arcade_cab', 33.3, 19.5, 18, 22, 32);

  // 1 ramen cart yatai stall
  addProp3D('yatai_stall', 17.5, 21.5, 48, 30, 44);

  // 2 neon billboards at south terrace corners
  addProp3D('neon_billboard', 2.0, 23.0, 18, 18, 112);
  addProp3D('neon_billboard', 33.0, 23.0, 18, 18, 112);

  // 4 non-blocking chochin lanterns near ramen cart & forecourt
  addProp3D('chochin_lantern', 13.0, 9.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 22.0, 9.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 17.5, 20.0, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 17.5, 23.0, 12, 12, 18, false, true);

  addTorch(10.0, 1.0, 44);
  addTorch(25.0, 1.0, 44);

  // 4 warm lantern posts FIRST (lights 0-3), well clear of grand & side stair landings
  addBrazier(8.5, 7.5);
  addBrazier(26.5, 7.5);
  addBrazier(9.5, 15.5);
  addBrazier(25.5, 15.5);

  // 4 cool neon bollards SECOND (lights 4-7)
  addBrazier(5.5, 9.0);
  addBrazier(29.5, 9.0);
  addBrazier(14.5, 23.0);
  addBrazier(20.5, 23.0);
}

// =============================================================================
// Stage 3: SKYLINE HELIPAD GARDEN (castle_dungeon) — 4 rooftop archetypes
// Chasm mode 6: dizzying rooftop drop to the glowing street canyons far below.
// Every archetype guarantees a flat, ramp-free >= 6x6 spawn pad for the H pad.
// =============================================================================
function buildSkylineHelipadGarden(ctx: NeonTokyoLayoutContext): void {
  switch (ctx.archetype) {
    case 'citadel':
      buildHelipadGardenTower(ctx);
      break;
    case 'lava_cross':
      buildTwinSkyGardenTowers(ctx);
      break;
    case 'twin_bastions':
      buildTwinGardenWings(ctx);
      break;
    case 'amphitheater':
      buildSkyDeckRingGarden(ctx);
      break;
  }
}

/** `citadel`: Helipad Garden Tower + 6 satellite roofs joined by steel skywalks. */
function buildHelipadGardenTower(ctx: NeonTokyoLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, setBridge, addParapet, addBrazier, addProp3D } = builders;

  // Full-grid rooftop drop to the street far below (mode 6)
  setRect(0, 0, C - 1, R - 1, -2);

  // Main tower roof (tier 0)
  setRect(10, 5, 25, 20, 0);

  // Central raised helipad (tier +1, flat ramp-free interior 8x8 >= 6x6, spawn 18,13)
  setRect(13, 8, 22, 17, 1);

  // 4-wide flush ramps on all 4 sides of the helipad
  for (let x = 16; x <= 19; x++) {
    setRamp(x, 8, 0, 1, 'S'); // low y=7 (0), high y=9 (1)
    setRamp(x, 17, 0, 1, 'N'); // low y=18 (0), high y=16 (1)
  }
  for (let y = 11; y <= 14; y++) {
    setRamp(13, y, 0, 1, 'E'); // low x=12 (0), high x=14 (1)
    setRamp(22, y, 0, 1, 'W'); // low x=23 (0), high x=21 (1)
  }

  // Six satellite building roofs (tier 0) separated by 3-tile void canyons (x 7-9, 26-28)
  setRect(1, 2, 6, 7, 0);
  setRect(29, 2, 34, 7, 0);
  setRect(1, 11, 6, 14, 0);
  setRect(29, 11, 34, 14, 0);
  setRect(1, 18, 6, 23, 0);
  setRect(29, 18, 34, 23, 0);

  // Six E-W steel skywalks across the 3-tile canyons
  for (const [y0, y1] of [
    [5, 7],
    [12, 13],
    [18, 20],
  ] as const) {
    for (let y = y0; y <= y1; y++) {
      for (let x = 7; x <= 9; x++) setBridge(x, y);
      for (let x = 26; x <= 28; x++) setBridge(x, y);
    }
  }

  // Short 3-tile guard rails on N corners only (clear of skywalk landings)
  addParapet(11, 5, 13, 5, 0, 16, 'x');
  addParapet(22, 5, 24, 5, 0, 16, 'x');

  // Garden ring around helipad: 4 planters (24x24x18) + 2 north sakura trees
  addProp3D('garden_planter', 11.2, 9.2, 24, 24, 18);
  addProp3D('garden_planter', 23.8, 9.2, 24, 24, 18);
  addProp3D('garden_planter', 11.2, 18.8, 24, 24, 18);
  addProp3D('garden_planter', 23.8, 18.8, 24, 24, 18);
  addProp3D('sakura_tree', 11.2, 6.2, 24, 24, 68);
  addProp3D('sakura_tree', 23.8, 6.2, 24, 24, 68);

  // NW & NE garden terrace satellites: 1 sakura + 1 planter each
  addProp3D('sakura_tree', 2.5, 3.8, 24, 24, 68);
  addProp3D('garden_planter', 5.0, 3.8, 24, 24, 18);
  addProp3D('sakura_tree', 32.5, 3.8, 24, 24, 68);
  addProp3D('garden_planter', 30.0, 3.8, 24, 24, 18);

  // W & E billboard satellites
  addProp3D('neon_billboard', 3.0, 12.5, 18, 18, 112);
  addProp3D('neon_billboard', 32.0, 12.5, 18, 18, 112);

  // SW & SE vendor satellites (16 solid total <= 24)
  addProp3D('vending_machine', 2.6, 19.6, 20, 14, 32);
  addProp3D('yatai_stall', 4.0, 22.0, 48, 30, 44);
  addProp3D('vending_machine', 32.4, 19.6, 20, 14, 32);
  addProp3D('yatai_stall', 31.0, 22.0, 48, 30, 44);

  // 4 non-blocking chochin lanterns over the skywalks
  addProp3D('chochin_lantern', 8.0, 6.0, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 27.0, 6.0, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 8.0, 12.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 27.0, 12.5, 12, 12, 18, false, true);

  // 4 warm stone tōrō lanterns FIRST (lights 0-3) at skywalk landings
  addBrazier(10.5, 7.6);
  addBrazier(24.5, 7.6);
  addBrazier(10.5, 17.6);
  addBrazier(24.5, 17.6);

  // 4 cool neon bollards SECOND (lights 4-7), clear of pad ramp landings
  addBrazier(14.2, 7.0);
  addBrazier(20.8, 7.0);
  addBrazier(14.2, 18.5);
  addBrazier(20.8, 18.5);
}

/** `twin_bastions`: Twin Garden Wings + Observation Helipad across deep street canyons. */
function buildTwinGardenWings(ctx: NeonTokyoLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, setBridge, addParapet, addBrazier, addProp3D } = builders;

  // Outer void drop to street (mode 6): rows 0-4 and 21-25 stay void across full width
  setRect(0, 0, C - 1, R - 1, -2);

  // Centre observation roof (tier 0)
  setRect(12, 5, 23, 20, 0);

  // Raised observation helipad (tier +1, flat ramp-free interior 8x6 >= 6x6, spawn 18,13)
  setRect(14, 9, 21, 16, 1);
  for (let x = 16; x <= 19; x++) {
    setRamp(x, 9, 0, 1, 'S'); // low y=8 (0), high y=10 (1)
    setRamp(x, 16, 0, 1, 'N'); // low y=17 (0), high y=15 (1)
  }

  // W and E garden + billboard wings (tier +1) across 3-tile void canyons (x 9-11, 24-26)
  setRect(2, 5, 8, 19, 1);
  setRect(27, 5, 33, 19, 1);

  // Two steel skywalks per canyon (rows 7-8 and 16-17) with flush ramps on wing edge
  for (const [y0, y1] of [
    [7, 8],
    [16, 17],
  ] as const) {
    for (let y = y0; y <= y1; y++) {
      for (let x = 9; x <= 11; x++) setBridge(x, y);
      for (let x = 24; x <= 26; x++) setBridge(x, y);
      setRamp(8, y, 0, 1, 'W'); // low x=9 (bridge 0), high x=7 (west wing 1)
      setRamp(27, y, 0, 1, 'E'); // low x=26 (bridge 0), high x=28 (east wing 1)
    }
  }

  // Short 3-tile guard rails on north wing corners
  addParapet(2, 5, 4, 5, 1, 16, 'x');
  addParapet(31, 5, 33, 5, 1, 16, 'x');

  // West wing contents: 1 billboard, 2 sakura, 2 planters, 1 vending machine
  addProp3D('neon_billboard', 5.0, 12.5, 18, 18, 112);
  addProp3D('sakura_tree', 4.0, 6.2, 24, 24, 68);
  addProp3D('sakura_tree', 4.0, 18.2, 24, 24, 68);
  addProp3D('garden_planter', 6.2, 6.4, 36, 18, 18);
  addProp3D('garden_planter', 6.2, 18.0, 36, 18, 18);
  addProp3D('vending_machine', 3.2, 12.5, 20, 14, 32);

  // East wing contents: 1 billboard, 2 sakura, 2 planters, 1 vending machine
  addProp3D('neon_billboard', 30.0, 12.5, 18, 18, 112);
  addProp3D('sakura_tree', 31.0, 6.2, 24, 24, 68);
  addProp3D('sakura_tree', 31.0, 18.2, 24, 24, 68);
  addProp3D('garden_planter', 28.8, 6.4, 36, 18, 18);
  addProp3D('garden_planter', 28.8, 18.0, 36, 18, 18);
  addProp3D('vending_machine', 31.8, 12.5, 20, 14, 32);

  // Centre roof: 2 planters + 2 street lamps (16 solid total <= 24)
  addProp3D('garden_planter', 13.5, 6.8, 24, 24, 18);
  addProp3D('garden_planter', 21.5, 6.8, 24, 24, 18);
  addProp3D('street_lamp', 13.5, 19.2, 10, 10, 64);
  addProp3D('street_lamp', 21.5, 19.2, 10, 10, 64);

  // 4 non-blocking chochin lanterns over skywalks
  addProp3D('chochin_lantern', 10.0, 7.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 25.0, 7.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 10.0, 16.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 25.0, 16.5, 12, 12, 18, false, true);

  // 4 warm stone tōrō lanterns FIRST (lights 0-3)
  addBrazier(12.6, 7.5);
  addBrazier(22.4, 7.5);
  addBrazier(12.6, 16.5);
  addBrazier(22.4, 16.5);

  // 4 cool neon bollards SECOND (lights 4-7)
  addBrazier(15.0, 8.2);
  addBrazier(20.0, 8.2);
  addBrazier(15.0, 17.6);
  addBrazier(20.0, 17.6);
}

/** `lava_cross`: Twin Sky-Garden Towers spanning the vertical street canyon. */
function buildTwinSkyGardenTowers(ctx: NeonTokyoLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, setBridge, addParapet, addBrazier, addProp3D } = builders;

  // Outer void (mode 6)
  setRect(0, 0, C - 1, R - 1, -2);

  // West & east tower roofs (tier +1)
  setRect(1, 2, 12, 23, 1);
  setRect(23, 2, 34, 23, 1);

  // Central helipad island (tier 0, flat 6x6 >= 6x6 holding spawn 18,13)
  setRect(15, 10, 20, 15, 0);

  // Two long sky-walk bridges E-W at rows 5-7 and 18-20 (cols 13-22)
  for (const [y0, y1] of [
    [5, 7],
    [18, 20],
  ] as const) {
    for (let y = y0; y <= y1; y++) {
      for (let x = 13; x <= 22; x++) setBridge(x, y);
      setRamp(12, y, 0, 1, 'W'); // low x=13 (bridge 0), high x=11 (west roof 1)
      setRamp(23, y, 0, 1, 'E'); // low x=22 (bridge 0), high x=24 (east roof 1)
    }
  }

  // Wide 4-tile bridges from central helipad island to both towers at rows 11-14
  for (let y = 11; y <= 14; y++) {
    for (let x = 13; x <= 14; x++) setBridge(x, y);
    for (let x = 21; x <= 22; x++) setBridge(x, y);
    setRamp(12, y, 0, 1, 'W');
    setRamp(23, y, 0, 1, 'E');
  }

  // Outer north-edge guard rails (well clear of all canyon stairs & bridge landings)
  addParapet(2, 2, 6, 2, 1, 16, 'x');
  addParapet(29, 2, 33, 2, 1, 16, 'x');

  // West sky-garden tower: 2 sakura, 2 planters, 1 billboard (no torii)
  addProp3D('sakura_tree', 4.0, 7.0, 24, 24, 68);
  addProp3D('sakura_tree', 4.0, 18.0, 24, 24, 68);
  addProp3D('garden_planter', 8.2, 8.5, 24, 24, 18);
  addProp3D('garden_planter', 8.2, 16.5, 24, 24, 18);
  addProp3D('neon_billboard', 3.5, 12.5, 18, 18, 112);

  // East sky-garden tower: 2 sakura, 2 planters, 1 billboard (10 solid total <= 24)
  addProp3D('sakura_tree', 31.0, 7.0, 24, 24, 68);
  addProp3D('sakura_tree', 31.0, 18.0, 24, 24, 68);
  addProp3D('garden_planter', 26.8, 8.5, 24, 24, 18);
  addProp3D('garden_planter', 26.8, 16.5, 24, 24, 18);
  addProp3D('neon_billboard', 31.5, 12.5, 18, 18, 112);

  // 4 non-blocking chochin lanterns over the canyon
  addProp3D('chochin_lantern', 17.5, 6.0, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 17.5, 19.0, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 13.5, 12.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 21.5, 12.5, 12, 12, 18, false, true);

  // 4 warm stone tōrō lanterns FIRST (lights 0-3), on solid tower roofs clear of bridges/landings
  addBrazier(10.0, 4.0);
  addBrazier(25.0, 4.0);
  addBrazier(10.0, 21.0);
  addBrazier(25.0, 21.0);

  // 4 cool neon bollards SECOND (lights 4-7)
  addBrazier(7.0, 12.5);
  addBrazier(28.0, 12.5);
  addBrazier(7.0, 3.2);
  addBrazier(28.0, 21.8);
}

/** `amphitheater`: Sky-Deck Ring Garden surrounding a sunken void moat & central helipad. */
function buildSkyDeckRingGarden(ctx: NeonTokyoLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, setBridge, addParapet, addBrazier, addProp3D } = builders;

  // Outer void (mode 6)
  setRect(0, 0, C - 1, R - 1, -2);

  // Outer elevated ring road (tier +1)
  setRect(3, 3, 32, 22, 1);

  // Inner void moat (tier -2)
  setRect(7, 7, 28, 18, -2);

  // Central tier 0 helipad plaza (16x8 >= 6x6 holding spawn 18,13)
  setRect(10, 9, 25, 16, 0);

  // 4 cardinal bridges across the void moat with flush ramps up onto the ring road
  for (let x = 16; x <= 19; x++) {
    for (let y = 7; y <= 8; y++) setBridge(x, y);
    setRamp(x, 6, 0, 1, 'N'); // low y=7 (bridge 0), high y=5 (ring 1)

    for (let y = 17; y <= 18; y++) setBridge(x, y);
    setRamp(x, 19, 0, 1, 'S'); // low y=18 (bridge 0), high y=20 (ring 1)
  }
  for (let y = 11; y <= 14; y++) {
    for (let x = 7; x <= 9; x++) setBridge(x, y);
    setRamp(6, y, 0, 1, 'W'); // low x=7 (bridge 0), high x=5 (ring 1)

    for (let x = 26; x <= 28; x++) setBridge(x, y);
    setRamp(29, y, 0, 1, 'E'); // low x=28 (bridge 0), high x=30 (ring 1)
  }

  // Steel guard rails along outer ring void edges
  addParapet(3, 3, 32, 3, 1, 16, 'x');
  addParapet(3, 22, 32, 22, 1, 16, 'x');

  // Ring corners carry 4 garden planters (24x24x18) and 2 sakura trees
  addProp3D('garden_planter', 5.0, 5.0, 24, 24, 18);
  addProp3D('garden_planter', 30.0, 5.0, 24, 24, 18);
  addProp3D('garden_planter', 5.0, 20.0, 24, 24, 18);
  addProp3D('garden_planter', 30.0, 20.0, 24, 24, 18);
  addProp3D('sakura_tree', 9.5, 4.8, 24, 24, 68);
  addProp3D('sakura_tree', 25.5, 20.5, 24, 24, 68);

  // Billboards moved to the ring midpoints
  addProp3D('neon_billboard', 12.5, 4.8, 18, 18, 112);
  addProp3D('neon_billboard', 22.5, 4.8, 18, 18, 112);
  addProp3D('neon_billboard', 12.5, 20.8, 18, 18, 112);
  addProp3D('neon_billboard', 22.5, 20.8, 18, 18, 112);

  // 4 street lamps on central plaza corners (14 solid total <= 24)
  addProp3D('street_lamp', 12.0, 10.5, 10, 10, 64);
  addProp3D('street_lamp', 23.0, 14.5, 10, 10, 64);
  addProp3D('street_lamp', 23.0, 10.5, 10, 10, 64);
  addProp3D('street_lamp', 12.0, 14.5, 10, 10, 64);

  // 4 non-blocking chochin lanterns over the cardinal bridges
  addProp3D('chochin_lantern', 17.5, 7.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 17.5, 17.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 8.0, 12.5, 12, 12, 18, false, true);
  addProp3D('chochin_lantern', 27.0, 12.5, 12, 12, 18, false, true);

  // 4 warm stone tōrō lanterns FIRST (lights 0-3), on ring road clear of moat ramps
  addBrazier(17.5, 3.8);
  addBrazier(17.5, 20.5);
  addBrazier(3.8, 12.5);
  addBrazier(31.2, 12.5);

  // 4 cool neon bollards SECOND (lights 4-7)
  addBrazier(8.0, 4.8);
  addBrazier(27.0, 4.8);
  addBrazier(8.0, 20.5);
  addBrazier(27.0, 20.5);
}
