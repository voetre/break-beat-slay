import './styles/ps1.css';
import type {
  GameSettings,
  GameStateSnapshot,
  ParentGenreId,
  RunCarryOver,
  RunSummary,
  SongPhase,
  SongTrack,
  SubgenreId,
  UpgradeDefinition,
} from './types/game';
import type { DebugBiomeOverride, DebugMapOverride, GameEvent } from './game/GameEngine';
import { decodeChallengeSearch, encodeChallengeUrl, rollRandomRun, type ChallengeConfig } from './game/RunShare';
import { SaveManager } from './game/SaveManager';
import { awardTrophies } from './game/TrophyChecker';
import { CHARACTERS, type PlayableCharacterId } from './data/characters';
import { MUTATOR_MAP, type MutatorId } from './data/mutators';
import { ALBUM_TOURS, getDailyChallenge, type AlbumTour, type DailyChallenge } from './data/tours';
import type { SynergyDefinition } from './data/synergies';
import { ShopModal, type ShopTab } from './ui/ShopModal';
import {
  getCachedTrackBpm,
  preAnalyzeTrackBpm,
  setCachedTrackBpm,
  trackBpmCacheKey,
  type BpmAnalysisResult,
} from './audio/BpmAnalyzer';
import { GENRE_IDS, GameView, MusicDeck, curatedTracks, getGenre, recordRun, subgenreList } from './ui/adapters';
import { button, clamp, fmtNum, h, isTypingTarget, toast } from './ui/dom';
import { findNextSpatialFocus, GamepadInput, getPadGlyphs, TouchControls, type GamepadFrame } from './ui/GamepadInput';
import { CodexModal } from './ui/CodexModal';
import { CalibrationModal } from './ui/CalibrationModal';
import { DEBUG_BIOME_OPTIONS, DEBUG_MAP_OPTIONS, DebugModal } from './ui/DebugModal';
import { getWorldStageLabel } from './game/WorldBiomes';
import { GameHUD } from './ui/GameHUD';
import { HelpModal } from './ui/HelpModal';
import { PauseModal } from './ui/PauseModal';
import { SongSelector, type SongSelectorTab } from './ui/SongSelector';
import { SummaryModal, type TourProgress } from './ui/SummaryModal';
import { TitleScreen } from './ui/TitleScreen';
import { UpgradeModal } from './ui/UpgradeModal';

/* -------------------------------------------------------------------------- */
/* DOM roots                                                                  */
/* -------------------------------------------------------------------------- */

function mustGet<T extends HTMLElement>(id: string, ctor: { new (): T; prototype: T }): T {
  const el = document.getElementById(id);
  if (!(el instanceof ctor)) throw new Error(`#${id} missing from index.html`);
  return el;
}

const canvas = mustGet('game-canvas', HTMLCanvasElement);
const uiRoot = mustGet('ui-root', HTMLDivElement);

/* -------------------------------------------------------------------------- */
/* App state                                                                  */
/* -------------------------------------------------------------------------- */

interface KeyModal {
  readonly el: HTMLElement;
  handleKey(e: KeyboardEvent): boolean;
  destroy?(): void;
}

/** Phase F: how the current run was launched. */
type RunMode =
  | { kind: 'free' }
  | { kind: 'daily'; daily: DailyChallenge }
  | { kind: 'tour'; tour: AlbumTour; /** 0-based track index. */ index: number; /** Score banked from earlier tracks. */ tourScore: number }
  | { kind: 'playlist'; name: string; tracks: SongTrack[]; index: number; playlistScore: number; carryOver?: RunCarryOver }
  | { kind: 'seeded'; characterId: PlayableCharacterId; mutators: MutatorId[]; seed: number; label?: string };

const FREE_MODE: RunMode = { kind: 'free' };
const DAILY_DEFAULT_BONUS = 100;

interface Run {
  mode: RunMode;
  /** Set once the run reached victory (an encore death must not undo a clear). */
  wonOnce: boolean;
  /** Track as launched (replay uses this so a synth fallback isn't sticky). */
  requested: SongTrack;
  track: SongTrack;
  localUrl?: string;
  /** Exact loadout used for this run (for deterministic challenge share URLs). */
  characterId: PlayableCharacterId;
  mutators: MutatorId[];
  seed: number;
  view: GameView;
  hud: GameHUD;
  unsubscribe: () => void;
  ended: boolean;
  /** Totals already paid out / recorded (an encore can end a run twice). */
  paid: { credits: number; kills: number; bosses: number; fevers: number; recorded: boolean; modeBonus: boolean };
}

type Screen = 'title' | 'select' | 'game';

const save = new SaveManager();
const deck = new MusicDeck('yt-player-host');

let screen: Screen = 'title';
let screenEl: HTMLElement | null = null;
let titleScreen: TitleScreen | null = null;
let songSelector: SongSelector | null = null;
let modal: KeyModal | null = null;
let run: Run | null = null;
let runToken = 0;
let lastLocalUrl: string | undefined;
let lastSelectorTab: SongSelectorTab = 'jukebox';
let challengeBannerEl: HTMLElement | null = null;

const input = {
  keys: new Set<string>(),
  pointerX: Number.NaN,
  pointerY: Number.NaN,
  /** Who aims: the mouse/tap position, or the gamepad / touch D-PAD direction. */
  aimSource: 'pointer' as 'pointer' | 'pad',
  /** True while gamepad focus ring & hints are active. */
  padMode: false,
  /** True once any touch pointerdown has been observed. */
  seenTouch: false,
  wasPadConnected: false,
  /** Gamepad menu navigation: held direction & repeat timer. */
  navDirX: 0,
  navDirY: 0,
  navRepeatTimer: 0,
  /** Previous frame snapshot for haptic hit/perfect detection. */
  prevHp: Number.POSITIVE_INFINITY,
  prevCombo: 0,
};

function setPadMode(active: boolean): void {
  if (input.padMode === active) return;
  input.padMode = active;
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('pad-active', active);
  }
  syncTouchControls();
}

const gamepad = new GamepadInput();
let touch: TouchControls | null = null;

function ensureTouchControls(): TouchControls {
  if (!touch) {
    touch = new TouchControls({
      onAttack: () => run?.view.engine.triggerAttack(),
      onDash: () => run?.view.engine.triggerDash(),
      onBreak: () => triggerBreak(),
      onTapBpm: () => tapBpm(),
      onBuild: () => run?.hud.toggleDrawer(),
      onFullscreen: canUseFullscreen() ? () => toggleMobileFullscreen() : undefined,
    });
    uiRoot.appendChild(touch.el);
  }
  return touch;
}

/* -------------------------------------------------------------------------- */
/* Mobile rotate-to-landscape prompt & auto-fullscreen                        */
/* -------------------------------------------------------------------------- */

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};
type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
};

let portraitDismissed = false;
let userExitedFullscreen = false;
let inProgrammaticFullscreen = false;
let wasPortrait = false;
let rotateOverlayEl: HTMLElement | null = null;

function canUseFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenEl;
  return typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function';
}

function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const d = document as FullscreenDoc;
  return !!(d.fullscreenElement || d.webkitFullscreenElement);
}

function isMobileContext(): boolean {
  return TouchControls.isTouchDevice() || input.seenTouch;
}

function isMobilePortrait(): boolean {
  if (typeof window === 'undefined') return false;
  return isMobileContext() && window.innerWidth <= 760 && window.innerHeight > window.innerWidth;
}

function isMobileLandscape(): boolean {
  if (typeof window === 'undefined') return false;
  return isMobileContext() && window.innerWidth > window.innerHeight && window.innerHeight <= 560;
}

