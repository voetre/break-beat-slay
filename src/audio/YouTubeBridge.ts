import type { ParentGenreId } from '../types/game';

// ------------------------------------------------------------------ Minimal YT IFrame API typings

interface YTPlayerEvent {
  target: YTPlayer;
  data: number;
}

export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(volume: number): void;
  getVolume(): number;
  mute(): void;
  unMute(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  loadVideoById(videoId: string, startSeconds?: number): void;
  cueVideoById(videoId: string, startSeconds?: number): void;
  cuePlaylist?(playlist: string | string[], index?: number, startSeconds?: number): void;
  loadPlaylist?(playlist: string | string[], index?: number, startSeconds?: number): void;
  getPlaylist?(): string[];
  getPlaylistIndex?(): number;
  nextVideo?(): void;
  getVideoData?(): { video_id?: string; title?: string; author?: string };
  destroy(): void;
}

interface YTPlayerOptions {
  videoId?: string;
  width?: number | string;
  height?: number | string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (e: YTPlayerEvent) => void;
    onStateChange?: (e: YTPlayerEvent) => void;
    onError?: (e: YTPlayerEvent) => void;
  };
}

interface YTNamespace {
  Player: new (el: HTMLElement | string, opts: YTPlayerOptions) => YTPlayer;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

interface YTWindow {
  YT?: YTNamespace;
  onYouTubeIframeAPIReady?: () => void;
}

export const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

const IFRAME_API_URL = 'https://www.youtube.com/iframe_api';
const API_LOAD_TIMEOUT_MS = 15000;

let apiPromise: Promise<YTNamespace> | null = null;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/** Loads the YouTube IFrame API once. Rejects outside the browser or on timeout/network error. */
export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (!isBrowser()) return Promise.reject(new Error('YouTube IFrame API requires a browser'));
  const w = window as unknown as YTWindow;
  if (w.YT && typeof w.YT.Player === 'function') return Promise.resolve(w.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    let settled = false;
    const finish = (err: Error | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err || !w.YT) {
        apiPromise = null; // allow retry
        reject(err ?? new Error('YouTube API failed to initialise'));
      } else {
        resolve(w.YT);
      }
    };
    const timer = setTimeout(() => finish(new Error('YouTube API load timed out')), API_LOAD_TIMEOUT_MS);

    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      try {
        prev?.();
      } catch {
        /* ignore foreign handler errors */
      }
      finish(null);
    };

    if (!document.querySelector(`script[src="${IFRAME_API_URL}"]`)) {
      const script = document.createElement('script');
      script.src = IFRAME_API_URL;
      script.async = true;
      script.onerror = () => finish(new Error('Failed to load YouTube IFrame API script'));
      document.head.appendChild(script);
    }
  });
  return apiPromise;
}

/** Human-readable descriptions for YT error codes. */
export function describeYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return 'Invalid video ID.';
    case 5:
      return 'HTML5 player error.';
    case 100:
      return 'Video not found or private.';
    case 101:
    case 150:
    case 153:
      return 'The owner of this video does not allow embedding.';
    default:
      return `YouTube player error (${code}).`;
  }
}

/** Extracts an 11-char video ID from a URL or bare ID. Returns null if none found. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/(?:embed|shorts|live|v)\/)([A-Za-z0-9_-]{11})/,
    /(?:music\.youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = s.match(p);
    if (m) return m[1];
  }
  return null;
}

const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;
const BARE_PLAYLIST_PREFIX_RE = /^(?:PL|OLAK5uy_|RD|UU|LL|FL)[A-Za-z0-9_-]+$/;

/**
 * Extracts a YouTube playlist ID from a YouTube / YouTube Music URL or bare playlist ID.
 * Rejects non-YouTube URLs cleanly.
 */
