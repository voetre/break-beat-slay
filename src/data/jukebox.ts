import type { ParentGenreId, SongTrack, SubgenreId } from '../types/game';
import { GENRES } from './genres';
import { SUBGENRES, SUBGENRE_LIST } from './subgenres';

export const CURATED_TRACKS: SongTrack[] = [
  // ── Electronic (6) ──────────────────────────────────────────────────────────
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
    subgenres: ['frenchhouse'],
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
    id: 'track_justice_genesis',
    title: 'Genesis',
    artist: 'Justice',
    source: 'youtube',
    youtubeId: 'VKzWLUQizz8',
    bpm: 117,
    beatOffsetMs: 0,
    durationSec: 234,
    parentGenre: 'electronic',
    subgenres: ['frenchhouse', 'electroswing'],
  },
  {
    id: 'track_venetian_hajnal',
    title: 'Hajnal',
    artist: 'Venetian Snares',
    source: 'youtube',
    youtubeId: '3QAqJAfBjN8',
    bpm: 192,
    beatOffsetMs: 0,
    durationSec: 260,
    parentGenre: 'electronic',
    subgenres: ['breakcore', 'glitch'],
  },
  {
    id: 'track_headhunterz_scrap',
    title: 'Scrap Attack',
    artist: 'Headhunterz',
    source: 'youtube',
    youtubeId: '8R1Q0yF1a1M',
    bpm: 150,
    beatOffsetMs: 0,
    durationSec: 248,
    parentGenre: 'electronic',
    subgenres: ['hardstyle', 'gabber'],
  },

  // ── Rock (4) ────────────────────────────────────────────────────────────────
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
  {
    id: 'track_qotsa_no_one_knows',
    title: 'No One Knows',
    artist: 'Queens of the Stone Age',
    source: 'youtube',
    youtubeId: 's88r_q7oufE',
    bpm: 171,
    beatOffsetMs: 0,
    durationSec: 255,
    parentGenre: 'rock',
    subgenres: ['stoner'],
  },

  // ── Metal (4) ───────────────────────────────────────────────────────────────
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
    id: 'track_dragonforce_ttfaf',
    title: 'Through the Fire and Flames',
    artist: 'DragonForce',
    source: 'youtube',
    youtubeId: '0jgrCKhxE1s',
    bpm: 200,
    beatOffsetMs: 0,
    durationSec: 305,
    parentGenre: 'metal',
    subgenres: ['powermetal'],
  },
  {
    id: 'track_soad_chop',
    title: 'Chop Suey!',
    artist: 'System of a Down',
    source: 'youtube',
    youtubeId: 'CSvFpBOe8eY',
    bpm: 127,
    beatOffsetMs: 0,
    durationSec: 210,
    parentGenre: 'metal',
    subgenres: ['nu_metal', 'deathcore'],
  },

  // ── Hip-Hop (4) ─────────────────────────────────────────────────────────────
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
  {
    id: 'track_snoop_gin',
    title: 'Gin and Juice',
    artist: 'Snoop Dogg',
    source: 'youtube',
    youtubeId: 'fWCZse1iwE0',
    bpm: 95,
    beatOffsetMs: 0,
    durationSec: 211,
    parentGenre: 'hiphop',
    subgenres: ['g_funk'],
  },

  // ── Pop (3) ─────────────────────────────────────────────────────────────────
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
    id: 'track_charli_vroom',
    title: 'Vroom Vroom',
    artist: 'Charli XCX',
    source: 'youtube',
    youtubeId: 'qfAqtFuGjWM',
    bpm: 152,
    beatOffsetMs: 0,
    durationSec: 193,
    parentGenre: 'pop',
    subgenres: ['hyperpop'],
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

  // ── Jazz (2) ────────────────────────────────────────────────────────────────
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

  // ── Classical (2) ───────────────────────────────────────────────────────────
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

  // ── Funk (2) ────────────────────────────────────────────────────────────────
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

  // ── Reggae (2) ──────────────────────────────────────────────────────────────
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
    subgenres: ['dancehall'],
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
    subgenres: ['dub'],
  },

  // ── Punk (3) ────────────────────────────────────────────────────────────────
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
    id: 'track_blink_small',
    title: 'All The Small Things',
    artist: 'blink-182',
    source: 'youtube',
    youtubeId: '9Ht5RZpzPqw',
    bpm: 149,
    beatOffsetMs: 0,
    durationSec: 167,
    parentGenre: 'punk',
    subgenres: ['poppunk'],
  },
  {
    id: 'track_mcr_black_parade',
    title: 'Welcome to the Black Parade',
    artist: 'My Chemical Romance',
    source: 'youtube',
    youtubeId: 'RRKJiM9Njr8',
    bpm: 96,
    beatOffsetMs: 0,
    durationSec: 311,
    parentGenre: 'punk',
    subgenres: ['emo'],
  },

  // ── Folk (2) ────────────────────────────────────────────────────────────────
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
  {
    id: 'track_fleet_white',
    title: 'White Winter Hymnal',
    artist: 'Fleet Foxes',
    source: 'youtube',
    youtubeId: 'DrQRS40OKNE',
    bpm: 123,
    beatOffsetMs: 0,
    durationSec: 147,
    parentGenre: 'folk',
    subgenres: ['psychedelic'],
  },

  // ── Ambient (2) ─────────────────────────────────────────────────────────────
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
  {
    id: 'track_mortiis_fodt',
    title: 'Født til å Herske (Excerpt)',
    artist: 'Mortiis',
    source: 'youtube',
    youtubeId: 'w5jP2rK8hL4',
    bpm: 76,
    beatOffsetMs: 0,
    durationSec: 260,
    parentGenre: 'ambient',
    subgenres: ['dungeon_synth'],
  },

  // ── R&B (2) ─────────────────────────────────────────────────────────────────
  {
    id: 'track_usher_yeah',
    title: 'Yeah!',
    artist: 'Usher',
    source: 'youtube',
    youtubeId: 'GxBSyx85Kp8',
    bpm: 105,
    beatOffsetMs: 0,
    durationSec: 250,
    parentGenre: 'rnb',
    subgenres: ['trap'],
  },
  {
    id: 'track_frank_nights',
    title: 'Nights',
    artist: 'Frank Ocean',
    source: 'youtube',
    youtubeId: 'r4l9bFqgMaQ',
    bpm: 90,
    beatOffsetMs: 0,
    durationSec: 307,
    parentGenre: 'rnb',
    subgenres: ['cloudrap'],
  },

  // ── Blues (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_bb_thrill',
    title: 'The Thrill Is Gone',
    artist: 'B.B. King',
    source: 'youtube',
    youtubeId: 'oica5jG7FpU',
    bpm: 90,
    beatOffsetMs: 0,
    durationSec: 245,
    parentGenre: 'blues',
    subgenres: ['psychedelic'],
  },
  {
    id: 'track_srv_pride',
    title: 'Pride and Joy',
    artist: 'Stevie Ray Vaughan',
    source: 'youtube',
    youtubeId: '0vo23H9J8o8',
    bpm: 126,
    beatOffsetMs: 0,
    durationSec: 220,
    parentGenre: 'blues',
    subgenres: ['stoner'],
  },

  // ── Country (2) ─────────────────────────────────────────────────────────────
  {
    id: 'track_cash_folsom',
    title: 'Folsom Prison Blues',
    artist: 'Johnny Cash',
    source: 'youtube',
    youtubeId: 'AeZRYhLDLeU',
    bpm: 102,
    beatOffsetMs: 0,
    durationSec: 170,
    parentGenre: 'country',
    subgenres: ['bluegrass'],
  },
  {
    id: 'track_parton_jolene',
    title: 'Jolene',
    artist: 'Dolly Parton',
    source: 'youtube',
    youtubeId: 'Ixrje2rXLMA',
    bpm: 111,
    beatOffsetMs: 0,
    durationSec: 162,
    parentGenre: 'country',
    subgenres: ['bluegrass'],
  },

  // ── Latin (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_gipsy_bamboleo',
    title: 'Bamboléo',
    artist: 'Gipsy Kings',
    source: 'youtube',
    youtubeId: 'mifnMC_Kn1Q',
    bpm: 124,
    beatOffsetMs: 0,
    durationSec: 205,
    parentGenre: 'latin',
    subgenres: ['flamenco'],
  },
  {
    id: 'track_selena_bidi',
    title: 'Bidi Bidi Bom Bom',
    artist: 'Selena',
    source: 'youtube',
    youtubeId: 'RKGbjJarMeA',
    bpm: 100,
    beatOffsetMs: 0,
    durationSec: 208,
    parentGenre: 'latin',
    subgenres: ['cumbia', 'mariachi'],
  },

  // ── Afrobeat (2) ────────────────────────────────────────────────────────────
  {
    id: 'track_fela_zombie',
    title: 'Zombie',
    artist: 'Fela Kuti',
    source: 'youtube',
    youtubeId: 'Qj5x6pbJMyU',
    bpm: 116,
    beatOffsetMs: 0,
    durationSec: 290,
    parentGenre: 'afrobeat',
    subgenres: ['afrobeat'],
  },
  {
    id: 'track_burna_last',
    title: 'Last Last',
    artist: 'Burna Boy',
    source: 'youtube',
    youtubeId: '421w1j87fEM',
    bpm: 108,
    beatOffsetMs: 0,
    durationSec: 172,
    parentGenre: 'afrobeat',
    subgenres: ['dancehall'],
  },

  // ── J-Pop (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_mariya_plastic',
    title: 'Plastic Love',
    artist: 'Mariya Takeuchi',
    source: 'youtube',
    youtubeId: 'T_lC2O1oIew',
    bpm: 102,
    beatOffsetMs: 0,
    durationSec: 295,
    parentGenre: 'jpop',
    subgenres: ['citypop'],
  },
  {
    id: 'track_yoasobi_idol',
    title: 'Idol',
    artist: 'YOASOBI',
    source: 'youtube',
    youtubeId: 'ZRtdQ81jPUQ',
    bpm: 166,
    beatOffsetMs: 0,
    durationSec: 213,
    parentGenre: 'jpop',
    subgenres: ['idolpop', 'eurobeat'],
  },

  // ── K-Pop (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_newjeans_super',
    title: 'Super Shy',
    artist: 'NewJeans',
    source: 'youtube',
    youtubeId: 'ArmDp-zijuc',
    bpm: 150,
    beatOffsetMs: 0,
    durationSec: 154,
    parentGenre: 'kpop',
    subgenres: ['dnb', 'idolpop'],
  },
  {
    id: 'track_psy_gangnam',
    title: 'Gangnam Style',
    artist: 'PSY',
    source: 'youtube',
    youtubeId: '9bZkp7q19f0',
    bpm: 132,
    beatOffsetMs: 0,
    durationSec: 219,
    parentGenre: 'kpop',
    subgenres: ['idolpop'],
  },

  // ── Synthwave (2) ───────────────────────────────────────────────────────────
  {
    id: 'track_kavinsky_nightcall',
    title: 'Nightcall',
    artist: 'Kavinsky',
    source: 'youtube',
    youtubeId: 'MV_3Dpw-BRY',
    bpm: 91,
    beatOffsetMs: 0,
    durationSec: 258,
    parentGenre: 'synthwave',
    subgenres: ['synthwave', 'darkwave'],
  },
  {
    id: 'track_carpenter_turbo',
    title: 'Turbo Killer',
    artist: 'Carpenter Brut',
    source: 'youtube',
    youtubeId: 'er416Ad3R1g',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 208,
    parentGenre: 'synthwave',
    subgenres: ['cyberpunk', 'synthwave'],
  },

  // ── Lo-Fi (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_nujabes_arurian',
    title: 'Aruarian Dance',
    artist: 'Nujabes',
    source: 'youtube',
    youtubeId: 'g9hwjQBQFIo',
    bpm: 84,
    beatOffsetMs: 0,
    durationSec: 250,
    parentGenre: 'lofi',
    subgenres: ['boombap'],
  },
  {
    id: 'track_macintosh_420',
    title: 'Lisa Frank 420 / Modern Computing',
    artist: 'MACINTOSH PLUS',
    source: 'youtube',
    youtubeId: 'aQkPcPqTq4M',
    bpm: 80,
    beatOffsetMs: 0,
    durationSec: 265,
    parentGenre: 'lofi',
    subgenres: ['vaporwave', 'chopped'],
  },

  // ── Industrial (2) ──────────────────────────────────────────────────────────
  {
    id: 'track_rammstein_duhast',
    title: 'Du Hast',
    artist: 'Rammstein',
    source: 'youtube',
    youtubeId: 'W3q8Od5qJio',
    bpm: 125,
    beatOffsetMs: 0,
    durationSec: 235,
    parentGenre: 'industrial',
    subgenres: ['industrial'],
  },
  {
    id: 'track_nin_closer',
    title: 'Closer',
    artist: 'Nine Inch Nails',
    source: 'youtube',
    youtubeId: 'PTFwQP86BRs',
    bpm: 90,
    beatOffsetMs: 0,
    durationSec: 280,
    parentGenre: 'industrial',
    subgenres: ['industrial', 'cyberpunk'],
  },

  // ── Goth (2) ────────────────────────────────────────────────────────────────
  {
    id: 'track_molchat_sudno',
    title: 'Sudno',
    artist: 'Molchat Doma',
    source: 'youtube',
    youtubeId: 'HR5zpFs7YpY',
    bpm: 100,
    beatOffsetMs: 0,
    durationSec: 142,
    parentGenre: 'goth',
    subgenres: ['darkwave'],
  },
  {
    id: 'track_cure_forest',
    title: 'A Forest',
    artist: 'The Cure',
    source: 'youtube',
    youtubeId: 'xik-y0FkP2E',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 295,
    parentGenre: 'goth',
    subgenres: ['darkwave'],
  },

  // ── Grunge (2) ──────────────────────────────────────────────────────────────
  {
    id: 'track_nirvana_smells',
    title: 'Smells Like Teen Spirit',
    artist: 'Nirvana',
    source: 'youtube',
    youtubeId: 'hTWKbfoikeg',
    bpm: 117,
    beatOffsetMs: 0,
    durationSec: 278,
    parentGenre: 'grunge',
    subgenres: ['shoegaze'],
  },
  {
    id: 'track_aic_rooster',
    title: 'Man in the Box',
    artist: 'Alice in Chains',
    source: 'youtube',
    youtubeId: 'TAqZb52sgpU',
    bpm: 107,
    beatOffsetMs: 0,
    durationSec: 287,
    parentGenre: 'grunge',
    subgenres: ['stoner'],
  },

  // ── Prog (2) ────────────────────────────────────────────────────────────────
  {
    id: 'track_polyphia_playing',
    title: 'Playing God',
    artist: 'Polyphia',
    source: 'youtube',
    youtubeId: 'Z5NoQg8LdDk',
    bpm: 136,
    beatOffsetMs: 0,
    durationSec: 205,
    parentGenre: 'prog',
    subgenres: ['mathrock'],
  },
  {
    id: 'track_tool_schism',
    title: 'Schism',
    artist: 'Tool',
    source: 'youtube',
    youtubeId: 'MM62ynDR5ZM',
    bpm: 108,
    beatOffsetMs: 0,
    durationSec: 300,
    parentGenre: 'prog',
    subgenres: ['postrock'],
  },

  // ── Ska (2) ─────────────────────────────────────────────────────────────────
  {
    id: 'track_rbf_sellout',
    title: 'Sell Out',
    artist: 'Reel Big Fish',
    source: 'youtube',
    youtubeId: 'AEKbFMvkLIc',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 227,
    parentGenre: 'ska',
    subgenres: ['ska'],
  },
  {
    id: 'track_specials_ghost',
    title: 'Ghost Town',
    artist: 'The Specials',
    source: 'youtube',
    youtubeId: 'RZ2oXzrnti4',
    bpm: 118,
    beatOffsetMs: 0,
    durationSec: 220,
    parentGenre: 'ska',
    subgenres: ['ska', 'dub'],
  },

  // ── Disco (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_beegees_stayin',
    title: "Stayin' Alive",
    artist: 'Bee Gees',
    source: 'youtube',
    youtubeId: 'fNFzfwLM72c',
    bpm: 104,
    beatOffsetMs: 0,
    durationSec: 250,
    parentGenre: 'disco',
    subgenres: ['frenchhouse'],
  },
  {
    id: 'track_donna_feel_love',
    title: 'I Feel Love',
    artist: 'Donna Summer',
    source: 'youtube',
    youtubeId: 'Nm-ISatLDG0',
    bpm: 126,
    beatOffsetMs: 0,
    durationSec: 235,
    parentGenre: 'disco',
    subgenres: ['synthwave', 'eurobeat'],
  },

  // ── House (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_modjo_lady',
    title: 'Lady (Hear Me Tonight)',
    artist: 'Modjo',
    source: 'youtube',
    youtubeId: 'mMfxI3r_LyA',
    bpm: 126,
    beatOffsetMs: 0,
    durationSec: 215,
    parentGenre: 'house',
    subgenres: ['frenchhouse'],
  },
  {
    id: 'track_disclosure_latch',
    title: 'Latch',
    artist: 'Disclosure ft. Sam Smith',
    source: 'youtube',
    youtubeId: '93ASUImTedo',
    bpm: 122,
    beatOffsetMs: 0,
    durationSec: 255,
    parentGenre: 'house',
    subgenres: ['minimal'],
  },

  // ── Techno (2) ──────────────────────────────────────────────────────────────
  {
    id: 'track_josh_wink_higher',
    title: 'Higher State of Consciousness',
    artist: 'Josh Wink',
    source: 'youtube',
    youtubeId: 'fG8eQBSp9Ao',
    bpm: 132,
    beatOffsetMs: 0,
    durationSec: 260,
    parentGenre: 'techno',
    subgenres: ['acid', 'minimal'],
  },
  {
    id: 'track_gesaffelstein_pursuit',
    title: 'Pursuit',
    artist: 'Gesaffelstein',
    source: 'youtube',
    youtubeId: 'oRSijEW_cDM',
    bpm: 112,
    beatOffsetMs: 0,
    durationSec: 248,
    parentGenre: 'techno',
    subgenres: ['cyberpunk'],
  },

  // ── Drum & Bass (2) ─────────────────────────────────────────────────────────
  {
    id: 'track_pendulum_tarantula',
    title: 'Propane Nightmares',
    artist: 'Pendulum',
    source: 'youtube',
    youtubeId: '04QpInkz9so',
    bpm: 174,
    beatOffsetMs: 0,
    durationSec: 255,
    parentGenre: 'dnb',
    subgenres: ['dnb'],
  },
  {
    id: 'track_goldie_inner',
    title: 'Inner City Life',
    artist: 'Goldie',
    source: 'youtube',
    youtubeId: 'Z8y2L9m3vP0',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 240,
    parentGenre: 'dnb',
    subgenres: ['jungle'],
  },

  // ── Dubstep (2) ─────────────────────────────────────────────────────────────
  {
    id: 'track_skrillex_scary',
    title: 'Scary Monsters and Nice Sprites',
    artist: 'Skrillex',
    source: 'youtube',
    youtubeId: 'WSeNSzJ2-Jw',
    bpm: 140,
    beatOffsetMs: 0,
    durationSec: 243,
    parentGenre: 'dubstep',
    subgenres: ['dubstep'],
  },
  {
    id: 'track_svdden_behemoth',
    title: 'Behemoth',
    artist: 'SVDDEN DEATH',
    source: 'youtube',
    youtubeId: '5G8y6tQ9p2w',
    bpm: 145,
    beatOffsetMs: 0,
    durationSec: 215,
    parentGenre: 'dubstep',
    subgenres: ['riddim'],
  },

  // ── Trance (2) ──────────────────────────────────────────────────────────────
  {
    id: 'track_tiesto_adagio',
    title: 'Adagio for Strings',
    artist: 'Tiësto',
    source: 'youtube',
    youtubeId: '2EaE0_gQLw0',
    bpm: 138,
    beatOffsetMs: 0,
    durationSec: 235,
    parentGenre: 'trance',
    subgenres: ['trance'],
  },
  {
    id: 'track_astral_mahadeva',
    title: 'Mahadeva',
    artist: 'Astral Projection',
    source: 'youtube',
    youtubeId: 'eX0wQ1Y7h3c',
    bpm: 142,
    beatOffsetMs: 0,
    durationSec: 280,
    parentGenre: 'trance',
    subgenres: ['goa', 'trance'],
  },

  // ── Chiptune (2) ────────────────────────────────────────────────────────────
  {
    id: 'track_toby_megalovania',
    title: 'MEGALOVANIA',
    artist: 'Toby Fox',
    source: 'youtube',
    youtubeId: 'wDgQdr8ZkTw',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 156,
    parentGenre: 'chiptune',
    subgenres: ['chiptune'],
  },
  {
    id: 'track_anamanaguchi_helix',
    title: 'Helix Nebula',
    artist: 'Anamanaguchi',
    source: 'youtube',
    youtubeId: 'DHmYC8a_Lhc',
    bpm: 148,
    beatOffsetMs: 0,
    durationSec: 204,
    parentGenre: 'chiptune',
    subgenres: ['chiptune', 'poppunk'],
  },

  // ── Celtic (2) ──────────────────────────────────────────────────────────────
  {
    id: 'track_dropkick_boston',
    title: "I'm Shipping Up to Boston",
    artist: 'Dropkick Murphys',
    source: 'youtube',
    youtubeId: 'x-64CaD8GXw',
    bpm: 126,
    beatOffsetMs: 0,
    durationSec: 154,
    parentGenre: 'celtic',
    subgenres: ['crustpunk'],
  },
  {
    id: 'track_chieftains_star',
    title: 'The Foggy Dew',
    artist: 'The Chieftains',
    source: 'youtube',
    youtubeId: 'yaS3st1w9xE',
    bpm: 110,
    beatOffsetMs: 0,
    durationSec: 230,
    parentGenre: 'celtic',
    subgenres: ['bluegrass'],
  },

  // ── Bossa Nova (2) ──────────────────────────────────────────────────────────
  {
    id: 'track_getz_ipanema',
    title: 'The Girl from Ipanema',
    artist: 'Stan Getz & João Gilberto',
    source: 'youtube',
    youtubeId: 'sVdaFQhS86E',
    bpm: 129,
    beatOffsetMs: 0,
    durationSec: 260,
    parentGenre: 'bossa',
    subgenres: ['bebop'],
  },
  {
    id: 'track_jobim_aguas',
    title: 'Águas de Março',
    artist: 'Tom Jobim & Elis Regina',
    source: 'youtube',
    youtubeId: 'E1tOV7y94DY',
    bpm: 124,
    beatOffsetMs: 0,
    durationSec: 212,
    parentGenre: 'bossa',
    subgenres: ['afrobeat'],
  },

  // ── World (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_kodo_o_daiko',
    title: 'O-Daiko',
    artist: 'Kodo',
    source: 'youtube',
    youtubeId: 'k7bG2mQ9xL1',
    bpm: 112,
    beatOffsetMs: 0,
    durationSec: 245,
    parentGenre: 'world',
    subgenres: ['taiko'],
  },
  {
    id: 'track_klezmatics_hava',
    title: 'Hava Nagila (Klezmer)',
    artist: 'The Klezmatics',
    source: 'youtube',
    youtubeId: 'mQ7x9pL2vK4',
    bpm: 138,
    beatOffsetMs: 0,
    durationSec: 195,
    parentGenre: 'world',
    subgenres: ['klezmer'],
  },

  // ── Soul (2) ────────────────────────────────────────────────────────────────
  {
    id: 'track_aretha_respect',
    title: 'Respect',
    artist: 'Aretha Franklin',
    source: 'youtube',
    youtubeId: '6FOUqQt3Kg0',
    bpm: 115,
    beatOffsetMs: 0,
    durationSec: 147,
    parentGenre: 'soul',
    subgenres: ['motown'],
  },
  {
    id: 'track_marvin_whats_going_on',
    title: "What's Going On",
    artist: 'Marvin Gaye',
    source: 'youtube',
    youtubeId: 'H-kA3UtBj4M',
    bpm: 101,
    beatOffsetMs: 0,
    durationSec: 233,
    parentGenre: 'soul',
    subgenres: ['motown'],
  },

  // ── Gospel (2) ──────────────────────────────────────────────────────────────
  {
    id: 'track_hawkins_happy_day',
    title: 'Oh Happy Day',
    artist: 'Edwin Hawkins Singers',
    source: 'youtube',
    youtubeId: '6tS-3oA0P4Q',
    bpm: 114,
    beatOffsetMs: 0,
    durationSec: 300,
    parentGenre: 'gospel',
    subgenres: ['gregorian'],
  },
  {
    id: 'track_kirk_stomp',
    title: 'Stomp',
    artist: 'Kirk Franklin',
    source: 'youtube',
    youtubeId: 'y8s6d9kR2mE',
    bpm: 106,
    beatOffsetMs: 0,
    durationSec: 270,
    parentGenre: 'gospel',
    subgenres: ['motown'],
  },

  // ── Opera (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_pavarotti_nessun',
    title: 'Nessun Dorma',
    artist: 'Luciano Pavarotti',
    source: 'youtube',
    youtubeId: 'cWc7vYjgnTs',
    bpm: 78,
    beatOffsetMs: 0,
    durationSec: 185,
    parentGenre: 'opera',
    subgenres: ['symphonic', 'cinematic'],
  },
  {
    id: 'track_bizet_habanera',
    title: 'Habanera (Carmen)',
    artist: 'Georges Bizet',
    source: 'youtube',
    youtubeId: 'K2snTkaD64U',
    bpm: 112,
    beatOffsetMs: 0,
    durationSec: 255,
    parentGenre: 'opera',
    subgenres: ['symphonic', 'flamenco'],
  },

  // ── Swing (2) ───────────────────────────────────────────────────────────────
  {
    id: 'track_goodman_sing',
    title: 'Sing, Sing, Sing',
    artist: 'Benny Goodman',
    source: 'youtube',
    youtubeId: 'r2S1I_ien6A',
    bpm: 158,
    beatOffsetMs: 0,
    durationSec: 300,
    parentGenre: 'swing',
    subgenres: ['bebop'],
  },
  {
    id: 'track_caravan_lone',
    title: 'Lone Digger',
    artist: 'Caravan Palace',
    source: 'youtube',
    youtubeId: 'UbQgXeY_zi4',
    bpm: 124,
    beatOffsetMs: 0,
    durationSec: 230,
    parentGenre: 'swing',
    subgenres: ['electroswing'],
  },

  // ── Surf (2) ────────────────────────────────────────────────────────────────
  {
    id: 'track_dickdale_misirlou',
    title: 'Misirlou',
    artist: 'Dick Dale',
    source: 'youtube',
    youtubeId: '-y3h9p_c5Ek',
    bpm: 170,
    beatOffsetMs: 0,
    durationSec: 136,
    parentGenre: 'surf',
    subgenres: ['thrash'],
  },
  {
    id: 'track_ventures_wipeout',
    title: 'Wipe Out',
    artist: 'The Surfaris',
    source: 'youtube',
    youtubeId: 'p13yZAjhU0M',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 158,
    parentGenre: 'surf',
    subgenres: ['poppunk'],
  },

  // ── Emo (2) ─────────────────────────────────────────────────────────────────
  {
    id: 'track_tbs_cute',
    title: "Cute Without the 'E'",
    artist: 'Taking Back Sunday',
    source: 'youtube',
    youtubeId: 'ap0mqwvf7H0',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 211,
    parentGenre: 'emo',
    subgenres: ['emo', 'poppunk'],
  },
  {
    id: 'track_jew_middle',
    title: 'The Middle',
    artist: 'Jimmy Eat World',
    source: 'youtube',
    youtubeId: 'oKsxPW6i3pM',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 166,
    parentGenre: 'emo',
    subgenres: ['emo', 'poppunk'],
  },

  // ── Shoegaze (2) ────────────────────────────────────────────────────────────
  {
    id: 'track_slowdive_alison',
    title: 'Alison',
    artist: 'Slowdive',
    source: 'youtube',
    youtubeId: 'ol787NjpBS4',
    bpm: 108,
    beatOffsetMs: 0,
    durationSec: 231,
    parentGenre: 'shoegaze',
    subgenres: ['shoegaze'],
  },
  {
    id: 'track_ride_vapour',
    title: 'Vapour Trail',
    artist: 'Ride',
    source: 'youtube',
    youtubeId: 'pVhNi5cU8mo',
    bpm: 118,
    beatOffsetMs: 0,
    durationSec: 258,
    parentGenre: 'shoegaze',
    subgenres: ['shoegaze', 'postrock'],
  },

  // ── Vaporwave (2) ───────────────────────────────────────────────────────────
  {
    id: 'track_blank_teen',
    title: 'Teen Pregnancy',
    artist: 'Blank Banshee',
    source: 'youtube',
    youtubeId: 'rTfa-9aCTYg',
    bpm: 78,
    beatOffsetMs: 0,
    durationSec: 192,
    parentGenre: 'vaporwave',
    subgenres: ['vaporwave', 'trap'],
  },
  {
    id: 'track_pepsi_enjoy',
    title: 'Enjoy Yourself',
    artist: 'Saint Pepsi',
    source: 'youtube',
    youtubeId: 'I-2S-m7f2k4',
    bpm: 116,
    beatOffsetMs: 0,
    durationSec: 204,
    parentGenre: 'vaporwave',
    subgenres: ['vaporwave', 'frenchhouse'],
  },

  // ── Hyperpop (2) ────────────────────────────────────────────────────────────
  {
    id: 'track_gecs_money',
    title: 'money machine',
    artist: '100 gecs',
    source: 'youtube',
    youtubeId: 'z97qGaYBasQ',
    bpm: 158,
    beatOffsetMs: 0,
    durationSec: 114,
    parentGenre: 'hyperpop',
    subgenres: ['hyperpop', 'nightcore'],
  },
  {
    id: 'track_sophie_immaterial',
    title: 'Immaterial',
    artist: 'SOPHIE',
    source: 'youtube',
    youtubeId: 'Kv3yIv9nwf8',
    bpm: 162,
    beatOffsetMs: 0,
    durationSec: 233,
    parentGenre: 'hyperpop',
    subgenres: ['hyperpop', 'futurebass'],
  },

  // ── Hardcore (2) ────────────────────────────────────────────────────────────
  {
    id: 'track_knocked_worms',
    title: 'Counting Worms',
    artist: 'Knocked Loose',
    source: 'youtube',
    youtubeId: 'B0L3f8Q2r9U',
    bpm: 176,
    beatOffsetMs: 0,
    durationSec: 120,
    parentGenre: 'hardcore',
    subgenres: ['mathcore', 'deathcore'],
  },
  {
    id: 'track_turnstile_holiday',
    title: 'HOLIDAY',
    artist: 'Turnstile',
    source: 'youtube',
    youtubeId: 'F3p9xK2mN7q',
    bpm: 156,
    beatOffsetMs: 0,
    durationSec: 172,
    parentGenre: 'hardcore',
    subgenres: ['speedcore', 'crustpunk'],
  },

  // ── Flamenco (2) ────────────────────────────────────────────────────────────
  {
    id: 'track_paco_entre',
    title: 'Entre dos Aguas',
    artist: 'Paco de Lucía',
    source: 'youtube',
    youtubeId: '2oyhlad64-s',
    bpm: 124,
    beatOffsetMs: 0,
    durationSec: 300,
    parentGenre: 'flamenco',
    subgenres: ['flamenco'],
  },
  {
    id: 'track_rosalia_malamente',
    title: 'Malamente',
    artist: 'Rosalía',
    source: 'youtube',
    youtubeId: 'Rht7rBHuXW8',
    bpm: 100,
    beatOffsetMs: 0,
    durationSec: 150,
    parentGenre: 'flamenco',
    subgenres: ['flamenco', 'trap'],
  },

  // ── Enka (2) ────────────────────────────────────────────────────────────────
  {
    id: 'track_hibari_kawa',
    title: 'Kawa no Nagare no You ni',
    artist: 'Hibari Misora',
    source: 'youtube',
    youtubeId: '5gQ2k7mR9pL',
    bpm: 74,
    beatOffsetMs: 0,
    durationSec: 295,
    parentGenre: 'enka',
    subgenres: ['cinematic'],
  },
  {
    id: 'track_sayuri_tsugaru',
    title: 'Tsugaru Kaikyo Fuyugeshiki',
    artist: 'Sayuri Ishikawa',
    source: 'youtube',
    youtubeId: '8nP4v2xK6mJ',
    bpm: 78,
    beatOffsetMs: 0,
    durationSec: 225,
    parentGenre: 'enka',
    subgenres: ['taiko'],
  },
];

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts an 11-character YouTube video ID from a URL, short link, embed URL,
 * shorts URL, or raw video ID. Returns null when invalid or when a URL's host
 * is not YouTube.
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
    return null;
  }
}

