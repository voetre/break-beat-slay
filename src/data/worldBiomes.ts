/**
 * 16 Octopath Traveler-inspired HD-2D World Biomes covering all 140 genres.
 * Defines 3D cliff/strata/bridge/chasm materials, sky gradients, ambient weather,
 * and thematic buildings/landmarks placed across terraced song-driven arenas.
 */

export type SceneryKind =
  | 'castle_tower'
  | 'brazier'
  | 'server_monolith'
  | 'data_pylon'
  | 'neon_sign'
  | 'vending_machine'
  | 'torii_gate'
  | 'art_deco_pillar'
  | 'lamp_table'
  | 'cathedral_arch'
  | 'pipe_organ'
  | 'boombox_tower'
  | 'streetlamp'
  | 'palm_tree'
  | 'standing_stone'
  | 'lantern_post'
  | 'crystal_spire'
  | 'amp_stack';

export type BiomeId =
  | 'obsidian_castle'
  | 'neon_cyber_grid'
  | 'shinjuku_1980s'
  | 'noir_speakeasy'
  | 'gothic_cathedral'
  | 'concrete_jungle'
  | 'neo_london'
  | 'outrun_highway'
  | 'highland_frontier'
  | 'kingston_carnival'
  | 'rustbelt_underground'
  | 'roller_disco_palace'
  | 'sky_citadel'
  | 'crystal_cavern_library'
  | 'lantern_temple_oasis'
  | 'volcanic_boardwalk';

export interface WorldBiome {
  id: BiomeId;
  name: string;
  skyTop: string;
  skyBot: string;
  cliffSouth: string;
  cliffSide: string;
  strata: string;
  trim: string;
  pitA: string;
  pitB: string;
  bridge: string;
  peakTint: string;
  valleyMist: string;
  lightColor: string;
  ambientParticle: 'ember' | 'spark' | 'rain' | 'dust' | 'petal' | 'snow';
  sceneryKinds: SceneryKind[];
}

