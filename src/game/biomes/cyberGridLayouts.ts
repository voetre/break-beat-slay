import type {
  CastleLayoutArchetype,
  CastleRamp,
  CastleStageTheme,
  StageBuilders,
} from '../CastleTerrain';

export interface CyberGridLayoutContext {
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
 * 100% bespoke Tron: Legacy / Hyper Light Drifter / Transistor-inspired
 * architecture for the `cyber_grid` biome across all 3 stages and all 4
 * mainframe core archetypes. Zero castle geometry.
 */
export function buildCyberGridTerrain(ctx: CyberGridLayoutContext): void {
  const { stage } = ctx;
  if (stage === 'battlefield') {
    buildDataHighway(ctx);
    return;
  }
  if (stage === 'castle_hall') {
    buildServerVault(ctx);
    return;
  }
  buildMainframeCore(ctx);
}

// =============================================================================
// Stage 1: DATA HIGHWAY (battlefield)
// Deep glowing cyber data-abyss crossed by twin parallel elevated highway decks
// + central interchange junction + 3+ staggered glass light-bridges & ramps.
// =============================================================================
function buildDataHighway(ctx: CyberGridLayoutContext): void {
  const { cols: C, rows: R, layoutSeed, builders } = ctx;
  const { setRect, setRamp, setBridge, addBrazier, addProp3D } = builders;
  const vertical = (layoutSeed & 1) === 1;

  // Deep glowing cyber data-abyss across the arena
  setRect(0, 0, C - 1, R - 1, -2);

  if (!vertical) {
    // --- Horizontal Twin Data Highways ---
    // North & South elevated highway decks (Tier +1)
    setRect(1, 3, C - 2, 6, 1);
    setRect(1, 19, C - 2, 22, 1);

    // Central interchange junction island (Tier 0, safe spawn at 576, 416)
    setRect(12, 10, 23, 16, 0);

    // Central north/south cantilevered glass light-bridges (bridges = 1) + flush ramps
    for (let x = 16; x <= 19; x++) {
      for (let y = 8; y <= 9; y++) setBridge(x, y);
      setRect(x, 7, x, 7, 1);
      setRamp(x, 7, 0, 1, 'N'); // low y=8 (bridge 0), high y=6 (highway 1)

      for (let y = 17; y <= 18; y++) setBridge(x, y);
      setRect(x, 19, x, 19, 1);
      setRamp(x, 19, 0, 1, 'S'); // low y=18 (bridge 0), high y=20 (highway 1)
    }

    // Staggered West & East express bridges linking both highways directly
    const westX = (layoutSeed & 2) === 0 ? 5 : 4;
    const eastX = (layoutSeed & 2) === 0 ? 28 : 29;
    for (const bx0 of [westX, eastX]) {
      for (let x = bx0; x <= bx0 + 2; x++) {
        for (let y = 8; y <= 17; y++) setBridge(x, y);
        setRect(x, 7, x, 7, 1);
        setRamp(x, 7, 0, 1, 'N'); // low y=8 (bridge 0), high y=6 (highway 1)
        setRect(x, 18, x, 18, 1);
        setRamp(x, 18, 0, 1, 'S'); // low y=17 (bridge 0), high y=19 (highway 1)
      }
    }

    // Walk-through laser gates over highway portals
    addProp3D('laser_gate', 10.5, 4.5, 128, 18, 84, true);
    addProp3D('laser_gate', 24.5, 4.5, 128, 18, 84, true);
    addProp3D('laser_gate', 10.5, 20.5, 128, 18, 84, true);
    addProp3D('laser_gate', 24.5, 20.5, 128, 18, 84, true);

    // Seed-driven asymmetry: horizontal mirror flip + per-side rack/mast swap + corner pylon jitter
    const flip = (layoutSeed & 4) !== 0;
    const fx = (tx: number) => (flip ? 35 - tx : tx);
    const swapNW = (layoutSeed & 8) !== 0;
    const swapNE = (layoutSeed & 16) !== 0;
    const jNW = (layoutSeed & 8) !== 0 ? 0.6 : -0.6;
    const jNE = (layoutSeed & 16) !== 0 ? 0.6 : -0.6;
    const jSW = (layoutSeed & 32) !== 0 ? 0.6 : -0.6;
    const jSE = (layoutSeed & 64) !== 0 ? 0.6 : -0.6;

    // 4-prop diagonal S-curve around open center spawn (576, 416)
    addProp3D('holo_pylon', fx(20.8), 11.0, 24, 24, 38);
    addProp3D('data_terminal', fx(13.6), 11.2, 36, 22, 24);
    addProp3D('relay_mast', fx(14.2), 15.0, 20, 20, 68);
    addProp3D('light_barrier', fx(21.4), 14.9, 44, 14, 34);

    // Corner holo_pylon beacons jittered along deck (+/-0.6 tile, clear of braziers)
    addProp3D('holo_pylon', 2.1 + jNW, 3.6, 24, 24, 38);
    addProp3D('holo_pylon', 32.9 + jNE, 3.8, 24, 24, 38);
    addProp3D('holo_pylon', 2.1 + jSW, 21.4, 24, 24, 38);
    addProp3D('holo_pylon', 32.9 + jSE, 21.2, 24, 24, 38);

    // Outer highway racks: swap one per side (west/east) for a tall relay_mast
    if (swapNW) {
      addProp3D('relay_mast', 12.2, 3.5, 20, 20, 68);
      addProp3D('server_rack', 12.2, 21.5, 34, 26, 42);
    } else {
      addProp3D('server_rack', 12.2, 3.5, 34, 26, 42);
      addProp3D('relay_mast', 12.2, 21.5, 20, 20, 68);
    }
    if (swapNE) {
      addProp3D('relay_mast', 22.8, 3.5, 20, 20, 68);
      addProp3D('server_rack', 22.8, 21.5, 34, 26, 42);
    } else {
      addProp3D('server_rack', 22.8, 3.5, 34, 26, 42);
      addProp3D('relay_mast', 22.8, 21.5, 20, 20, 68);
    }

    // Non-blocking floating data_shard accents over abyss cells
    addProp3D('data_shard', 10.0, 10.5, 14, 14, 24, false, true);
    addProp3D('data_shard', 25.0, 14.5, 14, 14, 24, false, true);
    addProp3D('data_shard', 14.2, 8.2, 14, 14, 24, false, true);
    addProp3D('data_shard', 20.8, 17.6, 14, 14, 24, false, true);

    // 8 light nodes (braziers): 4 on solid central island clear of S-curve props + 4 on highway decks
    addBrazier(12.4, 13.0);
    addBrazier(22.6, 13.0);
    addBrazier(17.5, 10.5);
    addBrazier(17.5, 15.2);
    addBrazier(8.8, 5.5);
    addBrazier(26.2, 5.5);
    addBrazier(8.8, 19.5);
    addBrazier(26.2, 19.5);
  } else {
    // --- Vertical Twin Data Highways ---
    // West & East elevated highway decks (Tier +1)
    setRect(3, 2, 7, R - 3, 1);
    setRect(28, 2, 32, R - 3, 1);

    // Central interchange junction island (Tier 0, safe spawn at 576, 416)
    setRect(12, 9, 23, 16, 0);

    // Central west/east cantilevered glass light-bridges + flush ramps
    for (let y = 11; y <= 14; y++) {
      for (let x = 9; x <= 11; x++) setBridge(x, y);
      setRect(8, y, 8, y, 1);
      setRamp(8, y, 0, 1, 'W'); // low x=9 (bridge 0), high x=7 (west highway 1)

      for (let x = 24; x <= 26; x++) setBridge(x, y);
      setRect(27, y, 27, y, 1);
      setRamp(27, y, 0, 1, 'E'); // low x=26 (bridge 0), high x=28 (east highway 1)
    }

    // North & South express bridges linking both highways directly
    const northY = (layoutSeed & 2) === 0 ? 4 : 3;
    const southY = (layoutSeed & 2) === 0 ? 19 : 20;
    for (const by0 of [northY, southY]) {
      for (let y = by0; y <= by0 + 2; y++) {
        for (let x = 9; x <= 26; x++) setBridge(x, y);
        setRect(8, y, 8, y, 1);
        setRamp(8, y, 0, 1, 'W'); // low x=9 (bridge 0), high x=7 (west highway 1)
        setRect(27, y, 27, y, 1);
        setRamp(27, y, 0, 1, 'E'); // low x=26 (bridge 0), high x=28 (east highway 1)
      }
    }

    // Walk-through laser gates
    addProp3D('laser_gate', 5.0, 8.5, 128, 18, 84, true);
    addProp3D('laser_gate', 30.0, 8.5, 128, 18, 84, true);
    addProp3D('laser_gate', 5.0, 17.5, 128, 18, 84, true);
    addProp3D('laser_gate', 30.0, 17.5, 128, 18, 84, true);

    // Seed-driven asymmetry: horizontal mirror flip + per-side rack/mast swap + corner pylon jitter
    const flip = (layoutSeed & 4) !== 0;
    const fx = (tx: number) => (flip ? 35 - tx : tx);
    const swapNW = (layoutSeed & 8) !== 0;
    const swapNE = (layoutSeed & 16) !== 0;
    const jNW = (layoutSeed & 8) !== 0 ? 0.6 : -0.6;
    const jNE = (layoutSeed & 16) !== 0 ? 0.6 : -0.6;
    const jSW = (layoutSeed & 32) !== 0 ? 0.6 : -0.6;
    const jSE = (layoutSeed & 64) !== 0 ? 0.6 : -0.6;

    // 4-prop diagonal S-curve around open center spawn (576, 416)
    addProp3D('holo_pylon', fx(20.6), 10.6, 24, 24, 38);
    addProp3D('data_terminal', fx(14.0), 11.0, 36, 22, 24);
    addProp3D('relay_mast', fx(14.6), 15.2, 20, 20, 68);
    addProp3D('light_barrier', fx(21.0), 15.0, 44, 14, 34);

    // Corner holo_pylon beacons jittered along deck (+/-0.6 tile, clear of braziers)
    addProp3D('holo_pylon', 3.5, 3.1 + jNW, 24, 24, 38);
    addProp3D('holo_pylon', 31.5, 3.1 + jNE, 24, 24, 38);
    addProp3D('holo_pylon', 3.5, 21.9 + jSW, 24, 24, 38);
    addProp3D('holo_pylon', 31.5, 21.9 + jSE, 24, 24, 38);

    // Outer highway racks: swap one per side (west/east) for a tall relay_mast
    addProp3D('server_rack', 4.0, 12.5, 34, 26, 42);
    addProp3D('server_rack', 31.0, 12.5, 34, 26, 42);
    if (swapNW) {
      addProp3D('relay_mast', 6.0, 2.8, 20, 20, 68);
      addProp3D('server_rack', 6.0, 22.2, 34, 26, 42);
    } else {
      addProp3D('server_rack', 6.0, 2.8, 34, 26, 42);
      addProp3D('relay_mast', 6.0, 22.2, 20, 20, 68);
    }
    if (swapNE) {
      addProp3D('relay_mast', 29.0, 2.8, 20, 20, 68);
      addProp3D('server_rack', 29.0, 22.2, 34, 26, 42);
    } else {
      addProp3D('server_rack', 29.0, 2.8, 34, 26, 42);
      addProp3D('relay_mast', 29.0, 22.2, 20, 20, 68);
    }

    // Non-blocking floating data_shard accents over abyss cells
    addProp3D('data_shard', 10.2, 8.0, 14, 14, 24, false, true);
    addProp3D('data_shard', 24.8, 17.0, 14, 14, 24, false, true);
    addProp3D('data_shard', 14.2, 18.0, 14, 14, 24, false, true);
    addProp3D('data_shard', 20.8, 7.6, 14, 14, 24, false, true);

    // 8 light nodes (braziers): 4 on solid central island corners + 4 on highway decks
    addBrazier(13.2, 10.2);
    addBrazier(21.8, 10.2);
    addBrazier(13.2, 14.8);
    addBrazier(21.8, 14.8);
    addBrazier(5.0, 7.2);
    addBrazier(30.0, 7.2);
    addBrazier(5.0, 18.8);
    addBrazier(30.0, 18.8);
  }
}

// =============================================================================
// Stage 2: SERVER VAULT (castle_hall)
// ZERO chasm/abyss. Sunken central cooling floor ringed by 4 symmetrical corner
// server-aisle mezzanines + central north/south aisles with wide flush ramps.
// =============================================================================
function buildServerVault(ctx: CyberGridLayoutContext): void {
  const { cols: C, rows: R, layoutSeed, builders } = ctx;
  const { setRect, setRamp, addBrazier, addProp3D } = builders;

  // ZERO chasm: entire floor starts at Tier 0 (sunken cooling floor)
  setRect(0, 0, C - 1, R - 1, 0);

  // 4 symmetrical corner server-aisle mezzanines (Tier +1, south ends at R-3 = row 23)
  setRect(1, 1, 6, 6, 1);
  setRect(29, 1, 34, 6, 1);
  setRect(1, 19, 6, 23, 1);
  setRect(29, 19, 34, 23, 1);

  // Flush ramps on every corner mezzanine
  for (let x = 3; x <= 4; x++) {
    setRamp(x, 6, 0, 1, 'N'); // low y=7 (0), high y=5 (1)
    setRamp(x, 19, 0, 1, 'S'); // low y=18 (0), high y=20 (1)
  }
  for (let x = 31; x <= 32; x++) {
    setRamp(x, 6, 0, 1, 'N');
    setRamp(x, 19, 0, 1, 'S');
  }

  // Central North & South mainframe aisles (Tier +1, south ends at R-3 = row 23) with wide ramps
  setRect(11, 1, 24, 4, 1);
  setRect(11, 20, 24, 23, 1);
  for (let x = 16; x <= 19; x++) {
    setRamp(x, 4, 0, 1, 'N'); // low y=5 (0), high y=3 (1)
    setRamp(x, 20, 0, 1, 'S'); // low y=19 (0), high y=21 (1)
  }

  // Server rack aisles on corner mezzanines (8 solid)
  addProp3D('server_rack', 2.0, 2.0, 34, 26, 42);
  addProp3D('server_rack', 4.8, 2.0, 34, 26, 42);
  addProp3D('server_rack', 30.2, 2.0, 34, 26, 42);
  addProp3D('server_rack', 33.0, 2.0, 34, 26, 42);
  addProp3D('server_rack', 2.0, 22.0, 34, 26, 42);
  addProp3D('server_rack', 4.8, 22.0, 34, 26, 42);
  addProp3D('server_rack', 30.2, 22.0, 34, 26, 42);
  addProp3D('server_rack', 33.0, 22.0, 34, 26, 42);

  // Central North/South vault terminals & racks (6 solid)
  addProp3D('data_terminal', 13.0, 2.2, 36, 22, 24);
  addProp3D('data_terminal', 22.0, 2.2, 36, 22, 24);
  addProp3D('data_terminal', 13.0, 22.2, 36, 22, 24);
  addProp3D('data_terminal', 22.0, 22.2, 36, 22, 24);
  addProp3D('server_rack', 17.5, 1.8, 34, 26, 42);
  addProp3D('server_rack', 17.5, 22.5, 34, 26, 42);

  // Cooling floor holo pylons, tactical light barriers & relay_mast accents (8 solid — total 22 solid <= 24)
  addProp3D('holo_pylon', 10.5, 9.0, 24, 24, 38);
  addProp3D('holo_pylon', 24.5, 9.0, 24, 24, 38);
  addProp3D('holo_pylon', 10.5, 16.5, 24, 24, 38);
  addProp3D('holo_pylon', 24.5, 16.5, 24, 24, 38);
  addProp3D('light_barrier', 12.8, 12.8, 44, 14, 34);
  addProp3D('light_barrier', 22.2, 12.8, 44, 14, 34);
  const vaultFlip = (layoutSeed & 2) !== 0;
  addProp3D('relay_mast', vaultFlip ? 29.2 : 5.8, 4.2, 20, 20, 68);
  addProp3D('relay_mast', vaultFlip ? 5.5 : 29.5, 20.4, 20, 20, 68);

  // Non-blocking floating data_shard accents
  addProp3D('data_shard', 8.8, 5.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 26.2, 5.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 8.8, 19.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 26.2, 19.5, 14, 14, 24, false, true);

  // Walk-through laser gates framing central cooling lane
  addProp3D('laser_gate', 17.5, 7.5, 128, 18, 84, true);
  addProp3D('laser_gate', 17.5, 18.0, 128, 18, 84, true);

  // 8 light nodes (braziers): 4 flanking corner mezzanine ramps + 4 on cooling floor
  addBrazier(6.5, 7.2);
  addBrazier(28.5, 7.2);
  addBrazier(6.5, 18.0);
  addBrazier(28.5, 18.0);
  addBrazier(8.5, 12.8);
  addBrazier(26.5, 12.8);
  addBrazier(15.0, 12.8);
  addBrazier(20.0, 12.8);
}

// =============================================================================
// Stage 3: LASER MAINFRAME CORE (castle_dungeon) — 4 bespoke cyber archetypes
// =============================================================================
function buildMainframeCore(ctx: CyberGridLayoutContext): void {
  switch (ctx.archetype) {
    case 'citadel':
      buildOctagonalDiscArena(ctx);
      break;
    case 'lava_cross':
      buildFloatingServerIslands(ctx);
      break;
    case 'twin_bastions':
      buildTwinMegastructures(ctx);
      break;
    case 'amphitheater':
      buildMainframeReactor(ctx);
      break;
  }
}

/** `citadel`: Game Grid Octagonal Disc Arena surrounded by data-abyss & outer catwalk. */
function buildOctagonalDiscArena(ctx: CyberGridLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, setBridge, addBrazier, addProp3D } = builders;