const PARENT_KEYWORDS: Record<ParentGenreId, string[]> = {
  electronic: [
    'edm', 'electronic', 'electro', 'synth', 'rave', 'daft punk', 'aphex', 'prodigy',
    'deadmau5', 'club', 'bpm', 'hardstyle', 'gabber', 'breakcore', 'glitch', 'electroswing',
  ],
  rock: [
    'rock', 'indie', 'alt', 'alternative', 'guitar', 'oasis', 'radiohead', 'foo fighters',
    'queen', 'led zeppelin', 'white stripes', 'tame impala', 'shoegaze', 'psychedelic',
    'garage', 'stoner', 'math rock', 'post-rock', 'emo',
  ],
  metal: [
    'metal', 'heavy', 'death', 'black metal', 'thrash', 'doom', 'sludge', 'deathcore',
    'nu metal', 'power metal', 'metallica', 'slayer', 'megadeth', 'sabbath', 'iron maiden',
    'pantera', 'slipknot', 'dragonforce', 'riff', 'mosh', 'breakdown',
  ],
  hiphop: [
    'hip hop', 'hip-hop', 'rap', 'trap', 'boom bap', 'boombap', 'phonk', 'drill', 'grime',
    'chopped', 'screwed', 'cloud rap', 'g-funk', 'kendrick', 'drake', 'kanye', 'eminem',
    'nas', 'biggie', 'tupac', 'wu-tang', 'mobb deep', 'travis scott', 'dvrst', '808', 'freestyle',
  ],
  pop: [
    'pop', 'dance pop', 'hyperpop', 'weeknd', 'dua lipa', 'taylor', 'ariana', 'charli',
    'chart', 'bubblegum', '100 gecs', 'sophie',
  ],
  jazz: [
    'jazz', 'bebop', 'swing', 'fusion', 'sax', 'saxophone', 'trumpet', 'miles davis',
    'coltrane', 'brubeck', 'charlie parker', 'mingus', 'rhodes', 'quartet', 'electro swing',
  ],
  classical: [
    'classical', 'symphony', 'concerto', 'sonata', 'baroque', 'orchestra', 'orchestral',
    'piano', 'violin', 'cello', 'opera', 'requiem', 'mozart', 'beethoven', 'bach',
    'vivaldi', 'chopin', 'hans zimmer', 'ost', 'soundtrack', 'score', 'cinematic',
  ],
  funk: [
    'funk', 'groove', 'soul', 'motown', 'slap bass', 'clavinet', 'stevie wonder',
    'james brown', 'earth wind', 'parliament', 'bootsy', 'prince',
  ],
  reggae: [
    'reggae', 'dub', 'roots', 'dancehall', 'skank', 'bob marley', 'scientist',
    'king tubby', 'soundsystem', 'jamaica', 'ragga',
  ],
  punk: [
    'punk', 'pop punk', 'pop-punk', 'hardcore', 'crust punk', 'skate punk', 'ramones',
    'sex pistols', 'clash', 'green day', 'blink-182', 'blink', 'bad religion', 'riot', 'anarchy',
  ],
  folk: [
    'folk', 'acoustic', 'bluegrass', 'banjo', 'fiddle', 'mandolin', 'bob dylan',
    'billy strings', 'ballad', 'appalachian', 'indie folk', 'fleet foxes',
  ],
  ambient: [
    'ambient', 'drone', 'chill', 'atmospheric', 'brian eno', 'sleep', 'meditation',
    'ethereal', 'dungeon synth', 'mortiis', 'space music',
  ],
  rnb: [
    'r&b', 'rnb', 'neo soul', 'usher', 'frank ocean', 'sza', 'dangelo', 'erykah',
    'slow jam', 'contemporary r&b', 'smooth vocal',
  ],
  blues: [
    'blues', 'delta', 'b.b. king', 'muddy waters', 'stevie ray vaughan', 'slide guitar',
    '12-bar', 'juke joint', 'robert johnson', 'harmonica',
  ],
  country: [
    'country', 'honky tonk', 'johnny cash', 'dolly parton', 'willie nelson', 'nashville',
    'pedal steel', 'outlaw country', 'twang', 'americana',
  ],
  latin: [
    'latin', 'salsa', 'flamenco', 'cumbia', 'mariachi', 'bachata', 'reggaeton',
    'gipsy kings', 'selena', 'paco de lucia', 'ranchera', 'tango',
  ],
  afrobeat: [
    'afrobeat', 'afrobeats', 'fela kuti', 'burna boy', 'amapiano', 'wizkid',
    'talking drum', 'polyrhythm', 'highlife', 'lagos',
  ],
  jpop: [
    'j-pop', 'jpop', 'city pop', 'citypop', 'yoasobi', 'mariya takeuchi', 'hatsune miku',
    'vocaloid', 'anime', 'shibuya', 'perfume', 'idol',
  ],
  kpop: [
    'k-pop', 'kpop', 'newjeans', 'bts', 'blackpink', 'twice', 'stray kids', 'psy',
    'gangnam', 'korean pop', 'aespa',
  ],
  synthwave: [
    'synthwave', 'retrowave', 'outrun', 'kavinsky', 'carpenter brut', 'perturbator',
    'cyberpunk', 'nightcall', '80s synth', 'vaporwave',
  ],
  lofi: [
    'lofi', 'lo-fi', 'study beats', 'nujabes', 'chillhop', 'j dilla', 'macintosh plus',
    'vaporwave', 'cassette', 'beats to relax',
  ],
  industrial: [
    'industrial', 'rammstein', 'nine inch nails', 'nin', 'ministry', 'kmfdm', 'ebm',
    'factory', 'aggrotech', 'noise rock',
  ],
  goth: [
    'goth', 'gothic', 'darkwave', 'coldwave', 'post-punk', 'the cure', 'joy division',
    'molchat doma', 'bauhaus', 'sisters of mercy', 'depeche',
  ],
  grunge: [
    'grunge', 'nirvana', 'alice in chains', 'soundgarden', 'pearl jam', 'seattle',
    'mudhoney', 'flannel', 'sludge rock',
  ],
  prog: [
    'prog', 'progressive', 'polyphia', 'tool', 'rush', 'dream theater', 'king crimson',
    'pink floyd', 'odd meter', 'math rock', 'yes',
  ],
  ska: [
    'ska', 'two-tone', 'reel big fish', 'the specials', 'less than jake', 'upstroke',
    'ska punk', 'brass punk',
  ],
  disco: [
    'disco', 'bee gees', 'donna summer', 'chic', 'mirrorball', 'boogie', 'nu-disco',
    'studio 54', 'eurodisco',
  ],
  house: [
    'house', 'deep house', 'tech house', 'french house', 'modjo', 'disclosure',
    'four on the floor', 'chicago house', 'garage house',
  ],
  techno: [
    'techno', 'acid techno', 'minimal techno', 'detroit', 'berlin', 'josh wink',
    'gesaffelstein', 'charlotte de witte', 'industrial techno',
  ],
  dnb: [
    'dnb', 'd&b', 'drum and bass', 'drum & bass', 'pendulum', 'goldie', 'jungle',
    'neurofunk', 'liquid dnb', 'amen break',
  ],
  dubstep: [
    'dubstep', 'skrillex', 'riddim', 'svdden death', 'excision', 'subtronics',
    'brostep', 'wobble', 'bass drop',
  ],
  trance: [
    'trance', 'psytrance', 'goa', 'tiesto', 'armin', 'astral projection', 'uplifting',
    'euphoric', 'progressive trance',
  ],
  chiptune: [
    'chiptune', '8-bit', '8bit', '16-bit', 'toby fox', 'megalovania', 'anamanaguchi',
    'nes', 'gameboy', 'pixel music', 'synth chip',
  ],
  celtic: [
    'celtic', 'irish', 'scottish', 'dropkick murphys', 'chieftains', 'bagpipe',
    'tin whistle', 'jig', 'reel', 'bodhran', 'gaelic',
  ],
  bossa: [
    'bossa', 'bossa nova', 'ipanema', 'jobim', 'stan getz', 'joao gilberto',
    'samba', 'brazilian jazz', 'mpb',
  ],
  world: [
    'world', 'taiko', 'kodo', 'klezmer', 'sitar', 'gamelan', 'throat singing',
    'traditional', 'ethnic', 'matsuri', 'klezmatics', 'soca', 'zydeco', 'polka',
  ],
  soul: [
    'soul', 'motown', 'aretha', 'marvin gaye', 'otis redding', 'al green',
    'tamla', 'detroit soul', 'stax', 'southern soul',
  ],
  gospel: [
    'gospel', 'choir', 'kirk franklin', 'edwin hawkins', 'oh happy day',
    'hammond', 'hymn', 'praise', 'spiritual', 'gregorian',
  ],
  opera: [
    'opera', 'aria', 'soprano', 'tenor', 'pavarotti', 'puccini', 'verdi',
    'bizet', 'carmen', 'nessun dorma', 'symphonic', 'libretto',
  ],
  swing: [
    'swing', 'big band', 'benny goodman', 'duke ellington', 'count basie',
    'caravan palace', 'electroswing', 'electro swing', 'lindy hop', 'jitterbug',
  ],
  surf: [
    'surf', 'surf rock', 'dick dale', 'misirlou', 'ventures', 'surfaris',
    'wipe out', 'spring reverb', 'beach boys', 'tremolo guitar',
  ],
  emo: [
    'emo', 'midwest emo', 'taking back sunday', 'jimmy eat world', 'my chemical romance',
    'dashboard confessional', 'american football', 'fall out boy', 'heartbreak',
  ],
  shoegaze: [
    'shoegaze', 'slowdive', 'my bloody valentine', 'mbv', 'ride', 'lush',
    'dream pop', 'wall of sound', 'reverse reverb', 'cocteau twins',
  ],
  vaporwave: [
    'vaporwave', 'blank banshee', 'saint pepsi', 'macintosh plus', 'mallsoft',
    'aesthetic', 'floral shoppe', 'eccojams', 'witch house', 'witchhouse',
  ],
  hyperpop: [
    'hyperpop', '100 gecs', 'sophie', 'charli xcx', 'pc music', 'nightcore',
    'future bass', 'dorian electra', 'glaive', 'osquinn',
  ],
  hardcore: [
    'hardcore', 'mathcore', 'speedcore', 'knocked loose', 'turnstile',
    'converge', 'dillinger', 'two-step', 'breakdown', 'crust', 'terrorcore',
  ],
  flamenco: [
    'flamenco', 'paco de lucia', 'rasgueado', 'palmas', 'rosalia',
    'cajon', 'buleria', 'sevillanas', 'andalusian', 'spanish guitar',
  ],
  enka: [
    'enka', 'hibari misora', 'sayuri ishikawa', 'shamisen', 'shakuhachi',
    'koto', 'kobushi', 'kayokyoku', 'japanese ballad',
  ],
};

