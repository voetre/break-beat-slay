export type ParentGenreId =
  | 'electronic'
  | 'rock'
  | 'metal'
  | 'hiphop'
  | 'pop'
  | 'jazz'
  | 'classical'
  | 'funk'
  | 'reggae'
  | 'punk'
  | 'folk'
  | 'ambient'
  | 'rnb'
  | 'blues'
  | 'country'
  | 'latin'
  | 'afrobeat'
  | 'jpop'
  | 'kpop'
  | 'synthwave'
  | 'lofi'
  | 'industrial'
  | 'goth'
  | 'grunge'
  | 'prog'
  | 'ska'
  | 'disco'
  | 'house'
  | 'techno'
  | 'dnb'
  | 'dubstep'
  | 'trance'
  | 'chiptune'
  | 'celtic'
  | 'bossa'
  | 'world'
  | 'soul'
  | 'gospel'
  | 'opera'
  | 'swing'
  | 'surf'
  | 'emo'
  | 'shoegaze'
  | 'vaporwave'
  | 'hyperpop'
  | 'hardcore'
  | 'flamenco'
  | 'enka'
  | 'psychedelic'
  | 'postpunk'
  | 'numetal'
  | 'trap'
  | 'phonk'
  | 'breakbeat'
  | 'garage'
  | 'hardstyle'
  | 'dungeon'
  | 'soundtrack'
  | 'tango'
  | 'polka'
  | 'bluegrass'
  | 'dub'
  | 'grime'
  | 'eurobeat'
  | 'citypop'
  | 'baroque'
  | 'deathmetal'
  | 'blackmetal'
  | 'doommetal'
  | 'drill'
  | 'ambient_dnb'
  | 'klezmer'
  | 'glam'
  | 'krautrock'
  | 'mathrock'
  | 'postrock'
  | 'stoner'
  | 'idm'
  | 'boogie'
  | 'calypso'
  | 'salsa'
  | 'mariachi'
  | 'ragtime'
  | 'gregorian'
  | 'dreampop'
  | 'chillwave'
  | 'darksynth'
  | 'french_house'
  | 'deep_house'
  | 'psytrance'
  | 'neurofunk'
  | 'footwork'
  | 'electroswing'
  | 'neoclassical'
  | 'acid_jazz'
  | 'reggaeton'
  | 'dancehall'
  | 'gamelan'
  | 'tuareg'
  | 'choral'
  | 'cumbia'
  | 'bachata'
  | 'merengue'
  | 'samba'
  | 'fado'
  | 'qawwali'
  | 'rai'
  | 'highlife'
  | 'amapiano'
  | 'kuduro'
  | 'blackgaze'
  | 'power_metal'
  | 'thrash_metal'
  | 'speed_garage'
  | 'big_beat'
  | 'acid_techno'
  | 'minimal_techno'
  | 'gabber'
  | 'breakcore'
  | 'hardbass'
  | 'koto'
  | 'taiko'
  | 'bhangra'
  | 'carnatic'
  | 'gnawa'
  | 'soukous'
  | 'zydeco'
  | 'soca'
  | 'forro'
  | 'rembetiko'
  | 'synthpop'
  | 'italo_disco'
  | 'future_bass'
  | 'liquid_dnb'
  | 'jungle'
  | 'dub_techno'
  | 'melodeath'
  | 'sludge'
  | 'mathcore'
  | 'noise_rock';

