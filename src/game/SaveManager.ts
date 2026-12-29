import type {
  CareerStats,
  GameSettings,
  ParentGenreId,
  RunSummary,
  SaveData,
  SongTrack,
  SubgenreId,
} from '../types/game';
import { CHARACTERS, type PlayableCharacterId } from '../data/characters';
import { META_UPGRADE_MAP, getMetaCost, type MetaUpgradeId } from '../data/metaShop';
import { MUTATOR_MAP } from '../data/mutators';
import { TROPHY_MAP } from '../data/trophies';

export const SAVE_KEY = 'break_beat_slay_save_v1';
export const MEMCARD_FORMAT = 'break-beat-slay-memcard-v1';
const MAX_RUN_HISTORY = 50;
/** Daily history is capped so the memory card can't grow unbounded. */
const MAX_DAILY_HISTORY = 366;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_UNLOCKED_CHARACTERS: readonly string[] = ['vinyl_knight', 'bass_crusher'];
export const DEFAULT_CHARACTER = 'vinyl_knight';

export function createDefaultCareerStats(): CareerStats {
  return { kills: 0, bossesDefeated: 0, fevers: 0, runs: 0, victories: 0, genresCleared: [] };
}

/** Phase F game-mode progress (absent in older saves; sanitized with defaults). */
export interface ModeSaveData {
  /** YYYY-MM-DD dates whose Daily Challenge was cleared (victory). */
  dailyCompletedDates: string[];
  /** Best score per Daily Challenge date (wins and losses). */
  dailyBestScores: Record<string, number>;
}

/** Fully-populated save (all Phase C + Phase F fields present). */
export type ResolvedSaveData = Required<SaveData> & ModeSaveData;

export type BuyMetaResult =
  | { ok: true; level: number; cost: number; credits: number }
  | { ok: false; reason: 'unknown' | 'maxed' | 'insufficient' };

export type UnlockCharacterResult =
  | { ok: true; cost: number; credits: number }
  | { ok: false; reason: 'unknown' | 'owned' | 'insufficient' };

export const DEFAULT_SETTINGS: GameSettings = {
  crtScanlines: true,
  screenShake: true,
  strictBeatMode: false,
  autoBeatAttack: false,
  masterVolume: 0.8,
  sfxVolume: 0.8,
  musicVolume: 0.7,
  globalBeatOffsetMs: 0,
  autoAdvancePlaylist: true,
  beatTrackerStyle: 'foot_rail',
  controllerRumble: true,
  hd2dMode: true,
  touchControls: 'auto',
};

export function createDefaultSave(): ResolvedSaveData {
  return {
    discoveredEnemies: [],
    discoveredGenres: [],
    discoveredSubgenres: [],
    customTracks: [],
    runHistory: [],
    highScore: 0,
    settings: { ...DEFAULT_SETTINGS },
    beatCredits: 0,
    metaLevels: {},
    unlockedCharacters: [...DEFAULT_UNLOCKED_CHARACTERS],
    selectedCharacter: DEFAULT_CHARACTER,
    unlockedTrophies: [],
    selectedMutators: [],
    careerStats: createDefaultCareerStats(),
    dailyCompletedDates: [],
    dailyBestScores: {},
  };
}

/** Minimal storage interface (subset of Web Storage). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements KeyValueStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function detectStorage(): KeyValueStorage {
  try {
    const g = globalThis as unknown as { localStorage?: KeyValueStorage };
    const ls = g.localStorage;
    if (ls && typeof ls.getItem === 'function') {
      const probe = '__bbs_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    }
  } catch {
    /* private mode / disabled / Node */
  }
  return new MemoryStorage();
}

function stringArray<T extends string>(v: unknown): T[] {
  return Array.isArray(v) ? (Array.from(new Set(v.filter((x): x is T => typeof x === 'string')))) : [];
}

