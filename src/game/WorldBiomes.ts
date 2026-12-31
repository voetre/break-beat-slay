export type CastleStageTheme = 'battlefield' | 'castle_hall' | 'castle_dungeon';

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
  | 'treasure_hoard'
  | 'palisade'
  | 'siege_tent'
  | 'portcullis_gate'
  | 'catapult'
  | 'barricade'
  | 'battering_ram'
  | 'campfire'
  | 'broken_wagon'
  // New world biome 3D props
  | 'server_rack'
  | 'holo_pylon'
  | 'vending_machine'
  | 'torii_arch'
  | 'arcade_cab'
  | 'grand_piano'
  | 'street_lamp'
  | 'amp_stack'
  | 'oil_drum'
  | 'palm_tree'
  | 'market_stall'
  | 'fountain'
  | 'astrolabe'
  | 'totem_post'
  | 'laser_gate'
  | 'light_barrier'
  | 'data_terminal'
  | 'relay_mast'
  | 'data_shard'
  // Neon Tokyo bespoke 3D props
  | 'yatai_stall'
  | 'neon_billboard'
  | 'chochin_lantern'
  | 'neon_bollard'
  | 'sakura_tree'
  | 'garden_planter'
  | 'shrine_hall';

export type WorldProp3DKind = CastleProp3DKind;

export type WorldBiomeId =
  | 'metal_castle'
  | 'cyber_grid'
  | 'neon_tokyo'
  | 'rust_foundry'
  | 'velvet_noir'
  | 'midnight_metro'
  | 'sunlit_plaza'
  | 'golden_bazaar'
  | 'astral_cathedral'
  | 'frontier_hollow';

export const WORLD_BIOME_IDS: readonly WorldBiomeId[] = [
  'metal_castle',
  'cyber_grid',
  'neon_tokyo',
  'rust_foundry',
  'velvet_noir',
  'midnight_metro',
  'sunlit_plaza',
  'golden_bazaar',
  'astral_cathedral',
  'frontier_hollow',
] as const;

export interface WorldBiomeTheme {
  id: WorldBiomeId;
  name: string;
  stageLabels: Record<CastleStageTheme, string>;
  fog: Record<CastleStageTheme, [number, number, number]>;
  ambient: Record<CastleStageTheme, [number, number, number]>;
  /** 0 = magma, 1 = dark moat/canal water, 2 = cyber data-abyss, 3 = sunlit turquoise water, 4 = astral void, 5 = neon rain canal, 6 = rooftop drop to street, 7 = indoor (no chasm) */
  chasmMode: Record<CastleStageTheme, number>;
  skirtColor: [number, number, number];
  runnerPalette: {
    body: [number, number, number];
    trim: [number, number, number];
  };
  lightColor: [number, number, number];
  propSwap: Partial<Record<CastleProp3DKind, CastleProp3DKind>>;
  /** Optional height-fog strength below z=0 (0 = off). */
  heightFog?: number;
  /** Optional south foreground cutaway fade strength (0 = off). */
  southFade?: number;
  /** Optional vertical face rim-light color. */
  rimColor?: [number, number, number];
  /** Optional vertical face rim-light strength (0 = off). */
  rimStrength?: number;
  /** Optional point-light Gaussian sigma (defaults to 175). */
  lightSigma?: number;
  /** Optional floor texture tile span in world units (defaults to 256 battlefield / 64 otherwise). */
  floorTileSpan?: number;
  /** Optional 3-color point-light palette (0 = cyan, 1 = amber, 2 = magenta for cyber). */
  lightPalette?: [[number, number, number], [number, number, number], [number, number, number]];
}