export type SubgenreId =
  | 'acid'
  | 'dnb'
  | 'dubstep'
  | 'trance'
  | 'synthwave'
  | 'thrash'
  | 'doom'
  | 'blackmetal'
  | 'trap'
  | 'boombap'
  | 'industrial'
  | 'shoegaze'
  | 'psychedelic'
  | 'ska'
  | 'chiptune'
  | 'bebop'
  | 'baroque'
  | 'cinematic'
  | 'afrobeat'
  | 'bluegrass'
  | 'phonk'
  | 'jungle'
  | 'idolpop'
  | 'darkwave'
  | 'hardstyle'
  | 'gabber'
  | 'breakcore'
  | 'vaporwave'
  | 'hyperpop'
  | 'glitch'
  | 'cyberpunk'
  | 'electroswing'
  | 'nu_metal'
  | 'deathcore'
  | 'powermetal'
  | 'stoner'
  | 'mathrock'
  | 'postrock'
  | 'emo'
  | 'poppunk'
  | 'crustpunk'
  | 'drill'
  | 'grime'
  | 'chopped'
  | 'cloudrap'
  | 'g_funk'
  | 'citypop'
  | 'eurobeat'
  | 'frenchhouse'
  | 'minimal'
  | 'goa'
  | 'riddim'
  | 'dancehall'
  | 'dub'
  | 'flamenco'
  | 'cumbia'
  | 'mariachi'
  | 'klezmer'
  | 'taiko'
  | 'dungeon_synth'
  | 'motown'
  | 'symphonic'
  | 'mathcore'
  | 'speedcore'
  | 'witchhouse'
  | 'nightcore'
  | 'futurebass'
  | 'ukgarage'
  | 'soca'
  | 'zydeco'
  | 'polka'
  | 'gregorian'
  | 'acidjazz'
  | 'postmetal'
  | 'sludge'
  | 'melodeath'
  | 'dreamwave'
  | 'glitchhop'
  | 'footwork'
  | 'baltimore'
  | 'reggaeton'
  | 'kuduro'
  | 'blueeyed'
  | 'choral'
  | 'liquid_dnb'
  | 'neurofunk'
  | 'italo_disco'
  | 'darksynth'
  | 'space_rock'
  | 'noise_rock'
  | 'math_metal'
  | 'folk_metal'
  | 'jazz_fusion'
  | 'acid_house'
  | 'chillwave'
  | 'plunderphonics'
  | 'motorik'
  | 'hyper_dnb'
  | 'acid_breaks'
  | 'electro_clash'
  | 'gothic_metal'
  | 'symphonic_metal'
  | 'midwest_emo'
  | 'surf_punk'
  | 'jazz_rap'
  | 'conscious_hiphop'
  | 'dub_techno'
  | 'ambient_house'
  | 'melodic_techno'
  | 'future_funk'
  | 'hard_bop'
  | 'cool_jazz'
  | 'thrash_punk'
  | 'skate_punk'
  | 'power_pop'
  | 'art_pop'
  | 'trap_metal'
  | 'boom_trap'
  | 'desert_blues'
  | 'neofolk'
  | 'witch_house'
  | 'coldwave'
  | 'synthpunk'
  | 'noise_pop'
  | 'dream_techno'
  | 'acid_trance'
  | 'hard_trance'
  | 'progressive_house'
  | 'tech_house'
  | 'microhouse'
  | 'drill_n_bass'
  | 'ragga_jungle'
  | 'horrorcore'
  | 'memphis_rap'
  | 'crunk'
  | 'hyphy'
  | 'boogie_woogie'
  | 'gypsy_jazz'
  | 'chamber_pop'
  | 'folk_punk'
  | 'celtic_punk'
  | 'viking_metal'
  | 'pirate_metal'
  | 'djent';

export type FloorPattern =
  | 'grid'
  | 'checker'
  | 'hex'
  | 'stripes'
  | 'cobble'
  | 'circuit'
  | 'marble'
  | 'wood'
  | 'tatami'
  | 'mosaic'
  | 'lava'
  | 'neon_tile'
  | 'prism'
  | 'cyber_hex'
  | 'bamboo'
  | 'vinyl_ring'
  | 'stained_glass'
  | 'circuit_gold'
  | 'volcanic'
  | 'starfield';

export interface GenrePalette {
  bg: string;
  floorA: string;
  floorB: string;
  accent: string;
  highlight: string;
  outline: string;
}

export interface GenreDefinition {
  id: ParentGenreId;
  name: string;
  bpmRange: [number, number];
  defaultBpm: number;
  palette: GenrePalette;
  floorPattern: FloorPattern;
  synthStyle: string;
  description: string;
}

