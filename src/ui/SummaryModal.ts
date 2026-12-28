import { SYNERGIES } from '../data/synergies';
import type { TrophyDef } from '../data/trophies';
import type { RunSummary } from '../types/game';
import { getGenre, getSubgenre } from './adapters';
import { button, fmtNum, fmtTime, h, kbd } from './dom';

export interface SummaryHandlers {
  onReplay(): void;
  onNewTrack(): void;
  onTitle(): void;
  /** Offered after a victory: keep playing in endless ENCORE mode. */
  onEncore?: () => void;
  /** Album Tour: continue to the next track of the medley. */
  onNextTrack?: () => void;
}

/** Album Tour medley progress line shown on the summary. */
export interface TourProgress {
  tourName: string;
  /** 1-based index of the track that just ended. */
  track: number;
  total: number;
  /** All tracks cleared (bonus paid). */
  complete?: boolean;
  /** The tour ended on a loss. */
  failed?: boolean;
  /** Credits awarded for completing the tour. */
  bonus?: number;
  /** Running score across the medley. */
  tourScore?: number;
}

/** Playlist run progress line shown on the summary. */
export interface PlaylistProgress {
  name: string;
  /** 1-based index of the song that just ended. */
  track: number;
  total: number;
  /** Running score across the playlist. */
  playlistScore: number;
  /** All songs cleared. */
  complete?: boolean;
  /** The playlist run ended on a loss. */
  failed?: boolean;
}

export interface SummaryExtras {
  /** Trophies unlocked by this run. */
  newTrophies?: TrophyDef[];
  /** Beat Credits balance after payout. */
  totalCredits?: number;
  /** Credits paid out for this run (defaults to run.creditsEarned). */
  creditsPaid?: number;
  /** Phase F: Daily Challenge badge, e.g. `DAILY CLEARED +100¢!`. */
  dailyBadge?: string;
  /** Phase F: Album Tour progress (`TRACK 1/3`, `NEXT TRACK →`, `TOUR COMPLETE +200¢!`). */
  tourProgress?: TourProgress;
  /** Playlist run progress (`SONG 1/5 CLEARED`, `PLAYLIST COMPLETE!`). */
  playlistProgress?: PlaylistProgress;
  /** Optional shareable challenge URL for copying this run configuration. */
  challengeUrl?: string;
}

function tourLine(t: TourProgress): string {
  if (t.complete) return `TOUR COMPLETE${t.bonus ? ` +${fmtNum(t.bonus)}¢` : ''}!`;
  if (t.failed) return `TOUR ENDED ON TRACK ${t.track}/${t.total}`;
  return `TRACK ${t.track}/${t.total} CLEARED`;
}

function playlistLine(p: PlaylistProgress): string {
  if (p.complete) return 'PLAYLIST COMPLETE!';
  if (p.failed) return `PLAYLIST ENDED ON SONG ${p.track}/${p.total}`;
  return `SONG ${p.track}/${p.total} CLEARED`;
}

function grade(acc: number, victory: boolean): string {
  if (!victory) return acc >= 85 ? 'B' : acc >= 65 ? 'C' : 'D';
  return acc >= 95 ? 'S' : acc >= 85 ? 'A' : acc >= 70 ? 'B' : 'C';
}

export class SummaryModal {
  readonly el: HTMLElement;
  private readonly victory: boolean;
  private readonly canAdvance: boolean;
  private copyResetTimer = 0;

