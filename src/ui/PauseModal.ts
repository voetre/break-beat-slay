import type { BeatTrackerStyle, GameSettings, SongTrack, TouchControlsMode } from '../types/game';
import { button, h, kbd } from './dom';

export interface PauseHandlers {
  onResume(): void;
  onRestart(): void;
  onQuit(): void;
  onSettingsChange(patch: Partial<GameSettings>): void;
  onExportSave?: () => string;
  onImportSave?: (raw: string) => boolean;
  /** Playlist mode: skip to the next song carrying the current build over. */
  onSkipTrack?: () => void;
  /** Optional live controller status readout for Settings. */
  controllerStatus?: string;
  /** Optional handler to open the Debug / Map Tester menu. */
  onOpenDebug?: () => void;
}

type BoolKey = 'crtScanlines' | 'screenShake' | 'strictBeatMode' | 'autoBeatAttack' | 'controllerRumble' | 'hd2dMode';
type VolKey = 'masterVolume' | 'musicVolume' | 'sfxVolume';

const TOGGLES: { key: BoolKey; label: string; hint: string }[] = [
  { key: 'hd2dMode', label: 'HD-2D Perspective', hint: 'Octopath-style tilted stage, depth scaling & tilt-shift' },
  { key: 'crtScanlines', label: 'CRT Scanlines', hint: 'Scanline overlay and screen curvature' },
  { key: 'screenShake', label: 'Screen Shake', hint: 'Camera kick on hits and bass drops' },
  { key: 'strictBeatMode', label: 'Strict Beat Mode', hint: 'Off-beat attacks deal no damage' },
  { key: 'autoBeatAttack', label: 'Auto-Beat Attack', hint: 'Slash automatically on every beat' },
  { key: 'controllerRumble', label: 'Controller Rumble', hint: 'Haptic pulse on beats, dashes, and hits' },
];

const VOLUMES: { key: VolKey; label: string }[] = [
  { key: 'masterVolume', label: 'Master Volume' },
  { key: 'musicVolume', label: 'Music Volume' },
  { key: 'sfxVolume', label: 'SFX Volume' },
];

const BEAT_TRACKER_OPTIONS: { value: BeatTrackerStyle; label: string }[] = [
  { value: 'foot_rail', label: 'Foot-Rail (Default)' },
  { value: 'approach_ring', label: 'Approach Ring' },
  { value: 'overhead_arc', label: 'Overhead Arc' },
];

/** Builds the settings form; shared by the in-run pause menu and the title "Settings" screen. */
export function settingsForm(settings: GameSettings, onChange: (patch: Partial<GameSettings>) => void): HTMLElement {
  const list = h('div', { class: 'settings-list' });
  for (const t of TOGGLES) {
    const initial = t.key === 'controllerRumble' || t.key === 'hd2dMode' ? (settings[t.key] ?? true) : !!settings[t.key];
    const input = h('input', {
      attrs: { type: 'checkbox', checked: initial },
      on: { change: () => onChange({ [t.key]: input.checked }) },
    });
    const sw = h('span', { class: 'switch', attrs: { 'aria-hidden': 'true' } });
    const syncLabel = (): void => {
      sw.textContent = input.checked ? 'ON' : 'OFF';
    };
    input.addEventListener('change', syncLabel);
    syncLabel();
    list.appendChild(
      h(
        'label',
        { class: 'ps1-toggle' },
        h('span', { style: 'min-width:0' }, h('span', { class: 'ps1-label', style: 'display:block' }, t.label), h('span', { class: 'ps1-sub', style: 'margin:0;font-size:17px' }, t.hint)),
        input,
        sw,
      ),
    );
  }
  const trackerSelect = h(
    'select',
    {
      class: 'ps1-select',
      attrs: { 'aria-label': 'Beat Tracker style' },
      on: {
        change: () => {
          onChange({ beatTrackerStyle: trackerSelect.value as BeatTrackerStyle });
        },
      },
    },
    BEAT_TRACKER_OPTIONS.map((opt) =>
      h('option', { attrs: { value: opt.value, selected: (settings.beatTrackerStyle ?? 'foot_rail') === opt.value } }, opt.label),
    ),
  );
  list.appendChild(
    h(
      'div',
      { class: 'ps1-field' },
      h('span', { class: 'ps1-label' }, 'Beat Tracker'),
      trackerSelect,
    ),
  );
  const touchOptions: { value: TouchControlsMode; label: string }[] = [
    { value: 'auto', label: 'Auto (Phone / Touch)' },
    { value: 'on', label: 'Always On' },
    { value: 'off', label: 'Off' },
  ];
  const touchSelect = h(
    'select',
    {
      class: 'ps1-select',
      attrs: { 'aria-label': 'Mobile Controls mode' },
      on: {
        change: () => {
          onChange({ touchControls: touchSelect.value as TouchControlsMode });
        },
      },
    },
    touchOptions.map((opt) =>
      h('option', { attrs: { value: opt.value, selected: (settings.touchControls ?? 'auto') === opt.value } }, opt.label),
    ),
  );
  list.appendChild(
    h(
      'div',
      { class: 'ps1-field' },
      h('span', { class: 'ps1-label' }, 'Mobile Controls'),
      touchSelect,
    ),
  );
  for (const v of VOLUMES) {
    const out = h('span', { class: 'val' }, `${Math.round(settings[v.key] * 100)}%`);
    const range = h('input', {
      class: 'ps1-range',
      attrs: { type: 'range', min: 0, max: 100, value: Math.round(settings[v.key] * 100), 'aria-label': v.label },
      on: {
        input: () => {
          out.textContent = `${range.value}%`;
          onChange({ [v.key]: Number(range.value) / 100 });
        },
      },
    });
    list.appendChild(h('div', { class: 'ps1-field' }, h('span', { class: 'ps1-label' }, v.label), h('div', { class: 'vol-row' }, range, out)));
  }
  return list;
}