  setRect(0, 0, C - 1, R - 1, -2);

  // Outer octagonal catwalk ring (Tier +1, south ends at R-3 = row 23 for clean south fade)
  for (let y = 1; y <= R - 3; y++) {
    for (let x = 1; x <= C - 2; x++) {
      const dx = Math.abs(x - 17.5);
      const dy = Math.abs(y - 12.5);
      const manhattan = dx + dy;
      if (dx <= 16.5 && dy <= 11.5 && manhattan <= 23.5) {
        setRect(x, y, x, y, 1);
      }
    }
  }
  // Hollow inner octagonal data-abyss ring (Tier -2)
  for (let y = 3; y <= R - 4; y++) {
    for (let x = 4; x <= C - 5; x++) {
      const dx = Math.abs(x - 17.5);
      const dy = Math.abs(y - 12.5);
      if (dx <= 12.5 && dy <= 8.5 && dx + dy <= 17.0) {
        setRect(x, y, x, y, -2);
      }
    }
  }

  // Central octagonal combat plate (Tier 0, safe spawn at 576, 416)
  for (let y = 8; y <= 17; y++) {
    for (let x = 12; x <= 23; x++) {
      const dx = Math.abs(x - 17.5);
      const dy = Math.abs(y - 12.5);
      if (dx + dy <= 8.5) {
        setRect(x, y, x, y, 0);
      }
    }
  }