function tryEnterMobileFullscreen(): void {
  if (!canUseFullscreen() || isFullscreenActive()) return;
  const el = document.documentElement as FullscreenEl;
  inProgrammaticFullscreen = true;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.();
    if (p && typeof (p as Promise<void>).catch === 'function') {
      (p as Promise<void>).catch(() => {
        inProgrammaticFullscreen = false;
      });
    }
  } catch {
    inProgrammaticFullscreen = false;
  }
  try {
    const orient = window.screen?.orientation as LockableOrientation | undefined;
    orient?.lock?.('landscape')?.catch?.(() => {});
  } catch {
    /* orientation lock unsupported */
  }
}

function toggleMobileFullscreen(): void {
  if (!canUseFullscreen()) return;
  const d = document as FullscreenDoc;
  if (isFullscreenActive()) {
    userExitedFullscreen = true;
    try {
      const p = d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.();
      if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(() => {});
    } catch {
      /* ignore */
    }
  } else {
    userExitedFullscreen = false;
    tryEnterMobileFullscreen();
  }
}

function ensureRotateOverlay(): HTMLElement {
  if (!rotateOverlayEl) {
    const dismissBtn = button(
      'Continue in Portrait',
      (e) => {
        e.stopPropagation();
        portraitDismissed = true;
        syncMobileOrientation();
      },
      'rotate-dismiss-btn',
    );
    rotateOverlayEl = h(
      'div',
      { class: 'rotate-overlay', attrs: { hidden: '', role: 'dialog', 'aria-live': 'polite', 'aria-label': 'Rotate device to landscape' } },
      h(
        'div',
        { class: 'rotate-card ps1-win' },
        h('div', { class: 'rotate-phone', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'rotate-phone-screen' })),
        h('h2', { class: 'rotate-title' }, 'ROTATE TO LANDSCAPE'),
        h('p', { class: 'rotate-sub' }, 'Turn your phone sideways for full-screen rhythm combat.'),
        dismissBtn,
      ),
    );
    rotateOverlayEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement | null)?.closest('.rotate-dismiss-btn')) return;
      userExitedFullscreen = false;
      tryEnterMobileFullscreen();
    });
    document.body.appendChild(rotateOverlayEl);
  }
  return rotateOverlayEl;
}

function syncMobileOrientation(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const portrait = isMobilePortrait();
  const landscape = isMobileLandscape();
  document.body.classList.toggle('is-mobile-landscape', landscape);
  document.body.classList.toggle('is-mobile-portrait', portrait);

  if (portrait && !wasPortrait) {
    // Rotating back to portrait resets fullscreen dismissal so next landscape turn can fullscreen again.
    userExitedFullscreen = false;
    if (run && !run.ended && screen === 'game' && !modal && run.view.engine.getStatus() === 'PLAYING') {
      pauseRun();
    }
  }
  wasPortrait = portrait;

  const shouldPrompt = portrait && !portraitDismissed;
  if (shouldPrompt || rotateOverlayEl) {
    const ov = ensureRotateOverlay();
    ov.hidden = !shouldPrompt;
  }

  resizeCanvas();
  syncTouchControls();
}

function syncTouchControls(): void {
  const mode = settings().touchControls ?? 'auto';
  const enabled = TouchControls.shouldShow(mode, input.seenTouch);
  const suppressedByPad = input.padMode && mode !== 'on';
  const visible = enabled && !suppressedByPad && screen === 'game' && !modal;
  if (enabled) {
    const tc = ensureTouchControls();
    tc.setHapticsEnabled(settings().controllerRumble !== false);
    tc.setVisible(visible);
    if (tc.el.parentElement !== uiRoot || uiRoot.lastElementChild !== tc.el) {
      uiRoot.appendChild(tc.el);
    }
  } else {
    touch?.setVisible(false);
  }
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('has-touch-controls', visible);
  }
}

deck.onFallback = (reason) => toast(uiRoot, `Audio unavailable (${reason}) — PS1 Synth takes over.`, 3200);
deck.onYouTubeEnded = () => {
  const r = run;
  r?.view.engine.notifySongEnded();
  if (r && r.view.engine.getStatus() === 'PLAYING' && r.view.engine.getSnapshot().phase !== 'FINAL_BOSS') {
    toast(uiRoot, '🎵 SONG ENDED — SYNTH ENCORE KEEPING THE BEAT!', 3200);
  }
};

/* -------------------------------------------------------------------------- */
/* Settings                                                                   */
/* -------------------------------------------------------------------------- */

function settings(): GameSettings {
  return save.getSettings();
}

function applySettings(s: GameSettings): void {
  // In-game, the Renderer draws per-pixel scanlines itself; the CSS overlay covers menus.
  document.body.classList.toggle('crt-on', s.crtScanlines && screen !== 'game');
  deck.setVolumes({ master: s.masterVolume, music: s.musicVolume, sfx: s.sfxVolume });
  run?.view.engine.setSettings(s);
  syncTouchControls();
}

function updateSettings(patch: Partial<GameSettings>): void {
  applySettings(save.updateSettings(patch));
}

/* -------------------------------------------------------------------------- */
/* Screens & modals                                                           */
/* -------------------------------------------------------------------------- */

function setScreen(next: Screen, el: HTMLElement): void {
  songSelector?.destroy();
  songSelector = null;
  titleScreen = null;
  screenEl?.remove();
  screenEl = el;
  screen = next;
  uiRoot.appendChild(el);
  canvas.style.visibility = next === 'game' ? 'visible' : 'hidden';
  applySettings(settings());
}

function openModal(m: KeyModal): void {
  closeModal();
  modal = m;
  uiRoot.appendChild(m.el);
  syncTouchControls();
}

function closeModal(): void {
  if (!modal) return;
  modal.destroy?.();
  modal.el.remove();
  modal = null;
  syncTouchControls();
}

function importSave(raw: string): boolean {
  const ok = save.importSaveJson(raw);
  if (!ok) return false;
  applySettings(settings());
  titleScreen?.setCredits(save.getCredits());
  if (run) {
    run.hud.setMuted(deck.isMuted());
  }
  return true;
}

function openSettings(): void {
  let imported = false;
  openModal(
    new PauseModal(settings(), null, {
      onResume: () => {
        if (imported && screen === 'title') showTitle();
        else closeModal();
      },
      onRestart: closeModal,
      onQuit: closeModal,
      onSettingsChange: updateSettings,
      onExportSave: () => save.exportSaveJson(),
      onImportSave: (raw) => {
        const ok = importSave(raw);
        if (ok) imported = true;
        return ok;
      },
      controllerStatus: gamepad.getStatusSummary(),
      onOpenDebug: () => openDebugModal(),
    }),
  );
}

function openCalibration(): void {
  const current = save.getData().settings.globalBeatOffsetMs ?? 0;
  openModal(
    new CalibrationModal(current, {
      onSave: (offsetMs) => {
        updateSettings({ globalBeatOffsetMs: offsetMs });
        closeModal();
        toast(uiRoot, `BEAT OFFSET SAVED (${offsetMs >= 0 ? '+' : ''}${offsetMs} ms)`, 1800);
      },
      onCancel: closeModal,
    }),
  );
}

function openHelp(): void {
  if (modal instanceof HelpModal) {
    closeHelp();
    return;
  }
  const r = run;
  let pausedForHelp = false;
  if (r && !r.ended && screen === 'game' && r.view.engine.getStatus() === 'PLAYING') {
    r.view.engine.togglePause();
    deck.pause();
    r.hud.setPlaying(false);
    pausedForHelp = true;
  }
  openModal(
    new HelpModal({
      onClose: () => {
        closeModal();
        if (pausedForHelp && r && run === r && !r.ended && r.view.engine.getStatus() === 'PAUSED') {
          r.view.engine.togglePause();
          deck.resume();
          r.hud.setPlaying(true);
          input.keys.clear();
        }
      },
    }),
  );
}