export interface SubgenreModifier {
  id: SubgenreId;
  name: string;
  parentHints: ParentGenreId[];
  keywords: string[];
  colorTint: string;
  badgeIcon: string;
  prefix: string;
  statMultipliers: {
    hp: number;
    speed: number;
    damage: number;
    size: number;
  };
  behaviorTag:
    | 'acid_pool'
    | 'double_dash'
    | 'bass_ring'
    | 'trance_pulse'
    | 'neon_trail'
    | 'thrash_flurry'
    | 'doom_tar'
    | 'shadow_split'
    | 'trap_burst'
    | 'shockwave'
    | 'gear_armor'
    | 'blur_dodge'
    | 'prism_shot'
    | 'offbeat_hop'
    | 'pixel_scatter'
    | 'syncopated_juke'
    | 'orbit_blades'
    | 'dramatic_slam'
    | 'polyrhythm_wave'
    | 'rapid_strum'
    | 'drift_flame'
    | 'break_clone'
    | 'star_barrage'
    | 'gloom_drain'
    | 'gabber_stomp'
    | 'breakcore_glitch'
    | 'vapor_slow'
    | 'cyber_laser'
    | 'euro_drift'
    | 'dungeon_summon'
    | 'flamenco_burst'
    | 'riddim_pulse'
    | 'chopped_drag'
    | 'taiko_quake'
    | 'power_charge'
    | 'glitch_blink';
  description: string;
}

export type EnemyArchetype =
  | 'chaser'
  | 'shooter'
  | 'dasher'
  | 'orbiter'
  | 'bomber'
  | 'summoner'
  | 'sniper'
  | 'tank'
  | 'teleporter'
  | 'bouncer';

export type SpriteShape =
  | 'slime'
  | 'skull'
  | 'bot'
  | 'knight'
  | 'bat'
  | 'turret'
  | 'golem'
  | 'wraith'
  | 'idol'
  | 'serpent'
  | 'monolith'
  | 'vinyl'
  | 'mech'
  | 'angel'
  | 'spider'
  | 'samurai'
  | 'dj'
  | 'dragon'
  | 'cactus'
  | 'jester'
  | 'oni'
  | 'phoenix'
  | 'kraken'
  | 'clockwork'
  | 'sphinx'
  | 'hydra'
  | 'vampire'
  | 'reaper'
  | 'gargoyle'
  | 'scarecrow'
  | 'valkyrie'
  | 'ufo'
  | 'minotaur'
  | 'cerberus'
  | 'djinn'
  | 'anubis'
  | 'cyclops'
  | 'chimera'
  | 'mantis'
  | 'beetle'
  | 'leviathan'
  | 'behemoth'
  | 'seraph'
  | 'lichen'
  | 'mimic'
  | 'scorp'
  | 'owl'
  | 'manticore';

export interface EnemyDefinition {
  id: string;
  name: string;
  genreId: ParentGenreId;
  isBoss: boolean;
  tier: 1 | 2 | 3;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xpValue: number;
  archetype: EnemyArchetype;
  beatCadence: number; // acts/attacks every N beats (1, 2, 4, etc.)
  attackPattern: string;
  spriteSeed: number;
  spriteShape: SpriteShape;
  lore: string;
}

export type UpgradeRarity = 'COMMON' | 'RARE' | 'LEGENDARY';

export type UpgradeEffectType =
  | 'damage_pct'
  | 'attack_arc'
  | 'attack_range'
  | 'move_speed'
  | 'max_hp'
  | 'heal_hp'
  | 'beat_window'
  | 'crit_perfect'
  | 'lifesteal'
  | 'dash_cooldown'
  | 'dash_lightning'
  | 'orbital_disc'
  | 'bass_nova'
  | 'xp_magnet'
  | 'groove_gain'
  | 'projectile_echo';

export interface UpgradeDefinition {
  id: string;
  name: string;
  rarity: UpgradeRarity;
  icon: string;
  description: string;
  maxStacks: number;
  effectType: UpgradeEffectType;
  value: number;
}

export type TrackSource = 'youtube' | 'local' | 'synth';

export interface SongTerrainProfile {
  bass: number[];
  mids: number[];
  highs: number[];
  dynamicRange: number;
}

export interface SongTrack {
  id: string;
  title: string;
  artist: string;
  source: TrackSource;
  youtubeId?: string;
  bpm: number;
  beatOffsetMs: number;
  durationSec: number;
  parentGenre: ParentGenreId;
  subgenres: SubgenreId[];
  artworkUrl?: string;
  terrainProfile?: SongTerrainProfile;
}