export const WORLD_BIOMES: Record<BiomeId, WorldBiome> = {
  obsidian_castle: {
    id: 'obsidian_castle',
    name: 'Cindervault Obsidian Citadel',
    skyTop: '#100712',
    skyBot: '#33101a',
    cliffSouth: '#241c28',
    cliffSide: '#17121c',
    strata: '#47303b',
    trim: '#ff5e1f',
    pitA: '#d92f00',
    pitB: '#ffb321',
    bridge: '#473d38',
    peakTint: '#ffcf99',
    valleyMist: '#ff4500',
    lightColor: '#ff7b29',
    ambientParticle: 'ember',
    sceneryKinds: ['castle_tower', 'brazier', 'amp_stack'],
  },
  neon_cyber_grid: {
    id: 'neon_cyber_grid',
    name: 'Vector Core Cyber-Grid',
    skyTop: '#030611',
    skyBot: '#0b1e3b',
    cliffSouth: '#0b1830',
    cliffSide: '#060e1f',
    strata: '#11426e',
    trim: '#00f0ff',
    pitA: '#02050f',
    pitB: '#0c3059',
    bridge: '#0d4c73',
    peakTint: '#8ceeff',
    valleyMist: '#00b7ff',
    lightColor: '#00e5ff',
    ambientParticle: 'spark',
    sceneryKinds: ['server_monolith', 'data_pylon'],
  },
  shinjuku_1980s: {
    id: 'shinjuku_1980s',
    name: 'Kabuki-Rain Shinjuku',
    skyTop: '#0d0924',
    skyBot: '#291542',
    cliffSouth: '#1f2338',
    cliffSide: '#131626',
    strata: '#4a3869',
    trim: '#ff4fd8',
    pitA: '#0a192e',
    pitB: '#124261',
    bridge: '#4a4e6b',
    peakTint: '#ffd6f7',
    valleyMist: '#38bdf8',
    lightColor: '#ff4fd8',
    ambientParticle: 'rain',
    sceneryKinds: ['neon_sign', 'vending_machine', 'torii_gate', 'streetlamp'],
  },
  noir_speakeasy: {
    id: 'noir_speakeasy',
    name: 'Velvet Hush Speakeasy',
    skyTop: '#120c0b',
    skyBot: '#2b1b15',
    cliffSouth: '#2b1a14',
    cliffSide: '#1c100c',
    strata: '#593826',
    trim: '#f2b84b',
    pitA: '#120907',
    pitB: '#381e12',
    bridge: '#5c3c27',
    peakTint: '#ffe3a3',
    valleyMist: '#d4a348',
    lightColor: '#f2b84b',
    ambientParticle: 'dust',
    sceneryKinds: ['art_deco_pillar', 'lamp_table'],
  },
  gothic_cathedral: {
    id: 'gothic_cathedral',
    name: 'Sanctum Requiem Cathedral',
    skyTop: '#0a0b17',
    skyBot: '#22213d',
    cliffSouth: '#24273a',
    cliffSide: '#171929',
    strata: '#505675',
    trim: '#fbbf24',
    pitA: '#110c1c',
    pitB: '#4a2a16',
    bridge: '#575266',
    peakTint: '#fef3c7',
    valleyMist: '#818cf8',
    lightColor: '#fbbf24',
    ambientParticle: 'dust',
    sceneryKinds: ['cathedral_arch', 'pipe_organ', 'brazier'],
  },
  concrete_jungle: {
    id: 'concrete_jungle',
    name: 'Blockheight Concrete Jungle',
    skyTop: '#17111d',
    skyBot: '#38251e',
    cliffSouth: '#2a2429',
    cliffSide: '#1b171b',
    strata: '#59423a',
    trim: '#f59e0b',
    pitA: '#0b0c12',
    pitB: '#262b38',
    bridge: '#4b5563',
    peakTint: '#fde68a',
    valleyMist: '#f59e0b',
    lightColor: '#fbbf24',
    ambientParticle: 'dust',
    sceneryKinds: ['boombox_tower', 'streetlamp', 'neon_sign'],
  },
  neo_london: {
    id: 'neo_london',
    name: 'Underground Neo-London',
    skyTop: '#080e18',
    skyBot: '#182433',
    cliffSouth: '#1e2733',
    cliffSide: '#121821',
    strata: '#3c4a5c',
    trim: '#38bdf8',
    pitA: '#070b12',
    pitB: '#13283d',
    bridge: '#475569',
    peakTint: '#bae6fd',
    valleyMist: '#fb923c',
    lightColor: '#38bdf8',
    ambientParticle: 'rain',
    sceneryKinds: ['streetlamp', 'server_monolith', 'boombox_tower'],
  },
  outrun_highway: {
    id: 'outrun_highway',
    name: 'Sunset Vector Highway',
    skyTop: '#160524',
    skyBot: '#57164f',
    cliffSouth: '#230d38',
    cliffSide: '#150726',
    strata: '#752b7d',
    trim: '#ff8a2b',
    pitA: '#070210',
    pitB: '#300f59',
    bridge: '#542375',
    peakTint: '#ffc7f0',
    valleyMist: '#f43f8e',
    lightColor: '#ff8a2b',
    ambientParticle: 'spark',
    sceneryKinds: ['palm_tree', 'data_pylon', 'neon_sign'],
  },
  highland_frontier: {
    id: 'highland_frontier',
    name: 'Emerald Highlands & Canyon',
    skyTop: '#101f1f',
    skyBot: '#29453c',
    cliffSouth: '#363b2f',
    cliffSide: '#22261e',
    strata: '#61543d',
    trim: '#a3e635',
    pitA: '#112119',
    pitB: '#264536',
    bridge: '#6b4f35',
    peakTint: '#ecfccb',
    valleyMist: '#86efac',
    lightColor: '#fde047',
    ambientParticle: 'dust',
    sceneryKinds: ['standing_stone', 'lantern_post'],
  },
  kingston_carnival: {
    id: 'kingston_carnival',
    name: 'Sunfire Pier & Carnival Plaza',
    skyTop: '#0d1e2b',
    skyBot: '#2a4a4e',
    cliffSouth: '#4a392d',
    cliffSide: '#30241c',
    strata: '#8c694a',
    trim: '#fb923c',
    pitA: '#072a42',
    pitB: '#0ea5e9',
    bridge: '#85583a',
    peakTint: '#fef08a',
    valleyMist: '#38bdf8',
    lightColor: '#fbbf24',
    ambientParticle: 'petal',
    sceneryKinds: ['palm_tree', 'lantern_post', 'boombox_tower'],
  },
  rustbelt_underground: {
    id: 'rustbelt_underground',
    name: 'Rustbelt Foundry & Gutterline',
    skyTop: '#121216',
    skyBot: '#2b201c',
    cliffSouth: '#2d2320',
    cliffSide: '#1c1513',
    strata: '#593d31',
    trim: '#a3e635',
    pitA: '#0e2412',
    pitB: '#4d7c0f',
    bridge: '#524b47',
    peakTint: '#fed7aa',
    valleyMist: '#65a30d',
    lightColor: '#fb923c',
    ambientParticle: 'ember',
    sceneryKinds: ['amp_stack', 'brazier', 'streetlamp'],
  },
  roller_disco_palace: {
    id: 'roller_disco_palace',
    name: 'Starlight Roller-Disco Palace',
    skyTop: '#140c24',
    skyBot: '#381642',
    cliffSouth: '#2b1b3b',
    cliffSide: '#1b1026',
    strata: '#6b357a',
    trim: '#facc15',
    pitA: '#130b24',
    pitB: '#4c1d95',
    bridge: '#5c3c6e',
    peakTint: '#fef08a',
    valleyMist: '#f472b6',
    lightColor: '#facc15',
    ambientParticle: 'spark',
    sceneryKinds: ['art_deco_pillar', 'boombox_tower', 'neon_sign'],
  },
  sky_citadel: {
    id: 'sky_citadel',
    name: 'Bitwhirl Sky-Citadel',
    skyTop: '#122147',
    skyBot: '#385f99',
    cliffSouth: '#39466e',
    cliffSide: '#262e4d',
    strata: '#6d7fb5',
    trim: '#f472b6',
    pitA: '#1d325c',
    pitB: '#60a5fa',
    bridge: '#94a3b8',
    peakTint: '#fdf2f8',
    valleyMist: '#bae6fd',
    lightColor: '#f472b6',
    ambientParticle: 'spark',
    sceneryKinds: ['castle_tower', 'crystal_spire', 'data_pylon'],
  },
  crystal_cavern_library: {
    id: 'crystal_cavern_library',
    name: 'Lumenroot Cavern & Astral Library',
    skyTop: '#070a1c',
    skyBot: '#1b1a40',
    cliffSouth: '#1e1d3b',
    cliffSide: '#131229',
    strata: '#433875',
    trim: '#2dd4bf',
    pitA: '#08051a',
    pitB: '#1e1b4b',
    bridge: '#47436b',
    peakTint: '#ccfbf1',
    valleyMist: '#818cf8',
    lightColor: '#2dd4bf',
    ambientParticle: 'dust',
    sceneryKinds: ['crystal_spire', 'cathedral_arch', 'standing_stone'],
  },
  lantern_temple_oasis: {
    id: 'lantern_temple_oasis',
    name: 'Thousand-Lantern Temple & Oasis',
    skyTop: '#140f24',
    skyBot: '#3b2421',
    cliffSouth: '#3d241f',
    cliffSide: '#261613',
    strata: '#7d3a2c',
    trim: '#fb923c',
    pitA: '#0d262b',
    pitB: '#115e59',
    bridge: '#8c3b2e',
    peakTint: '#ffedd5',
    valleyMist: '#f59e0b',
    lightColor: '#fb923c',
    ambientParticle: 'petal',
    sceneryKinds: ['torii_gate', 'lantern_post', 'brazier'],
  },
  volcanic_boardwalk: {
    id: 'volcanic_boardwalk',
    name: 'Magma Bowl & Sunset Boardwalk',
    skyTop: '#1a0c24',
    skyBot: '#4d1f26',
    cliffSouth: '#332024',
    cliffSide: '#211417',
    strata: '#6e3a30',
    trim: '#fb7185',
    pitA: '#122940',
    pitB: '#e11d48',
    bridge: '#664a3b',
    peakTint: '#fecdd3',
    valleyMist: '#fb7185',
    lightColor: '#fb923c',
    ambientParticle: 'ember',
    sceneryKinds: ['amp_stack', 'palm_tree', 'lantern_post'],
  },
};

