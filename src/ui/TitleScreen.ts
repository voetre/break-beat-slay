import { button, fmtNum, h, kbd } from './dom';
import type { SongSelectorTab } from './SongSelector';

export interface TitleScreenHandlers {
  onPlay(tab: SongSelectorTab): void;
  onQuickJam(): void;
  onCodex(): void;
  onSettings(): void;
  /** Opens the Beat Shop & DJ Classes room (optional for backward compatibility). */
  onShop?(): void;
}

export class TitleScreen {
  readonly el: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly creditsEl: HTMLElement;

  constructor(highScore: number, runs: number, private readonly handlers: TitleScreenHandlers, credits = 0) {
    this.scoreEl = h('div', { class: 'memcard-value' }, fmtNum(highScore));
    this.creditsEl = h('span', { class: 'credit-pill', attrs: { title: 'Beat Credits', 'aria-live': 'polite' } }, `¢ ${fmtNum(credits)}`);

    const logo = h(
      'h1',
      { class: 'logo', attrs: { 'aria-label': 'Break Beat Slay' } },
      h('span', { class: 'logo-line' }, 'BREAK'),
      h('span', { class: 'logo-line' }, 'BEAT'),
      h('span', { class: 'logo-line' }, 'SLAY'),
    );

    const menu = h(
      'nav',
      { class: 'title-menu ps1-win', attrs: { 'aria-label': 'Main menu' } },
      h('div', { class: 'menu-group-label' }, '▶ PLAY'),
      h(
        'div',
        { class: 'play-grid' },
        button('YouTube Music', () => handlers.onPlay('youtube'), 'ps1-btn--primary'),
        button('Synth', () => handlers.onPlay('synth')),
        button('Local File', () => handlers.onPlay('local')),
      ),
      button('Curated Jukebox', () => handlers.onPlay('jukebox'), 'ps1-btn--block'),
      h('hr', { class: 'ps1-divider' }),
      button(['⚡ Quick Synth Jam'], () => handlers.onQuickJam(), 'ps1-btn--go ps1-btn--block'),
      handlers.onShop ? button(['💾 Beat Shop & Classes'], () => handlers.onShop?.(), 'ps1-btn--shop ps1-btn--block') : null,
      button('Bestiary Codex', () => handlers.onCodex(), 'ps1-btn--block'),
      button('Settings', () => handlers.onSettings(), 'ps1-btn--block'),
    );

    const side = h(
      'div',
      { style: 'display:flex;flex-direction:column;align-items:center;gap:18px' },
      h('div', { class: 'disc disc--vinyl', attrs: { 'aria-hidden': 'true' } }),
      h(
        'div',
        { class: 'memcard', attrs: { title: 'High score' } },
        h('div', { class: 'memcard-label' }, 'HI-SCORE'),
        this.scoreEl,
        h('div', { class: 'memcard-teeth' }),
      ),
      this.creditsEl,
      runs > 0 ? h('div', { class: 'badge' }, `${runs} RUN${runs === 1 ? '' : 'S'}`) : null,
    );

    this.el = h(
      'section',
      { class: 'screen title-screen', attrs: { 'aria-label': 'Title screen' } },
      h(
        'div',
        { class: 'screen-inner' },
        h('div', null, logo, h('div', { class: 'logo-tag' }, 'PS1 RHYTHM ROGUELITE')),
        h('div', { class: 'title-row' }, menu, side),
        h('div', { class: 'press-start' }, 'PRESS ENTER FOR QUICK JAM'),
        h(
          'div',
          { class: 'title-foot' },
          kbd('WASD'), ' MOVE  ', kbd('CLICK'), ' SLASH ON BEAT  ', kbd('SHIFT'), ' DASH  ',
          kbd('SPACE'), ' BREAK  ', kbd('T'), ' TAP BPM  ', kbd('ESC'), ' PAUSE',
        ),
      ),
    );
  }

  setHighScore(score: number): void {
    this.scoreEl.textContent = fmtNum(score);
  }

  setCredits(credits: number): void {
    this.creditsEl.textContent = `¢ ${fmtNum(credits)}`;
  }

  /** Title-only shortcuts. Returns true if handled. */
  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      this.handlers.onQuickJam();
      return true;
    }
    return false;
  }
}