  // 4 cardinal light-bridges (bridges = 1) + flush ramps up onto outer catwalk (Tier +1)
  for (let x = 16; x <= 19; x++) {
    for (let y = 4; y <= 7; y++) setBridge(x, y);
    setRect(x, 3, x, 3, 1);
    setRamp(x, 3, 0, 1, 'N'); // low y=4 (bridge 0), high y=2 (catwalk 1)

    for (let y = 18; y <= 21; y++) setBridge(x, y);
    setRect(x, 22, x, 22, 1);
    setRamp(x, 22, 0, 1, 'S'); // low y=21 (bridge 0), high y=23 (catwalk 1)
  }
  for (let y = 11; y <= 14; y++) {
    for (let x = 5; x <= 11; x++) setBridge(x, y);
    setRect(4, y, 4, y, 1);
    setRamp(4, y, 0, 1, 'W'); // low x=5 (bridge 0), high x=3 (catwalk 1)

    for (let x = 24; x <= 30; x++) setBridge(x, y);
    setRect(31, y, 31, y, 1);
    setRamp(31, y, 0, 1, 'E'); // low x=30 (bridge 0), high x=32 (catwalk 1)
  }

  // Walk-through laser gates
  addProp3D('laser_gate', 17.5, 8.8, 128, 18, 84, true);
  addProp3D('laser_gate', 17.5, 16.2, 128, 18, 84, true);

