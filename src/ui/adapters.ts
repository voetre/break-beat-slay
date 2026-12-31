/**
 * Typed glue between the UI and the data / graphics / audio / game modules:
 * data lookups, codex sprite previews, YouTube metadata, the MusicDeck
 * (YouTube / local file / synth sharing one BeatClock) and GameView
 * (GameEngine simulation → Renderer → letterboxed display canvas).
 */
import type {
  EnemyDefinition,
  GameSettings,
  GameStateSnapshot,
  GenreDefinition,
  ParentGenreId,
  RunSummary,
  SongTrack,
  SubgenreId,
  SubgenreModifier,
  TrackSource,
} from '../types/game';
import { GENRES, GENRE_LIST } from '../data/genres';
import { SUBGENRES, SUBGENRE_LIST } from '../data/subgenres';
import { ENEMIES, ENEMIES_BY_GENRE, BOSSES_BY_GENRE } from '../data/enemies';
import { CURATED_TRACKS, parseYouTubeId, classifySongGenre, autoPickSubgenres } from '../data/jukebox';
import { getEntitySprite } from '../graphics/PixelArtEngine';
import { unprojectHd2d } from '../graphics/Hd2dProjection';
import { Renderer, INTERNAL_HEIGHT, INTERNAL_WIDTH, type RenderWorld as DrawWorld } from '../graphics/Renderer';
import { BeatClock } from '../audio/BeatClock';
import { SynthEngine } from '../audio/SynthEngine';
import { YouTubeBridge, fetchYouTubeMetadata, analyzeLocalAudioBpm } from '../audio/YouTubeBridge';
import { GameEngine, type GameEngineOptions } from '../game/GameEngine';
import type { SaveManager } from '../game/SaveManager';

export { analyzeLocalAudioBpm, autoPickSubgenres };

/* -------------------------------------------------------------------------- */
/* Data                                                                        */
/* -------------------------------------------------------------------------- */

export const GENRE_IDS: readonly ParentGenreId[] = GENRE_LIST.map((g) => g.id);

export function genreList(): readonly GenreDefinition[] {
  return GENRE_LIST;
}

export function getGenre(id: ParentGenreId): GenreDefinition {
  return GENRES[id];
}

export function subgenreList(): readonly SubgenreModifier[] {
  return SUBGENRE_LIST;
}

export function getSubgenre(id: SubgenreId): SubgenreModifier | undefined {
  return SUBGENRES[id];
}

export function enemiesForGenre(genre: ParentGenreId): readonly EnemyDefinition[] {
  return ENEMIES_BY_GENRE[genre] ?? [];
}

export function bossesForGenre(genre: ParentGenreId): readonly EnemyDefinition[] {
  return BOSSES_BY_GENRE[genre] ?? [];
}

export function enemyCounts(): { enemies: number; bosses: number } {
  const bosses = ENEMIES.filter((e) => e.isBoss).length;
  return { enemies: ENEMIES.length - bosses, bosses };
}

export function curatedTracks(): readonly SongTrack[] {
  return CURATED_TRACKS;
}

export function ytThumb(id: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
}

export function parseYtId(url: string): string | null {
  return parseYouTubeId(url.trim());
}

export interface Classification {
  parentGenre: ParentGenreId;
  subgenres: SubgenreId[];
  bpm: number;
}

/**
 * Keyword classification via `classifySongGenre`. A genre guess from the
 * iTunes lookup in fetchYouTubeMetadata, when present, wins for the parent genre.
 */
export function classify(title: string, artist: string, genreGuess: ParentGenreId | null = null, genreName?: string): Classification {
  const c = classifySongGenre(title, artist, genreName ? [genreName] : []);
  const parentGenre = genreGuess ?? c.parentGenre;
  const bpm = genreGuess && genreGuess !== c.parentGenre ? GENRES[genreGuess].defaultBpm : c.suggestedBpm;
  return { parentGenre, subgenres: c.subgenres.slice(0, 3), bpm };
}

/* -------------------------------------------------------------------------- */
/* Codex sprite previews                                                      */
/* -------------------------------------------------------------------------- */