function downloadJson(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function memcardBackupRow(handlers: PauseHandlers): HTMLElement | null {
  const { onExportSave, onImportSave } = handlers;
  if (!onExportSave && !onImportSave) return null;

  let feedbackTimer = 0;
  const feedback = h('span', {
    class: 'memcard-io__feedback',
    attrs: { role: 'status', 'aria-live': 'polite' },
    style: 'font-size:12px;letter-spacing:0.06em;font-weight:700;min-height:1em;margin-left:auto',
  });

  const showFeedback = (text: string, ok: boolean): void => {
    window.clearTimeout(feedbackTimer);
    feedback.textContent = text;
    feedback.style.color = ok ? '#7ef0a8' : '#ff6f87';
    feedbackTimer = window.setTimeout(() => {
      feedback.textContent = '';
    }, 2500);
  };

  let fileInput: HTMLInputElement | null = null;
  if (onImportSave) {
    fileInput = h('input', {
      attrs: {
        type: 'file',
        accept: '.json,application/json',
        'aria-label': 'Import memory card JSON',
      },
      style: 'display:none',
      on: {
        change: () => {
          const file = fileInput?.files?.[0];
          if (!file) return;
          void file
            .text()
            .then((raw) => {
              const ok = onImportSave(raw);
              showFeedback(ok ? '✓ MEMORY CARD LOADED!' : '✗ INVALID FILE', ok);
            })
            .catch(() => {
              showFeedback('✗ INVALID FILE', false);
            });
        },
      },
    });
  }

  return h(
    'div',
    {
      class: 'memcard-io',
      style:
        'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.14)',
    },
    h('span', { class: 'ps1-label', style: 'margin-right:4px' }, 'MEMORY CARD BACKUP'),
    onExportSave
      ? button('EXPORT .JSON', () => {
          downloadJson('break-beat-slay-memcard.json', onExportSave());
        })
      : null,
    onImportSave
      ? button('IMPORT .JSON', () => {
          if (!fileInput) return;
          fileInput.value = '';
          fileInput.click();
        })
      : null,
    fileInput,
    feedback,
  );
}

export class PauseModal {
  readonly el: HTMLElement;

  constructor(
    settings: GameSettings,
    track: SongTrack | null,
    private readonly handlers: PauseHandlers,
  ) {
    const inRun = track !== null;
    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': inRun ? 'Paused' : 'Settings' } },
      h(
        'div',
        { class: 'ps1-win', style: 'width:min(100%,560px)' },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', { class: 'ps1-title', style: 'font-size:16px' }, inRun ? '❚❚ PAUSED' : '⚙ SETTINGS'),
          inRun ? h('div', { class: 'disc disc--small disc--vinyl is-paused', attrs: { 'aria-hidden': 'true' } }) : null,
        ),
        inRun && track ? h('p', { class: 'ps1-sub' }, `${track.title} — ${track.artist}`) : null,
        settingsForm(settings, (p) => handlers.onSettingsChange(p)),
        handlers.controllerStatus
          ? h(
              'div',
              { class: 'ps1-inset', style: 'margin-top:8px;padding:6px 10px;font-size:15px;color:var(--ink-dim)' },
              h('span', { class: 'ps1-label', style: 'margin-right:8px' }, 'Controller:'),
              handlers.controllerStatus,
            )
          : null,
        memcardBackupRow(handlers),
        h(
          'div',
          { class: 'modal-actions' },
          inRun ? button('Quit to Title', () => handlers.onQuit(), 'ps1-btn--danger') : null,
          inRun ? button('Restart', () => handlers.onRestart()) : null,
          inRun && handlers.onSkipTrack ? button('⏭️ Skip to Next Playlist Song', () => handlers.onSkipTrack?.()) : null,
          handlers.onOpenDebug ? button('🛠 Debug', () => handlers.onOpenDebug?.()) : null,
          button(inRun ? ['Resume ', kbd('ESC')] : ['Done ', kbd('ESC')], () => handlers.onResume(), 'ps1-btn--go'),
        ),
      ),
    );
    window.setTimeout(() => this.el.querySelector<HTMLButtonElement>('.ps1-btn--go')?.focus({ preventScroll: true }), 30);
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.handlers.onResume();
      return true;
    }
    return false;
  }
}