export const WORLD_BIOMES: Record<WorldBiomeId, WorldBiomeTheme> = {
  metal_castle: {
    id: 'metal_castle',
    name: 'Obsidian Castle (Metal)',
    stageLabels: {
      battlefield: 'BATTLEFIELD GATES',
      castle_hall: 'GRAND CASTLE HALL',
      castle_dungeon: 'OBSIDIAN DUNGEON',
    },
    fog: {
      battlefield: [0.1, 0.08, 0.07],
      castle_hall: [0.07, 0.05, 0.08],
      castle_dungeon: [0.09, 0.04, 0.03],
    },
    ambient: {
      battlefield: [0.68, 0.62, 0.56],
      castle_hall: [0.62, 0.58, 0.66],
      castle_dungeon: [0.48, 0.42, 0.46],
    },
    chasmMode: {
      battlefield: 1,
      castle_hall: 1,
      castle_dungeon: 0,
    },
    skirtColor: [0.15, 0.13, 0.12],
    runnerPalette: {
      body: [0.66, 0.09, 0.13],
      trim: [0.86, 0.72, 0.25],
    },
    lightColor: [1.0, 0.62, 0.28],
    propSwap: {},
  },

  cyber_grid: {
    id: 'cyber_grid',
    name: 'Cyber Grid (Techno / Bass)',
    stageLabels: {
      battlefield: 'DATA HIGHWAY',
      castle_hall: 'SERVER VAULT',
      castle_dungeon: 'LASER MAINFRAME CORE',
    },
    fog: {
      battlefield: [0.03, 0.07, 0.12],
      castle_hall: [0.04, 0.05, 0.11],
      castle_dungeon: [0.05, 0.03, 0.1],
    },
    ambient: {
      battlefield: [0.62, 0.68, 0.8],
      castle_hall: [0.6, 0.66, 0.78],
      castle_dungeon: [0.58, 0.64, 0.78],
    },
    chasmMode: {
      battlefield: 2,
      castle_hall: 2,
      castle_dungeon: 2,
    },
    skirtColor: [0.02, 0.03, 0.06],
    runnerPalette: {
      body: [0.06, 0.11, 0.18],
      trim: [0.16, 0.94, 1.0],
    },
    lightColor: [0.24, 0.88, 1.0],
    heightFog: 0.75,
    southFade: 1.0,
    rimColor: [0.14, 0.72, 0.85],
    rimStrength: 0.35,
    lightSigma: 130,
    floorTileSpan: 128,
    lightPalette: [
      [0.12, 0.91, 1.0],
      [1.0, 0.70, 0.28],
      [1.0, 0.31, 0.85],
    ],
    propSwap: {
      portcullis_gate: 'holo_pylon',
      altar: 'server_rack',
      pipe_organ: 'server_rack',
      bookshelf_tome: 'server_rack',
      candelabra: 'holo_pylon',
      crystal_pedestal: 'holo_pylon',
      obelisk: 'holo_pylon',
      statue_knight: 'server_rack',
      sarcophagus: 'server_rack',
      iron_cage: 'server_rack',
      war_table: 'server_rack',
      cauldron: 'holo_pylon',
      anvil: 'server_rack',
      catapult: 'relay_mast',
      battering_ram: 'server_rack',
      siege_tent: 'relay_mast',
      broken_wagon: 'oil_drum',
      barricade: 'server_rack',
      palisade: 'holo_pylon',
    },
  },

  neon_tokyo: {
    id: 'neon_tokyo',
    name: 'Neon Tokyo (City Pop / Synth)',
    stageLabels: {
      battlefield: 'HIDDEN CITY SHRINE',
      castle_hall: 'TOWER STREET PLAZA',
      castle_dungeon: 'SKYLINE HELIPAD GARDEN',
    },
    fog: {
      battlefield: [0.05, 0.045, 0.08],
      castle_hall: [0.09, 0.07, 0.07],
      castle_dungeon: [0.05, 0.04, 0.09],
    },
    ambient: {
      battlefield: [0.50, 0.46, 0.54],
      castle_hall: [0.60, 0.57, 0.63],
      castle_dungeon: [0.52, 0.50, 0.58],
    },
    chasmMode: {
      battlefield: 5,
      castle_hall: 5,
      castle_dungeon: 6,
    },
    skirtColor: [0.04, 0.035, 0.07],
    runnerPalette: {
      body: [0.78, 0.16, 0.14],
      trim: [0.92, 0.76, 0.30],
    },
    lightColor: [1.0, 0.68, 0.30],
    heightFog: 0.6,
    southFade: 1.0,
    rimColor: [1.0, 0.55, 0.75],
    rimStrength: 0.28,
    lightSigma: 130,
    floorTileSpan: 128,
    lightPalette: [
      [0.22, 0.86, 1.0],
      [1.0, 0.68, 0.30],
      [1.0, 0.40, 0.72],
    ],
    propSwap: {
      portcullis_gate: 'torii_arch',
      gothic_arch: 'torii_arch',
      altar: 'arcade_cab',
      pipe_organ: 'arcade_cab',
      bookshelf_tome: 'vending_machine',
      war_table: 'arcade_cab',
      supply_cart: 'vending_machine',
      barrel_cluster: 'vending_machine',
      candelabra: 'street_lamp',
      crystal_pedestal: 'street_lamp',
      obelisk: 'street_lamp',
      statue_knight: 'vending_machine',
      siege_tent: 'market_stall',
      broken_wagon: 'vending_machine',
      catapult: 'arcade_cab',
      battering_ram: 'vending_machine',
      campfire: 'street_lamp',
    },
  },

  rust_foundry: {
    id: 'rust_foundry',
    name: 'Rust Foundry (Rock / Industrial)',
    stageLabels: {
      battlefield: 'RAINY FACTORY YARD',
      castle_hall: 'UNDERGROUND CLUB',
      castle_dungeon: 'MOLTEN FOUNDRY',
    },
    fog: {
      battlefield: [0.08, 0.08, 0.09],
      castle_hall: [0.08, 0.05, 0.06],
      castle_dungeon: [0.11, 0.05, 0.03],
    },
    ambient: {
      battlefield: [0.56, 0.56, 0.6],
      castle_hall: [0.58, 0.5, 0.52],
      castle_dungeon: [0.52, 0.44, 0.42],
    },
    chasmMode: {
      battlefield: 1,
      castle_hall: 1,
      castle_dungeon: 0,
    },
    skirtColor: [0.12, 0.11, 0.11],
    runnerPalette: {
      body: [0.32, 0.16, 0.12],
      trim: [0.85, 0.56, 0.22],
    },
    lightColor: [1.0, 0.56, 0.24],
    propSwap: {
      altar: 'amp_stack',
      pipe_organ: 'amp_stack',
      bookshelf_tome: 'amp_stack',
      barrel_cluster: 'oil_drum',
      cauldron: 'oil_drum',
      supply_cart: 'oil_drum',
      broken_wagon: 'oil_drum',
      siege_tent: 'amp_stack',
      catapult: 'amp_stack',
      battering_ram: 'oil_drum',
      statue_knight: 'amp_stack',
      candelabra: 'street_lamp',
    },
  },

  velvet_noir: {
    id: 'velvet_noir',
    name: 'Velvet Noir (Jazz / Funk / Soul)',
    stageLabels: {
      battlefield: 'RAINY COBBLESTONE STREET',
      castle_hall: 'VELVET JAZZ CLUB',
      castle_dungeon: 'GRAND BALLROOM',
    },
    fog: {
      battlefield: [0.06, 0.06, 0.09],
      castle_hall: [0.09, 0.05, 0.06],
      castle_dungeon: [0.08, 0.05, 0.08],
    },
    ambient: {
      battlefield: [0.54, 0.54, 0.62],
      castle_hall: [0.64, 0.54, 0.5],
      castle_dungeon: [0.6, 0.54, 0.58],
    },
    chasmMode: {
      battlefield: 1,
      castle_hall: 1,
      castle_dungeon: 1,
    },
    skirtColor: [0.08, 0.07, 0.1],
    runnerPalette: {
      body: [0.46, 0.09, 0.16],
      trim: [0.88, 0.72, 0.34],
    },
    lightColor: [1.0, 0.78, 0.42],
    propSwap: {
      altar: 'grand_piano',
      pipe_organ: 'grand_piano',
      war_table: 'grand_piano',
      candelabra: 'street_lamp',
      obelisk: 'street_lamp',
      crystal_pedestal: 'street_lamp',
      siege_tent: 'market_stall',
      catapult: 'grand_piano',
      battering_ram: 'street_lamp',
      broken_wagon: 'barrel_cluster',
      campfire: 'street_lamp',
    },
  },

  midnight_metro: {
    id: 'midnight_metro',
    name: 'Midnight Metro (Hip-Hop / Pop)',
    stageLabels: {
      battlefield: 'STREET COURT OVERPASS',
      castle_hall: 'NEON SUBWAY PLATFORM',
      castle_dungeon: 'PENTHOUSE RADIO TOWER',
    },
    fog: {
      battlefield: [0.06, 0.07, 0.11],
      castle_hall: [0.07, 0.07, 0.1],
      castle_dungeon: [0.07, 0.05, 0.12],
    },
    ambient: {
      battlefield: [0.56, 0.58, 0.68],
      castle_hall: [0.6, 0.6, 0.66],
      castle_dungeon: [0.54, 0.52, 0.66],
    },
    chasmMode: {
      battlefield: 1,
      castle_hall: 1,
      castle_dungeon: 2,
    },
    skirtColor: [0.08, 0.09, 0.13],
    runnerPalette: {
      body: [0.18, 0.22, 0.44],
      trim: [0.92, 0.74, 0.28],
    },
    lightColor: [0.98, 0.76, 0.4],
    propSwap: {
      altar: 'amp_stack',
      pipe_organ: 'amp_stack',
      bookshelf_tome: 'vending_machine',
      barrel_cluster: 'oil_drum',
      broken_wagon: 'oil_drum',
      candelabra: 'street_lamp',
      crystal_pedestal: 'street_lamp',
      obelisk: 'street_lamp',
      siege_tent: 'market_stall',
      catapult: 'amp_stack',
      battering_ram: 'oil_drum',
      campfire: 'oil_drum',
    },
  },

  sunlit_plaza: {
    id: 'sunlit_plaza',
    name: 'Sunlit Plaza (Latin / Reggae)',
    stageLabels: {
      battlefield: 'HARBOR BOARDWALK',
      castle_hall: 'COURTYARD CANTINA',
      castle_dungeon: 'CARNIVAL PLAZA',
    },
    fog: {
      battlefield: [0.09, 0.11, 0.13],
      castle_hall: [0.12, 0.09, 0.07],
      castle_dungeon: [0.1, 0.09, 0.12],
    },
    ambient: {
      battlefield: [0.68, 0.66, 0.6],
      castle_hall: [0.68, 0.6, 0.52],
      castle_dungeon: [0.64, 0.6, 0.58],
    },
    chasmMode: {
      battlefield: 3,
      castle_hall: 3,
      castle_dungeon: 3,
    },
    skirtColor: [0.16, 0.14, 0.11],
    runnerPalette: {
      body: [0.62, 0.24, 0.14],
      trim: [0.94, 0.78, 0.3],
    },
    lightColor: [1.0, 0.8, 0.44],
    propSwap: {
      altar: 'fountain',
      cauldron: 'fountain',
      statue_knight: 'palm_tree',
      obelisk: 'palm_tree',
      candelabra: 'palm_tree',
      siege_tent: 'market_stall',
      catapult: 'palm_tree',
      battering_ram: 'market_stall',
      broken_wagon: 'barrel_cluster',
      bookshelf_tome: 'market_stall',
      pipe_organ: 'market_stall',
    },
  },

  golden_bazaar: {
    id: 'golden_bazaar',
    name: 'Golden Bazaar (World / Afrobeat)',
    stageLabels: {
      battlefield: 'OASIS CARAVAN CROSSING',
      castle_hall: 'MOSAIC BAZAAR',
      castle_dungeon: 'SUN TEMPLE',
    },
    fog: {
      battlefield: [0.13, 0.1, 0.07],
      castle_hall: [0.12, 0.09, 0.07],
      castle_dungeon: [0.12, 0.08, 0.05],
    },
    ambient: {
      battlefield: [0.68, 0.62, 0.5],
      castle_hall: [0.66, 0.58, 0.48],
      castle_dungeon: [0.64, 0.56, 0.44],
    },
    chasmMode: {
      battlefield: 3,
      castle_hall: 3,
      castle_dungeon: 0,
    },
    skirtColor: [0.18, 0.14, 0.09],
    runnerPalette: {
      body: [0.58, 0.3, 0.12],
      trim: [0.94, 0.78, 0.32],
    },
    lightColor: [1.0, 0.76, 0.34],
    propSwap: {
      altar: 'fountain',
      cauldron: 'fountain',
      siege_tent: 'market_stall',
      bookshelf_tome: 'market_stall',
      war_table: 'market_stall',
      statue_knight: 'palm_tree',
      candelabra: 'palm_tree',
      catapult: 'palm_tree',
      battering_ram: 'market_stall',
    },
  },

  astral_cathedral: {
    id: 'astral_cathedral',
    name: 'Astral Cathedral (Classical / Ambient)',
    stageLabels: {
      battlefield: 'CLOISTER COURTYARD',
      castle_hall: 'PIPE-ORGAN NAVE',
      castle_dungeon: 'ASTRAL BELLTOWER',
    },
    fog: {
      battlefield: [0.06, 0.07, 0.12],
      castle_hall: [0.07, 0.06, 0.12],
      castle_dungeon: [0.05, 0.05, 0.13],
    },
    ambient: {
      battlefield: [0.56, 0.58, 0.68],
      castle_hall: [0.58, 0.56, 0.68],
      castle_dungeon: [0.5, 0.52, 0.68],
    },
    chasmMode: {
      battlefield: 4,
      castle_hall: 4,
      castle_dungeon: 4,
    },
    skirtColor: [0.08, 0.08, 0.14],
    runnerPalette: {
      body: [0.24, 0.18, 0.48],
      trim: [0.88, 0.8, 0.42],
    },
    lightColor: [0.76, 0.82, 1.0],
    propSwap: {
      cauldron: 'astrolabe',
      crystal_pedestal: 'astrolabe',
      war_drum: 'astrolabe',
      catapult: 'astrolabe',
      battering_ram: 'astrolabe',
      broken_wagon: 'fountain',
      siege_tent: 'astrolabe',
      anvil: 'astrolabe',
    },
  },

  frontier_hollow: {
    id: 'frontier_hollow',
    name: 'Frontier Hollow (Folk / Country)',
    stageLabels: {
      battlefield: 'CANYON CREEK',
      castle_hall: 'TIMBER SALOON',
      castle_dungeon: 'FESTIVAL SQUARE',
    },
    fog: {
      battlefield: [0.11, 0.09, 0.07],
      castle_hall: [0.1, 0.07, 0.05],
      castle_dungeon: [0.1, 0.08, 0.07],
    },
    ambient: {
      battlefield: [0.66, 0.6, 0.52],
      castle_hall: [0.64, 0.56, 0.46],
      castle_dungeon: [0.62, 0.58, 0.5],
    },
    chasmMode: {
      battlefield: 1,
      castle_hall: 1,
      castle_dungeon: 1,
    },
    skirtColor: [0.15, 0.12, 0.09],
    runnerPalette: {
      body: [0.48, 0.24, 0.12],
      trim: [0.86, 0.72, 0.36],
    },
    lightColor: [1.0, 0.7, 0.32],
    propSwap: {
      portcullis_gate: 'torii_arch',
      obelisk: 'totem_post',
      statue_knight: 'totem_post',
      candelabra: 'totem_post',
      iron_cage: 'barrel_cluster',
      sarcophagus: 'supply_cart',
      pipe_organ: 'grand_piano',
      altar: 'totem_post',
    },
  },
};