function num(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function sanitizeSettings(v: unknown): GameSettings {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof GameSettings, unknown>>;
  const d = DEFAULT_SETTINGS;
  const rawOffset = Math.round(num(s.globalBeatOffsetMs, d.globalBeatOffsetMs ?? 0, -250, 250));
  const rawApiKey = typeof s.youtubeApiKey === 'string' ? s.youtubeApiKey.trim().slice(0, 128) : '';
  return {
    crtScanlines: bool(s.crtScanlines, d.crtScanlines),
    screenShake: bool(s.screenShake, d.screenShake),
    strictBeatMode: bool(s.strictBeatMode, d.strictBeatMode),
    autoBeatAttack: bool(s.autoBeatAttack, d.autoBeatAttack),
    masterVolume: num(s.masterVolume, d.masterVolume, 0, 1),
    sfxVolume: num(s.sfxVolume, d.sfxVolume, 0, 1),
    musicVolume: num(s.musicVolume, d.musicVolume, 0, 1),
    globalBeatOffsetMs: rawOffset === 0 ? 0 : rawOffset,
    ...(rawApiKey ? { youtubeApiKey: rawApiKey } : {}),
    autoAdvancePlaylist: bool(s.autoAdvancePlaylist, d.autoAdvancePlaylist ?? true),
    beatTrackerStyle:
      s.beatTrackerStyle === 'foot_rail' ||
      s.beatTrackerStyle === 'approach_ring' ||
      s.beatTrackerStyle === 'overhead_arc'
        ? s.beatTrackerStyle
        : d.beatTrackerStyle,
    controllerRumble: bool(s.controllerRumble, d.controllerRumble ?? true),
    hd2dMode: bool(s.hd2dMode, d.hd2dMode ?? true),
    touchControls:
      s.touchControls === 'auto' || s.touchControls === 'on' || s.touchControls === 'off'
        ? s.touchControls
        : (d.touchControls ?? 'auto'),
  };
}

function isTrack(v: unknown): v is SongTrack {
  if (!v || typeof v !== 'object') return false;
  const t = v as Partial<SongTrack>;
  return (
    typeof t.id === 'string' &&
    typeof t.title === 'string' &&
    typeof t.bpm === 'number' &&
    typeof t.parentGenre === 'string' &&
    Array.isArray(t.subgenres)
  );
}

function isRun(v: unknown): v is RunSummary {
  if (!v || typeof v !== 'object') return false;
  const r = v as Partial<RunSummary>;
  return typeof r.id === 'string' && typeof r.score === 'number' && typeof r.timestamp === 'number';
}

function sanitizeMetaLevels(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [id, lvl] of Object.entries(v as Record<string, unknown>)) {
    const def = META_UPGRADE_MAP[id as MetaUpgradeId];
    if (!def) continue;
    const n = Math.floor(num(lvl, 0, 0, def.maxLevel));
    if (n > 0) out[id] = n;
  }
  return out;
}

function sanitizeCareer(v: unknown): CareerStats {
  const c = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof CareerStats, unknown>>;
  const int = (x: unknown): number => Math.floor(num(x, 0, 0));
  return {
    kills: int(c.kills),
    bossesDefeated: int(c.bossesDefeated),
    fevers: int(c.fevers),
    runs: int(c.runs),
    victories: int(c.victories),
    genresCleared: stringArray<string>(c.genresCleared),
  };
}

function sanitizeDailyDates(v: unknown): string[] {
  return stringArray<string>(v).filter((d) => DATE_RE.test(d)).sort().slice(-MAX_DAILY_HISTORY);
}

function sanitizeDailyScores(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  const entries = Object.entries(v as Record<string, unknown>)
    .filter(([d, n]) => DATE_RE.test(d) && typeof n === 'number' && Number.isFinite(n))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .slice(-MAX_DAILY_HISTORY);
  for (const [d, n] of entries) out[d] = Math.max(0, Math.floor(n as number));
  return out;
}

