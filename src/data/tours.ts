import type { ParentGenreId, SongTrack, SubgenreId } from '../types/game';
import { GENRES, GENRE_LIST } from './genres';
import { SUBGENRE_LIST } from './subgenres';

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

function makeSynthTrack(
  id: string,
  title: string,
  artist: string,
  parentGenre: ParentGenreId,
  subgenres: SubgenreId[],
  bpm?: number,
  durationSec = 150,
): SongTrack {
  return {
    id,
    title,
    artist,
    source: 'synth',
    bpm: bpm ?? GENRES[parentGenre].defaultBpm,
    beatOffsetMs: 0,
    durationSec,
    parentGenre,
    subgenres,
  };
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
      makeSynthTrack(
        'tour_cyber_1',
        'Chrome Highway Run',
        'BBS Synth Ensemble',
        'synthwave',
        ['cyberpunk', 'synthwave'],
        118,
      ),
      makeSynthTrack(
        'tour_cyber_2',
        'Two-Step Reactor',
        'BBS Synth Ensemble',
        'techno',
        ['ukgarage', 'acid'],
        138,
      ),
      makeSynthTrack(
        'tour_cyber_3',
        'Overclocked Angel',
        'BBS Synth Ensemble',
        'hyperpop',
        ['nightcore', 'futurebass'],
        164,
      ),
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
      makeSynthTrack(
        'tour_world_1',
        'Lagos Twilight Pulse',
        'BBS World Collective',
        'afrobeat',
        ['afrobeat', 'soca'],
        116,
      ),
      makeSynthTrack(
        'tour_world_2',
        'Sevilla Fire Palmas',
        'BBS World Collective',
        'flamenco',
        ['flamenco', 'mariachi'],
        126,
      ),
      makeSynthTrack(
        'tour_world_3',
        'Harbor Lantern O-Daiko',
        'BBS World Collective',
        'enka',
        ['taiko', 'klezmer'],
        92,
      ),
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
      makeSynthTrack(
        'tour_metal_1',
        'Forge of Double-Kicks',
        'BBS Iron Forge',
        'metal',
        ['thrash', 'powermetal'],
        158,
      ),
      makeSynthTrack(
        'tour_metal_2',
        'Panic Chord Pit',
        'BBS Iron Forge',
        'hardcore',
        ['mathcore', 'speedcore'],
        180,
      ),
      makeSynthTrack(
        'tour_metal_3',
        'Valkyrie Aria Finale',
        'BBS Iron Forge',
        'opera',
        ['symphonic', 'gregorian'],
        112,
      ),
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
      makeSynthTrack(
        'tour_velvet_1',
        'Golden Tambourine Hour',
        'BBS Velvet Quartet',
        'soul',
        ['motown', 'g_funk'],
        102,
      ),
      makeSynthTrack(
        'tour_velvet_2',
        'Speakeasy Bounce',
        'BBS Velvet Quartet',
        'swing',
        ['electroswing', 'bebop'],
        142,
      ),
      makeSynthTrack(
        'tour_velvet_3',
        'Lavender Fuzz Drift',
        'BBS Velvet Quartet',
        'shoegaze',
        ['shoegaze', 'witchhouse'],
        108,
      ),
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
      makeSynthTrack(
        'tour_arcade_1',
        'Insert Coin Cathedral',
        'BBS Chip Brigade',
        'chiptune',
        ['chiptune', 'dungeon_synth'],
        144,
      ),
      makeSynthTrack(
        'tour_arcade_2',
        'Neon Boardwalk Wipeout',
        'BBS Chip Brigade',
        'surf',
        ['poppunk', 'ska'],
        158,
      ),
      makeSynthTrack(
        'tour_arcade_3',
        'Atrium Sunset 1996',
        'BBS Chip Brigade',
        'vaporwave',
        ['vaporwave', 'citypop'],
        84,
      ),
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
      makeSynthTrack(
        'tour_chaos_1',
        'Stained-Glass Stomp',
        'BBS Chaos Engine',
        'gospel',
        ['gregorian', 'riddim'],
        112,
      ),
      makeSynthTrack(
        'tour_chaos_2',
        'Bayou Oompah Express',
        'BBS Chaos Engine',
        'country',
        ['zydeco', 'polka'],
        128,
      ),
      makeSynthTrack(
        'tour_chaos_3',
        'Heartbreak Breakcore',
        'BBS Chaos Engine',
        'emo',
        ['emo', 'breakcore'],
        148,
      ),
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
      makeSynthTrack(
        'tour_orbital_1',
        'Memory Card Orbit',
        'BBS Orbital Drift',
        'ambient_dnb',
        ['jungle', 'dreamwave'],
        168,
      ),
      makeSynthTrack(
        'tour_orbital_2',
        'Atrium Hologram 1998',
        'BBS Orbital Drift',
        'vaporwave',
        ['vaporwave', 'dreamwave'],
        88,
      ),
      makeSynthTrack(
        'tour_orbital_3',
        'Save Point Horizon',
        'BBS Orbital Drift',
        'soundtrack',
        ['cinematic', 'dungeon_synth'],
        108,
      ),
    ],
  },
  {
    id: 'tour_extreme_metal_abyss',
    name: 'Extreme Metal Abyss',
    icon: '🔥',
    description:
      'Relentless descent from blast-beat crypts through frostbitten tremolo spires into tectonic sludge caverns.',
    accentColor: '#dc2626',
    creditBonus: 280,
    tracks: [
      makeSynthTrack(
        'tour_abyss_1',
        'Cathedral of Blast Beats',
        'BBS Abyssal Choir',
        'deathmetal',
        ['deathcore', 'melodeath'],
        172,
      ),
      makeSynthTrack(
        'tour_abyss_2',
        'Frostbitten Spindle',
        'BBS Abyssal Choir',
        'blackmetal',
        ['blackmetal', 'symphonic'],
        156,
      ),
      makeSynthTrack(
        'tour_abyss_3',
        'Monolith of Tar',
        'BBS Abyssal Choir',
        'doommetal',
        ['doom', 'sludge'],
        76,
      ),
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
      makeSynthTrack(
        'tour_tokyo_1',
        'Shuto Bay Breeze',
        'BBS Midnight Express',
        'citypop',
        ['citypop', 'frenchhouse'],
        114,
      ),
      makeSynthTrack(
        'tour_tokyo_2',
        'Touge Redline Drift',
        'BBS Midnight Express',
        'eurobeat',
        ['eurobeat', 'nightcore'],
        154,
      ),
      makeSynthTrack(
        'tour_tokyo_3',
        'Cowbell Overpass',
        'BBS Midnight Express',
        'phonk',
        ['phonk', 'trap'],
        132,
      ),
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
      makeSynthTrack(
        'tour_carnival_1',
        'Banjo Lightning Reel',
        'BBS Brass Caravan',
        'bluegrass',
        ['bluegrass', 'zydeco'],
        146,
      ),
      makeSynthTrack(
        'tour_carnival_2',
        'Midnight Clarinet Freylekhs',
        'BBS Brass Caravan',
        'klezmer',
        ['klezmer', 'mariachi'],
        128,
      ),
      makeSynthTrack(
        'tour_carnival_3',
        'Tuba Carousel Stampede',
        'BBS Brass Caravan',
        'polka',
        ['polka', 'ska'],
        136,
      ),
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
      makeSynthTrack(
        'tour_century_1',
        'Tassili Mirage Caravan',
        'BBS Century Collective',
        'tuareg',
        ['desert_blues', 'psychedelic'],
        116,
      ),
      makeSynthTrack(
        'tour_century_2',
        'Bronze Pendulum Court',
        'BBS Century Collective',
        'gamelan',
        ['taiko', 'trance'],
        108,
      ),
      makeSynthTrack(
        'tour_century_3',
        'Dembow Solar Flare',
        'BBS Century Collective',
        'reggaeton',
        ['reggaeton', 'dancehall'],
        98,
      ),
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
      makeSynthTrack(
        'tour_y2k_1',
        'Strobe Filter 2000',
        'BBS Millennium Sound',
        'french_house',
        ['frenchhouse', 'future_funk'],
        124,
      ),
      makeSynthTrack(
        'tour_y2k_2',
        'Fractals at Dawn',
        'BBS Millennium Sound',
        'psytrance',
        ['goa', 'trance'],
        142,
      ),
      makeSynthTrack(
        'tour_y2k_3',
        'Reese Bass Singularity',
        'BBS Millennium Sound',
        'neurofunk',
        ['neurofunk', 'hyper_dnb'],
        174,
      ),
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
  const s3 = nextRand(s2);
  const s4 = nextRand(s3);
  const s5 = nextRand(s4);

  const dailyGenrePool = getDailyGenrePool();
  const genre = dailyGenrePool[s1 % dailyGenrePool.length];
  const sub1 = SUBGENRE_LIST[s2 % SUBGENRE_LIST.length];
  let sub2Idx = s3 % SUBGENRE_LIST.length;
  if (SUBGENRE_LIST[sub2Idx].id === sub1.id) {
    sub2Idx = (sub2Idx + 1) % SUBGENRE_LIST.length;
  }
  const sub2 = SUBGENRE_LIST[sub2Idx];

  const characterId = DAILY_CHARACTER_IDS[s4 % DAILY_CHARACTER_IDS.length];
  const mutator = DAILY_MUTATOR_IDS[s5 % DAILY_MUTATOR_IDS.length];

  const title = `Daily Mix: ${sub1.name} ${genre.name}`;
  const track: SongTrack = {
    id: `daily_${resolvedDate}`,
    title,
    artist: `Seed #${String(seed % 10000).padStart(4, '0')}`,
    source: 'synth',
    bpm: genre.defaultBpm,
    beatOffsetMs: 0,
    durationSec: 150,
    parentGenre: genre.id,
    subgenres: [sub1.id, sub2.id],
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