export const GENRE_TO_BIOME: Record<string, WorldBiomeId> = {
  // 1. Obsidian Castle (11)
  metal: 'metal_castle',
  deathmetal: 'metal_castle',
  blackmetal: 'metal_castle',
  doommetal: 'metal_castle',
  power_metal: 'metal_castle',
  thrash_metal: 'metal_castle',
  melodeath: 'metal_castle',
  sludge: 'metal_castle',
  numetal: 'metal_castle',
  mathcore: 'metal_castle',
  blackgaze: 'metal_castle',

  // 2. Cyber Grid (23)
  electronic: 'cyber_grid',
  techno: 'cyber_grid',
  acid_techno: 'cyber_grid',
  minimal_techno: 'cyber_grid',
  dub_techno: 'cyber_grid',
  house: 'cyber_grid',
  french_house: 'cyber_grid',
  deep_house: 'cyber_grid',
  trance: 'cyber_grid',
  psytrance: 'cyber_grid',
  dnb: 'cyber_grid',
  ambient_dnb: 'cyber_grid',
  neurofunk: 'cyber_grid',
  liquid_dnb: 'cyber_grid',
  jungle: 'cyber_grid',
  dubstep: 'cyber_grid',
  future_bass: 'cyber_grid',
  breakbeat: 'cyber_grid',
  big_beat: 'cyber_grid',
  garage: 'cyber_grid',
  speed_garage: 'cyber_grid',
  idm: 'cyber_grid',
  footwork: 'cyber_grid',

  // 3. Neon Tokyo (14)
  citypop: 'neon_tokyo',
  jpop: 'neon_tokyo',
  kpop: 'neon_tokyo',
  enka: 'neon_tokyo',
  koto: 'neon_tokyo',
  taiko: 'neon_tokyo',
  synthwave: 'neon_tokyo',
  darksynth: 'neon_tokyo',
  synthpop: 'neon_tokyo',
  vaporwave: 'neon_tokyo',
  chillwave: 'neon_tokyo',
  dreampop: 'neon_tokyo',
  eurobeat: 'neon_tokyo',
  chiptune: 'neon_tokyo',

  // 4. Rust Foundry (21)
  rock: 'rust_foundry',
  punk: 'rust_foundry',
  hardcore: 'rust_foundry',
  grunge: 'rust_foundry',
  emo: 'rust_foundry',
  postpunk: 'rust_foundry',
  goth: 'rust_foundry',
  industrial: 'rust_foundry',
  noise_rock: 'rust_foundry',
  shoegaze: 'rust_foundry',
  prog: 'rust_foundry',
  glam: 'rust_foundry',
  krautrock: 'rust_foundry',
  mathrock: 'rust_foundry',
  postrock: 'rust_foundry',
  stoner: 'rust_foundry',
  psychedelic: 'rust_foundry',
  gabber: 'rust_foundry',
  hardstyle: 'rust_foundry',
  breakcore: 'rust_foundry',
  hardbass: 'rust_foundry',

  // 5. Velvet Noir (12)
  jazz: 'velvet_noir',
  acid_jazz: 'velvet_noir',
  swing: 'velvet_noir',
  electroswing: 'velvet_noir',
  ragtime: 'velvet_noir',
  blues: 'velvet_noir',
  soul: 'velvet_noir',
  gospel: 'velvet_noir',
  funk: 'velvet_noir',
  disco: 'velvet_noir',
  italo_disco: 'velvet_noir',
  boogie: 'velvet_noir',

  // 6. Midnight Metro (10)
  hiphop: 'midnight_metro',
  trap: 'midnight_metro',
  phonk: 'midnight_metro',
  drill: 'midnight_metro',
  grime: 'midnight_metro',
  pop: 'midnight_metro',
  hyperpop: 'midnight_metro',
  rnb: 'midnight_metro',
  lofi: 'midnight_metro',
  soundtrack: 'midnight_metro',

  // 7. Sunlit Plaza (20)
  latin: 'sunlit_plaza',
  bossa: 'sunlit_plaza',
  salsa: 'sunlit_plaza',
  samba: 'sunlit_plaza',
  tango: 'sunlit_plaza',
  flamenco: 'sunlit_plaza',
  cumbia: 'sunlit_plaza',
  bachata: 'sunlit_plaza',
  merengue: 'sunlit_plaza',
  mariachi: 'sunlit_plaza',
  forro: 'sunlit_plaza',
  reggaeton: 'sunlit_plaza',
  reggae: 'sunlit_plaza',
  dub: 'sunlit_plaza',
  ska: 'sunlit_plaza',
  dancehall: 'sunlit_plaza',
  calypso: 'sunlit_plaza',
  soca: 'sunlit_plaza',
  fado: 'sunlit_plaza',
  rembetiko: 'sunlit_plaza',

  // 8. Golden Bazaar (13)
  world: 'golden_bazaar',
  afrobeat: 'golden_bazaar',
  highlife: 'golden_bazaar',
  amapiano: 'golden_bazaar',
  kuduro: 'golden_bazaar',
  soukous: 'golden_bazaar',
  gnawa: 'golden_bazaar',
  tuareg: 'golden_bazaar',
  rai: 'golden_bazaar',
  qawwali: 'golden_bazaar',
  bhangra: 'golden_bazaar',
  carnatic: 'golden_bazaar',
  gamelan: 'golden_bazaar',

  // 9. Astral Cathedral (8)
  classical: 'astral_cathedral',
  baroque: 'astral_cathedral',
  opera: 'astral_cathedral',
  neoclassical: 'astral_cathedral',
  gregorian: 'astral_cathedral',
  choral: 'astral_cathedral',
  ambient: 'astral_cathedral',
  dungeon: 'astral_cathedral',

  // 10. Frontier Hollow (8)
  folk: 'frontier_hollow',
  country: 'frontier_hollow',
  bluegrass: 'frontier_hollow',
  celtic: 'frontier_hollow',
  zydeco: 'frontier_hollow',
  polka: 'frontier_hollow',
  klezmer: 'frontier_hollow',
  surf: 'frontier_hollow',
};

export function resolveWorldBiome(genreId: string): WorldBiomeId {
  return GENRE_TO_BIOME[genreId] ?? 'metal_castle';
}

export function getWorldStageLabel(biome: WorldBiomeId, stage: CastleStageTheme): string {
  return WORLD_BIOMES[biome]?.stageLabels[stage] ?? WORLD_BIOMES.metal_castle.stageLabels[stage];
}