  // Flanking holo pylons & outer catwalk hardware (14 solid props)
  addProp3D('holo_pylon', 14.2, 10.2, 24, 24, 38);
  addProp3D('holo_pylon', 20.8, 10.2, 24, 24, 38);
  addProp3D('holo_pylon', 14.2, 14.8, 24, 24, 38);
  addProp3D('holo_pylon', 20.8, 14.8, 24, 24, 38);

  addProp3D('server_rack', 7.5, 3.0, 34, 26, 42);
  addProp3D('server_rack', 27.5, 3.0, 34, 26, 42);
  addProp3D('server_rack', 7.5, 22.0, 34, 26, 42);
  addProp3D('server_rack', 27.5, 22.0, 34, 26, 42);

  addProp3D('data_terminal', 2.2, 6.5, 36, 22, 24);
  addProp3D('data_terminal', 32.8, 6.5, 36, 22, 24);
  addProp3D('data_terminal', 2.2, 18.5, 36, 22, 24);
  addProp3D('data_terminal', 32.8, 18.5, 36, 22, 24);

  addProp3D('light_barrier', 12.8, 1.8, 44, 14, 34);
  addProp3D('light_barrier', 22.2, 1.8, 44, 14, 34);

  addProp3D('relay_mast', 2.2, 10.0, 20, 20, 68);
  addProp3D('relay_mast', 32.8, 15.0, 20, 20, 68);