function closeHelp(): void {
  if (modal instanceof HelpModal) {
    // Delegate to HelpModal's own close handler so any paused run resumes cleanly.
    modal.handleKey(new KeyboardEvent('keydown', { key: 'Escape' }));
  }
}

function showTitle(): void {
  endRun();
  closeModal();
  const data = save.getData();
  const daily = getDailyChallenge();
  const t = new TitleScreen(
    data.highScore,
    data.runHistory.length,
    {
      onPlay: (tab) => showSelector(tab),
      onQuickJam: () => quickJam(),
      onSurpriseMe: () => surpriseMe(),
      onBossRush: () => bossRush(),
      onCodex: () => openModal(new CodexModal(save.getData(), closeModal)),
      onSettings: openSettings,
      onOpenCalibration: openCalibration,
      onShop: () => openShop(),
      onDaily: () => startDaily(),
      onTour: (id) => startTour(id),
    },
    data.beatCredits,
    {
      daily,
      dailyCleared: save.isDailyCompleted(daily.dateStr),
      dailyBest: save.getDailyBest(daily.dateStr),
      tours: ALBUM_TOURS,
    },
  );
  setScreen('title', t.el);
  titleScreen = t;
  t.setControllerConnected(gamepad.connected, gamepad.brand);
}

function showSelector(tab: SongSelectorTab): void {
  endRun();
  closeModal();
  lastSelectorTab = tab;
  const data = save.getData();
  const s = new SongSelector(
    tab,
    save.getCustomTracks(),
    {
      onLaunch: (track, localUrl) => void startRun(track, localUrl),
      onLaunchPlaylist: (name, tracks) => startPlaylist(name, tracks),
      youtubeApiKey: settings().youtubeApiKey,
      onSaveApiKey: (k) => updateSettings({ youtubeApiKey: k || undefined }),
      onBack: () => showTitle(),
    },
    {
      unlockedCharacters: data.unlockedCharacters,
      selectedCharacter: data.selectedCharacter,
      mutators: data.selectedMutators,
      onCharacter: (id) => save.setSelectedCharacter(id),
      onMutators: (ids) => save.setSelectedMutators(ids),
      onShop: () => openShop('classes'),
    },
  );
  setScreen('select', s.el);
  songSelector = s;
}

/** PS1 Memory-Card Beat Shop & Trophy Room. */
function openShop(tab: ShopTab = 'upgrades'): void {
  const before = save.getData().unlockedCharacters.join(',') + '|' + save.getSelectedCharacter();
  openModal(
    new ShopModal(
      save,
      {
        onClose: () => {
          closeModal();
          const after = save.getData().unlockedCharacters.join(',') + '|' + save.getSelectedCharacter();
          // Rebuild the selector so its DJ Class strip reflects new unlocks/equips.
          if (screen === 'select' && after !== before) showSelector(lastSelectorTab);
        },
        onChange: () => titleScreen?.setCredits(save.getCredits()),
        onNotice: (msg) => toast(uiRoot, msg, 1800),
      },
      tab,
    ),
  );
}

interface Loadout {
  characterId: PlayableCharacterId;
  mutators: MutatorId[];
  metaLevels: Record<string, number>;
  /** Deterministic RNG seed (Daily Challenge / Challenge link / Surprise Me). Forwarded to the engine via GameView's loadout spread. */
  seed?: number;
  /** Carry-over build state between playlist tracks. */
  carryOver?: RunCarryOver;
  /** Optional stage index (0..2) for multi-track tours/playlists. */
  stageIndex?: number;
  /** Debug: disable enemy & boss spawns. */
  debugDisableEnemySpawns?: boolean;
  /** Debug: force a specific stage/archetype or flat arena. */
  debugMapOverride?: DebugMapOverride;
  /** Debug: force a specific HD-2D world biome. */
  debugBiomeOverride?: DebugBiomeOverride;
}

let debugDisableEnemySpawns = false;
let debugMapOverride: DebugMapOverride = 'auto';
let debugBiomeOverride: DebugBiomeOverride = 'auto';

/** Pre-run loadout: the memory card's picks, or the fixed Daily / Seeded Challenge rules. */
function loadout(mode: RunMode = FREE_MODE): Loadout {
  const metaLevels = save.getMetaLevels();
  if (mode.kind === 'daily') {
    const d = mode.daily;
    return {
      characterId: d.characterId as PlayableCharacterId,
      mutators: d.mutators.filter((id): id is MutatorId => id in MUTATOR_MAP),
      metaLevels,
      seed: d.seed >>> 0,
    };
  }
  if (mode.kind === 'seeded') {
    return {
      characterId: mode.characterId,
      mutators: mode.mutators.filter((id): id is MutatorId => id in MUTATOR_MAP),
      metaLevels,
      seed: mode.seed >>> 0,
    };
  }
  if (mode.kind === 'playlist') {
    return {
      characterId: save.getSelectedCharacter() as PlayableCharacterId,
      mutators: save.getSelectedMutators() as MutatorId[],
      metaLevels,
      carryOver: mode.carryOver,
    };
  }
  return {
    characterId: save.getSelectedCharacter() as PlayableCharacterId,
    mutators: save.getSelectedMutators() as MutatorId[],
    metaLevels,
  };
}

function pickCuratedTrack(parentGenre: ParentGenreId, seed: number): SongTrack {
  const pool = curatedTracks().filter((t) => t.source === 'youtube' && Boolean(t.youtubeId));
  const matching = pool.filter((t) => t.parentGenre === parentGenre);
  const candidates = matching.length > 0 ? matching : pool;
  if (candidates.length === 0) {
    throw new Error('No curated YouTube tracks available');
  }
  return candidates[Math.abs(seed) % candidates.length];
}

function surpriseMe(): void {
  const rolled = rollRandomRun();
  const track = pickCuratedTrack(rolled.track.parentGenre, rolled.seed);
  void startRun(track, undefined, {
    kind: 'seeded',
    characterId: rolled.characterId,
    mutators: [],
    seed: rolled.seed,
    label: `🎲 SURPRISE ME! · ${getGenre(track.parentGenre).name}`,
  });
}

function bossRush(): void {
  const rolled = rollRandomRun();
  const track = pickCuratedTrack(rolled.track.parentGenre, rolled.seed);
  void startRun(track, undefined, {
    kind: 'seeded',
    characterId: rolled.characterId,
    mutators: ['boss_rush', 'turbo_bosses'],
    seed: rolled.seed,
    label: 'BOSS RUSH',
  });
}

function dismissChallengeBanner(): void {
  challengeBannerEl?.remove();
  challengeBannerEl = null;
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  } catch {
    // Ignore history API restrictions in sandboxed iframes.
  }
}

function acceptChallenge(cfg: ChallengeConfig): void {
  dismissChallengeBanner();
  const g = getGenre(cfg.parentGenre);
  const track: SongTrack = {
    id: cfg.youtubeId ? `yt-challenge-${cfg.youtubeId}-${cfg.seed}` : `synth-challenge-${cfg.parentGenre}-${cfg.seed}`,
    title: cfg.title ?? `${g.name} Challenge`,
    artist: 'Challenge Link',
    source: cfg.youtubeId ? 'youtube' : 'synth',
    youtubeId: cfg.youtubeId,
    bpm: cfg.bpm ?? g.defaultBpm,
    beatOffsetMs: 0,
    durationSec: 180,
    parentGenre: cfg.parentGenre,
    subgenres: cfg.subgenres,
  };
  void startRun(track, undefined, {
    kind: 'seeded',
    characterId: cfg.characterId,
    mutators: cfg.mutators,
    seed: cfg.seed,
    label: `⚔ CHALLENGE ACCEPTED · ${g.name}`,
  });
}

