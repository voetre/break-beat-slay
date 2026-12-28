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
  {
    id: 'tour_latin_carnival_fire',
    name: 'Latin & Carnival Fire',
    icon: '🔥',
    description:
      'Sun-drenched street carnival rolling from swaying cumbia güiros through romantic bachata and merengue brass into samba percussion.',
    accentColor: '#fb923c',
    creditBonus: 340,
    tracks: [
      makeSynthTrack(
        'tour_latin_1',
        'Accordion Moon Promenade',
        'BBS Carnival Brigade',
        'cumbia',
        ['cumbia', 'dancehall'],
        98,
      ),
      makeSynthTrack(
        'tour_latin_2',
        'Requinto Velvet Night',
        'BBS Carnival Brigade',
        'bachata',
        ['cumbia', 'mariachi'],
        124,
      ),
      makeSynthTrack(
        'tour_latin_3',
        'Tambora Heatwave',
        'BBS Carnival Brigade',
        'merengue',
        ['soca', 'reggaeton'],
        138,
      ),
      makeSynthTrack(
        'tour_latin_4',
        'Sambadrome Confetti Surge',
        'BBS Carnival Brigade',
        'samba',
        ['afrobeat', 'flamenco'],
        104,
      ),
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
      makeSynthTrack(
        'tour_african_1',
        'Accra Brass Sunrise',
        'BBS Groove Summit',
        'highlife',
        ['afrobeat', 'jazz_fusion'],
        116,
      ),
      makeSynthTrack(
        'tour_african_2',
        'Log-Drum Horizon',
        'BBS Groove Summit',
        'amapiano',
        ['tech_house', 'afrobeat'],
        113,
      ),
      makeSynthTrack(
        'tour_african_3',
        'Luanda Strobe Sprint',
        'BBS Groove Summit',
        'kuduro',
        ['kuduro', 'footwork'],
        138,
      ),
      makeSynthTrack(
        'tour_african_4',
        'Oran Midnight Synth',
        'BBS Groove Summit',
        'rai',
        ['desert_blues', 'psychedelic'],
        122,
      ),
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
      makeSynthTrack(
        'tour_bunker_1',
        'Sub-Bass Rewind 97',
        'BBS Bunker Collective',
        'speed_garage',
        ['ukgarage', 'acid_breaks'],
        134,
      ),
      makeSynthTrack(
        'tour_bunker_2',
        'Chemical Warehouse Riot',
        'BBS Bunker Collective',
        'big_beat',
        ['acid_breaks', 'glitchhop'],
        128,
      ),
      makeSynthTrack(
        'tour_bunker_3',
        'TB-303 Tunnel Vision',
        'BBS Bunker Collective',
        'acid_techno',
        ['acid', 'acid_trance'],
        138,
      ),
      makeSynthTrack(
        'tour_bunker_4',
        'Rotterdam Concrete Kick',
        'BBS Bunker Collective',
        'gabber',
        ['gabber', 'speedcore'],
        175,
      ),
      makeSynthTrack(
        'tour_bunker_5',
        'Amen Shatter Protocol',
        'BBS Bunker Collective',
        'breakcore',
        ['breakcore', 'drill_n_bass'],
        186,
      ),
      makeSynthTrack(
        'tour_bunker_6',
        'Donk Concrete Bounce',
        'BBS Bunker Collective',
        'hardbass',
        ['hardstyle', 'hard_trance'],
        150,
      ),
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
      makeSynthTrack(
        'tour_stardust_1',
        'Lisbon Lantern Sigh',
        'BBS Astral Ensemble',
        'fado',
        ['flamenco', 'chamber_pop'],
        86,
      ),
      makeSynthTrack(
        'tour_stardust_2',
        'Harmonium Ascent',
        'BBS Astral Ensemble',
        'qawwali',
        ['gregorian', 'psychedelic'],
        106,
      ),
      makeSynthTrack(
        'tour_stardust_3',
        'Astral Tremolo Veil',
        'BBS Astral Ensemble',
        'blackgaze',
        ['blackmetal', 'shoegaze'],
        136,
      ),
      makeSynthTrack(
        'tour_stardust_4',
        'Dragonspire Overture',
        'BBS Astral Ensemble',
        'power_metal',
        ['powermetal', 'symphonic_metal'],
        164,
      ),
      makeSynthTrack(
        'tour_stardust_5',
        'Riffstorm Collider',
        'BBS Astral Ensemble',
        'thrash_metal',
        ['thrash', 'thrash_punk'],
        178,
      ),
      makeSynthTrack(
        'tour_stardust_6',
        'Monolith Click Horizon',
        'BBS Astral Ensemble',
        'minimal_techno',
        ['minimal', 'dub_techno'],
        126,
      ),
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
      makeSynthTrack(
        'tour_silk_1',
        'Plucked Lantern Courtyard',
        'BBS Silk Ensemble',
        'koto',
        ['taiko', 'chamber_pop'],
        96,
      ),
      makeSynthTrack(
        'tour_silk_2',
        'O-Daiko Thunder Sanctum',
        'BBS Silk Ensemble',
        'taiko',
        ['taiko', 'cinematic'],
        116,
      ),
      makeSynthTrack(
        'tour_silk_3',
        'Punjab Harvest Drop',
        'BBS Silk Ensemble',
        'bhangra',
        ['afrobeat', 'dancehall'],
        132,
      ),
      makeSynthTrack(
        'tour_silk_4',
        'Tala Spiral Pavilion',
        'BBS Silk Ensemble',
        'carnatic',
        ['gregorian', 'psychedelic'],
        108,
      ),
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
      makeSynthTrack(
        'tour_bayou_1',
        'Essaouira Trance Pulse',
        'BBS Caravan Players',
        'gnawa',
        ['desert_blues', 'psychedelic'],
        112,
      ),
      makeSynthTrack(
        'tour_bayou_2',
        'Kinshasa Sebene Spark',
        'BBS Caravan Players',
        'soukous',
        ['afrobeat', 'jazz_fusion'],
        128,
      ),
      makeSynthTrack(
        'tour_bayou_3',
        'Atchafalaya Washboard Stomp',
        'BBS Caravan Players',
        'zydeco',
        ['zydeco', 'bluegrass'],
        126,
      ),
      makeSynthTrack(
        'tour_bayou_4',
        'Carnival Road Jab',
        'BBS Caravan Players',
        'soca',
        ['soca', 'dancehall'],
        136,
      ),
      makeSynthTrack(
        'tour_bayou_5',
        'Sertão Accordion Spin',
        'BBS Caravan Players',
        'forro',
        ['cumbia', 'polka'],
        118,
      ),
      makeSynthTrack(
        'tour_bayou_6',
        'Piraeus Midnight Bouzouki',
        'BBS Caravan Players',
        'rembetiko',
        ['klezmer', 'flamenco'],
        104,
      ),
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
      makeSynthTrack(
        'tour_club_1',
        'Chrome Skyline Anthem',
        'BBS Continuum Sound',
        'synthpop',
        ['synthwave', 'dreamwave'],
        118,
      ),
      makeSynthTrack(
        'tour_club_2',
        'Rimini Laser Arp',
        'BBS Continuum Sound',
        'italo_disco',
        ['italo_disco', 'frenchhouse'],
        122,
      ),
      makeSynthTrack(
        'tour_club_3',
        'Prism Supersaw Bloom',
        'BBS Continuum Sound',
        'future_bass',
        ['futurebass', 'trap'],
        150,
      ),
      makeSynthTrack(
        'tour_club_4',
        'Velvet Roller Express',
        'BBS Continuum Sound',
        'liquid_dnb',
        ['liquid_dnb', 'dnb'],
        172,
      ),
      makeSynthTrack(
        'tour_club_5',
        'Amen Siren Kingston',
        'BBS Continuum Sound',
        'jungle',
        ['jungle', 'ragga_jungle'],
        168,
      ),
      makeSynthTrack(
        'tour_club_6',
        'Basic Tape Horizon',
        'BBS Continuum Sound',
        'dub_techno',
        ['dub_techno', 'minimal'],
        124,
      ),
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
      makeSynthTrack(
        'tour_amp_1',
        'Gothenburg Twin-Lead Surge',
        'BBS Distortion Engine',
        'melodeath',
        ['melodeath', 'symphonic_metal'],
        168,
      ),
      makeSynthTrack(
        'tour_amp_2',
        'Marshland Amplifier Crawl',
        'BBS Distortion Engine',
        'sludge',
        ['sludge', 'doom'],
        78,
      ),
      makeSynthTrack(
        'tour_amp_3',
        'Seven-Eight Panic Riff',
        'BBS Distortion Engine',
        'mathcore',
        ['mathcore', 'noise_rock'],
        176,
      ),
      makeSynthTrack(
        'tour_amp_4',
        'Feedback Static Monolith',
        'BBS Distortion Engine',
        'noise_rock',
        ['noise_rock', 'postmetal'],
        138,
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