  // Non-blocking floating data_shard accents over abyss ring
  addProp3D('data_shard', 9.5, 7.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 25.5, 7.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 9.5, 17.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 25.5, 17.5, 14, 14, 24, false, true);

  // 8 light nodes (braziers): 4 on central plate + 4 on outer catwalk decks
  addBrazier(13.0, 12.5);
  addBrazier(22.0, 12.5);
  addBrazier(15.2, 2.0);
  addBrazier(20.2, 23.0);
  addBrazier(2.0, 12.5);
  addBrazier(33.0, 12.5);
  addBrazier(10.5, 2.0);
  addBrazier(24.5, 2.0);
}

/** `lava_cross`: 5 Floating Server Islands over data-abyss linked by 3-tile light-bridges. */
function buildFloatingServerIslands(ctx: CyberGridLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, setBridge, addBrazier, addProp3D } = builders;

  setRect(0, 0, C - 1, R - 1, -2);

  // Central core server island (Tier +1, safe spawn at 576, 416)
  setRect(13, 9, 22, 16, 1);

  // 4 satellite server islands (Tier 0, south ends at row 23 = R-3)
  setRect(14, 1, 21, 5, 0); // North
  setRect(14, 20, 21, 23, 0); // South
  setRect(2, 9, 8, 16, 0); // West
  setRect(27, 9, 33, 16, 0); // East

  // 3-tile-wide light-bridges (bridges = 1) + flush ramps into the raised central core
  for (let x = 16; x <= 18; x++) {
    for (let y = 6; y <= 8; y++) setBridge(x, y);
    setRamp(x, 9, 0, 1, 'S'); // low y=8 (bridge 0), high y=10 (core 1)

    for (let y = 17; y <= 19; y++) setBridge(x, y);
    setRamp(x, 16, 0, 1, 'N'); // low y=17 (bridge 0), high y=15 (core 1)
  }
  for (let y = 11; y <= 13; y++) {
    for (let x = 9; x <= 11; x++) setBridge(x, y);
    setRect(12, y, 12, y, 1);
    setRamp(12, y, 0, 1, 'E'); // low x=11 (bridge 0), high x=13 (core 1)

    for (let x = 24; x <= 26; x++) setBridge(x, y);
    setRect(23, y, 23, y, 1);
    setRamp(23, y, 0, 1, 'W'); // low x=24 (bridge 0), high x=22 (core 1)
  }

  // Satellite server racks & terminals (18 solid props)
  addProp3D('server_rack', 15.0, 2.0, 34, 26, 42);
  addProp3D('server_rack', 20.0, 2.0, 34, 26, 42);
  addProp3D('server_rack', 15.0, 22.2, 34, 26, 42);
  addProp3D('server_rack', 20.0, 22.2, 34, 26, 42);

  addProp3D('data_terminal', 3.5, 10.2, 36, 22, 24);
  addProp3D('data_terminal', 3.5, 14.8, 36, 22, 24);
  addProp3D('data_terminal', 31.5, 10.2, 36, 22, 24);
  addProp3D('data_terminal', 31.5, 14.8, 36, 22, 24);

  addProp3D('holo_pylon', 14.0, 10.0, 24, 24, 38);
  addProp3D('holo_pylon', 21.0, 10.0, 24, 24, 38);
  addProp3D('holo_pylon', 14.0, 15.0, 24, 24, 38);
  addProp3D('holo_pylon', 21.0, 15.0, 24, 24, 38);

  addProp3D('light_barrier', 6.2, 10.2, 44, 14, 34);
  addProp3D('light_barrier', 6.2, 14.8, 44, 14, 34);
  addProp3D('light_barrier', 28.8, 10.2, 44, 14, 34);
  addProp3D('light_barrier', 28.8, 14.8, 44, 14, 34);

  addProp3D('relay_mast', 2.8, 12.5, 20, 20, 68);
  addProp3D('relay_mast', 32.2, 12.5, 20, 20, 68);

  // Non-blocking floating data_shard accents over abyss
  addProp3D('data_shard', 8.5, 5.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 26.5, 5.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 8.5, 19.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 26.5, 19.5, 14, 14, 24, false, true);

  // 8 light nodes (braziers): 4 on satellite islands + 4 on central core corners
  addBrazier(17.5, 3.8);
  addBrazier(17.5, 21.2);
  addBrazier(5.0, 12.5);
  addBrazier(30.0, 12.5);
  addBrazier(15.2, 11.2);
  addBrazier(19.8, 11.2);
  addBrazier(15.2, 13.8);
  addBrazier(19.8, 13.8);
}