/** Paints a live PixelArtEngine sprite into `canvas`, integer-scaled and centered. */
export function paintEnemyPreview(canvas: HTMLCanvasElement, def: EnemyDefinition, frame = 0): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const genre = GENRES[def.genreId];
  const sprite = getEntitySprite(def.spriteShape, def.spriteSeed, genre.palette, undefined, def.isBoss, frame);
  const size = canvas.width;
  const scale = Math.max(1, Math.floor(Math.min(size / sprite.width, size / sprite.height)));
  const dw = sprite.width * scale;
  const dh = sprite.height * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, canvas.height);
  ctx.drawImage(sprite, Math.floor((size - dw) / 2), Math.floor((canvas.height - dh) / 2), dw, dh);
}

/* -------------------------------------------------------------------------- */
/* Save data                                                                   */
/* -------------------------------------------------------------------------- */

/** Records a finished run plus codex discoveries; returns true on a new high score. */
export function recordRun(save: SaveManager, run: RunSummary, enemyIds: string[]): boolean {
  save.discoverMany({ enemies: enemyIds, genres: [run.parentGenre], subgenres: run.subgenres });
  return save.recordRun(run);
}

/* -------------------------------------------------------------------------- */
/* Metadata                                                                    */
/* -------------------------------------------------------------------------- */

export interface TrackMeta {
  title: string;
  artist: string;
  thumbnailUrl?: string;
  genreGuess: ParentGenreId | null;
  genreName?: string;
}

export async function fetchYouTubeMeta(url: string): Promise<TrackMeta> {
  const ytId = parseYtId(url);
  if (!ytId) throw new Error('No YouTube video ID found');
  const m = await fetchYouTubeMetadata(ytId);
  return {
    title: m.title,
    artist: m.author,
    thumbnailUrl: m.artworkUrl ?? m.thumbnailUrl ?? ytThumb(ytId),
    genreGuess: m.parentGenreGuess,
    genreName: m.primaryGenreName,
  };
}

/* -------------------------------------------------------------------------- */
/* Music deck                                                                  */
/* -------------------------------------------------------------------------- */

export interface DeckVolumes {
  master: number;
  music: number;
  sfx: number;
}

/**
 * Owns playback for the active source and the shared BeatClock. The clock is
 * handed to GameEngine, which starts / pauses it; the deck only feeds it the
 * external time (YouTube / <audio>) and schedules synth music from it.
 */
export class MusicDeck {
  readonly clock = new BeatClock();
  readonly synth = new SynthEngine();
  private yt: YouTubeBridge | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private source: TrackSource | null = null;
  private vol: DeckVolumes = { master: 0.8, music: 0.8, sfx: 0.8 };
  private muted = false;
  private paused = false;
  private startToken = 0;
  /** Fired when YouTube / local playback fails and the synth takes over. */
  onFallback: ((reason: string) => void) | null = null;
  /** Fired when a YouTube track finishes naturally and the synth encore takes over. */
  onYouTubeEnded: (() => void) | null = null;

  constructor(private readonly ytHostId: string) {}

  get activeSource(): TrackSource | null {
    return this.source;
  }

  /**
   * Starts playback. Resolves with the track as actually playing: source may
   * become 'synth' on failure, and durationSec is filled from the media.
   */
  async start(track: SongTrack, localUrl?: string): Promise<SongTrack> {
    this.stop();
    const token = ++this.startToken;
    this.paused = false;
    this.synth.init();
    await this.synth.resume();
    this.synth.setGenre(track.parentGenre);
    this.source = track.source;
    this.applyVolume();
    let result: SongTrack = track;

    if (track.source === 'youtube' && track.youtubeId) {
      this.synth.setMusicEnabled(false);
      const yt: YouTubeBridge = new YouTubeBridge({
        // When the video ends, keep the beat going on the synth so the run can finish.
        onEnded: () => {
          if (this.yt !== yt) return;
          this.fallbackToSynth(null);
          this.onYouTubeEnded?.();
        },
        onError: (_code, msg) => this.yt === yt && this.fallbackToSynth(msg),
      });
      this.yt = yt;
      const ok = await yt.mount(this.ytHostId, track.youtubeId, true);
      if (token !== this.startToken) return result;
      if (!ok) {
        this.fallbackToSynth('YouTube player failed to load');
      } else {
        this.applyVolume();
        const d = yt.getDuration();
        if (d > 0) result = { ...track, durationSec: d };
      }
    } else if (track.source === 'local' && localUrl) {
      this.synth.setMusicEnabled(false);
      const el = new Audio(localUrl);
      el.preload = 'auto';
      el.addEventListener('ended', () => this.audioEl === el && this.fallbackToSynth(null));
      this.audioEl = el;
      this.applyVolume();
      try {
        await el.play();
        if (Number.isFinite(el.duration) && el.duration > 0) result = { ...track, durationSec: el.duration };
      } catch (err) {
        if (token === this.startToken) this.fallbackToSynth(err instanceof Error ? err.message : 'Audio playback failed');
      }
    } else {
      this.source = 'synth';
      this.synth.setMusicEnabled(true);
    }
    return this.source === 'synth' && result.source !== 'synth' ? { ...result, source: 'synth' } : result;
  }

