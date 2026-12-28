import './styles/ps1.css';
import type { GameSettings, ParentGenreId, RunSummary, SongTrack, SubgenreId, UpgradeDefinition } from './types/game';
import type { GameEvent } from './game/GameEngine';
import { SaveManager } from './game/SaveManager';
import { awardTrophies } from './game/TrophyChecker';
import type { MutatorId } from './data/mutators';
import type { SynergyDefinition } from './data/synergies';
import { ShopModal, type ShopTab } from './ui/ShopModal';
import { GENRE_IDS, GameView, MusicDeck, getGenre, recordRun, subgenreList } from './ui/adapters';
import { clamp, isTypingTarget, toast } from './ui/dom';
import { CodexModal } from './ui/CodexModal';
import { GameHUD } from './ui/GameHUD';
import { PauseModal } from './ui/PauseModal';
import { SongSelector, type SongSelectorTab } from './ui/SongSelector';
import { SummaryModal } from './ui/SummaryModal';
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

interface Run {
  /** Track as launched (replay uses this so a synth fallback isn't sticky). */
  requested: SongTrack;
  track: SongTrack;
  localUrl?: string;
  view: GameView;
  hud: GameHUD;
  unsubscribe: () => void;
  ended: boolean;
  /** Totals already paid out / recorded (an encore can end a run twice). */
  paid: { credits: number; kills: number; bosses: number; fevers: number; recorded: boolean };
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
let lastSelectorTab: SongSelectorTab = 'youtube';

const input = {
  keys: new Set<string>(),
  pointerX: Number.NaN,
  pointerY: Number.NaN,
};

deck.onFallback = (reason) => toast(uiRoot, `Audio unavailable (${reason}) — PS1 Synth takes over.`, 3200);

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
}

function closeModal(): void {
  if (!modal) return;
  modal.destroy?.();
  modal.el.remove();
  modal = null;
}

function openSettings(): void {
  openModal(
    new PauseModal(settings(), null, {
      onResume: closeModal,
      onRestart: closeModal,
      onQuit: closeModal,
      onSettingsChange: updateSettings,
    }),
  );
}

function showTitle(): void {
  endRun();
  closeModal();
  const data = save.getData();
  const t = new TitleScreen(
    data.highScore,
    data.runHistory.length,
    {
      onPlay: (tab) => showSelector(tab),
      onQuickJam: () => quickJam(),
      onCodex: () => openModal(new CodexModal(save.getData(), closeModal)),
      onSettings: openSettings,
      onShop: () => openShop(),
    },
    data.beatCredits,
  );
  setScreen('title', t.el);
  titleScreen = t;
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

/** Current pre-run loadout from the memory card. */
function loadout(): { characterId: string; mutators: MutatorId[]; metaLevels: Record<string, number> } {
  return {
    characterId: save.getSelectedCharacter(),
    mutators: save.getSelectedMutators() as MutatorId[],
    metaLevels: save.getMetaLevels(),
  };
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

async function startRun(requested: SongTrack, localUrl?: string): Promise<void> {
  endRun();
  closeModal();
  const token = ++runToken;
  if (lastLocalUrl && localUrl !== lastLocalUrl) URL.revokeObjectURL(lastLocalUrl);
  lastLocalUrl = localUrl;
  if (requested.source === 'youtube') save.addCustomTrack(requested);

  applySettings(settings());
  const track = await deck.start(requested, localUrl); // falls back to synth internally on failure
  if (token !== runToken) return; // another run or screen was requested meanwhile

  resizeCanvas();
  const view = new GameView(canvas, track, settings(), deck, loadout());
  const hud = new GameHUD(track, settings().musicVolume, {
    onPause: () => pauseRun(),
    onTapBpm: () => tapBpm(),
    onOffset: (d) => nudgeOffset(d),
    onToggleMute: () => hud.setMuted(deck.toggleMute()),
    onVolume: (v) => updateSettings({ musicVolume: v }),
  });
  const r: Run = {
    requested,
    track,
    localUrl,
    view,
    hud,
    unsubscribe: () => undefined,
    ended: false,
    paid: { credits: 0, kills: 0, bosses: 0, fevers: 0, recorded: false },
  };
  r.unsubscribe = view.engine.on((e) => onEngineEvent(r, e));
  run = r;
  setScreen('game', hud.el);
  hud.setOffset(track.beatOffsetMs);
  hud.setMuted(deck.isMuted());
  hud.setPlaying(true);
  input.keys.clear();
  view.engine.start();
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
      showUpgrade(r, e.choices, r.view.engine.getSnapshot().player.level);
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
  openModal(
    new PauseModal(settings(), r.track, {
      onResume: () => resumeRun(),
      onRestart: () => void startRun(r.requested, r.localUrl),
      onQuit: () => showTitle(),
      onSettingsChange: updateSettings,
    }),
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
  // Music keeps playing during level-up (the engine freezes the sim, not the clock).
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
        synergyHints,
        // Success emits a `reroll` event that reopens the modal with fresh relics.
        onReroll: () => {
          if (!engine.rerollUpgrades()) showUpgrade(r, choices, level);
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
  r.paid = { credits: Math.max(r.paid.credits, earned), kills: summary.kills, bosses, fevers, recorded: true };
  const newTrophies = awardTrophies(save, summary);

  const backTab: SongSelectorTab = r.requested.source === 'synth' ? 'synth' : r.requested.source === 'local' ? 'local' : 'youtube';
  openModal(
    new SummaryModal(summary, isBest, {
      onReplay: () => void startRun(r.requested, r.localUrl),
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
    }, { newTrophies, creditsPaid, totalCredits: save.getCredits() }),
  );
}

/* -------------------------------------------------------------------------- */
/* Frame loop                                                                 */
/* -------------------------------------------------------------------------- */

let lastFrame = performance.now();

function frame(now: number): void {
  const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;
  const r = run;
  if (r) {
    const engine = r.view.engine;
    const k = input.keys;
    const mx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const my = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    engine.move(mx, my);
    // Re-aim every frame: the camera moves even when the mouse doesn't.
    if (Number.isFinite(input.pointerX)) r.view.aimAtClient(input.pointerX, input.pointerY);
    engine.update(dt, deck.externalTime());
    deck.tick();
    const snap = r.view.render(settings());
    r.hud.update(snap);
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
  const key = e.key.toLowerCase();
  if (isTypingTarget(e.target) && key !== 'escape') return;

  if (modal) {
    if (modal.handleKey(e)) e.preventDefault();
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
      if (!engine.triggerBreakBurst() && engine.getStatus() === 'PLAYING') toast(uiRoot, 'GROOVE NOT FULL', 600);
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
  if (document.hidden && run && modal === null) pauseRun();
});

canvas.addEventListener('pointermove', (e) => {
  input.pointerX = e.clientX;
  input.pointerY = e.clientY;
});

canvas.addEventListener('pointerdown', (e) => {
  const r = run;
  if (!r || modal) return;
  input.pointerX = e.clientX;
  input.pointerY = e.clientY;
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
showTitle();
requestAnimationFrame(frame);
