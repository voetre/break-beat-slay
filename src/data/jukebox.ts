import type { ParentGenreId, SongTrack, SubgenreId } from '../types/game';
import { GENRES } from './genres';
import { SUBGENRES, SUBGENRE_LIST } from './subgenres';

export const CURATED_TRACKS: SongTrack[] = [
  // Electronic
  {
    id: 'track_daft_around',
    title: 'Around the World',
    artist: 'Daft Punk',
    source: 'youtube',
    youtubeId: 'K0HSD_i2DvA',
    bpm: 121,
    beatOffsetMs: 0,
    durationSec: 240,
    parentGenre: 'electronic',
    subgenres: ['synthwave'],
  },
  {
    id: 'track_darude_sandstorm',
    title: 'Sandstorm',
    artist: 'Darude',
    source: 'youtube',
    youtubeId: 'y6120QOlsfU',
    bpm: 136,
    beatOffsetMs: 0,
    durationSec: 225,
    parentGenre: 'electronic',
    subgenres: ['trance', 'acid'],
  },
  {
    id: 'track_prodigy_firestarter',
    title: 'Firestarter',
    artist: 'The Prodigy',
    source: 'youtube',
    youtubeId: 'wmin5WkOuPw',
    bpm: 142,
    beatOffsetMs: 0,
    durationSec: 230,
    parentGenre: 'electronic',
    subgenres: ['jungle', 'industrial'],
  },
  {
    id: 'track_skrillex_scary',
    title: 'Scary Monsters and Nice Sprites',
    artist: 'Skrillex',
    source: 'youtube',
    youtubeId: 'WSeNSzJ2-Jw',
    bpm: 140,
    beatOffsetMs: 0,
    durationSec: 243,
    parentGenre: 'electronic',
    subgenres: ['dubstep'],
  },
  {
    id: 'track_pendulum_tarantula',
    title: 'Propane Nightmares',
    artist: 'Pendulum',
    source: 'youtube',
    youtubeId: '04QpInkz9so',
    bpm: 174,
    beatOffsetMs: 0,
    durationSec: 255,
    parentGenre: 'electronic',
    subgenres: ['dnb'],
  },
  {
    id: 'track_kavinsky_nightcall',
    title: 'Nightcall',
    artist: 'Kavinsky',
    source: 'youtube',
    youtubeId: 'MV_3Dpw-BRY',
    bpm: 91,
    beatOffsetMs: 0,
    durationSec: 258,
    parentGenre: 'electronic',
    subgenres: ['synthwave', 'darkwave'],
  },

  // Rock
  {
    id: 'track_nirvana_smells',
    title: 'Smells Like Teen Spirit',
    artist: 'Nirvana',
    source: 'youtube',
    youtubeId: 'hTWKbfoikeg',
    bpm: 117,
    beatOffsetMs: 0,
    durationSec: 278,
    parentGenre: 'rock',
    subgenres: ['shoegaze'],
  },
  {
    id: 'track_white_stripes_seven',
    title: 'Seven Nation Army',
    artist: 'The White Stripes',
    source: 'youtube',
    youtubeId: '0J2QdDbelmY',
    bpm: 124,
    beatOffsetMs: 0,
    durationSec: 232,
    parentGenre: 'rock',
    subgenres: ['psychedelic'],
  },
  {
    id: 'track_tame_less',
    title: 'The Less I Know The Better',
    artist: 'Tame Impala',
    source: 'youtube',
    youtubeId: '2SUwOgmvzK4',
    bpm: 117,
    beatOffsetMs: 0,
    durationSec: 217,
    parentGenre: 'rock',
    subgenres: ['psychedelic'],
  },
  {
    id: 'track_mbv_only',
    title: 'Only Shallow',
    artist: 'My Bloody Valentine',
    source: 'youtube',
    youtubeId: 'l9-NOIalUYU',
    bpm: 122,
    beatOffsetMs: 0,
    durationSec: 257,
    parentGenre: 'rock',
    subgenres: ['shoegaze'],
  },

  // Metal
  {
    id: 'track_metallica_puppets',
    title: 'Master of Puppets',
    artist: 'Metallica',
    source: 'youtube',
    youtubeId: 'xnKhsTXoKCI',
    bpm: 168,
    beatOffsetMs: 0,
    durationSec: 300,
    parentGenre: 'metal',
    subgenres: ['thrash'],
  },
  {
    id: 'track_sabbath_iron',
    title: 'Iron Man',
    artist: 'Black Sabbath',
    source: 'youtube',
    youtubeId: '5s7_WbiR79E',
    bpm: 78,
    beatOffsetMs: 0,
    durationSec: 295,
    parentGenre: 'metal',
    subgenres: ['doom'],
  },
  {
    id: 'track_rammstein_duhast',
    title: 'Du Hast',
    artist: 'Rammstein',
    source: 'youtube',
    youtubeId: 'W3q8Od5qJio',
    bpm: 125,
    beatOffsetMs: 0,
    durationSec: 235,
    parentGenre: 'metal',
    subgenres: ['industrial'],
  },

  // Hip-Hop
  {
    id: 'track_mobb_shook',
    title: 'Shook Ones, Pt. II',
    artist: 'Mobb Deep',
    source: 'youtube',
    youtubeId: 'yoYZf-lBF_U',
    bpm: 94,
    beatOffsetMs: 0,
    durationSec: 266,
    parentGenre: 'hiphop',
    subgenres: ['boombap'],
  },
  {
    id: 'track_travis_sicko',
    title: 'SICKO MODE',
    artist: 'Travis Scott',
    source: 'youtube',
    youtubeId: '6ONRf7h3Mdk',
    bpm: 155,
    beatOffsetMs: 0,
    durationSec: 245,
    parentGenre: 'hiphop',
    subgenres: ['trap'],
  },
  {
    id: 'track_dvrst_close',
    title: 'Close Eyes',
    artist: 'DVRST',
    source: 'youtube',
    youtubeId: 'ao4RCon11eY',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 192,
    parentGenre: 'hiphop',
    subgenres: ['phonk'],
  },

  // Pop
  {
    id: 'track_weeknd_blinding',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    source: 'youtube',
    youtubeId: '4NRXx6U8ABQ',
    bpm: 171,
    beatOffsetMs: 0,
    durationSec: 200,
    parentGenre: 'pop',
    subgenres: ['synthwave'],
  },
  {
    id: 'track_miku_ievan',
    title: 'World Is Mine',
    artist: 'Hatsune Miku',
    source: 'youtube',
    youtubeId: 'NY__VTIUsiU',
    bpm: 165,
    beatOffsetMs: 0,
    durationSec: 254,
    parentGenre: 'pop',
    subgenres: ['idolpop', 'chiptune'],
  },

  // Jazz
  {
    id: 'track_brubeck_takefive',
    title: 'Take Five',
    artist: 'Dave Brubeck Quartet',
    source: 'youtube',
    youtubeId: 'vmDDOFXSgAs',
    bpm: 174,
    beatOffsetMs: 0,
    durationSec: 240,
    parentGenre: 'jazz',
    subgenres: ['bebop'],
  },
  {
    id: 'track_miles_sowhat',
    title: 'So What',
    artist: 'Miles Davis',
    source: 'youtube',
    youtubeId: 'zqNTltOGh5c',
    bpm: 136,
    beatOffsetMs: 0,
    durationSec: 270,
    parentGenre: 'jazz',
    subgenres: ['bebop'],
  },

  // Classical
  {
    id: 'track_vivaldi_winter',
    title: 'Winter (The Four Seasons)',
    artist: 'Antonio Vivaldi',
    source: 'youtube',
    youtubeId: 'TZCfydWF48c',
    bpm: 126,
    beatOffsetMs: 0,
    durationSec: 215,
    parentGenre: 'classical',
    subgenres: ['baroque', 'cinematic'],
  },
  {
    id: 'track_zimmer_time',
    title: 'Time (Inception OST)',
    artist: 'Hans Zimmer',
    source: 'youtube',
    youtubeId: 'RxabLA7UQ9k',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 275,
    parentGenre: 'classical',
    subgenres: ['cinematic'],
  },

  // Funk
  {
    id: 'track_stevie_superstition',
    title: 'Superstition',
    artist: 'Stevie Wonder',
    source: 'youtube',
    youtubeId: '0CFuCYNx-1g',
    bpm: 100,
    beatOffsetMs: 0,
    durationSec: 245,
    parentGenre: 'funk',
    subgenres: ['afrobeat'],
  },
  {
    id: 'track_ewf_september',
    title: 'September',
    artist: 'Earth, Wind & Fire',
    source: 'youtube',
    youtubeId: 'Gs069dndIYk',
    bpm: 126,
    beatOffsetMs: 0,
    durationSec: 215,
    parentGenre: 'funk',
    subgenres: ['psychedelic'],
  },

  // Reggae
  {
    id: 'track_marley_three',
    title: 'Three Little Birds',
    artist: 'Bob Marley',
    source: 'youtube',
    youtubeId: 'HNBCVM4KbUM',
    bpm: 74,
    beatOffsetMs: 0,
    durationSec: 180,
    parentGenre: 'reggae',
    subgenres: ['ska'],
  },
  {
    id: 'track_scientist_dub',
    title: 'Dance of the Vampires',
    artist: 'Scientist',
    source: 'youtube',
    youtubeId: '0i2g8L7v9q0',
    bpm: 78,
    beatOffsetMs: 0,
    durationSec: 220,
    parentGenre: 'reggae',
    subgenres: ['dubstep', 'jungle'],
  },

  // Punk
  {
    id: 'track_ramones_blitz',
    title: 'Blitzkrieg Bop',
    artist: 'Ramones',
    source: 'youtube',
    youtubeId: '268C3N2dDjs',
    bpm: 177,
    beatOffsetMs: 0,
    durationSec: 132,
    parentGenre: 'punk',
    subgenres: ['thrash'],
  },
  {
    id: 'track_rbf_sellout',
    title: 'Sell Out',
    artist: 'Reel Big Fish',
    source: 'youtube',
    youtubeId: 'AEKbFMvkLIc',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 227,
    parentGenre: 'punk',
    subgenres: ['ska'],
  },

  // Folk
  {
    id: 'track_billy_dust',
    title: 'Dust in a Baggie',
    artist: 'Billy Strings',
    source: 'youtube',
    youtubeId: 'V1f0c1zQ7xY',
    bpm: 128,
    beatOffsetMs: 0,
    durationSec: 195,
    parentGenre: 'folk',
    subgenres: ['bluegrass'],
  },

  // Ambient
  {
    id: 'track_molchat_sudno',
    title: 'Sudno',
    artist: 'Molchat Doma',
    source: 'youtube',
    youtubeId: 'HR5zpFs7YpY',
    bpm: 100,
    beatOffsetMs: 0,
    durationSec: 142,
    parentGenre: 'ambient',
    subgenres: ['darkwave'],
  },
  {
    id: 'track_eno_airport',
    title: 'Ambient 1: Music for Airports (1/1)',
    artist: 'Brian Eno',
    source: 'youtube',
    youtubeId: 'vNwYtllyt3Q',
    bpm: 72,
    beatOffsetMs: 0,
    durationSec: 270,
    parentGenre: 'ambient',
    subgenres: ['cinematic'],
  },
];

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts an 11-character YouTube video ID from a URL, short link, embed URL,
 * shorts URL, or raw video ID. Returns null when invalid.
 */