export function parseYouTubePlaylistId(input: string): string | null {
  const s = input.trim();
  if (!s) return null;

  // Bare playlist ID check (no URL punctuation)
  if (!/[:/?&#.]/.test(s)) {
    if (PLAYLIST_ID_RE.test(s) && BARE_PLAYLIST_PREFIX_RE.test(s)) {
      return s;
    }
    return null;
  }

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const isYouTubeHost =
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    host.endsWith('.youtu.be');
  if (!isYouTubeHost) return null;

  const list = url.searchParams.get('list')?.trim();
  if (list && PLAYLIST_ID_RE.test(list)) {
    return list;
  }
  return null;
}

/**
 * Resolves the video IDs of a YouTube playlist using a temporary hidden IFrame player
 * (no Data API key required). Cleans up the player and DOM node on finish or timeout.
 */
export async function fetchPlaylistVideoIdsViaIframe(
  playlistId: string,
  timeoutMs = 12000,
): Promise<string[]> {
  if (!isBrowser()) {
    throw new Error('fetchPlaylistVideoIdsViaIframe requires a browser environment');
  }

  const YT = await loadYouTubeIframeApi();

  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none';
  const target = document.createElement('div');
  host.appendChild(target);
  document.body.appendChild(host);

  return new Promise<string[]>((resolve) => {
    let settled = false;
    let player: YTPlayer | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let overallTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (): void => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (overallTimer !== null) {
        clearTimeout(overallTimer);
        overallTimer = null;
      }
      if (player) {
        try {
          player.destroy();
        } catch {
          /* ignore destroy errors */
        }
        player = null;
      }
      if (host.parentNode) {
        host.parentNode.removeChild(host);
      }
    };

    const finish = (ids: string[]): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(ids);
    };

    const startPolling = (): void => {
      if (pollTimer !== null || settled) return;
      const pollStart = Date.now();
      const pollNow = (): boolean => {
        if (!player) return false;
        try {
          const list = player.getPlaylist?.();
          if (Array.isArray(list) && list.length > 0) {
            finish(list.filter((id): id is string => typeof id === 'string' && id.length > 0));
            return true;
          }
        } catch {
          /* ignore transient player read errors */
        }
        if (Date.now() - pollStart >= 1500) {
          finish([]);
          return true;
        }
        return false;
      };

      if (!pollNow()) {
        pollTimer = setInterval(pollNow, 100);
      }
    };

    overallTimer = setTimeout(() => finish([]), Math.max(500, timeoutMs));

    try {
      player = new YT.Player(target, {
        width: 1,
        height: 1,
        playerVars: {
          listType: 'playlist',
          list: playlistId,
          autoplay: 0,
          controls: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => startPolling(),
          onStateChange: (e) => {
            if (e.data === YT_STATE.CUED) startPolling();
          },
          onError: () => finish([]),
        },
      });
    } catch {
      finish([]);
    }
  });
}

export interface YouTubeBridgeCallbacks {
  onReady?: () => void;
  onStateChange?: (state: number) => void;
  onEnded?: () => void;
  /** Called for embed/playback errors or API load failures. Use it to fall back to SynthEngine. */
  onError?: (code: number, message: string) => void;
}

/** Wraps a YT.Player instance with a safe, promise-free lifecycle. */
export class YouTubeBridge {
  private player: YTPlayer | null = null;
  private ready = false;
  private destroyed = false;
  private state: number = YT_STATE.UNSTARTED;
  private pendingVideo: { id: string; start: number; autoplay: boolean } | null = null;
  private volume = 80;
  private mountToken = 0;

  constructor(private callbacks: YouTubeBridgeCallbacks = {}) {}

  setCallbacks(cb: YouTubeBridgeCallbacks): void {
    this.callbacks = cb;
  }

