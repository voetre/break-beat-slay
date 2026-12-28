import type { GameSettings, SongTrack } from '../types/game';
import { button, h, kbd } from './dom';

export interface PauseHandlers {
  onResume(): void;
  onRestart(): void;
  onQuit(): void;
  onSettingsChange(patch: Partial<GameSettings>): void;
}

type BoolKey = 'crtScanlines' | 'screenShake' | 'strictBeatMode' | 'autoBeatAttack';
type VolKey = 'masterVolume' | 'musicVolume' | 'sfxVolume';

const TOGGLES: { key: BoolKey; label: string; hint: string }[] = [
  { key: 'crtScanlines', label: 'CRT Scanlines', hint: 'Scanline overlay and screen curvature' },
  { key: 'screenShake', label: 'Screen Shake', hint: 'Camera kick on hits and bass drops' },
  { key: 'strictBeatMode', label: 'Strict Beat Mode', hint: 'Off-beat attacks deal no damage' },
  { key: 'autoBeatAttack', label: 'Auto-Beat Attack', hint: 'Slash automatically on every beat' },
];

const VOLUMES: { key: VolKey; label: string }[] = [
  { key: 'masterVolume', label: 'Master Volume' },
  { key: 'musicVolume', label: 'Music Volume' },
  { key: 'sfxVolume', label: 'SFX Volume' },
];

/** Builds the settings form; shared by the in-run pause menu and the title "Settings" screen. */
export function settingsForm(settings: GameSettings, onChange: (patch: Partial<GameSettings>) => void): HTMLElement {
  const list = h('div', { class: 'settings-list' });
  for (const t of TOGGLES) {
    const input = h('input', {
      attrs: { type: 'checkbox', checked: settings[t.key] },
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
        h(
          'div',
          { class: 'modal-actions' },
          inRun ? button('Quit to Title', () => handlers.onQuit(), 'ps1-btn--danger') : null,
          inRun ? button('Restart', () => handlers.onRestart()) : null,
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