const GENRE_TO_BIOME: Record<string, BiomeId> = {
  // 1. Metal — Fiery Obsidian Castle
  metal: 'obsidian_castle',
  deathmetal: 'obsidian_castle',
  blackmetal: 'obsidian_castle',
  doommetal: 'obsidian_castle',
  power_metal: 'obsidian_castle',
  thrash_metal: 'obsidian_castle',
  melodeath: 'obsidian_castle',
  sludge: 'obsidian_castle',
  numetal: 'obsidian_castle',
  mathcore: 'obsidian_castle',
  blackgaze: 'obsidian_castle',
  // 2. Techno — Tron Cyber-Grid
  electronic: 'neon_cyber_grid',
  techno: 'neon_cyber_grid',
  acid_techno: 'neon_cyber_grid',
  minimal_techno: 'neon_cyber_grid',
  dub_techno: 'neon_cyber_grid',
  trance: 'neon_cyber_grid',
  psytrance: 'neon_cyber_grid',
  idm: 'neon_cyber_grid',
  hardstyle: 'neon_cyber_grid',
  gabber: 'neon_cyber_grid',
  hardbass: 'neon_cyber_grid',
  // 3. City Pop — 1985 Shinjuku
  citypop: 'shinjuku_1980s',
  jpop: 'shinjuku_1980s',
  kpop: 'shinjuku_1980s',
  enka: 'shinjuku_1980s',
  pop: 'shinjuku_1980s',
  phonk: 'shinjuku_1980s',
  // 4. Jazz — 1920s Noir Speakeasy
  jazz: 'noir_speakeasy',
  swing: 'noir_speakeasy',
  electroswing: 'noir_speakeasy',
  acid_jazz: 'noir_speakeasy',
  ragtime: 'noir_speakeasy',
  blues: 'noir_speakeasy',
  tango: 'noir_speakeasy',
  klezmer: 'noir_speakeasy',
  // 5. Classical — Gothic Cathedral
  classical: 'gothic_cathedral',
  opera: 'gothic_cathedral',
  baroque: 'gothic_cathedral',
  gregorian: 'gothic_cathedral',
  choral: 'gothic_cathedral',
  neoclassical: 'gothic_cathedral',
  gospel: 'gothic_cathedral',
  soundtrack: 'gothic_cathedral',
  // 6. Hip-Hop — Concrete Jungle
  hiphop: 'concrete_jungle',
  trap: 'concrete_jungle',
  drill: 'concrete_jungle',
  footwork: 'concrete_jungle',
  lofi: 'concrete_jungle',
  big_beat: 'concrete_jungle',
  // 7. DnB — Neo-London
  dnb: 'neo_london',
  jungle: 'neo_london',
  garage: 'neo_london',
  speed_garage: 'neo_london',
  grime: 'neo_london',
  dubstep: 'neo_london',
  breakbeat: 'neo_london',
  liquid_dnb: 'neo_london',
  ambient_dnb: 'neo_london',
  neurofunk: 'neo_london',
  breakcore: 'neo_london',
  // 8. Synthwave — Outrun Highway
  synthwave: 'outrun_highway',
  vaporwave: 'outrun_highway',
  eurobeat: 'outrun_highway',
  darksynth: 'outrun_highway',
  chillwave: 'outrun_highway',
  synthpop: 'outrun_highway',
  italo_disco: 'outrun_highway',
  // 9. Folk — Emerald Highlands & Canyon
  folk: 'highland_frontier',
  celtic: 'highland_frontier',
  bluegrass: 'highland_frontier',
  country: 'highland_frontier',
  zydeco: 'highland_frontier',
  polka: 'highland_frontier',
  // 10. Reggae & Latin — Kingston Pier & Carnival
  reggae: 'kingston_carnival',
  dub: 'kingston_carnival',
  ska: 'kingston_carnival',
  dancehall: 'kingston_carnival',
  latin: 'kingston_carnival',
  salsa: 'kingston_carnival',
  bossa: 'kingston_carnival',
  reggaeton: 'kingston_carnival',
  calypso: 'kingston_carnival',
  soca: 'kingston_carnival',
  cumbia: 'kingston_carnival',
  bachata: 'kingston_carnival',
  merengue: 'kingston_carnival',
  samba: 'kingston_carnival',
  forro: 'kingston_carnival',
  // 11. Industrial/Punk/Goth — Rustbelt Foundry
  industrial: 'rustbelt_underground',
  goth: 'rustbelt_underground',
  punk: 'rustbelt_underground',
  grunge: 'rustbelt_underground',
  postpunk: 'rustbelt_underground',
  hardcore: 'rustbelt_underground',
  emo: 'rustbelt_underground',
  noise_rock: 'rustbelt_underground',
  // 12. Funk/Disco/House — Roller-Disco Palace
  funk: 'roller_disco_palace',
  disco: 'roller_disco_palace',
  soul: 'roller_disco_palace',
  rnb: 'roller_disco_palace',
  boogie: 'roller_disco_palace',
  house: 'roller_disco_palace',
  deep_house: 'roller_disco_palace',
  french_house: 'roller_disco_palace',
  // 13. Chiptune/Hyperpop — Sky-Citadel
  chiptune: 'sky_citadel',
  hyperpop: 'sky_citadel',
  future_bass: 'sky_citadel',
  // 14. Ambient/Dungeon/Shoegaze — Crystal Cavern Library
  dungeon: 'crystal_cavern_library',
  ambient: 'crystal_cavern_library',
  shoegaze: 'crystal_cavern_library',
  dreampop: 'crystal_cavern_library',
  postrock: 'crystal_cavern_library',
  // 15. World — Lantern Temple & Oasis
  world: 'lantern_temple_oasis',
  gamelan: 'lantern_temple_oasis',
  taiko: 'lantern_temple_oasis',
  koto: 'lantern_temple_oasis',
  qawwali: 'lantern_temple_oasis',
  mariachi: 'lantern_temple_oasis',
  flamenco: 'lantern_temple_oasis',
  afrobeat: 'lantern_temple_oasis',
  tuareg: 'lantern_temple_oasis',
  fado: 'lantern_temple_oasis',
  rai: 'lantern_temple_oasis',
  highlife: 'lantern_temple_oasis',
  amapiano: 'lantern_temple_oasis',
  kuduro: 'lantern_temple_oasis',
  bhangra: 'lantern_temple_oasis',
  carnatic: 'lantern_temple_oasis',
  gnawa: 'lantern_temple_oasis',
  soukous: 'lantern_temple_oasis',
  rembetiko: 'lantern_temple_oasis',
  // 16. Rock — Volcanic Amphitheater & Boardwalk
  rock: 'volcanic_boardwalk',
  psychedelic: 'volcanic_boardwalk',
  stoner: 'volcanic_boardwalk',
  surf: 'volcanic_boardwalk',
  prog: 'volcanic_boardwalk',
  glam: 'volcanic_boardwalk',
  krautrock: 'volcanic_boardwalk',
  mathrock: 'volcanic_boardwalk',
};

export function getWorldBiome(genreId: string): WorldBiome {
  const id = GENRE_TO_BIOME[genreId] ?? 'neon_cyber_grid';
  return WORLD_BIOMES[id];
}

export function getWorldBiomeId(genreId: string): BiomeId {
  return GENRE_TO_BIOME[genreId] ?? 'neon_cyber_grid';
}