/** `twin_bastions`: Twin cantilevered megastructures across a wide data-canyon with 3 skywalks. */
function buildTwinMegastructures(ctx: CyberGridLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, setBridge, addBrazier, addProp3D } = builders;

  setRect(0, 0, C - 1, R - 1, -2);

  // West & East stepped Tron citadel decks (Tier +1)
  setRect(1, 2, 12, 23, 1);
  setRect(23, 2, 34, 23, 1);

  // Outer raised monolith crowns (Tier +2) with center ramps
  setRect(1, 6, 4, 19, 2);
  setRect(31, 6, 34, 19, 2);
  for (let y = 11; y <= 14; y++) {
    setRamp(4, y, 1, 2, 'W'); // low x=5 (1), high x=3 (2)
    setRamp(31, y, 1, 2, 'E'); // low x=30 (1), high x=32 (2)
  }

  // 3 staggered laser skywalk bridges across the central data-canyon (x=13..22)
  const spans: Array<[number, number]> = [
    [4, 6],
    [11, 14], // Center bridge keeps spawn (576, 416) safe!
    [19, 21],
  ];
  for (const [y0, y1] of spans) {
    for (let y = y0; y <= y1; y++) {
      for (let x = 13; x <= 22; x++) setBridge(x, y);
      setRamp(12, y, 0, 1, 'W'); // low x=13 (bridge 0), high x=11 (west deck 1)
      setRamp(23, y, 0, 1, 'E'); // low x=22 (bridge 0), high x=24 (east deck 1)
    }
  }

  // Walk-through laser gates on the flanking skywalk entries
  addProp3D('laser_gate', 10.2, 12.5, 128, 18, 84, true);
  addProp3D('laser_gate', 24.8, 12.5, 128, 18, 84, true);

  // Megastructure hardware (18 solid props)
  addProp3D('server_rack', 2.2, 8.0, 34, 26, 42);
  addProp3D('server_rack', 2.2, 17.0, 34, 26, 42);
  addProp3D('server_rack', 32.8, 8.0, 34, 26, 42);
  addProp3D('server_rack', 32.8, 17.0, 34, 26, 42);

  addProp3D('data_terminal', 6.5, 3.0, 36, 22, 24);
  addProp3D('data_terminal', 6.5, 22.0, 36, 22, 24);
  addProp3D('data_terminal', 28.5, 3.0, 36, 22, 24);
  addProp3D('data_terminal', 28.5, 22.0, 36, 22, 24);

  addProp3D('holo_pylon', 10.0, 3.0, 24, 24, 38);
  addProp3D('holo_pylon', 10.0, 22.0, 24, 24, 38);
  addProp3D('holo_pylon', 25.0, 3.0, 24, 24, 38);
  addProp3D('holo_pylon', 25.0, 22.0, 24, 24, 38);

  addProp3D('light_barrier', 8.0, 9.2, 44, 14, 34);
  addProp3D('light_barrier', 8.0, 15.8, 44, 14, 34);
  addProp3D('light_barrier', 27.0, 9.2, 44, 14, 34);
  addProp3D('light_barrier', 27.0, 15.8, 44, 14, 34);

  addProp3D('relay_mast', 2.2, 10.2, 20, 20, 68);
  addProp3D('relay_mast', 32.8, 14.8, 20, 20, 68);

  // Non-blocking floating data_shard accents over central canyon abyss
  addProp3D('data_shard', 15.5, 8.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 19.5, 9.0, 14, 14, 24, false, true);
  addProp3D('data_shard', 15.5, 16.5, 14, 14, 24, false, true);
  addProp3D('data_shard', 19.5, 17.0, 14, 14, 24, false, true);

  // 8 light nodes (braziers): on solid west/east megastructure decks
  addBrazier(2.2, 12.5);
  addBrazier(32.8, 12.5);
  addBrazier(6.0, 8.5);
  addBrazier(29.0, 16.5);
  addBrazier(9.5, 5.0);
  addBrazier(25.5, 5.0);
  addBrazier(9.5, 20.0);
  addBrazier(25.5, 20.0);
}