function showChallengeBanner(cfg: ChallengeConfig): void {
  challengeBannerEl?.remove();
  const g = getGenre(cfg.parentGenre);
  const djName = CHARACTERS[cfg.characterId]?.name ?? cfg.characterId;
  const subNames = cfg.subgenres
    .map((id) => subgenreList().find((s) => s.id === id)?.name ?? id)
    .filter(Boolean);
  const mutNames = cfg.mutators
    .map((id) => MUTATOR_MAP[id]?.name ?? id)
    .filter(Boolean);
  const modParts = [...subNames, ...mutNames];

  const acceptBtn = document.createElement('button');
  acceptBtn.type = 'button';
  acceptBtn.className = 'ps1-btn ps1-btn--go';
  acceptBtn.textContent = 'ACCEPT CHALLENGE!';
  acceptBtn.addEventListener('click', () => acceptChallenge(cfg));

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'ps1-btn';
  dismissBtn.setAttribute('aria-label', 'Dismiss challenge');
  dismissBtn.textContent = '✕';
  dismissBtn.addEventListener('click', () => dismissChallengeBanner());

  const info = document.createElement('div');
  info.className = 'challenge-banner__info';

  const titleEl = document.createElement('strong');
  titleEl.textContent = `⚔ CHALLENGE: ${cfg.title ? `${cfg.title} · ` : ''}${g.name}`;
  info.appendChild(titleEl);

  const metaEl = document.createElement('span');
  metaEl.className = 'challenge-banner__meta';
  const details = [`DJ: ${djName}`, `SEED #${cfg.seed}`];
  if (modParts.length > 0) details.push(`MODS: ${modParts.join(', ')}`);
  metaEl.textContent = details.join(' · ');
  info.appendChild(metaEl);

  const actions = document.createElement('div');
  actions.className = 'challenge-banner__actions';
  actions.appendChild(acceptBtn);
  actions.appendChild(dismissBtn);

  const banner = document.createElement('div');
  banner.className = 'challenge-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  banner.appendChild(info);
  banner.appendChild(actions);

  challengeBannerEl = banner;
  uiRoot.appendChild(banner);
}

/** Phase F: today's deterministic Daily Challenge (same genre, DJ, mutators & seed for everyone). */
function startDaily(): void {
  const daily = getDailyChallenge();
  void startRun(daily.track, undefined, { kind: 'daily', daily });
}

/** Phase F: Album Tour — a 3-track medley played back-to-back. */
function startTour(tourId: string): void {
  const tour = ALBUM_TOURS.find((t) => t.id === tourId);
  if (!tour || tour.tracks.length === 0) return;
  void startRun(tour.tracks[0], undefined, { kind: 'tour', tour, index: 0, tourScore: 0 });
}

/** Multi-song playlist run carrying player build across tracks. */
function startPlaylist(name: string, tracks: SongTrack[]): void {
  if (tracks.length === 0) return;
  void startRun(tracks[0], undefined, { kind: 'playlist', name, tracks, index: 0, playlistScore: 0 });
}

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function quickJam(): void {
  const parent: ParentGenreId = pick(GENRE_IDS);
  const g = getGenre(parent);
  const hinted = subgenreList().filter((s) => s.parentHints.includes(parent));
  const subs: SubgenreId[] = hinted.length > 0 && Math.random() < 0.7 ? [pick(hinted).id] : [];
  void startRun({
    id: `synth-quick-${Date.now().toString(36)}`,
    title: `Quick ${g.name} Jam`,
    artist: 'PS1 Synth',
    source: 'synth',
    bpm: g.defaultBpm,
    beatOffsetMs: 0,
    durationSec: 180,
    parentGenre: parent,
    subgenres: subs,
  });
}

/* -------------------------------------------------------------------------- */
/* Run lifecycle                                                              */
/* -------------------------------------------------------------------------- */

async function startRun(requested: SongTrack, localUrl?: string, mode: RunMode = FREE_MODE): Promise<void> {
  endRun();
  closeModal();
  const token = ++runToken;
  if (lastLocalUrl && localUrl !== lastLocalUrl) URL.revokeObjectURL(lastLocalUrl);
  lastLocalUrl = localUrl;
  // Mode tracks are curated; only player-picked YouTube links go into the custom list.
  if (requested.source === 'youtube' && mode.kind === 'free') save.addCustomTrack(requested);

  applySettings(settings());
  const globalOffset = save.getData().settings.globalBeatOffsetMs ?? 0;
  let effectiveRequested = requested.beatOffsetMs === 0 ? { ...requested, beatOffsetMs: globalOffset } : requested;

  let bpmAnalysis: BpmAnalysisResult | null = null;
  if (effectiveRequested.source === 'youtube' || effectiveRequested.source === 'local') {
    const cacheHit = getCachedTrackBpm(trackBpmCacheKey(effectiveRequested));
    if (cacheHit !== null) {
      bpmAnalysis = { bpm: cacheHit, source: 'cache', found: true };
    } else {
      const abortCtrl = new AbortController();
      const statusEl = h('p', { class: 'bpm-loading-status' }, 'ANALYZING TEMPO ON-DEVICE…');
      const skipBtn = button('SKIP', () => abortCtrl.abort(), 'ps1-btn--small');
      const overlay = h(
        'div',
        { class: 'modal-backdrop bpm-loading-overlay', attrs: { role: 'status', 'aria-live': 'polite' } },
        h(
          'div',
          { class: 'ps1-win bpm-loading-card' },
          h('div', { class: 'bpm-loading-title' }, '🎵 PRE-ANALYZING TEMPO'),
          h('div', { class: 'bpm-loading-track' }, effectiveRequested.title),
          h('div', { class: 'bpm-loading-bar' }, h('div', { class: 'bpm-loading-fill' })),
          statusEl,
          skipBtn,
        ),
      );
      uiRoot.appendChild(overlay);
      try {
        bpmAnalysis = await preAnalyzeTrackBpm(effectiveRequested, localUrl, {
          onStatus: (msg) => {
            statusEl.textContent = msg;
          },
          signal: abortCtrl.signal,
        });
      } finally {
        overlay.remove();
      }
      if (token !== runToken) return;
    }
    if (bpmAnalysis.found && bpmAnalysis.bpm > 0) {
      effectiveRequested = { ...effectiveRequested, bpm: bpmAnalysis.bpm };
    }
  }

  const track = await deck.start(effectiveRequested, localUrl); // falls back to synth internally on failure
  if (token !== runToken) return; // another run or screen was requested meanwhile

  resizeCanvas();
  const resolvedLoadout = loadout(mode);
  const runSeed = resolvedLoadout.seed ?? ((Math.floor(Math.random() * 99999999) + 1) >>> 0);
  const stageIndex = mode.kind === 'tour' || mode.kind === 'playlist' ? mode.index : undefined;
  const engineLoadout: Loadout = {
    ...resolvedLoadout,
    seed: runSeed,
    stageIndex,
    debugDisableEnemySpawns,
    debugMapOverride,
    debugBiomeOverride,
  };
  const view = new GameView(canvas, track, settings(), deck, engineLoadout);
  const hud = new GameHUD(track, settings().musicVolume, {
    onPause: () => pauseRun(),
    onTapBpm: () => tapBpm(),
    onOffset: (d) => nudgeOffset(d),
    onToggleMute: () => hud.setMuted(deck.toggleMute()),
    onVolume: (v) => updateSettings({ musicVolume: v }),
  });
  const r: Run = {
    mode,
    wonOnce: false,
    requested,
    track,
    localUrl,
    characterId: resolvedLoadout.characterId,
    mutators: resolvedLoadout.mutators,
    seed: runSeed,
    view,
    hud,
    unsubscribe: () => undefined,
    ended: false,
    paid: { credits: 0, kills: 0, bosses: 0, fevers: 0, recorded: false, modeBonus: false },
  };
  r.unsubscribe = view.engine.on((e) => onEngineEvent(r, e));
  run = r;
  setScreen('game', hud.el);
  hud.setOffset(track.beatOffsetMs);
  hud.setMuted(deck.isMuted());
  hud.setPlaying(true);
  input.keys.clear();
  lastIntensityKey = '';
  view.engine.start();
  const ct = view.engine.getRenderWorld().castleTerrain;
  const stageLabel = ct ? getWorldStageLabel(ct.biome, ct.stage) : '';
  const stageSuffix = stageLabel ? ` · ${stageLabel}` : '';
  if (mode.kind === 'daily') toast(uiRoot, `📅 DAILY CHALLENGE · ${mode.daily.title}${stageSuffix}`, 2200);
  else if (mode.kind === 'tour') toast(uiRoot, `${mode.tour.icon} ${mode.tour.name} · TRACK ${mode.index + 1}/${mode.tour.tracks.length}${stageSuffix}`, 2200);
  else if (mode.kind === 'playlist') toast(uiRoot, `🎶 ${mode.name} · SONG ${mode.index + 1}/${mode.tracks.length}${stageSuffix}`, 2200);
  else if (mode.kind === 'seeded' && mode.label) toast(uiRoot, `${mode.label}${stageSuffix}`, 2200);
  else if (stageLabel) toast(uiRoot, `⚔️ ${stageLabel}`, 2200);

  if (debugDisableEnemySpawns || debugMapOverride !== 'auto' || debugBiomeOverride !== 'auto') {
    const parts: string[] = [];
    if (debugDisableEnemySpawns) parts.push('NO SPAWNS');
    if (debugBiomeOverride !== 'auto') {
      parts.push(DEBUG_BIOME_OPTIONS.find((o) => o.value === debugBiomeOverride)?.label ?? debugBiomeOverride);
    }
    if (debugMapOverride !== 'auto') {
      parts.push(DEBUG_MAP_OPTIONS.find((o) => o.value === debugMapOverride)?.label ?? debugMapOverride);
    }
    toast(uiRoot, `🛠 DEBUG ACTIVE: ${parts.join(' · ')}`, 2600);
  }

  if (bpmAnalysis) {
    if (bpmAnalysis.found && bpmAnalysis.source !== 'cache') {
      toast(uiRoot, `🎵 TEMPO DETECTED: ${bpmAnalysis.bpm} BPM (ON-DEVICE)`, 2400);
    } else if (!bpmAnalysis.found) {
      toast(uiRoot, `⚠ SONG NOT FOUND — GUESSING ${track.bpm} BPM. TAP [T] ON THE BEAT TO SET BPM!`, 5500);
    }
  }
}

