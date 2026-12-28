import { CHARACTERS, CHARACTER_LIST, type PlayableCharacterId } from '../data/characters';
import { GENRES, GENRE_LIST } from '../data/genres';
import { MUTATOR_MAP, type MutatorId } from '../data/mutators';
import { SUBGENRES, SUBGENRE_LIST } from '../data/subgenres';
import type { ParentGenreId, SongTrack, SubgenreId } from '../types/game';

export interface ChallengeConfig {
  parentGenre: ParentGenreId;
  subgenres: SubgenreId[];
  characterId: PlayableCharacterId;
  mutators: MutatorId[];
  seed: number;
  youtubeId?: string;
  bpm?: number;
  title?: string;
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const POSITIVE_INT_RE = /^\d+$/;
const MIN_BPM = 50;
const MAX_BPM = 240;
const MAX_SUBGENRES = 3;
const MAX_TITLE_LEN = 80;
const MAX_SEED = 99_999_999;
const DEFAULT_CHARACTER: PlayableCharacterId = 'vinyl_knight';

function hasOwn<T extends object>(obj: T, key: string): key is keyof T & string {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function clampBpm(bpm: number): number {
  return Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, bpm)));
}

function sanitizeTitle(raw: string): string {
  // Remove ASCII control characters and trim whitespace
  const cleaned = raw.replace(/[\x00-\x1F\x7F]/g, '').trim();
  return cleaned.length > MAX_TITLE_LEN ? cleaned.slice(0, MAX_TITLE_LEN).trim() : cleaned;
}

function parseListParam(params: URLSearchParams, key: string): string[] {
  const out: string[] = [];
  for (const entry of params.getAll(key)) {
    for (const part of entry.split(',')) {
      const trimmed = part.trim();
      if (trimmed) out.push(trimmed);
    }
  }
  return out;
}

function randomInt(rng: () => number, min: number, max: number): number {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
  return min + Math.floor(clamped * (max - min + 1));
}

export function encodeChallengeParams(cfg: ChallengeConfig): string {
  const params = new URLSearchParams();
  params.set('genre', cfg.parentGenre);

  if (cfg.subgenres.length > 0) {
    const subs = Array.from(new Set(cfg.subgenres)).slice(0, MAX_SUBGENRES);
    params.set('sub', subs.join(','));
  }

  params.set('class', cfg.characterId);

  if (cfg.mutators.length > 0) {
    const muts = Array.from(new Set(cfg.mutators));
    params.set('mut', muts.join(','));
  }

  const seed = Number.isFinite(cfg.seed) && cfg.seed >= 1 ? Math.floor(cfg.seed) : 1;
  params.set('seed', String(seed));

  if (cfg.youtubeId && YOUTUBE_ID_RE.test(cfg.youtubeId.trim())) {
    params.set('yt', cfg.youtubeId.trim());
  }

  if (typeof cfg.bpm === 'number' && Number.isFinite(cfg.bpm)) {
    params.set('bpm', String(clampBpm(cfg.bpm)));
  }

  if (cfg.title) {
    const cleanTitle = sanitizeTitle(cfg.title);
    if (cleanTitle) {
      params.set('title', cleanTitle);
    }
  }

  return params.toString();
}

export function encodeChallengeUrl(baseUrl: string, cfg: ChallengeConfig): string {
  const cleanBase = baseUrl.split(/[?#]/, 1)[0];
  return `${cleanBase}?${encodeChallengeParams(cfg)}`;
}

export function decodeChallengeSearch(search: string): ChallengeConfig | null {
  const normalized = search.trim();
  const params = new URLSearchParams(normalized.startsWith('?') ? normalized.slice(1) : normalized);

  const rawGenre = params.get('genre')?.trim() ?? '';
  if (!rawGenre || !hasOwn(GENRES, rawGenre)) {
    return null;
  }
  const parentGenre = rawGenre as ParentGenreId;

  const subSet = new Set<SubgenreId>();
  for (const s of parseListParam(params, 'sub')) {
    if (hasOwn(SUBGENRES, s)) {
      subSet.add(s as SubgenreId);
      if (subSet.size >= MAX_SUBGENRES) break;
    }
  }
  const subgenres = Array.from(subSet);

  const rawClass = params.get('class')?.trim() ?? '';
  const characterId: PlayableCharacterId =
    rawClass && hasOwn(CHARACTERS, rawClass) ? (rawClass as PlayableCharacterId) : DEFAULT_CHARACTER;

  const mutSet = new Set<MutatorId>();
  for (const m of parseListParam(params, 'mut')) {
    if (hasOwn(MUTATOR_MAP, m)) {
      mutSet.add(m as MutatorId);
    }
  }
  const mutators = Array.from(mutSet);

  const rawSeed = params.get('seed')?.trim() ?? '';
  let seed = 1;
  if (POSITIVE_INT_RE.test(rawSeed)) {
    const parsed = Number.parseInt(rawSeed, 10);
    if (Number.isSafeInteger(parsed) && parsed >= 1) {
      seed = parsed;
    }
  }

  const result: ChallengeConfig = {
    parentGenre,
    subgenres,
    characterId,
    mutators,
    seed,
  };

  const rawYt = params.get('yt')?.trim();
  if (rawYt && YOUTUBE_ID_RE.test(rawYt)) {
    result.youtubeId = rawYt;
  }

  const rawBpm = params.get('bpm')?.trim();
  if (rawBpm !== undefined && rawBpm !== '') {
    const parsedBpm = Number(rawBpm);
    if (Number.isFinite(parsedBpm)) {
      result.bpm = clampBpm(parsedBpm);
    }
  }

  const rawTitle = params.get('title');
  if (rawTitle !== null) {
    const cleanTitle = sanitizeTitle(rawTitle);
    if (cleanTitle) {
      result.title = cleanTitle;
    }
  }

  return result;
}

export function rollRandomRun(rng: () => number = Math.random): {
  track: SongTrack;
  characterId: PlayableCharacterId;
  seed: number;
} {
  const genre = GENRE_LIST[randomInt(rng, 0, GENRE_LIST.length - 1)];

  const subCount = randomInt(rng, 1, Math.min(MAX_SUBGENRES, SUBGENRE_LIST.length));
  const pickedSubs: SubgenreId[] = [];
  const usedIndices = new Set<number>();
  while (pickedSubs.length < subCount) {
    const idx = randomInt(rng, 0, SUBGENRE_LIST.length - 1);
    if (!usedIndices.has(idx)) {
      usedIndices.add(idx);
      pickedSubs.push(SUBGENRE_LIST[idx].id);
    }
  }

  const character = CHARACTER_LIST[randomInt(rng, 0, CHARACTER_LIST.length - 1)];
  const seed = randomInt(rng, 1, MAX_SEED);

  const subLabel = pickedSubs.map((id) => SUBGENRES[id].name).join(' / ');
  const track: SongTrack = {
    id: `random_${genre.id}_${seed}`,
    title: `${genre.name} Roulette`,
    artist: subLabel,
    source: 'synth',
    bpm: genre.defaultBpm,
    beatOffsetMs: 0,
    durationSec: 210,
    parentGenre: genre.id,
    subgenres: pickedSubs,
  };

  return {
    track,
    characterId: character.id,
    seed,
  };
}