  /**
   * Mount a hidden/visible player into the container. Resolves true when ready, false on failure
   * (onError is also invoked with code -1).
   */
  async mount(container: HTMLElement | string, videoId?: string, autoplay = false): Promise<boolean> {
    this.destroyPlayer();
    this.destroyed = false;
    const token = ++this.mountToken;
    if (videoId) this.pendingVideo = { id: videoId, start: 0, autoplay };

    let YT: YTNamespace;
    try {
      YT = await loadYouTubeIframeApi();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'YouTube API unavailable';
      this.callbacks.onError?.(-1, msg);
      return false;
    }
    if (token !== this.mountToken || this.destroyed) return false;

    let host: HTMLElement | null;
    if (typeof container === 'string') {
      host = document.getElementById(container);
    } else {
      host = container;
    }
    if (!host) {
      this.callbacks.onError?.(-1, 'YouTube container element not found');
      return false;
    }
    // YT.Player replaces the target element, so mount into a fresh child.
    const target = document.createElement('div');
    host.innerHTML = '';
    host.appendChild(target);

    return new Promise<boolean>((resolve) => {
      let resolved = false;
      const done = (ok: boolean): void => {
        if (!resolved) {
          resolved = true;
          resolve(ok);
        }
      };
      try {
        const initial = this.pendingVideo;
        this.player = new YT.Player(target, {
          width: '100%',
          height: '100%',
          videoId: initial?.id,
          playerVars: {
            autoplay: initial?.autoplay ? 1 : 0,
            controls: 0,
            disablekb: 1,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            fs: 0,
            iv_load_policy: 3,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (token !== this.mountToken) return;
              this.ready = true;
              this.safe(() => this.player?.setVolume(this.volume));
              this.pendingVideo = null;
              this.callbacks.onReady?.();
              done(true);
            },
            onStateChange: (e) => {
              if (token !== this.mountToken) return;
              this.state = e.data;
              this.callbacks.onStateChange?.(e.data);
              if (e.data === YT_STATE.ENDED) this.callbacks.onEnded?.();
            },
            onError: (e) => {
              if (token !== this.mountToken) return;
              this.callbacks.onError?.(e.data, describeYouTubeError(e.data));
              done(false);
            },
          },
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to create YouTube player';
        this.callbacks.onError?.(-1, msg);
        done(false);
      }
    });
  }

  private safe<T>(fn: () => T, fallback?: T): T | undefined {
    try {
      return fn();
    } catch {
      return fallback;
    }
  }

  isReady(): boolean {
    return this.ready && !!this.player;
  }

  isPlaying(): boolean {
    return this.state === YT_STATE.PLAYING;
  }

  getState(): number {
    return this.state;
  }

  loadVideo(videoId: string, startSec = 0, autoplay = true): void {
    if (!this.isReady()) {
      this.pendingVideo = { id: videoId, start: startSec, autoplay };
      return;
    }
    this.safe(() => {
      if (autoplay) this.player?.loadVideoById(videoId, startSec);
      else this.player?.cueVideoById(videoId, startSec);
    });
  }

  play(): void {
    if (this.isReady()) this.safe(() => this.player?.playVideo());
  }

  pause(): void {
    if (this.isReady()) this.safe(() => this.player?.pauseVideo());
  }

  seek(seconds: number): void {
    if (this.isReady()) this.safe(() => this.player?.seekTo(Math.max(0, seconds), true));
  }

  /** volume: 0..1 */
  setVolume(volume: number): void {
    this.volume = Math.round(Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 0)) * 100);
    if (this.isReady()) this.safe(() => this.player?.setVolume(this.volume));
  }

  /** Current playback time in seconds, or undefined if unavailable. */
  getCurrentTime(): number | undefined {
    if (!this.isReady()) return undefined;
    const t = this.safe(() => this.player?.getCurrentTime());
    return typeof t === 'number' && Number.isFinite(t) ? t : undefined;
  }

  getDuration(): number {
    if (!this.isReady()) return 0;
    const d = this.safe(() => this.player?.getDuration());
    return typeof d === 'number' && Number.isFinite(d) ? d : 0;
  }

  private destroyPlayer(): void {
    this.mountToken++;
    if (this.player) {
      const p = this.player;
      this.safe(() => p.destroy());
    }
    this.player = null;
    this.ready = false;
    this.state = YT_STATE.UNSTARTED;
  }

  destroy(): void {
    this.destroyed = true;
    this.pendingVideo = null;
    this.destroyPlayer();
  }
}

// ------------------------------------------------------------------ Metadata

export interface YouTubeMetadata {
  videoId: string;
  title: string;
  author: string;
  thumbnailUrl?: string;
  primaryGenreName?: string;
  artworkUrl?: string;
  /** Best guess at our parent genre based on iTunes genre name (null if unknown). */
  parentGenreGuess: ParentGenreId | null;
}