/** `amphitheater`: Concentric stepped mainframe reactor with outer ring, sunken trench & core plate. */
function buildMainframeReactor(ctx: CyberGridLayoutContext): void {
  const { cols: C, rows: R, builders } = ctx;
  const { setRect, setRamp, addBrazier, addProp3D } = builders;

  // Outer reactor ring (Tier +1, south ends at R-3 = row 23 for clean south fade)
  setRect(0, 0, C - 1, R - 1, -2);
  setRect(0, 0, C - 1, R - 3, 1);

  // Sunken reactor cooling trench ring (Tier 0)
  setRect(6, 5, 29, 19, 0);

  // Central Core Platform (Tier +1, safe spawn at 576, 416)
  setRect(14, 10, 21, 15, 1);

  // 4 cardinal ramps between trench (0) and outer reactor ring (1)
  for (let x = 16; x <= 19; x++) {
    setRamp(x, 4, 0, 1, 'N'); // low y=5 (0), high y=3 (1)
    setRamp(x, 20, 0, 1, 'S'); // low y=19 (0), high y=21 (1)
  }
  for (let y = 11; y <= 14; y++) {
    setRamp(5, y, 0, 1, 'W'); // low x=6 (0), high x=4 (1)
    setRamp(30, y, 0, 1, 'E'); // low x=29 (0), high x=31 (1)
  }

  // 4 cardinal ramps between trench (0) and central core platform (1)
  for (let x = 16; x <= 19; x++) {
    setRamp(x, 10, 0, 1, 'S'); // low y=9 (0), high y=11 (1)
    setRamp(x, 15, 0, 1, 'N'); // low y=16 (0), high y=14 (1)
  }
  for (let y = 11; y <= 14; y++) {
    setRamp(14, y, 0, 1, 'E'); // low x=13 (0), high x=15 (1)
    setRamp(21, y, 0, 1, 'W'); // low x=22 (0), high x=20 (1)
  }

  // Raised North & South Tier +2 reactor observation caps (south ends at row 23 = R-3)
  setRect(15, 1, 20, 2, 2);
  setRect(15, 22, 20, 23, 2);
  for (let x = 16; x <= 19; x++) {
    setRamp(x, 2, 1, 2, 'N'); // low y=3 (1), high y=1 (2)
    setRamp(x, 22, 1, 2, 'S'); // low y=21 (1), high y=23 (2)
  }

  // Holo pylons framing central core corners in the sunken trench (all 4 ramps clear!)
  addProp3D('holo_pylon', 13.0, 9.0, 24, 24, 38);
  addProp3D('holo_pylon', 22.0, 9.0, 24, 24, 38);
  addProp3D('holo_pylon', 13.0, 16.0, 24, 24, 38);
  addProp3D('holo_pylon', 22.0, 16.0, 24, 24, 38);

  // Outer reactor ring server banks & terminals (14 solid — total 18 solid <= 24)
  addProp3D('server_rack', 2.5, 2.5, 34, 26, 42);
  addProp3D('server_rack', 32.5, 2.5, 34, 26, 42);
  addProp3D('server_rack', 2.5, 22.0, 34, 26, 42);
  addProp3D('server_rack', 32.5, 22.0, 34, 26, 42);

  addProp3D('data_terminal', 9.0, 2.2, 36, 22, 24);
  addProp3D('data_terminal', 26.0, 2.2, 36, 22, 24);
  addProp3D('data_terminal', 9.0, 22.2, 36, 22, 24);
  addProp3D('data_terminal', 26.0, 22.2, 36, 22, 24);

  addProp3D('light_barrier', 2.5, 8.5, 44, 14, 34);
  addProp3D('light_barrier', 32.5, 8.5, 44, 14, 34);
  addProp3D('light_barrier', 2.5, 16.5, 44, 14, 34);
  addProp3D('light_barrier', 32.5, 16.5, 44, 14, 34);

  addProp3D('relay_mast', 2.5, 12.5, 20, 20, 68);
  addProp3D('relay_mast', 32.5, 12.5, 20, 20, 68);

  // Non-blocking floating data_shard accents
  addProp3D('data_shard', 8.2, 10.0, 14, 14, 24, false, true);
  addProp3D('data_shard', 26.8, 10.0, 14, 14, 24, false, true);
  addProp3D('data_shard', 8.2, 15.2, 14, 14, 24, false, true);
  addProp3D('data_shard', 26.8, 15.2, 14, 14, 24, false, true);

  // Walk-through laser gates framing trench lanes
  addProp3D('laser_gate', 17.5, 7.2, 128, 18, 84, true);
  addProp3D('laser_gate', 17.5, 18.2, 128, 18, 84, true);

  // 8 light nodes (braziers): in open cooling trench clear of cardinal ramps
  addBrazier(10.0, 12.5);
  addBrazier(25.0, 12.5);
  addBrazier(17.5, 6.5);
  addBrazier(17.5, 17.5);
  addBrazier(8.5, 12.5);
  addBrazier(26.5, 12.5);
  addBrazier(12.2, 8.2);
  addBrazier(22.8, 17.2);
}
