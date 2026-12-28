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
];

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

  const genre = GENRE_LIST[s1 % GENRE_LIST.length];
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
