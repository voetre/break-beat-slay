import type { ParentGenreId, SongTrack } from '../types/game';
import { GENRES, GENRE_LIST } from './genres';
import { CURATED_TRACKS } from './jukebox';

export interface AlbumTour {
  id: string;
  name: string;
  icon: string;
  description: string;
  accentColor: string;
  tracks: SongTrack[];
  creditBonus: number;
}

export interface DailyChallenge {
  dateStr: string;
  title: string;
  track: SongTrack;
  characterId: string;
  mutators: string[];
  seed: number;
  creditBonus: number;
}

const DAILY_CHARACTER_IDS = [
  'vinyl_knight',
  'bass_crusher',
  'tempo_assassin',
  'synth_mage',
  'scratch_necro',
  'bomber_808',
] as const;

const DAILY_MUTATOR_IDS = [
  'double_time',
  'glass_cannon',
  'boss_rush',
  'chaos_mods',
  'iron_beat',
  'encore_horde',
] as const;

const usedTourTrackIds = new Set<string>();

function pickCuratedTrack(parentGenre: ParentGenreId): SongTrack {
  const candidates = CURATED_TRACKS.filter((t) => t.parentGenre === parentGenre);
  const chosen = candidates.find((t) => !usedTourTrackIds.has(t.id)) ?? candidates[0];
  if (!chosen) {
    throw new Error(`No curated track found for parentGenre "${parentGenre}"`);
  }
  usedTourTrackIds.add(chosen.id);
  return { ...chosen, subgenres: [...chosen.subgenres] };
}