export interface FetchMetadataOptions {
  includeGenre?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

async function fetchJson(url: string, timeoutMs: number, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function str(obj: unknown, key: string): string | undefined {
  if (obj && typeof obj === 'object' && key in obj) {
    const v = (obj as Record<string, unknown>)[key];
    return typeof v === 'string' ? v : undefined;
  }
  return undefined;
}

/** Strips "(Official Video)", "[HD]", "ft. X", etc. for better search matches. */
export function cleanSongTitle(title: string): string {
  return title
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:official|lyric|lyrics|audio|video|hd|hq|4k|visualizer|music video|remaster)[^)]*\)/gi, ' ')
    .replace(/\b(?:official\s+(?:music\s+)?video|lyrics?\s+video|audio only|full album)\b/gi, ' ')
    .replace(/\s+(?:ft\.?|feat\.?)\s+.*$/i, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Ordered most-specific → most-generic: the first match wins, so e.g. "K-Pop" hits kpop before
 * pop, "Dubstep" hits dubstep before reggae's "dub", "Prog-Rock" hits prog before rock,
 * "Vaporwave" before synthwave, "Enka" before jpop, "Flamenco" before latin, "Gospel"/"Soul"
 * before rnb, "Big Band" before jazz, "Opera" before classical, "Happy Hardcore" before techno,
 * "Nu Metal" before metal/hiphop, "Phonk" before trap before hiphop, "Post-Punk" before goth/punk,
 * "UK Garage" before house, "Soundtrack" before classical, "Tango" before latin.
 * Covers all 100 ParentGenreIds and the common iTunes primaryGenreName values.
 */
const GENRE_KEYWORDS: Array<[ParentGenreId, RegExp]> = [
  // iTunes umbrella categories that would otherwise be stolen by a narrower keyword.
  ['rnb', /^r&b\s*\/\s*soul$/i],
  ['gospel', /^christian(?: & gospel)?$/i],
  // ---- Phase S (20 new parent genres — compound genres first so they beat broader parents)
  ['italo_disco', /italo[\s-]?disco|italian disco|spacesynth/i],
  ['future_bass', /future[\s-]?bass|kawaii bass|melodic bass/i],
  ['liquid_dnb', /liquid[\s-]?(?:dnb|d&b|funk|drum\s*(?:&|and|n)\s*bass)/i],
  ['dub_techno', /dub[\s-]?techno|basic channel|chord techno/i],
  ['noise_rock', /noise[\s-]?rock|pigfuck|amrep/i],
  ['melodeath', /melo[\s-]?death|melodic death[\s-]?metal|gothenburg metal/i],
  ['koto', /\bkoto\b|sokyoku|japanese zither/i],
  ['taiko', /\btaiko\b|wadaiko|kodo drums/i],
  ['bhangra', /\bbhangra\b|punjabi dhol|dhol beats/i],
  ['carnatic', /\bcarnatic\b|karnatak|south indian classical|raga carnatic/i],
  ['gnawa', /\bgnawa\b|gnaoua|guembri|sintir/i],
  ['soukous', /\bsoukous\b|congolese rumba|ndombolo|kwassa/i],
  ['zydeco', /\bzydeco\b|creole accordion|cajun zydeco/i],
  ['soca', /\bsoca\b|power soca|groovy soca|trinidad soca/i],
  ['forro', /\bforr[oó]\b|bai[aã]o|xote|zabumba/i],
  ['rembetiko', /\brembetik[oa]\b|rebetik[oa]|zeibekiko|hasapiko|bouzouki/i],
  ['synthpop', /synth[\s-]?pop|electropop|new romantic/i],
  ['jungle', /\bjungle\b(?!\s*(?:rock|book|sounds))|ragga jungle|oldskool jungle|amen break/i],
  ['sludge', /\bsludge\b(?!\s*doom)|nola sludge|sludge metal|sludge rock/i],
  ['mathcore', /math[\s-]?core|chaotic hardcore|sasscore/i],
  // ---- Phase Q (20 new parent genres — most specific first so compounds beat parents)
  ['acid_techno', /acid[\s-]?techno|303 techno|acid house techno/i],
  ['minimal_techno', /minimal[\s-]?techno|micro[\s-]?house|\bminimal\b(?=.*techno)/i],
  ['blackgaze', /black[\s-]?gaze|post[\s-]?black metal/i],
  ['power_metal', /power[\s-]?metal|symphonic power|speed power/i],
  ['thrash_metal', /thrash[\s-]?metal|\bthrash\b(?=.*(?:metal|crossover|punk|riff))/i],
  ['speed_garage', /speed[\s-]?garage|bassline garage/i],
  ['big_beat', /big[\s-]?beat|chemical beats/i],
  ['breakcore', /break[\s-]?core|lolicore|raggacore/i],
  ['gabber', /\bgabber\b|\bgabba\b|early hardcore|mainstream gabber/i],
  ['hardbass', /hard[\s-]?bass|gopnik|donk bass/i],
  ['cumbia', /\bcumbia\b|chicha|cumbia sonidera|cumbia villera/i],
  ['bachata', /\bbachata\b|bachata sensual/i],
  ['merengue', /\bmerengue\b|merengue tipico/i],
  ['samba', /\bsamba\b|pagode|samba[\s-]?enredo|batucada/i],
  ['fado', /\bfado\b|fadista|guitarra portuguesa/i],
  ['qawwali', /qawwali|sufi devotional|nusrat fateh/i],
  ['rai', /\bra[iï]\b|algerian ra[iï]|pop[\s-]?ra[iï]|cheb\b/i],
  ['highlife', /high[\s-]?life|palm[\s-]?wine music|ghanaian highlife/i],
  ['amapiano', /ama[\s-]?piano|log[\s-]?drum|south african piano/i],
  ['kuduro', /\bkuduro\b|angolan kuduro/i],
  // ---- Phase J (16 new parent genres — most specific first)
  ['dreampop', /dream[\s-]?pop|ethereal wave|beach pop/i],
  ['chillwave', /chill[\s-]?wave|glo[\s-]?fi|hypnagogic pop/i],
  ['darksynth', /dark[\s-]?synth|horror[\s-]?synth|demonic synth|cyberpunk synth/i],
  ['french_house', /french[\s-]?house|french touch|filter house|disco house/i],
  ['deep_house', /deep[\s-]?house|soulful house|afro[\s-]?house|melodic house/i],
  ['psytrance', /psy[\s-]?trance|psychedelic trance|\bgoa\b|full[\s-]?on psy|darkpsy|hi[\s-]?tech psy/i],
  ['neurofunk', /neuro[\s-]?funk|\bneuro\b(?=.*(?:dnb|d&b|bass))/i],
  ['footwork', /foot[\s-]?work|\bjuke\b|teklife|chicago juke/i],
  ['electroswing', /electro[\s-]?swing|swing[\s-]?house/i],
  ['neoclassical', /neo[\s-]?classical|modern classical|chamber pop|post[\s-]?classical|contemporary classical/i],
  ['acid_jazz', /acid[\s-]?jazz|jazz[\s-]?funk|nu[\s-]?jazz/i],
  ['reggaeton', /reggaet[oó]n|dembow|perreo|neoperreo/i],
  ['dancehall', /dance[\s-]?hall|ragga\b|bashment|riddim dancehall/i],
  ['gamelan', /gamelan|javanese|balinese|slendro|pelog/i],
  ['tuareg', /tuareg|tishoumaren|desert blues|assouf|tinariwen|tamikrest|mali blues/i],
  ['choral', /\bchoral\b|a[\s-]?cappella|madrigal|motet|satb|chamber choir|symphonic choir|vocal ensemble/i],
  // ---- Phase H (12 new parent genres — most specific first)
  ['ambient_dnb', /ambient[\s-]?(?:dnb|d&b|drum\s*(?:&|and|n)\s*bass|jungle)|atmospheric[\s-]?(?:dnb|d&b|drum\s*(?:&|and|n)\s*bass|jungle)|liquid[\s-]?(?:dnb|d&b|funk|drum\s*(?:&|and|n)\s*bass)|intelligent[\s-]?dnb/i],
  ['deathmetal', /death[\s-]?metal|melodeath|melodic death|brutal death|tech[\s-]?death|deathcore|slam metal/i],
  ['blackmetal', /black[\s-]?metal|dsbm|symphonic black|atmospheric black|raw black|war metal/i],
  ['doommetal', /doom[\s-]?metal|funeral doom|stoner doom|sludge doom|drone doom|\bdoom\b(?=.*metal)/i],
  ['eurobeat', /euro ?beat|super eurobeat|para ?para|initial d/i],
  ['citypop', /city ?pop|shibuya[\s-]?kei|aor japan/i],
  ['baroque', /baroque|harpsichord|vivaldi|bach\b|handel|counterpoint|fugue|concerto grosso/i],
  ['bluegrass', /blue ?grass|newgrass|dawg music|banjo|appalachian/i],
  ['klezmer', /klezmer|freylekhs|yiddish|hora\b|ashkenazi/i],
  ['drill', /\bdrill\b|uk drill|brooklyn drill|chicago drill|ny drill/i],
  ['grime', /\bgrime\b|eskibeat|uk grime/i],
  ['dub', /\bdub\b(?!step|\s*plate.*step|\s*techno)|king tubby|lee scratch|dubwise|steppers dub|roots dub/i],
  // ---- Phase I (12 new parent genres — most specific first)
  ['gregorian', /gregorian|plainchant|plainsong|organum|liturgical chant|monastic chant|\bchant\b/i],
  ['mariachi', /mariachi|ranchera|son jalisciense|guitarr[oó]n|vihuela/i],
  ['calypso', /calypso|\bsoca\b|steel ?drum|steelpan|trinidad/i],
  ['salsa', /\bsalsa\b|son cubano|mambo|cha[\s-]?cha|timba|boogaloo|descarga/i],
  ['ragtime', /ragtime|stride piano|scott joplin|honky[\s-]?tonk piano|novelty piano/i],
  ['boogie', /boogie[\s-]?woogie|electro[\s-]?boogie|\bboogie\b/i],
  ['krautrock', /kraut ?rock|motorik|kosmische/i],
  ['mathrock', /math[\s-]?rock|midwest math|tapping rock/i],
  ['postrock', /post[\s-]?rock|crescendo core|instrumental post/i],
  ['stoner', /stoner[\s-]?(?:rock|metal)|\bstoner\b(?!\s*doom)|desert rock/i],
  ['glam', /glam[\s-]?(?:rock|metal|punk)|hair metal|arena glam|\bglam\b/i],
  ['idm', /\bidm\b|intelligent dance music|braindance|glitch hop|wonky/i],
  // ---- Phase G (most specific first)
  ['hardstyle', /hard ?style|rawstyle|jumpstyle|euphoric hard|hard ?dance|hardbass/i],
  ['numetal', /nu[\s-]?metal|rap[\s-]?(?:metal|rock|core)|funk[\s-]?metal|alt(?:ernative)?[\s-]?metal/i],
  ['phonk', /phonk|memphis rap|drift ?phonk|cowbell/i],
  ['trap', /\btrap\b|\bdrill\b|\brage\b|\bplugg\b|808/i],
  ['postpunk', /post[\s-]?punk|no[\s-]?wave|dance[\s-]?punk|gothic rock/i],
  [
    'psychedelic',
    /psychedel(?:ic|ia)(?!\s*trance)|psych[\s-]?(?:rock|pop|folk)|\bpsych\b|acid rock|raga rock|kraut ?rock|space rock/i,
  ],
  ['tango', /tango|milonga|bandone[oó]n|tanguer[oa]/i],
  ['polka', /polka|oom[\s-]?pah|volksmusik|oktoberfest|bavarian|\bl[aä]ndler\b/i],
  ['dungeon', /dungeon ?synth|medieval|winter ?synth|dark fantasy|harpsichord|bardcore|tavern/i],
  ['soundtrack', /soundtrack|\bost\b|original score|film score|\bscore\b|cinematic|trailer music|epic music|\bjrpg\b/i],
  ['garage', /uk garage|2[\s-]?step|speed garage|future garage|\bbassline\b|\bgarage\b(?!\s*(?:rock|punk))/i],
  ['breakbeat', /break ?beat(?!\s*hardcore)|big beat|nu[\s-]?skool breaks|\bbreaks\b|florida breaks|acid breaks/i],
  // ---- Phase F (most specific first)
  ['vaporwave', /vapou?r ?wave|mallsoft|future ?funk|slushwave|eccojam|signalwave/i],
  ['hyperpop', /hyper ?pop|\bpc ?music\b|bubblegum bass|digicore|glitchcore|nightcore|scenecore/i],
  ['emo', /\bemo\b|emocore|screamo|midwest emo|emo[\s-]?pop|post[\s-]?hardcore/i],
  [
    'hardcore',
    /happy ?hardcore|gabber|gabba|uk hardcore|hardcore (?:techno|rave|dance)|speedcore|frenchcore|terrorcore|breakbeat hardcore|\bhardcore\b(?!\s*(?:punk|rock|metal|hip|rap))/i,
  ],
  ['shoegaze', /shoe ?gaze|dream ?pop|nu[\s-]?gaze|blackgaze|noise pop/i],
  ['surf', /\bsurf\b|surf[\s-]?(?:rock|punk|pop|music)|exotica|tiki|reverb guitar/i],
  ['enka', /\benka\b|演歌|kay[oō]kyoku|歌謡曲|min'?y[oō]\b|shamisen|shakuhachi/i],
  ['flamenco', /flamenco|sevillanas?|buler[ií]as?|sole[aá]\b|rumba flamenca|spanish guitar|cante jondo/i],
  ['opera', /\bopera\b|operatic|operetta|\baria\b|bel canto|libretto|zarzuela/i],
  ['gospel', /gospel|christian|worship|praise|\bspirituals?\b|\bchoir\b|\bccm\b|hymn/i],
  ['soul', /\bsoul\b|neo[\s-]?soul|motown|northern soul|philly soul|stax|doo[\s-]?wop/i],
  ['swing', /\bswing\b|big ?band|jump blues|lindy|electro[\s-]?swing|western swing|jive/i],
  // ---- original 36
  ['lofi', /lo[\s.-]?fi|chill ?hop|jazz ?hop|study beats|beats to (?:study|relax)/i],
  ['chiptune', /chip ?tune|chip ?music|8[\s-]?bit|bitpop|video ?game|\bvgm\b|game ?boy|nintendocore/i],
  ['synthwave', /synth ?wave|retro ?wave|outrun|darksynth|synth[\s-]?pop|new wave/i],
  ['dnb', /drum ?(?:&|and|n|'n'|’n’)? ?bass|\bdnb\b|\bd&b\b|jungle|neurofunk|liquid funk|breakcore/i],
  ['dubstep', /dubstep|brostep|riddim|bass music|tearout/i],
  ['trance', /trance|psy[\s-]?trance|\bgoa\b/i],
  ['techno', /techno|\bminimal\b|schranz/i],
  ['house', /\bhouse\b|french touch/i],
  ['disco', /disco|hi-?nrg|italo/i],
  ['industrial', /industrial|\bebm\b|aggrotech|electro-?industrial|noise rock/i],
  ['goth', /goth|darkwave|dark wave|deathrock|post-?punk|coldwave|cold wave/i],
  ['kpop', /k-?pop|korean|k-?indie|k-?hip ?hop/i],
  ['jpop', /j-?pop|j-?rock|anime|vocaloid|japanese|idol/i],
  ['afrobeat', /afro ?beats?|afro-?pop|afro ?fusion|amapiano|highlife|afro/i],
  ['bossa', /bossa|samba|\bmpb\b|brazil|lounge|easy listening/i],
  ['latin', /latin|reggaet[oó]n|dembow|salsa|bachata|cumbia|merengue|tropical|mexican|mariachi|urbano/i],
  ['ska', /\bska\b|rocksteady|two[\s-]?tone/i],
  ['reggae', /reggae|dancehall|roots/i],
  ['celtic', /celtic|irish|scottish|gaelic|\bjig\b|\breel\b|bagpipe/i],
  ['prog', /\bprog\b|prog[\s-]?rock|progressive|art rock|math ?rock|post[\s-]?rock|djent/i],
  ['grunge', /grunge|sludge|stoner|seattle sound/i],
  ['metal', /metal|grindcore|thrash/i],
  ['punk', /punk/i],
  ['hiphop', /hip[\s-]?hop|\brap\b|phonk|boom ?bap|g-?funk|cloud ?rap/i],
  ['funk', /funk/i],
  ['rnb', /r&b|r ?n ?b|rhythm (?:and|&) blues|quiet storm|new jack/i],
  ['blues', /blues/i],
  ['jazz', /jazz|bebop|fusion/i],
  ['country', /country|americana|honky[\s-]?tonk|western|outlaw/i],
  ['folk', /folk|singer|songwriter|acoustic/i],
  ['classical', /classical|orchestra|piano|symphon|chamber/i],
  ['electronic', /electro|dance|edm|\bidm\b|synth/i],
  ['ambient', /ambient|new age|chill|downtempo|meditation|drone|relax/i],
  ['world', /^world$|world ?music|worldbeat|taiko|gamelan|sitar|bollywood|bhangra|indian|arabic|middle east|balkan|african|asian/i],
  ['rock', /rock|indie|alternative/i],
  ['pop', /pop/i],
];

/** Maps a free-form genre name (e.g. iTunes primaryGenreName) to a ParentGenreId. */
export function mapGenreNameToParent(name: string | undefined | null): ParentGenreId | null {
  if (!name) return null;
  for (const [id, re] of GENRE_KEYWORDS) {
    if (re.test(name)) return id;
  }
  return null;
}

/**
 * Fetch title/author via noembed, and optionally the iTunes primary genre.
 * Never throws for iTunes failures; throws only if noembed fails entirely.
 */
export async function fetchYouTubeMetadata(
  videoId: string,
  options: FetchMetadataOptions = {},
): Promise<YouTubeMetadata> {
  const fetchImpl = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined);
  if (!fetchImpl) throw new Error('fetch is not available in this environment');
  const timeoutMs = options.timeoutMs ?? 8000;
  const includeGenre = options.includeGenre ?? true;

  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const data = await fetchJson(
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
    timeoutMs,
    fetchImpl,
  );
  const err = str(data, 'error');
  if (err) throw new Error(`noembed: ${err}`);

  const meta: YouTubeMetadata = {
    videoId,
    title: str(data, 'title') ?? 'Unknown Track',
    author: (str(data, 'author_name') ?? 'Unknown Artist').replace(/\s*-\s*Topic$/i, ''),
    thumbnailUrl: str(data, 'thumbnail_url'),
    parentGenreGuess: null,
  };

  if (includeGenre) {
    try {
      const term = `${cleanSongTitle(meta.title)} ${meta.title.includes(meta.author) ? '' : meta.author}`.trim();
      const itunes = await fetchJson(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`,
        timeoutMs,
        fetchImpl,
      );
      const results =
        itunes && typeof itunes === 'object' ? (itunes as { results?: unknown }).results : undefined;
      const first = Array.isArray(results) ? (results[0] as unknown) : undefined;
      if (first) {
        meta.primaryGenreName = str(first, 'primaryGenreName');
        const art = str(first, 'artworkUrl100');
        meta.artworkUrl = art ? art.replace('100x100', '300x300') : undefined;
      }
    } catch {
      /* genre lookup is best-effort */
    }
  }
  meta.parentGenreGuess =
    mapGenreNameToParent(meta.primaryGenreName) ?? mapGenreNameToParent(`${meta.title} ${meta.author}`);
  return meta;
}

// ------------------------------------------------------------------ Local audio BPM analysis

export interface BpmAnalysis {
  bpm: number;
  /** 0..1 rough confidence. */
  confidence: number;
  /** Estimated first-beat offset in ms. */
  offsetMs: number;
  durationSec: number;
}

type OfflineCtor = new (channels: number, length: number, sampleRate: number) => OfflineAudioContext;

function decodeContext(): BaseAudioContext | null {
  const g = globalThis as unknown as {
    OfflineAudioContext?: OfflineCtor;
    webkitOfflineAudioContext?: OfflineCtor;
  };
  const Ctor = g.OfflineAudioContext ?? g.webkitOfflineAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor(1, 44100, 44100);
  } catch {
    return null;
  }
}

/**
 * Pure analysis on mono samples: energy-onset envelope + autocorrelation.
 * Exported for testing.
 */
export function estimateBpmFromSamples(samples: Float32Array, sampleRate: number): Omit<BpmAnalysis, 'durationSec'> {
  const hop = Math.max(1, Math.round(sampleRate * 0.01)); // 10ms frames
  const win = hop * 2;
  const frames = Math.floor((samples.length - win) / hop);
  if (frames < 200) return { bpm: 120, confidence: 0, offsetMs: 0 };

  // Log-energy envelope.
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * hop;
    for (let i = 0; i < win; i++) {
      const s = samples[start + i];
      sum += s * s;
    }
    energy[f] = Math.log(1e-9 + sum / win);
  }
  // Half-wave rectified difference = onset strength, minus local mean.
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, energy[f] - energy[f - 1]);
  const smoothed = new Float32Array(frames);
  const meanWin = 50;
  let run = 0;
  for (let f = 0; f < frames; f++) {
    run += onset[f];
    if (f >= meanWin) run -= onset[f - meanWin];
    const mean = run / Math.min(f + 1, meanWin);
    smoothed[f] = Math.max(0, onset[f] - mean);
  }

  const framesPerSec = sampleRate / hop;
  const minBpm = 60;
  const maxBpm = 200;
  const minLag = Math.floor((60 / maxBpm) * framesPerSec);
  const maxLag = Math.ceil((60 / minBpm) * framesPerSec);
  const ac = new Float32Array(maxLag + 2);
  let zero = 0;
  for (let i = 0; i < frames; i++) zero += smoothed[i] * smoothed[i];
  if (zero <= 0) return { bpm: 120, confidence: 0, offsetMs: 0 };

  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < frames; i++) sum += smoothed[i] * smoothed[i + lag];
    ac[lag] = sum / (frames - lag);
  }

  // Score each lag, favouring the 90–160 BPM range (log-gaussian prior around 120).
  let bestLag = minLag;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * framesPerSec) / lag;
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.6, 2));
    // Include harmonic reinforcement (2x lag).
    const harmonic = 2 * lag <= maxLag + 1 ? ac[2 * lag] * 0.5 : 0;
    const score = (ac[lag] + harmonic) * prior;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  // Parabolic interpolation for sub-frame precision.
  let refined = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const a = ac[bestLag - 1];
    const b = ac[bestLag];
    const c = ac[bestLag + 1];
    const denom = a - 2 * b + c;
    if (denom !== 0) refined = bestLag + (0.5 * (a - c)) / denom;
  }
  const bpm = Math.round(((60 * framesPerSec) / refined) * 10) / 10;

  // Confidence: peak vs mean autocorrelation.
  let mean = 0;
  for (let lag = minLag; lag <= maxLag; lag++) mean += ac[lag];
  mean /= maxLag - minLag + 1;
  const confidence = Math.max(0, Math.min(1, (ac[bestLag] / (mean || 1) - 1) / 2));

  // Phase: comb filter over the beat period.
  const period = refined;
  let bestPhase = 0;
  let bestPhaseScore = -Infinity;
  const phaseSteps = Math.max(1, Math.round(period));
  for (let p = 0; p < phaseSteps; p++) {
    let sum = 0;
    for (let t = p; t < frames; t += period) sum += smoothed[Math.round(t)] ?? 0;
    if (sum > bestPhaseScore) {
      bestPhaseScore = sum;
      bestPhase = p;
    }
  }
  const offsetMs = Math.round((bestPhase / framesPerSec) * 1000);
  return { bpm, confidence, offsetMs };
}

/** Decode an audio file in the browser and estimate BPM / beat offset. */
export async function analyzeLocalAudioBpm(file: File): Promise<BpmAnalysis> {
  const ctx = decodeContext();
  if (!ctx) throw new Error('Web Audio is not available for decoding');
  const arrayBuf = await file.arrayBuffer();
  const audio = await new Promise<AudioBuffer>((resolve, reject) => {
    // Callback form for older Safari; promise form is also returned by modern browsers.
    const maybe = ctx.decodeAudioData(arrayBuf, resolve, (e) => reject(e ?? new Error('decode failed')));
    if (maybe && typeof (maybe as Promise<AudioBuffer>).catch === 'function') {
      (maybe as Promise<AudioBuffer>).catch(reject);
    }
  });

  const sr = audio.sampleRate;
  const total = audio.length;
  // Analyse up to 60s, skipping the first 10% (intros are often beatless). Offset is relative to file start.
  const maxLen = Math.min(total, Math.floor(sr * 60));
  const startSample = total > maxLen ? Math.min(Math.floor(total * 0.1), total - maxLen) : 0;
  const mono = new Float32Array(maxLen);
  const channels = audio.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const data = audio.getChannelData(c);
    for (let i = 0; i < maxLen; i++) mono[i] += data[startSample + i] / channels;
  }
  // Downsample by 4 for speed (still ≥ 11 kHz for typical files).
  const factor = sr >= 32000 ? 4 : sr >= 16000 ? 2 : 1;
  const ds = new Float32Array(Math.floor(maxLen / factor));
  for (let i = 0; i < ds.length; i++) {
    let s = 0;
    for (let k = 0; k < factor; k++) s += mono[i * factor + k];
    ds[i] = s / factor;
  }
  const result = estimateBpmFromSamples(ds, sr / factor);
  const beatMs = 60000 / result.bpm;
  const startMs = (startSample / sr) * 1000;
  const offsetMs = Math.round((((startMs + result.offsetMs) % beatMs) + beatMs) % beatMs);
  return { ...result, offsetMs, durationSec: audio.duration };
}
