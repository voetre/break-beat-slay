import type {
  GameSettings,
  ParentGenreId,
  RunSummary,
  SaveData,
  SongTrack,
  SubgenreId,
} from '../types/game';

export const SAVE_KEY = 'break_beat_slay_save_v1';
const MAX_RUN_HISTORY = 50;

export const DEFAULT_SETTINGS: GameSettings = {
  crtScanlines: true,
  screenShake: true,
  strictBeatMode: false,
  autoBeatAttack: false,
  masterVolume: 0.8,
  sfxVolume: 0.8,
  musicVolume: 0.7,
};

export function createDefaultSave(): SaveData {
  return {
    discoveredEnemies: [],
    discoveredGenres: [],
    discoveredSubgenres: [],
    customTracks: [],
    runHistory: [],
    highScore: 0,
    settings: { ...DEFAULT_SETTINGS },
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
  return {
    crtScanlines: bool(s.crtScanlines, d.crtScanlines),
    screenShake: bool(s.screenShake, d.screenShake),
    strictBeatMode: bool(s.strictBeatMode, d.strictBeatMode),
    autoBeatAttack: bool(s.autoBeatAttack, d.autoBeatAttack),
    masterVolume: num(s.masterVolume, d.masterVolume, 0, 1),
    sfxVolume: num(s.sfxVolume, d.sfxVolume, 0, 1),
    musicVolume: num(s.musicVolume, d.musicVolume, 0, 1),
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

export function sanitizeSave(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Record<keyof SaveData, unknown>>;
  const runHistory = Array.isArray(r.runHistory) ? r.runHistory.filter(isRun).slice(0, MAX_RUN_HISTORY) : [];
  const best = runHistory.reduce((m, run) => Math.max(m, run.score), 0);
  return {
    discoveredEnemies: stringArray<string>(r.discoveredEnemies),
    discoveredGenres: stringArray<ParentGenreId>(r.discoveredGenres),
    discoveredSubgenres: stringArray<SubgenreId>(r.discoveredSubgenres),
    customTracks: Array.isArray(r.customTracks) ? r.customTracks.filter(isTrack) : [],
    runHistory,
    highScore: Math.max(num(r.highScore, 0, 0), best),
    settings: sanitizeSettings(r.settings),
  };
}

type Listener = (data: Readonly<SaveData>) => void;

export class SaveManager {
  private storage: KeyValueStorage;
  private data: SaveData;
  private listeners = new Set<Listener>();

  constructor(storage?: KeyValueStorage, private readonly key: string = SAVE_KEY) {
    this.storage = storage ?? detectStorage();
    this.data = this.load();
  }

  load(): SaveData {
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
  getData(): Readonly<SaveData> {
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
}