export const ALBUM_TOURS: AlbumTour[] = [
  {
    id: 'tour_cybernetic_overdrive',
    name: 'Cybernetic Overdrive',
    icon: '🤖',
    description:
      'High-voltage circuit crawl from outrun neon highways through UK garage tunnels into hyperpop meltdown.',
    accentColor: '#00f0ff',
    creditBonus: 180,
    tracks: [
      pickCuratedTrack('synthwave'),
      pickCuratedTrack('techno'),
      pickCuratedTrack('hyperpop'),
    ],
  },
  {
    id: 'tour_world_rhythm_odyssey',
    name: 'World Rhythm Odyssey',
    icon: '🌍',
    description:
      'Globe-trotting percussion gauntlet weaving talking drums, fiery flamenco rasgueado, and thunderous taiko.',
    accentColor: '#f4a261',
    creditBonus: 200,
    tracks: [
      pickCuratedTrack('afrobeat'),
      pickCuratedTrack('flamenco'),
      pickCuratedTrack('enka'),
    ],
  },
  {
    id: 'tour_heavy_metal_crusade',
    name: 'Heavy Metal Crusade',
    icon: '⚔️',
    description:
      'Brutal three-stage siege from iron thrash pits and speedcore breakdowns to soaring symphonic opera.',
    accentColor: '#e62238',
    creditBonus: 240,
    tracks: [
      pickCuratedTrack('metal'),
      pickCuratedTrack('hardcore'),
      pickCuratedTrack('opera'),
    ],
  },
  {
    id: 'tour_midnight_velvet_groove',
    name: 'Midnight Velvet Groove',
    icon: '🎷',
    description:
      'Smooth after-hours showcase blending Motown horns, swinging ballrooms, and shimmering shoegaze haze.',
    accentColor: '#f4a922',
    creditBonus: 190,
    tracks: [
      pickCuratedTrack('soul'),
      pickCuratedTrack('swing'),
      pickCuratedTrack('shoegaze'),
    ],
  },
  {
    id: 'tour_retro_arcade_gauntlet',
    name: 'Retro Arcade Gauntlet',
    icon: '👾',
    description:
      'Fast-forward nostalgia trip from CRT square-wave dungeons through spring-reverb surf to mallsoft dreams.',
    accentColor: '#4ade80',
    creditBonus: 210,
    tracks: [
      pickCuratedTrack('chiptune'),
      pickCuratedTrack('surf'),
      pickCuratedTrack('vaporwave'),
    ],
  },
  {
    id: 'tour_genre_chaos_express',
    name: 'Genre Chaos Express',
    icon: '🎲',
    description:
      'No-rules mashup express jumping from gospel choirs to bayou zydeco polka to heartbreak emo finale.',
    accentColor: '#ff5cc8',
    creditBonus: 250,
    tracks: [
      pickCuratedTrack('gospel'),
      pickCuratedTrack('country'),
      pickCuratedTrack('emo'),
    ],
  },
  {
    id: 'tour_ps1_orbital_lounge',
    name: 'PS1 1998 Orbital Lounge',
    icon: '🛸',
    description:
      'Low-poly midnight voyage gliding from atmospheric jungle pads through nostalgic mall haze to cinematic boss skies.',
    accentColor: '#67e8f9',
    creditBonus: 260,
    tracks: [
      pickCuratedTrack('ambient_dnb'),
      pickCuratedTrack('vaporwave'),
      pickCuratedTrack('soundtrack'),
    ],
  },
  {
    id: 'tour_extreme_metal_abyss',
    name: 'Extreme Metal Abyss',
    icon: '🔥',
    description:
      'Three-stage castle siege: storm the war-torn battlefield outside the gate, breach the grand castle hall, and descend into the obsidian dungeon.',
    accentColor: '#dc2626',
    creditBonus: 280,
    tracks: [
      pickCuratedTrack('deathmetal'),
      pickCuratedTrack('blackmetal'),
      pickCuratedTrack('doommetal'),
    ],
  },
  {
    id: 'tour_neon_tokyo_midnight',
    name: 'Neon Tokyo Midnight',
    icon: '🌃',
    description:
      'Expressway run from glossy 1984 skyline funk through mountain-pass Eurobeat drifts to Phonk-lit underpasses.',
    accentColor: '#f472b6',
    creditBonus: 270,
    tracks: [
      pickCuratedTrack('citypop'),
      pickCuratedTrack('eurobeat'),
      pickCuratedTrack('phonk'),
    ],
  },
  {
    id: 'tour_global_folk_brass',
    name: 'Global Folk & Brass Carnival',
    icon: '🎺',
    description:
      'Whirlwind street parade roaring from Appalachian fiddle sprints through clarinet spirals to brass-band polka.',
    accentColor: '#fbbf24',
    creditBonus: 240,
    tracks: [
      pickCuratedTrack('bluegrass'),
      pickCuratedTrack('klezmer'),
      pickCuratedTrack('polka'),
    ],
  },
  {
    id: 'tour_century_world_odyssey',
    name: 'Century World Odyssey',
    icon: '🧭',
    description:
      'Transcontinental finale traversing Saharan guitar dunes, shimmering bronze gamelan courts, and perreo basslines.',
    accentColor: '#f59e0b',
    creditBonus: 300,
    tracks: [
      pickCuratedTrack('tuareg'),
      pickCuratedTrack('gamelan'),
      pickCuratedTrack('reggaeton'),
    ],
  },
  {
    id: 'tour_rave_millennium_2000',
    name: 'Rave Millennium 2000',
    icon: '🎆',
    description:
      'Y2K warehouse sprint from filtered Parisian disco loops through hypnotic psytrance spirals into neurofunk overdrive.',
    accentColor: '#a855f7',
    creditBonus: 320,
    tracks: [
      pickCuratedTrack('french_house'),
      pickCuratedTrack('psytrance'),
      pickCuratedTrack('neurofunk'),
    ],
  },
  {
    id: 'tour_latin_carnival_fire',
    name: 'Latin & Carnival Fire',
    icon: '🔥',
    description:
      'Sun-drenched street carnival rolling from swaying cumbia güiros through romantic bachata and merengue brass into samba percussion.',
    accentColor: '#fb923c',
    creditBonus: 340,
    tracks: [
      pickCuratedTrack('cumbia'),
      pickCuratedTrack('bachata'),
      pickCuratedTrack('merengue'),
      pickCuratedTrack('samba'),
    ],
  },
  {
    id: 'tour_african_groove_summit',
    name: 'African Groove Summit',
    icon: '🥁',
    description:
      'Continental summit uniting jubilant highlife horns, hypnotic amapiano log-drums, frantic kuduro kicks, and Algerian raï.',
    accentColor: '#f59e0b',
    creditBonus: 360,
    tracks: [
      pickCuratedTrack('highlife'),
      pickCuratedTrack('amapiano'),
      pickCuratedTrack('kuduro'),
      pickCuratedTrack('rai'),
    ],
  },
  {
    id: 'tour_rave_bunker_1997',
    name: 'Rave Bunker 1997',
    icon: '☢️',
    description:
      'Six-stage underground marathon blasting from UK speed garage and big beat straight through acid techno, gabber, breakcore, and hardbass.',
    accentColor: '#22d3ee',
    creditBonus: 420,
    tracks: [
      pickCuratedTrack('speed_garage'),
      pickCuratedTrack('big_beat'),
      pickCuratedTrack('acid_techno'),
      pickCuratedTrack('gabber'),
      pickCuratedTrack('breakcore'),
      pickCuratedTrack('hardbass'),
    ],
  },
  {
    id: 'tour_steel_and_stardust',
    name: 'Steel & Stardust',
    icon: '🌠',
    description:
      'Epic six-track pilgrimage spanning mournful fado guitars, ecstatic qawwali chants, soaring blackgaze, power and thrash steel, and minimal techno.',
    accentColor: '#e2e8f0',
    creditBonus: 440,
    tracks: [
      pickCuratedTrack('fado'),
      pickCuratedTrack('qawwali'),
      pickCuratedTrack('blackgaze'),
      pickCuratedTrack('power_metal'),
      pickCuratedTrack('thrash_metal'),
      pickCuratedTrack('minimal_techno'),
    ],
  },
  {
    id: 'tour_silk_dhol_odyssey',
    name: 'Silk & Dhol Odyssey',
    icon: '🥁',
    description:
      'Four-stage journey across plucked koto courtyards, thunderous taiko sanctuaries, booming bhangra dhols, and intricate carnatic ragas.',
    accentColor: '#f97316',
    creditBonus: 460,
    tracks: [
      pickCuratedTrack('koto'),
      pickCuratedTrack('taiko'),
      pickCuratedTrack('bhangra'),
      pickCuratedTrack('carnatic'),
    ],
  },
  {
    id: 'tour_desert_bayou_grooves',
    name: 'Desert & Bayou Grooves',
    icon: '🏜️',
    description:
      'Six-stop caravan spanning hypnotic gnawa guembri trances, sparkling soukous guitars, bayou zydeco, soca road marches, forró accordions, and rembetiko bouzouki.',
    accentColor: '#14b8a6',
    creditBonus: 480,
    tracks: [
      pickCuratedTrack('gnawa'),
      pickCuratedTrack('soukous'),
      pickCuratedTrack('zydeco'),
      pickCuratedTrack('soca'),
      pickCuratedTrack('forro'),
      pickCuratedTrack('rembetiko'),
    ],
  },
  {
    id: 'tour_neon_club_continuum',
    name: 'Neon Club Continuum',
    icon: '🪩',
    description:
      'Six-track electronic timeline from glossy synthpop and arpeggiated italo disco through future bass chords, liquid DnB, ragga jungle, and dub techno echoes.',
    accentColor: '#ec4899',
    creditBonus: 500,
    tracks: [
      pickCuratedTrack('synthpop'),
      pickCuratedTrack('italo_disco'),
      pickCuratedTrack('future_bass'),
      pickCuratedTrack('liquid_dnb'),
      pickCuratedTrack('jungle'),
      pickCuratedTrack('dub_techno'),
    ],
  },
  {
    id: 'tour_amp_distortion_overlord',
    name: 'Amp Distortion Overlord',
    icon: '🎸',
    description:
      'Four-stage stack-melting gauntlet tearing through twin-lead melodeath, tectonic sludge, chaotic mathcore, and feedback-drenched noise rock.',
    accentColor: '#ef4444',
    creditBonus: 520,
    tracks: [
      pickCuratedTrack('melodeath'),
      pickCuratedTrack('sludge'),
      pickCuratedTrack('mathcore'),
      pickCuratedTrack('noise_rock'),
    ],
  },
];