export type BeatJudgment = 'PERFECT' | 'GOOD' | 'OFF';

export type SongPhase =
  | 'INTRO'
  | 'VERSE'
  | 'CHORUS'
  | 'MINIBOSS'
  | 'BRIDGE'
  | 'FINAL_BOSS'
  | 'ENCORE';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  groove: number; // 0..100
  dashCooldown: number;
  invulnTimer: number;
  hitFlashTimer: number;
  attackAnimTimer: number;
  facing: number; // -1 left, 1 right
  walkPhase: number;
}

export interface EnemyEntity {
  uid: number;
  defId: string;
  name: string;
  genreId: ParentGenreId;
  subgenres: SubgenreId[];
  isBoss: boolean;
  archetype: EnemyArchetype;
  spriteShape: SpriteShape;
  spriteSeed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  beatCadence: number;
  lastActionBeat: number;
  telegraphTimer: number;
  telegraphAngle: number;
  hitFlashTimer: number;
  slowTimer: number;
  stateTimer: number;
  phase: number;
}

export interface Projectile {
  uid: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  color: string;
  pierce: number;
  spawnsHazard?: SubgenreId;
}

export interface HazardZone {
  uid: number;
  kind: 'acid' | 'tar' | 'wobble' | 'flame' | 'laser' | 'nova';
  fromPlayer: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  damagePerTick: number;
  slowFactor: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface Pickup {
  uid: number;
  kind: 'xp' | 'heal' | 'groove';
  x: number;
  y: number;
  value: number;
  life: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export type BeatTrackerStyle = 'foot_rail' | 'approach_ring' | 'overhead_arc';

export interface SongTimelineMarker {
  timeSec: number;
  kind: 'miniboss' | 'final_boss' | 'spike';
  label: string;
}

export interface SongTimelineView {
  durationSec: number;
  verseSec: number;
  chorusSec: number;
  minibossSec: number;
  finalBossSec: number;
  markers: SongTimelineMarker[];
}

export interface GameSettings {
  crtScanlines: boolean;
  screenShake: boolean;
  strictBeatMode: boolean;
  autoBeatAttack: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  globalBeatOffsetMs?: number;
  youtubeApiKey?: string;
  autoAdvancePlaylist?: boolean;
  beatTrackerStyle?: BeatTrackerStyle;
  controllerRumble?: boolean;
  hd2dMode?: boolean;
}

/** Build state carried over between consecutive tracks in a playlist run. */
export interface RunCarryOver {
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  activeUpgrades: Record<string, number>;
  score: number;
  kills: number;
  maxCombo: number;
  parries: number;
  rerollsLeft: number;
  banishesLeft: number;
  banishedUpgrades: string[];
}

export interface GameStateSnapshot {
  status: 'MENU' | 'PLAYING' | 'PAUSED' | 'LEVEL_UP' | 'VICTORY' | 'GAME_OVER';
  track: SongTrack;
  elapsedSec: number;
  phase: SongPhase;
  beatIndex: number;
  beatProgress: number; // 0..1
  lastJudgment: BeatJudgment | null;
  lastJudgmentTime: number;
  combo: number;
  maxCombo: number;
  score: number;
  kills: number;
  perfectHits: number;
  goodHits: number;
  offHits: number;
  player: PlayerState;
  activeUpgrades: Record<string, number>;
  pendingUpgradeChoices: UpgradeDefinition[];
  activeBoss: EnemyEntity | null;
  enemyCount: number;
  // ---- Phase C extras (optional for backward compatibility)
  /** Live Style Rank: D, C, B, A, S, SS, SSS. */
  styleRank?: StyleRank;
  /** 0..100 style meter driving the rank. */
  styleScore?: number;
  feverActive?: boolean;
  /** Seconds of FEVER OVERDRIVE remaining. */
  feverTimer?: number;
  /** Active Overclocked Relic Synergy ids. */
  activeSynergies?: string[];
  rerollsLeft?: number;
  banishesLeft?: number;
  parries?: number;
  perfectChain?: number;
  characterId?: string;
  mutators?: string[];
  /** Beat Credits earned (final once the run has ended). */
  creditsEarned?: number;
  // ---- Phase E extras (optional for backward compatibility)
  /** Interactive arena objects & stage dressing (read-only views). */
  arena?: ArenaObjectsView;
  /** Song timeline markers & phase boundaries for HUD song progress bar. */
  songTimeline?: SongTimelineView;
}

// =====================================================================================
// Phase E — Interactive Arena Systems & Stage Eye Candy
// =====================================================================================

export type ArenaCrateVariant = 'crate' | 'boombox';

/** Destructible vinyl crate / boombox that drops pickups when shattered. */
export interface ArenaCrate {
  uid: number;
  variant: ArenaCrateVariant;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  /** Random phase so crates don't bob in lockstep. */
  bobPhase: number;
}

/** Risk/Reward Beat Shrine: land on-beat strikes inside its ring to fill the pips. */
export interface BeatShrine {
  uid: number;
  x: number;
  y: number;
  /** Radius of the ground ring the player must stand inside. */
  radius: number;
  charge: number;
  required: number;
  /** Seconds left before the shrine fades if not completed. */
  life: number;
  maxLife: number;
  completed: boolean;
  /** Short flash timer after each pip fills / on completion. */
  pulseTimer: number;
}

/** Spinning PS1 memory-card chest dropped by defeated (mini/encore) bosses. */
export interface BossChest {
  uid: number;
  x: number;
  y: number;
  radius: number;
  /** Seconds since dropped (drives spin + pickup delay). */
  age: number;
  collected: boolean;
}

export type StagePropKind = 'speaker_stack' | 'lantern' | 'obelisk' | 'amp_wall';

/** Decorative, non-interactive concert-stage prop placed around the arena edges. */
export interface StageProp {
  kind: StagePropKind;
  x: number;
  y: number;
  /** 1 = default sprite size. */
  scale: number;
  /** Mirror horizontally (right-side props face inward). */
  flip: boolean;
  color: string;
  accent: string;
  seed: number;
}

export interface ArenaObjectsView {
  crates: ReadonlyArray<ArenaCrate>;
  shrines: ReadonlyArray<BeatShrine>;
  chests: ReadonlyArray<BossChest>;
  stageProps: ReadonlyArray<StageProp>;
}

export type StyleRank = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';

export interface RunSummary {
  id: string;
  timestamp: number;
  trackTitle: string;
  parentGenre: ParentGenreId;
  subgenres: SubgenreId[];
  victory: boolean;
  score: number;
  kills: number;
  maxCombo: number;
  accuracyPct: number;
  durationSec: number;
  levelReached: number;
  // ---- Phase C extras (optional for backward compatibility)
  characterId?: string;
  mutators?: string[];
  creditsEarned?: number;
  /** Highest Style Rank reached during the run. */
  peakStyleRank?: StyleRank;
  synergies?: string[];
  bossesDefeated?: number;
  feverCount?: number;
  /** Longest streak of consecutive PERFECT strikes. */
  maxPerfectChain?: number;
  /** Enemy projectiles deflected via on-beat Scratch Parry. */
  parries?: number;
}

/** Lifetime counters used for career trophies. */
export interface CareerStats {
  kills: number;
  bossesDefeated: number;
  fevers: number;
  runs: number;
  victories: number;
  /** Parent genres with at least one completed (victorious) run. */
  genresCleared: string[];
}

export interface SaveData {
  discoveredEnemies: string[];
  discoveredGenres: ParentGenreId[];
  discoveredSubgenres: SubgenreId[];
  customTracks: SongTrack[];
  runHistory: RunSummary[];
  highScore: number;
  settings: GameSettings;
  // ---- Phase C meta-progression (optional in old saves; sanitized with defaults)
  beatCredits?: number;
  metaLevels?: Record<string, number>;
  unlockedCharacters?: string[];
  selectedCharacter?: string;
  unlockedTrophies?: string[];
  // ---- Phase F Daily Challenge persistence
  dailyCompletedDates?: string[];
  dailyBestScores?: Record<string, number>;
  /** Last-used Remix Mutators. */
  selectedMutators?: string[];
  careerStats?: CareerStats;
}
