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
}

export interface SummaryExtras {
  /** Trophies unlocked by this run. */
  newTrophies?: TrophyDef[];
  /** Beat Credits balance after payout. */
  totalCredits?: number;
  /** Credits paid out for this run (defaults to run.creditsEarned). */
  creditsPaid?: number;
}

function grade(acc: number, victory: boolean): string {
  if (!victory) return acc >= 85 ? 'B' : acc >= 65 ? 'C' : 'D';
  return acc >= 95 ? 'S' : acc >= 85 ? 'A' : acc >= 70 ? 'B' : 'C';
}

export class SummaryModal {
  readonly el: HTMLElement;
  private readonly victory: boolean;

  constructor(run: RunSummary, isNewBest: boolean, private readonly handlers: SummaryHandlers, extras: SummaryExtras = {}) {
    this.victory = run.victory;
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
        h(
          'div',
          { class: 'modal-actions' },
          button('Title', () => handlers.onTitle()),
          run.victory && handlers.onEncore ? button(['Encore ', kbd('E')], () => handlers.onEncore?.(), 'ps1-btn--danger') : null,
          button(['New Track ', kbd('N')], () => handlers.onNewTrack(), 'ps1-btn--primary'),
          button(['Replay ', kbd('R')], () => handlers.onReplay(), 'ps1-btn--go'),
        ),
      ),
    );
    window.setTimeout(() => this.el.querySelector<HTMLButtonElement>('.ps1-btn--go')?.focus({ preventScroll: true }), 400);
  }

  handleKey(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if (k === 'r') this.handlers.onReplay();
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