const DAILY_FEATURED_GENRE_IDS: ParentGenreId[] = [
  'ambient_dnb',
  'vaporwave',
  'soundtrack',
  'deathmetal',
  'blackmetal',
  'doommetal',
  'citypop',
  'eurobeat',
  'phonk',
  'bluegrass',
  'klezmer',
  'polka',
];

function getDailyGenrePool() {
  const seen = new Set<string>();
  const pool = [...GENRE_LIST];
  for (const g of pool) {
    seen.add(g.id);
  }
  for (const id of DAILY_FEATURED_GENRE_IDS) {
    if (!seen.has(id) && GENRES[id]) {
      pool.push(GENRES[id]);
      seen.add(id);
    }
  }
  return pool;
}

function hashDateString(dateStr: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function nextRand(state: number): number {
  let x = state >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyChallenge(dateStr?: string): DailyChallenge {
  const resolvedDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getTodayDateStr();
  const seed = hashDateString(`bbs-daily-${resolvedDate}`);

  const s1 = nextRand(seed);
  const s2 = nextRand(s1);
  const s4 = nextRand(nextRand(s2));
  const s5 = nextRand(s4);

  const dailyGenrePool = getDailyGenrePool();
  const genre = dailyGenrePool[s1 % dailyGenrePool.length];
  const genreTracks = CURATED_TRACKS.filter((t) => t.parentGenre === genre.id);
  const pickedTrack =
    genreTracks.length > 0
      ? genreTracks[s2 % genreTracks.length]
      : CURATED_TRACKS[s1 % CURATED_TRACKS.length];

  const characterId = DAILY_CHARACTER_IDS[s4 % DAILY_CHARACTER_IDS.length];
  const mutator = DAILY_MUTATOR_IDS[s5 % DAILY_MUTATOR_IDS.length];

  const title = `Daily Mix: ${pickedTrack.title}`;
  const track: SongTrack = {
    ...pickedTrack,
    subgenres: [...pickedTrack.subgenres],
  };

  return {
    dateStr: resolvedDate,
    title,
    track,
    characterId,
    mutators: [mutator],
    seed,
    creditBonus: 100,
  };
}