  /** `reason` null = silent hand-over (song ended); otherwise onFallback is notified. */
  private fallbackToSynth(reason: string | null): void {
    if (this.source === 'synth' || this.source === null) return;
    this.yt?.destroy();
    this.yt = null;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl = null;
    }
    this.source = 'synth';
    this.synth.setMusicEnabled(true);
    this.applyVolume();
    if (reason !== null) this.onFallback?.(reason);
  }

  /** Authoritative song time from the media element, or undefined for the synth clock. */
  externalTime(): number | undefined {
    if (this.source === 'youtube') return this.yt?.getCurrentTime() ?? 0;
    if (this.source === 'local' && this.audioEl) return this.audioEl.currentTime;
    return undefined;
  }

  /** Live reported duration in seconds from YouTube or local audio, or 0 if unavailable. */
  getLiveDuration(): number {
    if (this.source === 'youtube') return this.yt?.getDuration() ?? 0;
    if (this.source === 'local' && this.audioEl && Number.isFinite(this.audioEl.duration)) {
      return this.audioEl.duration;
    }
    return 0;
  }

  /** Schedules synth audio; call each frame after the engine has updated the clock. */
  tick(): void {
    this.synth.update(this.clock);
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.clock.pause();
    this.yt?.pause();
    this.audioEl?.pause();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.clock.resume();
    void this.synth.resume();
    this.yt?.play();
    void this.audioEl?.play().catch(() => undefined);
  }

  stop(): void {
    this.startToken++;
    this.yt?.destroy();
    this.yt = null;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
      this.audioEl = null;
    }
    this.synth.setMusicEnabled(false);
    this.clock.stop();
    this.clock.resetTaps();
    this.source = null;
  }

  setVolumes(v: DeckVolumes): void {
    this.vol = { ...v };
    this.applyVolume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyVolume();
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private applyVolume(): void {
    const music = this.muted ? 0 : this.vol.music;
    this.synth.setVolumes(this.vol.master, music, this.vol.sfx);
    this.yt?.setVolume(this.vol.master * music);
    if (this.audioEl) this.audioEl.volume = Math.max(0, Math.min(1, this.vol.master * music));
  }

  /** Tap tempo: returns the new BPM once enough taps are in, else null. */
  tap(): number | null {
    const bpm = this.clock.tapBpm();
    if (bpm !== null) this.clock.setBpm(bpm);
    return bpm;
  }

  nudgeOffset(deltaMs: number): number {
    const next = this.clock.getOffsetMs() + deltaMs;
    this.clock.setOffset(next);
    return next;
  }
}

/* -------------------------------------------------------------------------- */
/* Game view: engine + renderer + letterboxed display                         */
/* -------------------------------------------------------------------------- */

const SLASH_VFX_SEC = 0.16; // Renderer's slash arc fade length