export function sanitizeSave(raw: unknown): ResolvedSaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Record<keyof SaveData | keyof ModeSaveData, unknown>>;
  const runHistory = Array.isArray(r.runHistory) ? r.runHistory.filter(isRun).slice(0, MAX_RUN_HISTORY) : [];
  const best = runHistory.reduce((m, run) => Math.max(m, run.score), 0);

  // Characters: always keep the free starters, drop unknown ids.
  const unlocked = Array.from(
    new Set([...DEFAULT_UNLOCKED_CHARACTERS, ...stringArray<string>(r.unlockedCharacters)]),
  ).filter((id) => id in CHARACTERS);
  const selected =
    typeof r.selectedCharacter === 'string' && unlocked.includes(r.selectedCharacter) ? r.selectedCharacter : DEFAULT_CHARACTER;

  return {
    discoveredEnemies: stringArray<string>(r.discoveredEnemies),
    discoveredGenres: stringArray<ParentGenreId>(r.discoveredGenres),
    discoveredSubgenres: stringArray<SubgenreId>(r.discoveredSubgenres),
    customTracks: Array.isArray(r.customTracks) ? r.customTracks.filter(isTrack) : [],
    runHistory,
    highScore: Math.max(num(r.highScore, 0, 0), best),
    settings: sanitizeSettings(r.settings),
    beatCredits: Math.floor(num(r.beatCredits, 0, 0)),
    metaLevels: sanitizeMetaLevels(r.metaLevels),
    unlockedCharacters: unlocked,
    selectedCharacter: selected,
    unlockedTrophies: stringArray<string>(r.unlockedTrophies).filter((id) => id in TROPHY_MAP),
    selectedMutators: stringArray<string>(r.selectedMutators).filter((id) => id in MUTATOR_MAP),
    careerStats: sanitizeCareer(r.careerStats),
    dailyCompletedDates: sanitizeDailyDates(r.dailyCompletedDates),
    dailyBestScores: sanitizeDailyScores(r.dailyBestScores),
  };
}

type Listener = (data: Readonly<ResolvedSaveData>) => void;

export class SaveManager {
  private storage: KeyValueStorage;
  private data: ResolvedSaveData;
  private listeners = new Set<Listener>();

  constructor(storage?: KeyValueStorage, private readonly key: string = SAVE_KEY) {
    this.storage = storage ?? detectStorage();
    this.data = this.load();
  }

  load(): ResolvedSaveData {
    try {
      const raw = this.storage.getItem(this.key);
      this.data = raw ? sanitizeSave(JSON.parse(raw)) : createDefaultSave();
    } catch {
      this.data = createDefaultSave();
    }
    return this.data;
  }

  save(): boolean {
    try {
      this.storage.setItem(this.key, JSON.stringify(this.data));
      this.emit();
      return true;
    } catch {
      // Quota exceeded etc. — keep in-memory state.
      this.emit();
      return false;
    }
  }

  /** Read-only view of current data. Mutate via the methods below. */
  getData(): Readonly<ResolvedSaveData> {
    return this.data;
  }