function endRun(): void {
  runToken++;
  if (run) {
    run.unsubscribe();
    run = null;
  }
  deck.stop();
}

function onEngineEvent(r: Run, e: GameEvent): void {
  if (run !== r) return;
  switch (e.type) {
    case 'judgment':
      r.hud.flashJudgment(e.judgment);
      break;
    case 'enemy_discovered':
      save.discoverEnemy(e.defId);
      break;
    case 'boss_spawn':
      toast(uiRoot, `☠ ${e.isFinal ? 'FINAL BOSS' : 'MINI-BOSS'}: ${e.name} ☠`, 2200);
      break;
    case 'level_up':
      showUpgrade(r, e.choices, e.level);
      break;
    case 'encore':
      toast(uiRoot, `ENCORE LV ${e.level}!`, 1600);
      break;
    case 'synergy':
      toast(uiRoot, `${e.icon} OVERCLOCKED SYNERGY: ${e.name.toUpperCase()} ${e.icon}`, 2600);
      break;
    case 'reroll':
    case 'banish':
      showUpgrade(r, e.choices, r.view.engine.getSnapshot().player.level);
      break;
    case 'parry':
      r.view.triggerParryFlash(e.x, e.y);
      deck.synth.playBlip(true);
      break;
    case 'victory':
      finishRun(r, e.summary);
      break;
    case 'game_over':
      finishRun(r, e.summary);
      break;
    default:
      break;
  }
}

function pauseRun(): void {
  const r = run;
  if (!r || r.ended || r.view.engine.getStatus() !== 'PLAYING') return;
  r.view.engine.togglePause();
  deck.pause();
  r.hud.setPlaying(false);
  const m = r.mode;
  const onSkipTrack =
    m.kind === 'playlist' && m.index + 1 < m.tracks.length
      ? () => {
          const carryOver = r.view.engine.exportCarryOver();
          const nextIndex = m.index + 1;
          void startRun(m.tracks[nextIndex], undefined, {
            kind: 'playlist',
            name: m.name,
            tracks: m.tracks,
            index: nextIndex,
            playlistScore: m.playlistScore + carryOver.score,
            carryOver,
          });
        }
      : undefined;
  openModal(
    new PauseModal(settings(), r.track, {
      onResume: () => resumeRun(),
      onRestart: () => void startRun(r.requested, r.localUrl, r.mode),
      onQuit: () => showTitle(),
      onSkipTrack,
      onSettingsChange: updateSettings,
      onExportSave: () => save.exportSaveJson(),
      onImportSave: (raw) => importSave(raw),
      onOpenDebug: () => openDebugModal(),
    }),
  );
}

function openDebugModal(): void {
  const r = run;
  const inRun = !!r && !r.ended;
  if (inRun && r.view.engine.getStatus() === 'PLAYING') {
    r.view.engine.togglePause();
    deck.pause();
    r.hud.setPlaying(false);
  }
  const closeDebug = (): void => {
    if (inRun) resumeRun();
    else closeModal();
  };
  openModal(
    new DebugModal(
      {
        disableEnemySpawns: debugDisableEnemySpawns,
        mapOverride: debugMapOverride,
        biomeOverride: debugBiomeOverride,
        inRun,
        activeSongTitle: inRun ? `${r.track.title} — ${r.track.artist}` : undefined,
      },
      {
        onToggleSpawns: (disabled) => {
          debugDisableEnemySpawns = disabled;
          if (inRun) r.view.engine.setDebugDisableEnemySpawns(disabled);
          toast(uiRoot, disabled ? '🛠 Enemy spawns DISABLED' : '🛠 Enemy spawns ENABLED', 1200);
        },
        onChangeMap: (override) => {
          debugMapOverride = override;
          if (inRun) {
            r.view.engine.setDebugMapOverride(override);
            const label = DEBUG_MAP_OPTIONS.find((o) => o.value === override)?.label ?? override;
            toast(uiRoot, `🛠 Map → ${label}`, 1400);
          }
        },
        onChangeBiome: (override) => {
          debugBiomeOverride = override;
          if (inRun) {
            r.view.engine.setDebugBiomeOverride(override);
            const label = DEBUG_BIOME_OPTIONS.find((o) => o.value === override)?.label ?? override;
            toast(uiRoot, `🛠 Biome → ${label}`, 1400);
          }
        },
        onClearEnemies: () => {
          if (!inRun) return;
          r.view.engine.clearAllEnemies();
          toast(uiRoot, '🛠 Cleared all active enemies', 1200);
        },
        onTeleportSpawn: () => {
          if (!inRun) return;
          r.view.engine.teleportPlayerToCenter();
          toast(uiRoot, '🛠 Teleported to center spawn', 1200);
        },
        onPickSong: () => {
          closeModal();
          endRun();
          showSelector(lastSelectorTab);
        },
        onClose: closeDebug,
      },
    ),
  );
}