const DEFAULT_SUBGENRE_BY_PARENT: Record<ParentGenreId, SubgenreId[]> = {
  electronic: ['synthwave'],
  rock: ['psychedelic'],
  metal: ['thrash'],
  hiphop: ['boombap'],
  pop: ['idolpop'],
  jazz: ['bebop'],
  classical: ['baroque'],
  funk: ['afrobeat'],
  reggae: ['dub'],
  punk: ['poppunk'],
  folk: ['bluegrass'],
  ambient: ['dungeon_synth'],
  rnb: ['cloudrap'],
  blues: ['stoner'],
  country: ['bluegrass'],
  latin: ['flamenco'],
  afrobeat: ['afrobeat'],
  jpop: ['citypop'],
  kpop: ['idolpop'],
  synthwave: ['cyberpunk'],
  lofi: ['vaporwave'],
  industrial: ['industrial'],
  goth: ['darkwave'],
  grunge: ['shoegaze'],
  prog: ['mathrock'],
  ska: ['ska'],
  disco: ['frenchhouse'],
  house: ['frenchhouse'],
  techno: ['acid'],
  dnb: ['dnb'],
  dubstep: ['riddim'],
  trance: ['trance'],
  chiptune: ['chiptune'],
  celtic: ['crustpunk'],
  bossa: ['bebop'],
  world: ['taiko'],
  soul: ['motown'],
  gospel: ['gregorian'],
  opera: ['symphonic'],
  swing: ['electroswing'],
  surf: ['thrash'],
  emo: ['emo'],
  shoegaze: ['shoegaze'],
  vaporwave: ['vaporwave'],
  hyperpop: ['hyperpop'],
  hardcore: ['mathcore'],
  flamenco: ['flamenco'],
  enka: ['cinematic'],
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

  const finalSubs: SubgenreId[] =
    matchedSubs.length > 0 ? matchedSubs : DEFAULT_SUBGENRE_BY_PARENT[bestGenre];

  const suggestedBpm = GENRES[bestGenre].defaultBpm;

  return {
    parentGenre: bestGenre,
    subgenres: finalSubs,
    suggestedBpm,
  };
}