  getSettings(): GameSettings {
    return { ...this.data.settings };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const l of this.listeners) {
      try {
        l(this.data);
      } catch {
        /* ignore listener errors */
      }
    }
  }

  // ------------------------------------------------------------ discovery

  /** Returns true if newly discovered. */
  discoverEnemy(enemyId: string): boolean {
    if (this.data.discoveredEnemies.includes(enemyId)) return false;
    this.data.discoveredEnemies.push(enemyId);
    this.save();
    return true;
  }

  discoverGenre(genre: ParentGenreId): boolean {
    if (this.data.discoveredGenres.includes(genre)) return false;
    this.data.discoveredGenres.push(genre);
    this.save();
    return true;
  }

  discoverSubgenre(sub: SubgenreId): boolean {
    if (this.data.discoveredSubgenres.includes(sub)) return false;
    this.data.discoveredSubgenres.push(sub);
    this.save();
    return true;
  }

  /** Batch discovery with a single write. Returns the newly discovered ids. */
  discoverMany(input: { enemies?: string[]; genres?: ParentGenreId[]; subgenres?: SubgenreId[] }): {
    enemies: string[];
    genres: ParentGenreId[];
    subgenres: SubgenreId[];
  } {
    const add = <T extends string>(list: T[], items: T[] | undefined): T[] => {
      const added: T[] = [];
      for (const it of items ?? []) {
        if (!list.includes(it)) {
          list.push(it);
          added.push(it);
        }
      }
      return added;
    };
    const result = {
      enemies: add(this.data.discoveredEnemies, input.enemies),
      genres: add(this.data.discoveredGenres, input.genres),
      subgenres: add(this.data.discoveredSubgenres, input.subgenres),
    };
    if (result.enemies.length || result.genres.length || result.subgenres.length) this.save();
    return result;
  }

  isEnemyDiscovered(id: string): boolean {
    return this.data.discoveredEnemies.includes(id);
  }

  // ------------------------------------------------------------ tracks

  addCustomTrack(track: SongTrack): void {
    const idx = this.data.customTracks.findIndex((t) => t.id === track.id);
    if (idx >= 0) this.data.customTracks[idx] = { ...track };
    else this.data.customTracks.unshift({ ...track });
    this.save();
  }

  removeCustomTrack(trackId: string): void {
    const before = this.data.customTracks.length;
    this.data.customTracks = this.data.customTracks.filter((t) => t.id !== trackId);
    if (this.data.customTracks.length !== before) this.save();
  }

  getCustomTracks(): SongTrack[] {
    return this.data.customTracks.map((t) => ({ ...t }));
  }

  // ------------------------------------------------------------ runs

  /** Records a run; returns true if it set a new high score. */
  recordRun(summary: RunSummary): boolean {
    this.data.runHistory.unshift({ ...summary });
    if (this.data.runHistory.length > MAX_RUN_HISTORY) this.data.runHistory.length = MAX_RUN_HISTORY;
    const isHigh = summary.score > this.data.highScore;
    if (isHigh) this.data.highScore = summary.score;
    this.save();
    return isHigh;
  }

  getHighScore(): number {
    return this.data.highScore;
  }

  // ------------------------------------------------------------ meta-progression

  getCredits(): number {
    return this.data.beatCredits;
  }

  /** Adds (or, with a negative n, spends) Beat Credits. Never goes below 0. Returns the new balance. */
  addCredits(n: number): number {
    if (!Number.isFinite(n) || n === 0) return this.data.beatCredits;
    this.data.beatCredits = Math.max(0, Math.floor(this.data.beatCredits + n));
    this.save();
    return this.data.beatCredits;
  }

  getMetaLevel(id: string): number {
    return this.data.metaLevels[id] ?? 0;
  }

  getMetaLevels(): Record<string, number> {
    return { ...this.data.metaLevels };
  }

  /** Buys the next rank of a permanent Meta-Shop upgrade with Beat Credits. */
  buyMetaUpgrade(id: string): BuyMetaResult {
    const def = META_UPGRADE_MAP[id as MetaUpgradeId];
    if (!def) return { ok: false, reason: 'unknown' };
    const level = this.getMetaLevel(id);
    const cost = getMetaCost(def, level);
    if (!Number.isFinite(cost)) return { ok: false, reason: 'maxed' };
    if (this.data.beatCredits < cost) return { ok: false, reason: 'insufficient' };
    this.data.beatCredits -= cost;
    this.data.metaLevels[id] = level + 1;
    this.save();
    return { ok: true, level: level + 1, cost, credits: this.data.beatCredits };
  }

  isCharacterUnlocked(id: string): boolean {
    return this.data.unlockedCharacters.includes(id);
  }

  /** Unlocks a DJ Class, paying its unlockCost. Pass `free` for trophy/debug grants. */
  unlockCharacter(id: string, free = false): UnlockCharacterResult {
    const def = CHARACTERS[id as PlayableCharacterId];
    if (!def) return { ok: false, reason: 'unknown' };
    if (this.isCharacterUnlocked(id)) return { ok: false, reason: 'owned' };
    const cost = free ? 0 : def.unlockCost;
    if (this.data.beatCredits < cost) return { ok: false, reason: 'insufficient' };
    this.data.beatCredits -= cost;
    this.data.unlockedCharacters.push(id);
    this.save();
    return { ok: true, cost, credits: this.data.beatCredits };
  }

  getSelectedCharacter(): string {
    return this.data.selectedCharacter;
  }

  /** Selects an unlocked DJ Class. Returns false if locked/unknown. */
  setSelectedCharacter(id: string): boolean {
    if (!this.isCharacterUnlocked(id)) return false;
    if (this.data.selectedCharacter !== id) {
      this.data.selectedCharacter = id;
      this.save();
    }
    return true;
  }

  getSelectedMutators(): string[] {
    return [...this.data.selectedMutators];
  }

  setSelectedMutators(ids: string[]): void {
    this.data.selectedMutators = Array.from(new Set(ids)).filter((id) => id in MUTATOR_MAP);
    this.save();
  }

  isTrophyUnlocked(id: string): boolean {
    return this.data.unlockedTrophies.includes(id);
  }

  /** Unlocks a trophy and grants its credit reward. Returns true if newly unlocked. */
  unlockTrophy(id: string): boolean {
    const def = TROPHY_MAP[id];
    if (!def || this.isTrophyUnlocked(id)) return false;
    this.data.unlockedTrophies.push(id);
    this.data.beatCredits += Math.max(0, Math.floor(def.creditReward));
    this.save();
    return true;
  }

  getCareerStats(): CareerStats {
    return { ...this.data.careerStats, genresCleared: [...this.data.careerStats.genresCleared] };
  }

  /**
   * Accumulates lifetime counters from a finished run. Pass `countRun = false` when
   * recording an encore continuation (counters should then be deltas).
   */
  recordCareer(run: RunSummary, countRun = true): CareerStats {
    const c = this.data.careerStats;
    c.kills += Math.max(0, run.kills);
    c.bossesDefeated += Math.max(0, run.bossesDefeated ?? 0);
    c.fevers += Math.max(0, run.feverCount ?? 0);
    if (countRun) c.runs += 1;
    if (run.victory) {
      if (countRun) c.victories += 1;
      if (!c.genresCleared.includes(run.parentGenre)) c.genresCleared.push(run.parentGenre);
    }
    this.save();
    return this.getCareerStats();
  }

  // ------------------------------------------------------------ daily challenge

  isDailyCompleted(dateStr: string): boolean {
    return this.data.dailyCompletedDates.includes(dateStr);
  }

  getDailyBest(dateStr: string): number {
    return this.data.dailyBestScores[dateStr] ?? 0;
  }

  /**
   * Records a Daily Challenge attempt (best score is kept for wins and losses).
   * Returns true only the first time `dateStr` is cleared — the caller pays the bonus.
   */
  recordDailyResult(dateStr: string, score: number, victory: boolean): boolean {
    if (!DATE_RE.test(dateStr)) return false;
    const s = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
    let changed = false;
    if (s > this.getDailyBest(dateStr) || !(dateStr in this.data.dailyBestScores)) {
      this.data.dailyBestScores[dateStr] = Math.max(s, this.getDailyBest(dateStr));
      changed = true;
    }
    const newlyCompleted = victory && !this.isDailyCompleted(dateStr);
    if (newlyCompleted) {
      this.data.dailyCompletedDates.push(dateStr);
      this.data.dailyCompletedDates.sort();
      changed = true;
    }
    if (changed) {
      this.data.dailyCompletedDates = this.data.dailyCompletedDates.slice(-MAX_DAILY_HISTORY);
      this.data.dailyBestScores = sanitizeDailyScores(this.data.dailyBestScores);
      this.save();
    }
    return newlyCompleted;
  }

  // ------------------------------------------------------------ settings

  updateSettings(partial: Partial<GameSettings>): GameSettings {
    this.data.settings = sanitizeSettings({ ...this.data.settings, ...partial });
    this.save();
    return this.getSettings();
  }

  // ------------------------------------------------------------ maintenance

  reset(): void {
    this.data = createDefaultSave();
    try {
      this.storage.removeItem(this.key);
    } catch {
      /* ignore */
    }
    this.emit();
  }

  exportJson(): string {
    return JSON.stringify(this.data, null, 2);
  }

  importJson(json: string): boolean {
    try {
      this.data = sanitizeSave(JSON.parse(json));
      this.save();
      return true;
    } catch {
      return false;
    }
  }

  public exportSaveJson(): string {
    return JSON.stringify(
      {
        format: MEMCARD_FORMAT,
        exportedAt: Date.now(),
        data: this.getData(),
      },
      null,
      2,
    );
  }

  public importSaveJson(raw: string): boolean {
    if (typeof raw !== 'string') return false;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return false;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;

    const record = parsed as Record<string, unknown>;
    let payload: unknown = parsed;
    if ('format' in record) {
      if (record.format !== MEMCARD_FORMAT) return false;
      payload = record.data;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
    }

    this.data = sanitizeSave(payload);
    this.save();
    return true;
  }
}