function resumeRun(): void {
  closeModal();
  const r = run;
  if (!r || r.view.engine.getStatus() !== 'PAUSED') return;
  r.view.engine.togglePause();
  deck.resume();
  r.hud.setPlaying(true);
  input.keys.clear();
}

function tapBpm(): void {
  if (!run) return;
  const bpm = deck.tap();
  if (bpm !== null) {
    setCachedTrackBpm(trackBpmCacheKey(run.requested), bpm);
    run.hud.setBpm(bpm);
    toast(uiRoot, `BPM → ${bpm}`, 900);
  } else {
    toast(uiRoot, 'TAP… keep tapping T on the beat', 900);
  }
}

function nudgeOffset(deltaMs: number): void {
  if (!run) return;
  run.hud.setOffset(deck.nudgeOffset(deltaMs));
}

function showUpgrade(r: Run, choices: UpgradeDefinition[], level: number): void {
  const engine = r.view.engine;
  const stacks = engine.getSnapshot().activeUpgrades;
  const synergyHints: Record<string, SynergyDefinition[]> = {};
  for (const c of choices) {
    const s = engine.synergiesCompletedBy(c.id);
    if (s.length) synergyHints[c.id] = s;
  }
  openModal(
    new UpgradeModal(
      choices,
      stacks,
      level,
      (up) => {
        // Close first: choosing may immediately emit the next queued level_up.
        closeModal();
        if (up) engine.chooseUpgrade(up.id);
      },
      {
        rerollsLeft: engine.getRerollsLeft(),
        banishesLeft: engine.getBanishesLeft(),
        synergyHints,
        padGlyphs: gamepad.connected ? getPadGlyphs(gamepad.brand) : undefined,
        padBrand: gamepad.connected ? gamepad.brand : 'keyboard',
        // Success emits a `reroll` event that reopens the modal with fresh relics.
        onReroll: () => {
          if (!engine.rerollUpgrades()) showUpgrade(r, choices, level);
        },
        // Success emits a `banish` event that reopens the modal with updated choices & remaining banishes.
        onBanish: (idx) => {
          if (!engine.banishUpgrade(idx)) return;
        },
      },
    ),
  );
}

function finishRun(r: Run, summary: RunSummary): void {
  if (r.ended) return;
  r.ended = true;
  r.hud.setPlaying(false);
  const isBest = recordRun(save, summary, r.view.engine.getEncounteredEnemyIds());

  // Beat Credit payout + career counters (only the delta since a previous encore payout).
  const earned = summary.creditsEarned ?? 0;
  const creditsPaid = Math.max(0, earned - r.paid.credits);
  if (creditsPaid > 0) save.addCredits(creditsPaid);
  const bosses = summary.bossesDefeated ?? 0;
  const fevers = summary.feverCount ?? 0;
  save.recordCareer(
    { ...summary, kills: summary.kills - r.paid.kills, bossesDefeated: bosses - r.paid.bosses, feverCount: fevers - r.paid.fevers },
    !r.paid.recorded,
  );
  r.paid = { ...r.paid, credits: Math.max(r.paid.credits, earned), kills: summary.kills, bosses, fevers, recorded: true };
  const newTrophies = awardTrophies(save, summary);
  if (summary.victory) r.wonOnce = true;
  const modeResult = settleMode(r, summary);

  const backTab: SongSelectorTab = r.requested.source === 'local' ? 'local' : r.requested.source === 'youtube' ? 'youtube' : 'jukebox';
  openModal(
    new SummaryModal(summary, isBest, {
      onReplay: () => void startRun(r.requested, r.localUrl, r.mode),
      onNextTrack: modeResult.onNextTrack,
      onNewTrack: () => showSelector(backTab),
      onTitle: () => showTitle(),
      onEncore: summary.victory
        ? () => {
            if (r.view.engine.continueEncore()) {
              r.ended = false;
              r.hud.setPlaying(true);
              closeModal();
            }
          }
        : undefined,
    }, {
      newTrophies,
      creditsPaid: creditsPaid + modeResult.bonusPaid,
      totalCredits: save.getCredits(),
      dailyBadge: modeResult.dailyBadge,
      tourProgress: modeResult.tourProgress,
      playlistProgress: modeResult.playlistProgress,
      challengeUrl: encodeChallengeUrl(window.location.origin + window.location.pathname, {
        parentGenre: summary.parentGenre,
        subgenres: summary.subgenres,
        characterId: r.characterId,
        mutators: r.mutators,
        seed: r.seed,
        youtubeId: r.requested.youtubeId,
        bpm: Math.round(r.track.bpm),
        title: r.requested.title,
      }),
    }),
  );
}

/** Phase F: Daily Challenge / Album Tour / Playlist bookkeeping + one-time credit bonuses. */
function settleMode(
  r: Run,
  summary: RunSummary,
): {
  bonusPaid: number;
  dailyBadge?: string;
  tourProgress?: TourProgress;
  playlistProgress?: { name: string; track: number; total: number; playlistScore: number; complete?: boolean; failed?: boolean };
  onNextTrack?: () => void;
} {
  const m = r.mode;
  const won = r.wonOnce;
  if (m.kind === 'daily') {
    const date = m.daily.dateStr;
    const fresh = save.recordDailyResult(date, summary.score, won);
    if (fresh && !r.paid.modeBonus) {
      const bonus = Math.max(0, Math.floor(m.daily.creditBonus || DAILY_DEFAULT_BONUS));
      save.addCredits(bonus);
      r.paid.modeBonus = true;
      return { bonusPaid: bonus, dailyBadge: `DAILY CLEARED +${fmtNum(bonus)}¢!` };
    }
    const best = fmtNum(save.getDailyBest(date));
    return { bonusPaid: 0, dailyBadge: won ? `DAILY CLEARED · BEST ${best}` : `DAILY FAILED · BEST ${best}` };
  }
  if (m.kind === 'tour') {
    const total = m.tour.tracks.length;
    const tourScore = m.tourScore + summary.score;
    const base: TourProgress = { tourName: m.tour.name, track: m.index + 1, total, tourScore };
    if (!won) return { bonusPaid: 0, tourProgress: { ...base, failed: true } };
    if (m.index < total - 1) {
      const next: RunMode = { kind: 'tour', tour: m.tour, index: m.index + 1, tourScore };
      return { bonusPaid: 0, tourProgress: base, onNextTrack: () => void startRun(m.tour.tracks[next.index], undefined, next) };
    }
    const bonus = Math.max(0, Math.floor(m.tour.creditBonus));
    let bonusPaid = 0;
    if (!r.paid.modeBonus) {
      save.addCredits(bonus);
      r.paid.modeBonus = true;
      bonusPaid = bonus;
    }
    return { bonusPaid, tourProgress: { ...base, complete: true, bonus } };
  }
  if (m.kind === 'playlist') {
    const total = m.tracks.length;
    const playlistScore = m.playlistScore + summary.score;
    const base = { name: m.name, track: m.index + 1, total, playlistScore };
    if (!won) return { bonusPaid: 0, playlistProgress: { ...base, failed: true } };
    if (m.index + 1 < total) {
      const carryOver = r.view.engine.exportCarryOver();
      const nextIndex = m.index + 1;
      return {
        bonusPaid: 0,
        playlistProgress: base,
        onNextTrack: () =>
          void startRun(m.tracks[nextIndex], undefined, {
            kind: 'playlist',
            name: m.name,
            tracks: m.tracks,
            index: nextIndex,
            playlistScore,
            carryOver,
          }),
      };
    }
    return { bonusPaid: 0, playlistProgress: { ...base, complete: true } };
  }
  return { bonusPaid: 0 };
}