export function parseYouTubeId(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && YOUTUBE_ID_RE.test(id) ? id : null;
    }

    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const vParam = url.searchParams.get('v');
      if (vParam && YOUTUBE_ID_RE.test(vParam)) return vParam;

      const segments = url.pathname.split('/').filter(Boolean);
      const markerIdx = segments.findIndex((s) =>
        ['embed', 'shorts', 'live', 'v'].includes(s.toLowerCase()),
      );
      if (markerIdx !== -1 && segments[markerIdx + 1]) {
        const id = segments[markerIdx + 1];
        return YOUTUBE_ID_RE.test(id) ? id : null;
      }
    }
    return null;
  } catch {
    // Fall through to regex extraction for messy pasted strings
  }

  const fallbackMatch = trimmed.match(/(?:v=|\/|youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[&?#/]|$)/);
  return fallbackMatch && YOUTUBE_ID_RE.test(fallbackMatch[1]) ? fallbackMatch[1] : null;
}

const PARENT_KEYWORDS: Record<ParentGenreId, string[]> = {
  electronic: [
    'edm', 'electronic', 'techno', 'house', 'electro', 'synth', 'rave', 'daft punk',
    'aphex', 'prodigy', 'skrillex', 'pendulum', 'deadmau5', 'club', 'bpm', 'trance',
    'dubstep', 'dnb', 'drum and bass', 'acid', 'jungle', 'chiptune', '8-bit',
  ],
  rock: [
    'rock', 'grunge', 'indie', 'alt', 'alternative', 'guitar', 'nirvana', 'oasis',
    'radiohead', 'foo fighters', 'queen', 'led zeppelin', 'white stripes', 'tame impala',
    'shoegaze', 'psychedelic', 'garage',
  ],
  metal: [
    'metal', 'heavy', 'death', 'black metal', 'thrash', 'doom', 'sludge', 'core',
    'metallica', 'slayer', 'megadeth', 'sabbath', 'iron maiden', 'rammstein', 'pantera',
    'slipknot', 'industrial', 'riff', 'mosh',
  ],
  hiphop: [
    'hip hop', 'hip-hop', 'rap', 'trap', 'boom bap', 'boombap', 'phonk', 'beat',
    'kendrick', 'drake', 'kanye', 'eminem', 'nas', 'biggie', 'tupac', 'wu-tang',
    'mobb deep', 'travis scott', 'dvrst', '808', 'cypher', 'freestyle',
  ],
  pop: [
    'pop', 'dance pop', 'hyperpop', 'k-pop', 'kpop', 'j-pop', 'jpop', 'idol', 'vocaloid',
    'miku', 'weeknd', 'dua lipa', 'taylor', 'ariana', 'charli', 'disco', 'chart',
  ],
  jazz: [
    'jazz', 'bebop', 'swing', 'bossa', 'fusion', 'sax', 'saxophone', 'trumpet',
    'miles davis', 'coltrane', 'brubeck', 'charlie parker', 'mingus', 'rhodes', 'quartet',
  ],
  classical: [
    'classical', 'symphony', 'concerto', 'sonata', 'baroque', 'orchestra', 'orchestral',
    'piano', 'violin', 'cello', 'opera', 'requiem', 'mozart', 'beethoven', 'bach',
    'vivaldi', 'chopin', 'hans zimmer', 'ost', 'soundtrack', 'score',
  ],
  funk: [
    'funk', 'groove', 'soul', 'disco', 'motown', 'slap bass', 'clavinet', 'stevie wonder',
    'james brown', 'earth wind', 'parliament', 'bootsy', 'afrobeat', 'prince',
  ],
  reggae: [
    'reggae', 'dub', 'roots', 'riddim', 'skank', 'bob marley', 'scientist', 'king tubby',
    'ska', 'dancehall', 'soundsystem', 'jamaica',
  ],
  punk: [
    'punk', 'pop punk', 'hardcore', 'post-punk', 'ramones', 'sex pistols', 'clash',
    'green day', 'blink', 'bad religion', 'reel big fish', 'riot', 'anarchy',
  ],
  folk: [
    'folk', 'acoustic', 'bluegrass', 'country', 'banjo', 'fiddle', 'mandolin', 'celtic',
    'bob dylan', 'billy strings', 'ballad', 'appalachian', 'indie folk',
  ],
  ambient: [
    'ambient', 'drone', 'darkwave', 'coldwave', 'chill', 'lofi', 'lo-fi', 'atmospheric',
    'brian eno', 'molchat doma', 'sleep', 'meditation', 'ethereal', 'vaporwave',
  ],
};

/**
 * Classifies a song title/artist/tags into a primary parent genre, up to 2 subgenre
 * modifiers, and a suggested BPM using keyword scoring.
 */
export function classifySongGenre(
  title: string,
  artist: string,
  extraTags: string[] = [],
): { parentGenre: ParentGenreId; subgenres: SubgenreId[]; suggestedBpm: number } {
  const haystack = `${title} ${artist} ${extraTags.join(' ')}`.toLowerCase();

  // Score subgenres
  const subScores: Array<{ id: SubgenreId; score: number }> = [];
  for (const sub of SUBGENRE_LIST) {
    let score = 0;
    for (const kw of sub.keywords) {
      if (haystack.includes(kw.toLowerCase())) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    if (score > 0) subScores.push({ id: sub.id, score });
  }
  subScores.sort((a, b) => b.score - a.score);
  const matchedSubs = subScores.slice(0, 2).map((s) => s.id);

  // Score parent genres (plus hint boost from matched subgenres)
  const parentScores = new Map<ParentGenreId, number>();
  for (const genreId of Object.keys(PARENT_KEYWORDS) as ParentGenreId[]) {
    let score = 0;
    for (const kw of PARENT_KEYWORDS[genreId]) {
      if (haystack.includes(kw.toLowerCase())) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    parentScores.set(genreId, score);
  }

  for (const subId of matchedSubs) {
    const sub = SUBGENRES[subId];
    for (const hint of sub.parentHints) {
      parentScores.set(hint, (parentScores.get(hint) ?? 0) + 2);
    }
  }

  let bestGenre: ParentGenreId = 'electronic';
  let bestScore = -1;
  for (const [genreId, score] of parentScores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestGenre = genreId;
    }
  }

  // Fallback subgenre if none matched directly
  const finalSubs: SubgenreId[] =
    matchedSubs.length > 0
      ? matchedSubs
      : bestGenre === 'electronic'
        ? ['synthwave']
        : bestGenre === 'metal'
          ? ['thrash']
          : bestGenre === 'hiphop'
            ? ['boombap']
            : bestGenre === 'jazz'
              ? ['bebop']
              : bestGenre === 'classical'
                ? ['baroque']
                : bestGenre === 'reggae'
                  ? ['ska']
                  : bestGenre === 'folk'
                    ? ['bluegrass']
                    : bestGenre === 'ambient'
                      ? ['darkwave']
                      : [];

  const suggestedBpm = GENRES[bestGenre].defaultBpm;

  return {
    parentGenre: bestGenre,
    subgenres: finalSubs,
    suggestedBpm,
  };
}