  constructor(run: RunSummary, isNewBest: boolean, private readonly handlers: SummaryHandlers, extras: SummaryExtras = {}) {
    this.victory = run.victory;
    const tour = extras.tourProgress;
    const playlist = extras.playlistProgress;
    const isPlaylistAdvance = !!(run.victory && handlers.onNextTrack && playlist && !playlist.complete && !playlist.failed);
    const isTourAdvance = !!(run.victory && handlers.onNextTrack && tour && !tour.complete && !tour.failed);
    this.canAdvance = isPlaylistAdvance || isTourAdvance;
    const credits = extras.creditsPaid ?? run.creditsEarned;
    const synergies = (run.synergies ?? []).map((id) => SYNERGIES.find((s) => s.id === id)).filter((s) => s !== undefined);
    const trophies = extras.newTrophies ?? [];
    const trophyBonus = trophies.reduce((n, t) => n + t.creditReward, 0);
    const g = getGenre(run.parentGenre);
    const acc = Math.max(0, Math.min(100, run.accuracyPct));
    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': run.victory ? 'Victory' : 'Game over' } },
      h(
        'div',
        { class: 'ps1-win', style: 'width:min(100%,640px)' },
        h('div', { class: `summary-banner ${run.victory ? 'is-win' : 'is-loss'}` }, run.victory ? 'TRACK CLEARED!' : 'GAME OVER'),
        extras.dailyBadge || tour || playlist
          ? h(
              'div',
              { class: 'mode-badges' },
              extras.dailyBadge ? h('span', { class: `mode-badge is-daily${run.victory ? ' is-win' : ''}` }, `📅 ${extras.dailyBadge}`) : null,
              tour
                ? h(
                    'span',
                    { class: `mode-badge is-tour${tour.complete ? ' is-complete' : ''}${tour.failed ? ' is-failed' : ''}` },
                    `💿 ${tour.tourName} · ${tourLine(tour)}`,
                  )
                : null,
              tour?.tourScore !== undefined ? h('span', { class: 'mode-badge is-sub' }, `TOUR SCORE ${fmtNum(tour.tourScore)}`) : null,
              playlist
                ? h(
                    'span',
                    { class: `mode-badge is-playlist${playlist.complete ? ' is-complete' : ''}${playlist.failed ? ' is-failed' : ''}` },
                    `🎧 ${playlist.name} · ${playlistLine(playlist)}`,
                  )
                : null,
              playlist ? h('span', { class: 'mode-badge is-sub' }, `PLAYLIST SCORE ${fmtNum(playlist.playlistScore)}`) : null,
            )
          : null,
        h(
          'div',
          { class: 'track-preview ps1-inset', style: 'margin-bottom:12px' },
          h('div', { class: 'grade', attrs: { 'aria-label': `Grade ${grade(acc, run.victory)}` } }, grade(acc, run.victory)),
          h(
            'div',
            { class: 'meta' },
            h('div', { class: 't' }, run.trackTitle),
            h(
              'div',
              { class: 'chip-row', style: 'margin-top:6px' },
              h('span', { class: 'pill', style: { '--pill-color': g.palette.accent } }, g.name),
              run.subgenres.map((s) => {
                const m = getSubgenre(s);
                return h('span', { class: 'pill', style: { '--pill-color': m?.colorTint ?? '#ccc' } }, m?.name ?? s);
              }),
            ),
          ),
        ),
        h(
          'div',
          { class: 'stat-grid' },
          stat('SCORE', fmtNum(run.score), isNewBest),
          stat('ACCURACY', `${acc.toFixed(1)}%`),
          stat('MAX COMBO', `x${run.maxCombo}`),
          stat('KILLS', fmtNum(run.kills)),
          stat('PARRIES', fmtNum(run.parries ?? 0)),
          stat('LEVEL', `${run.levelReached}`),
          stat('TIME', fmtTime(run.durationSec)),
          run.peakStyleRank ? stat('PEAK STYLE', run.peakStyleRank) : null,
          credits !== undefined ? stat('BEAT CREDITS', `+¢${fmtNum(credits)}`) : null,
        ),
        credits !== undefined
          ? h(
              'div',
              { class: 'credit-payout ps1-inset' },
              h('span', { class: 'credit-pill' }, `+¢ ${fmtNum(credits + trophyBonus)}`),
              trophyBonus > 0 ? h('span', { class: 'ps1-sub' }, ` (incl. ¢${fmtNum(trophyBonus)} trophy rewards)`) : null,
              extras.totalCredits !== undefined ? h('span', { class: 'ps1-sub' }, ` · BALANCE ¢ ${fmtNum(extras.totalCredits)}`) : null,
              run.mutators && run.mutators.length > 0 ? h('span', { class: 'ps1-sub' }, ` · ${run.mutators.length} MUTATOR${run.mutators.length === 1 ? '' : 'S'}`) : null,
            )
          : null,
        synergies.length > 0
          ? h(
              'div',
              { class: 'summary-section' },
              h('div', { class: 'shop-label' }, 'OVERCLOCKED SYNERGIES'),
              h('div', { class: 'chip-row' }, synergies.map((s) => h('span', { class: 'pill', style: { '--pill-color': s.color }, attrs: { title: s.bonusDescription } }, `${s.icon} ${s.name}`))),
            )
          : null,
        trophies.length > 0
          ? h(
              'div',
              { class: 'summary-section' },
              h('div', { class: 'shop-label' }, '🏆 NEW TROPHIES'),
              h(
                'div',
                { class: 'chip-row' },
                trophies.map((t) => h('span', { class: 'pill trophy-pill', style: { '--pill-color': t.color }, attrs: { title: t.description } }, `${t.icon} ${t.name} · ${t.tier} · +¢${t.creditReward}`)),
              ),
            )
          : null,
        isNewBest ? h('p', { class: 'press-start', style: 'text-align:center;margin:14px 0 0' }, '★ NEW HIGH SCORE SAVED TO MEMORY CARD ★') : null,
        extras.challengeUrl ? this.buildShareButton(extras.challengeUrl) : null,
        h(
          'div',
          { class: 'modal-actions' },
          button('Title', () => handlers.onTitle()),
          run.victory && handlers.onEncore ? button(['Encore ', kbd('E')], () => handlers.onEncore?.(), 'ps1-btn--danger') : null,
          button(['New Track ', kbd('N')], () => handlers.onNewTrack(), this.canAdvance ? '' : 'ps1-btn--primary'),
          button(['Replay ', kbd('R')], () => handlers.onReplay(), this.canAdvance ? '' : 'ps1-btn--go'),
          this.canAdvance
            ? button(
                isPlaylistAdvance ? ['⏭️ NEXT SONG (KEEP BUILD) ', kbd('→')] : ['NEXT TRACK → ', kbd('→')],
                () => handlers.onNextTrack?.(),
                'ps1-btn--go ps1-btn--next',
              )
            : null,
        ),
      ),
    );
    window.setTimeout(() => this.el.querySelector<HTMLButtonElement>('.ps1-btn--go')?.focus({ preventScroll: true }), 400);
  }

  private buildShareButton(challengeUrl: string): HTMLElement {
    const label = h('span', null, '🔗 COPY CHALLENGE LINK');
    const btn = button(
      [label],
      () => {
        void this.copyChallengeUrl(challengeUrl).then((ok) => {
          if (!ok) return;
          if (this.copyResetTimer) {
            window.clearTimeout(this.copyResetTimer);
          }
          btn.classList.add('is-copied');
          label.textContent = '✓ COPIED!';
          this.copyResetTimer = window.setTimeout(() => {
            this.copyResetTimer = 0;
            btn.classList.remove('is-copied');
            label.textContent = '🔗 COPY CHALLENGE LINK';
          }, 1800);
        });
      },
      'ps1-btn--share ps1-btn--block',
      { 'aria-label': 'Copy challenge link to clipboard' },
    );
    return h('div', { class: 'summary-share-row' }, btn);
  }

  private async copyChallengeUrl(url: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(url);
        return true;
      } catch {
        // Fall back to hidden textarea copy below.
      }
    }
    if (typeof document === 'undefined' || !document.body) return false;
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    let ok = false;
    try {
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, url.length);
      ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    } catch {
      ok = false;
    } finally {
      ta.remove();
    }
    return ok;
  }

  handleKey(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if (this.canAdvance && k === 'arrowright') this.handlers.onNextTrack?.();
    else if (k === 'r') this.handlers.onReplay();
    else if (k === 'n') this.handlers.onNewTrack();
    else if (k === 'e' && this.victory && this.handlers.onEncore) this.handlers.onEncore();
    else if (k === 'escape') this.handlers.onTitle();
    else return false;
    return true;
  }
}

function stat(k: string, v: string, best = false): HTMLElement {
  return h('div', { class: 'stat ps1-inset' }, h('div', { class: 'k' }, k), h('div', { class: `v${best ? ' is-best' : ''}` }, v));
}