/* -------------------------------------------------------------------------- */
/* Frame loop                                                                 */
/* -------------------------------------------------------------------------- */

let lastFrame = performance.now();

let lastIntensityKey = '';

/** Phase F synth API (added concurrently to SynthEngine); called only when present. */
interface IntensityDriver {
  setIntensity?: (phase: SongPhase, feverActive: boolean) => void;
}

/** Dynamic Synth Intensity: push song phase + FEVER state to the synth when either changes. */
function driveIntensity(snap: GameStateSnapshot): void {
  const fever = !!snap.feverActive;
  const key = `${snap.phase}|${fever}`;
  if (key === lastIntensityKey) return;
  lastIntensityKey = key;
  (deck.synth as unknown as IntensityDriver).setIntensity?.(snap.phase, fever);
}

function triggerBreak(): boolean {
  const engine = run?.view.engine;
  if (!engine || modal) return false;
  const ok = engine.triggerBreakBurst();
  if (!ok && engine.getStatus() === 'PLAYING') toast(uiRoot, 'GROOVE NOT FULL', 600);
  return ok;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const TAB_SELECTOR = '[role="tab"]:not([disabled]), .tab-btn:not([disabled]), .codex-sections .nav-item:not([disabled])';

/** Gamepad in menus: 2D spatial stick/D-pad nav with repeat, A confirms, B backs out, L1/R1 cycles tabs. */
function padMenu(pad: GamepadFrame, dt: number): void {
  if (pad.pausePressed && modal instanceof PauseModal) {
    resumeRun();
    return;
  }
  const root = modal?.el ?? (screen !== 'game' ? screenEl : null);
  if (!root) {
    input.navDirX = 0;
    input.navDirY = 0;
    input.navRepeatTimer = 0;
    return;
  }

  // Beat calibration modal: A/Attack taps beat, B cancels, Left/Right nudges offset.
  if (modal instanceof CalibrationModal) {
    if (pad.confirmPressed || pad.attackPressed) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }));
      return;
    }
    if (pad.backPressed) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      return;
    }
  }

  const ax = Math.abs(pad.moveX) > 0.5 ? Math.sign(pad.moveX) : 0;
  const ay = Math.abs(pad.moveY) > 0.5 ? Math.sign(pad.moveY) : 0;
  const dirX = Math.abs(pad.moveX) > Math.abs(pad.moveY) ? ax : 0;
  const dirY = dirX === 0 ? ay : 0;

  let shouldMove = false;
  if (dirX === 0 && dirY === 0) {
    input.navDirX = 0;
    input.navDirY = 0;
    input.navRepeatTimer = 0;
  } else if (dirX !== input.navDirX || dirY !== input.navDirY) {
    input.navDirX = dirX;
    input.navDirY = dirY;
    input.navRepeatTimer = 0.32; // initial hold delay
    shouldMove = true;
  } else {
    input.navRepeatTimer -= dt;
    if (input.navRepeatTimer <= 0) {
      input.navRepeatTimer = 0.11; // smooth repeat scroll
      shouldMove = true;
    }
  }

  // Level-up UpgradeModal: face buttons map to triangle positions (Y=top, X=left, B=right), shoulders reroll (L1) & banish (R1)
  if (modal instanceof UpgradeModal) {
    if (pad.yPressed) {
      modal.pickByIndex(0);
      return;
    }
    if (pad.xPressed) {
      modal.pickByIndex(1);
      return;
    }
    if (pad.backPressed) {
      modal.pickByIndex(2);
      return;
    }
    if (pad.tabPrevPressed) {
      modal.triggerReroll();
      return;
    }
    if (pad.tabNextPressed) {
      modal.triggerBanishToggle();
      return;
    }
    if (pad.confirmPressed) {
      modal.skipIfEmpty();
      return;
    }
    return;
  }

  const scope = root.querySelector<HTMLElement>('.tour-picker') ?? root;
  const focusables = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);

  // L1 / R1 tab switching across SongSelector / Shop / Codex
  if (pad.tabPrevPressed || pad.tabNextPressed) {
    const tabs = Array.from(scope.querySelectorAll<HTMLElement>(TAB_SELECTOR)).filter((el) => el.offsetParent !== null);
    if (tabs.length > 1) {
      const curIdx = tabs.findIndex(
        (t) => t.classList.contains('is-active') || t.getAttribute('aria-selected') === 'true',
      );
      const step = pad.tabNextPressed ? 1 : -1;
      const nextTab = tabs[(Math.max(0, curIdx) + step + tabs.length) % tabs.length];
      nextTab.click();
      nextTab.focus({ preventScroll: true });
      return;
    }
  }

  const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  // Calibration nudge or focused range/select Left/Right adjustment
  if (shouldMove && dirX !== 0) {
    if (modal instanceof CalibrationModal) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: dirX < 0 ? 'ArrowLeft' : 'ArrowRight' }));
      return;
    }
    if (activeEl instanceof HTMLInputElement && activeEl.type === 'range' && scope.contains(activeEl)) {
      const step = Number(activeEl.step || 1) * 5;
      const min = Number(activeEl.min || 0);
      const max = Number(activeEl.max || 100);
      activeEl.value = String(clamp(Number(activeEl.value) + dirX * step, min, max));
      activeEl.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (activeEl instanceof HTMLSelectElement && scope.contains(activeEl) && activeEl.options.length > 0) {
      const len = activeEl.options.length;
      activeEl.selectedIndex = (activeEl.selectedIndex + dirX + len) % len;
      activeEl.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
  }

  if (shouldMove && focusables.length > 0) {
    const cur = activeEl && focusables.includes(activeEl) ? activeEl : null;
    const next = findNextSpatialFocus(cur, focusables, dirX, dirY);
    if (next) {
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
    }
  } else if (input.padMode && focusables.length > 0 && (!activeEl || !scope.contains(activeEl))) {
    focusables[0].focus({ preventScroll: true });
  }

  if (pad.confirmPressed) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && scope.contains(active) && active !== scope && !(active as HTMLButtonElement).disabled) {
      active.click();
    } else {
      focusables[0]?.focus({ preventScroll: true });
    }
  } else if (pad.backPressed) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  } else if (pad.pausePressed && screen === 'title' && !modal) {
    showSelector('jukebox');
  }
}

