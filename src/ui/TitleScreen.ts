import { CHARACTERS, type PlayableCharacterId } from '../data/characters';
import { MUTATOR_MAP, type MutatorId } from '../data/mutators';
import type { AlbumTour, DailyChallenge } from '../data/tours';
import { getGenre } from './adapters';
import { button, fmtNum, h, kbd } from './dom';
import type { SongSelectorTab } from './SongSelector';

export interface TitleScreenHandlers {
  onPlay(tab: SongSelectorTab): void;
  onQuickJam(): void;
  onCodex(): void;
  onSettings(): void;
  /** Opens the Beat Shop & DJ Classes room (optional for backward compatibility). */
  onShop?(): void;
  /** Phase F: launch today's Daily Challenge. */
  onDaily?(): void;
  /** Phase F: launch an Album Tour (3-track medley) by id. */
  onTour?(tourId: string): void;
}

/** Phase F game-mode data shown on the title screen. */
export interface TitleModes {
  daily?: DailyChallenge;
  dailyCleared?: boolean;
  dailyBest?: number;
  tours?: readonly AlbumTour[];
}

export class TitleScreen {
  readonly el: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly creditsEl: HTMLElement;
  private tourPicker: HTMLElement | null = null;
  private tourOpener: HTMLElement | null = null;

  constructor(
    highScore: number,
    runs: number,
    private readonly handlers: TitleScreenHandlers,
    credits = 0,
    private readonly modes: TitleModes = {},
  ) {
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
      this.dailyButton(),
      this.tourButton(),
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
    if (this.tourPicker) {
      if (e.key === 'Escape') {
        this.closeTourPicker();
        return true;
      }
      return false; // let Tab/Enter/Space drive the picker buttons natively
    }
    if (e.key.toLowerCase() === 'd' && this.handlers.onDaily && this.modes.daily) {
      this.handlers.onDaily();
      return true;
    }
    if (e.key.toLowerCase() === 'a' && this.handlers.onTour && this.modes.tours?.length) {
      this.openTourPicker();
      return true;
    }
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      this.handlers.onQuickJam();
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- Phase F modes

  private dailyButton(): HTMLElement | null {
    const d = this.modes.daily;
    if (!d || !this.handlers.onDaily) return null;
    const g = getGenre(d.track.parentGenre);
    const dj = CHARACTERS[d.characterId as PlayableCharacterId];
    const muts = d.mutators.map((id) => MUTATOR_MAP[id as MutatorId]).filter((m) => m !== undefined);
    const cleared = !!this.modes.dailyCleared;
    const best = this.modes.dailyBest ?? 0;
    const b = button(
      [
        h(
          'span',
          { class: 'daily-head' },
          h('span', { class: 'daily-title' }, '📅 DAILY CHALLENGE'),
          cleared
            ? h('span', { class: 'daily-badge is-cleared' }, '✓ CLEARED')
            : h('span', { class: 'daily-badge' }, `+${fmtNum(d.creditBonus || 100)}¢`),
        ),
        h('span', { class: 'daily-name' }, `${d.dateStr} · ${d.title}`),
        h(
          'span',
          { class: 'chip-row daily-chips' },
          h('span', { class: 'pill', style: { '--pill-color': g.palette.accent } }, g.name),
          dj ? h('span', { class: 'pill', style: { '--pill-color': dj.accentColor } }, `${dj.icon} ${dj.name}`) : null,
          muts.length
            ? muts.map((m) => h('span', { class: 'pill', style: { '--pill-color': m.color }, attrs: { title: m.description } }, `${m.icon} ${m.name}`))
            : h('span', { class: 'pill', style: { '--pill-color': '#9b9bb8' } }, 'NO MUTATOR'),
        ),
        best > 0 ? h('span', { class: 'daily-best' }, `TODAY'S BEST ${fmtNum(best)}`) : null,
      ],
      () => this.handlers.onDaily?.(),
      `ps1-btn--daily ps1-btn--block${cleared ? ' is-cleared' : ''}`,
      { 'aria-label': `Daily Challenge: ${d.title}${cleared ? ', cleared' : ''}` },
    );
    return b;
  }

  private tourButton(): HTMLElement | null {
    const tours = this.modes.tours ?? [];
    if (!tours.length || !this.handlers.onTour) return null;
    const best = tours.reduce((m, t) => Math.max(m, t.creditBonus), 0);
    return button(
      [h('span', null, '💿 ALBUM TOUR'), h('span', { class: 'tour-btn-sub' }, `${tours.length} × 3-TRACK MEDLEYS · UP TO +${fmtNum(best)}¢`)],
      (ev) => {
        this.tourOpener = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
        this.openTourPicker();
      },
      'ps1-btn--tour ps1-btn--block',
      { 'aria-haspopup': 'dialog' },
    );
  }

  private openTourPicker(): void {
    if (this.tourPicker || !this.handlers.onTour) return;
    const tours = this.modes.tours ?? [];
    const close = button('Back', () => this.closeTourPicker());
    const picker = h(
      'div',
      {
        class: 'modal-backdrop tour-picker',
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Album Tour picker' },
        on: { click: (e) => e.target === picker && this.closeTourPicker() },
      },
      h(
        'div',
        { class: 'ps1-win tour-picker-win' },
        h('div', { class: 'ps1-title' }, '💿 ALBUM TOUR'),
        h('p', { class: 'ps1-sub tour-picker-hint' }, 'Clear 3 tracks back-to-back. Fall once and the tour ends.'),
        h(
          'div',
          { class: 'tour-grid' },
          tours.map((t) =>
            button(
              [
                h('span', { class: 'tour-card-head' }, h('span', { class: 'tour-card-name' }, `${t.icon} ${t.name}`), h('span', { class: 'daily-badge' }, `+${fmtNum(t.creditBonus)}¢`)),
                h('span', { class: 'tour-card-desc' }, t.description),
                h(
                  'span',
                  { class: 'tour-tracklist' },
                  t.tracks.map((tr, i) => h('span', { class: 'tour-track' }, `${i + 1}. ${tr.title} · ${getGenre(tr.parentGenre).name}`)),
                ),
              ],
              () => {
                this.closeTourPicker();
                this.handlers.onTour?.(t.id);
              },
              'tour-card',
              { style: `--tour-accent:${t.accentColor}` },
            ),
          ),
        ),
        h('div', { class: 'modal-actions' }, close),
      ),
    );
    this.tourPicker = picker;
    this.el.appendChild(picker);
    picker.querySelector<HTMLButtonElement>('.tour-card')?.focus({ preventScroll: true });
  }

  private closeTourPicker(): void {
    if (!this.tourPicker) return;
    this.tourPicker.remove();
    this.tourPicker = null;
    this.tourOpener?.focus({ preventScroll: true });
    this.tourOpener = null;
  }
}