export class GameView {
  readonly engine: GameEngine;
  private readonly renderer = new Renderer();
  private readonly buffer: HTMLCanvasElement;
  private readonly bctx: CanvasRenderingContext2D;
  private readonly genre: GenreDefinition;
  private readonly subgenres: SubgenreModifier[];
  private view = { ox: 0, oy: 0, scale: 1 };
  private hd2dMode = true;
  private parryShake = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    track: SongTrack,
    settings: GameSettings,
    deck: MusicDeck,
    /** DJ Class / Remix Mutators / Meta-Shop levels / playlist carry-over / debug overrides for this run. */
    loadout: Pick<
      GameEngineOptions,
      'characterId' | 'mutators' | 'metaLevels' | 'seed' | 'carryOver' | 'stageIndex' | 'debugDisableEnemySpawns' | 'debugMapOverride' | 'debugBiomeOverride'
    > = {},
  ) {
    this.engine = new GameEngine({ track, settings, audio: deck.synth, clock: deck.clock, ...loadout });
    this.genre = GENRES[track.parentGenre];
    this.subgenres = track.subgenres.map((s) => SUBGENRES[s]).filter((s): s is SubgenreModifier => s !== undefined);
    this.buffer = document.createElement('canvas');
    this.buffer.width = INTERNAL_WIDTH;
    this.buffer.height = INTERNAL_HEIGHT;
    const ctx = this.buffer.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.bctx = ctx;
  }

  triggerParryFlash(x: number, y: number): void {
    this.renderer.triggerParryFlash(x, y);
    this.parryShake = 3;
  }

  /** Draws the current engine state and returns the snapshot used. */
  render(settings: GameSettings, spectrum?: Uint8Array | null): GameStateSnapshot {
    const snap = this.engine.getSnapshot();
    const w = this.engine.getRenderWorld();
    const cam = w.camera;
    const atk = w.playerAttack;
    const p = w.player;
    const pal = w.genre.palette;
    const parryShake = this.parryShake > 0.1 ? this.parryShake : 0;
    this.parryShake *= 0.72;
    const world: DrawWorld = {
      width: w.worldWidth,
      height: w.worldHeight,
      cameraX: cam.x + cam.width / 2,
      cameraY: cam.y + cam.height / 2,
      // RenderEnemy / RenderHazard extend the base entity types the Renderer draws.
      enemies: [...w.enemies],
      projectiles: w.projectiles as DrawWorld['projectiles'],
      hazards: [...w.hazards],
      pickups: w.pickups as DrawWorld['pickups'],
      particles: w.particles as DrawWorld['particles'],
      floatingTexts: w.floatingTexts as DrawWorld['floatingTexts'],
      hitstop: w.screenFlash.alpha > 0.25 ? 1 : 0,
      shake: settings.screenShake ? Math.hypot(cam.shakeX, cam.shakeY) + parryShake : 0,
      orbitals: w.orbitals.map((o) => ({ x: o.x, y: o.y })),
      castleTerrain: w.castleTerrain,
      slashArc: atk.active
        ? {
            x: p.x,
            y: p.y,
            angle: atk.angle,
            range: atk.range,
            arc: atk.arc,
            timer: atk.maxTimer > 0 ? (atk.timer / atk.maxTimer) * SLASH_VFX_SEC : 0,
            color: atk.judgment === 'PERFECT' ? pal.highlight : atk.judgment === 'GOOD' ? pal.accent : '#8a8aa0',
          }
        : undefined,
    };
    this.hd2dMode = settings.hd2dMode ?? true;
    this.renderer.render(
      this.bctx,
      snap,
      world,
      this.genre,
      this.subgenres,
      settings.crtScanlines,
      spectrum,
      settings.beatTrackerStyle ?? 'foot_rail',
      this.hd2dMode,
    );

    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const raw = Math.min(cw / INTERNAL_WIDTH, ch / INTERNAL_HEIGHT);
      // Prefer crisp integer scaling unless it would waste >12% of the screen.
      const scale = raw >= 1 && Math.floor(raw) / raw > 0.88 ? Math.floor(raw) : raw;
      const dw = Math.round(INTERNAL_WIDTH * scale);
      const dh = Math.round(INTERNAL_HEIGHT * scale);
      const ox = Math.floor((cw - dw) / 2);
      const oy = Math.floor((ch - dh) / 2);
      this.view = { ox, oy, scale };
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#05040f';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(this.buffer, ox, oy, dw, dh);
    }
    return snap;
  }

  /** Aims the player at a viewport (client) position. */
  aimAtClient(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = (clientX - rect.left) * (this.canvas.width / rect.width);
    const py = (clientY - rect.top) * (this.canvas.height / rect.height);
    const ix = (px - this.view.ox) / this.view.scale;
    const iy = (py - this.view.oy) / this.view.scale;
    const cam = this.engine.getRenderWorld().camera;
    const cx = cam.x + cam.width / 2;
    const cy = cam.y + cam.height / 2;
    if (this.hd2dMode) {
      const rw = this.engine.getRenderWorld();
      const playerZ = rw.castleTerrain ? rw.castleTerrain.sampleHeight(rw.player.x, rw.player.y) : 0;
      const { wx, wy } = unprojectHd2d(ix, iy, cx, cy, INTERNAL_WIDTH, INTERNAL_HEIGHT, playerZ);
      this.engine.aimAt(wx, wy);
    } else {
      this.engine.aimAt(cx - INTERNAL_WIDTH / 2 + ix, cy - INTERNAL_HEIGHT / 2 + iy);
    }
  }
}