function frame(now: number): void {
  const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;
  const pad = gamepad.poll();
  if (gamepad.connected !== input.wasPadConnected) {
    input.wasPadConnected = gamepad.connected;
    titleScreen?.setControllerConnected(gamepad.connected, gamepad.brand);
  }
  if (pad.anyInput) setPadMode(true);

  const r = run;
  const inPlay = !!r && !modal && screen === 'game';
  if (!inPlay) padMenu(pad, dt);
  if (r) {
    const engine = r.view.engine;
    const k = input.keys;
    const tm = touch?.getMove() ?? { x: 0, y: 0 };
    const kx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const ky = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    engine.move(clamp(kx + pad.moveX + tm.x, -1, 1), clamp(ky + pad.moveY + tm.y, -1, 1));

    // Aim priority: right stick > touch SLASH drag-aim > stick / touch D-PAD heading > mouse / last tap.
    const touchAim = touch?.getAimAngle() ?? null;
    const hx = pad.moveX + tm.x;
    const hy = pad.moveY + tm.y;
    if (pad.aimAngle !== null) {
      input.aimSource = 'pad';
      engine.aim(pad.aimAngle);
    } else if (touchAim !== null) {
      input.aimSource = 'pad';
      engine.aim(touchAim);
    } else if (Math.hypot(hx, hy) > 0.05) {
      input.aimSource = 'pad';
      engine.aim(Math.atan2(hy, hx));
    } else if (input.aimSource === 'pointer' && Number.isFinite(input.pointerX)) {
      // Re-aim every frame: the camera moves even when the mouse doesn't.
      r.view.aimAtClient(input.pointerX, input.pointerY);
    }

    const canRumble = gamepad.connected && settings().controllerRumble !== false;
    if (inPlay) {
      if (pad.attackPressed) engine.triggerAttack();
      if (pad.dashPressed) {
        engine.triggerDash();
        if (canRumble) gamepad.rumblePreset('dash');
      }
      if (pad.breakPressed && triggerBreak() && canRumble) {
        gamepad.rumblePreset('break');
      }
      if (pad.tapBpmPressed) tapBpm();
      if (pad.pausePressed) pauseRun();
    }

    if (r.track.source === 'youtube' || r.track.source === 'local') {
      const liveDur = deck.getLiveDuration();
      if (liveDur >= 20 && Math.abs(liveDur - r.track.durationSec) > 3) {
        r.track.durationSec = liveDur;
        engine.setDuration(liveDur);
      }
    }

    engine.update(dt, deck.externalTime());
    deck.tick();
    const snap = r.view.render(settings(), deck.synth.getSpectrum?.() ?? null);
    r.hud.update(snap);
    touch?.updateState(snap);
    driveIntensity(snap);

    if (canRumble && inPlay) {
      if (snap.player.hp < input.prevHp) {
        gamepad.rumblePreset('hit');
      } else if (pad.attackPressed && snap.combo > input.prevCombo) {
        gamepad.rumblePreset('perfect');
      }
    }
    input.prevHp = snap.player.hp;
    input.prevCombo = snap.combo;
  } else {
    input.prevHp = Number.POSITIVE_INFINITY;
    input.prevCombo = 0;
  }
  requestAnimationFrame(frame);
}

/* -------------------------------------------------------------------------- */
/* Input wiring                                                               */
/* -------------------------------------------------------------------------- */

function resizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  const ht = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== ht) {
    canvas.width = w;
    canvas.height = ht;
  }
}

window.addEventListener('resize', resizeCanvas);

const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

window.addEventListener('keydown', (e) => {
  setPadMode(false);
  const key = e.key.toLowerCase();
  if (isTypingTarget(e.target) && key !== 'escape') return;

  if (modal) {
    if (modal.handleKey(e)) e.preventDefault();
    return;
  }
  if (!e.repeat && (e.key === 'F9' || e.code === 'Backquote')) {
    e.preventDefault();
    openDebugModal();
    return;
  }
  if (!e.repeat && (key === 'h' || e.key === '?')) {
    e.preventDefault();
    openHelp();
    return;
  }
  if (screen === 'title') {
    if (titleScreen?.handleKey(e)) e.preventDefault();
    return;
  }
  if (screen === 'select') {
    if (key === 'escape') showTitle();
    return;
  }
  const r = run;
  if (!r) return;

  if (MOVE_KEYS.has(key)) {
    e.preventDefault();
    input.keys.add(key);
    return;
  }
  if (e.repeat) return;
  const engine = r.view.engine;
  switch (key) {
    case 'escape':
    case 'p':
      e.preventDefault();
      pauseRun();
      break;
    case ' ':
      e.preventDefault();
      triggerBreak();
      break;
    case 'shift':
      engine.triggerDash();
      break;
    case 't':
      tapBpm();
      break;
    case '[':
      nudgeOffset(-10);
      break;
    case ']':
      nudgeOffset(10);
      break;
    case 'm':
      r.hud.setMuted(deck.toggleMute());
      break;
    case 'j':
    case 'enter':
      engine.triggerAttack();
      break;
  }
});

window.addEventListener('keyup', (e) => {
  input.keys.delete(e.key.toLowerCase());
});

window.addEventListener('blur', () => input.keys.clear());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (run && modal === null) pauseRun();
  } else {
    rescanGamepad();
  }
});

function rescanGamepad(): void {
  gamepad.rescan();
  input.wasPadConnected = gamepad.connected;
  titleScreen?.setControllerConnected(gamepad.connected, gamepad.brand);
}

window.addEventListener('focus', rescanGamepad);
window.addEventListener('pageshow', rescanGamepad);
window.addEventListener('orientationchange', () => setTimeout(syncMobileOrientation, 80));
window.addEventListener('resize', syncMobileOrientation);
document.addEventListener('fullscreenchange', () => {
  if (!isFullscreenActive() && inProgrammaticFullscreen) {
    userExitedFullscreen = true;
    inProgrammaticFullscreen = false;
  }
  syncMobileOrientation();
});
document.addEventListener('webkitfullscreenchange', () => {
  if (!isFullscreenActive() && inProgrammaticFullscreen) {
    userExitedFullscreen = true;
    inProgrammaticFullscreen = false;
  }
  syncMobileOrientation();
});
window.addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'touch') {
      if (!input.seenTouch) {
        input.seenTouch = true;
        setPadMode(false);
      }
      syncMobileOrientation();
      if (isMobileLandscape() && !isFullscreenActive() && !userExitedFullscreen) {
        tryEnterMobileFullscreen();
      }
    }
    if (!gamepad.connected) rescanGamepad();
  },
  { passive: true },
);
window.addEventListener('keydown', () => { if (!gamepad.connected) rescanGamepad(); }, { passive: true });

window.addEventListener('gamepadconnected', (e) => {
  gamepad.onConnected(e.gamepad);
  input.wasPadConnected = gamepad.connected;
  const brand = gamepad.connected ? gamepad.brand : 'generic';
  titleScreen?.setControllerConnected(gamepad.connected, brand);
  toast(uiRoot, `🎮 CONTROLLER CONNECTED (${(e.gamepad?.id || 'GAMEPAD').slice(0, 24)})`, 2200);
});

window.addEventListener('gamepaddisconnected', (e) => {
  gamepad.onDisconnected(e.gamepad?.index);
  input.wasPadConnected = gamepad.connected;
  titleScreen?.setControllerConnected(gamepad.connected, gamepad.brand);
  if (!gamepad.connected) setPadMode(false);
  toast(uiRoot, '🎮 CONTROLLER DISCONNECTED', 1800);
});

canvas.addEventListener('pointermove', (e) => {
  const moved =
    !Number.isFinite(input.pointerX) ||
    Math.hypot(e.clientX - input.pointerX, e.clientY - input.pointerY) > 8;
  input.pointerX = e.clientX;
  input.pointerY = e.clientY;
  if (e.pointerType === 'mouse' && moved) {
    input.aimSource = 'pointer';
    setPadMode(false);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  const r = run;
  if (!r || modal) return;
  if (e.pointerType === 'touch' && touch?.isVisible()) return;
  input.pointerX = e.clientX;
  input.pointerY = e.clientY;
  input.aimSource = 'pointer';
  r.view.aimAtClient(e.clientX, e.clientY);
  // Trigger immediately (not on the next frame) so beat judgment is as tight as possible.
  if (e.button === 0) r.view.engine.triggerAttack();
  else if (e.button === 2) r.view.engine.triggerDash();
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

/* -------------------------------------------------------------------------- */
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

resizeCanvas();
syncMobileOrientation();
gamepad.rescan();
input.wasPadConnected = gamepad.connected;
showTitle();
const initialChallenge = decodeChallengeSearch(window.location.search);
if (initialChallenge) showChallengeBanner(initialChallenge);
requestAnimationFrame(frame);
