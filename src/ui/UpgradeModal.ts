import type { SynergyDefinition } from '../data/synergies';
import type { UpgradeDefinition } from '../types/game';
import { button, h, kbd } from './dom';

export interface UpgradeModalExtras {
  /** Remaining Relic Reroll charges. */
  rerollsLeft?: number;
  /** Requests a reroll (R). Omit to hide the button. */
  onReroll?: () => void;
  /** Remaining Relic Banish charges. */
  banishesLeft?: number;
  /** Requests banishing card at `index` (X toggles banish mode). Omit to hide the button. */
  onBanish?: (index: number) => void;
  /** Synergies each choice would newly complete, keyed by upgrade id. */
  synergyHints?: Record<string, SynergyDefinition[]>;
}

/**
 * Level-up picker: up to 3 "Memory Card / Vinyl Relic" cards.
 * Keys 1/2/3 choose; the modal ignores input for a short grace period so a
 * held attack click doesn't instantly pick a card.
 */
const UNLOCK_DELAY_MS = 750;

export class UpgradeModal {
  readonly el: HTMLElement;
  private readonly openedAt = performance.now();
  private done = false;
  private banishMode = false;
  private readonly gridEl: HTMLElement | null;
  private readonly banishBtn: HTMLButtonElement | null;
  private readonly subEl: HTMLElement;

  constructor(
    private readonly choices: UpgradeDefinition[],
    stacks: Record<string, number>,
    level: number,
    /** `up` is null when no choices exist and the player just continues. */
    private readonly onPick: (up: UpgradeDefinition | null, index: number) => void,
    private readonly extras: UpgradeModalExtras = {},
  ) {
    const cards = choices.slice(0, 3).map((up, i) => {
      const owned = stacks[up.id] ?? 0;
      const rarity = up.rarity.toLowerCase();
      const syn = extras.synergyHints?.[up.id] ?? [];
      const synText = syn.map((s) => `${s.icon} ${s.name}`).join(' + ');
      const card = h(
        'button',
        {
          class: `relic-card r-${rarity}${syn.length ? ' is-synergy' : ''}`,
          style: syn.length ? { '--syn-color': syn[0].color } : undefined,
          attrs: {
            type: 'button',
            'aria-label': `${i + 1}: ${up.name}, ${up.rarity}. ${up.description}${syn.length ? ` Completes synergy: ${synText}.` : ''}`,
          },
          on: { click: () => this.pick(i) },
        },
        syn.length ? h('span', { class: 'rc-synergy' }, `⚡ SYNERGY! ${synText}`) : null,
        h('span', { class: 'rc-key' }, kbd(String(i + 1))),
        h('span', { class: 'rc-rarity' }, up.rarity),
        h('span', { class: 'rc-label' }, h('span', { class: 'rc-icon', attrs: { 'aria-hidden': 'true' } }, up.icon || '◆'), h('span', { class: 'rc-name' }, up.name)),
        h('span', { class: 'rc-desc' }, up.description),
        h('span', { class: 'rc-stack' }, owned > 0 ? `OWNED ${owned}/${up.maxStacks} → ${owned + 1}` : `NEW · MAX ${up.maxStacks}`),
        h('span', { class: 'rc-teeth', attrs: { 'aria-hidden': 'true' } }),
      );
      return card;
    });

    this.gridEl = cards.length > 0 ? h('div', { class: 'upgrade-grid is-arming' }, cards) : null;
    this.subEl = h(
      'p',
      { class: 'ps1-sub', style: 'text-align:center' },
      cards.length > 0 ? 'HOLD ON — READING RELICS…' : 'ALL RELICS MAXED.',
    );
    const banishesLeft = Math.max(0, extras.banishesLeft ?? 0);
    this.banishBtn =
      extras.onBanish && cards.length > 0
        ? button(
            ['🚫 Banish ', kbd('X'), ` ×${banishesLeft}`],
            () => this.toggleBanishMode(),
            'ps1-btn--banish',
            {
              disabled: banishesLeft <= 0,
              'aria-pressed': 'false',
              'aria-label': `Toggle banish mode, ${banishesLeft} left`,
            },
          )
        : null;

    const showActionRow = cards.length > 0 && Boolean(extras.onReroll || this.banishBtn);

    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Choose an upgrade' } },
      h(
        'div',
        { class: 'ps1-win' },
        h('h2', { class: 'ps1-title', style: 'text-align:center;font-size:16px' }, `★ LEVEL ${level} ★`),
        this.subEl,
        this.gridEl
          ? this.gridEl
          : h('div', { class: 'empty-state' }, 'ALL RELICS MAXED. +SCORE!', h('br'), h('button', { class: 'ps1-btn', attrs: { type: 'button' }, on: { click: () => this.skip() } }, 'Continue')),
        showActionRow
          ? h(
              'div',
              { class: 'modal-actions reroll-row' },
              extras.onReroll
                ? button(
                    ['🎲 Reroll ', kbd('R'), ` ×${Math.max(0, extras.rerollsLeft ?? 0)}`],
                    () => this.reroll(),
                    (extras.rerollsLeft ?? 0) > 0 ? 'ps1-btn--shop' : '',
                    { disabled: (extras.rerollsLeft ?? 0) <= 0, 'aria-label': `Reroll relics, ${extras.rerollsLeft ?? 0} left` },
                  )
                : null,
              this.banishBtn,
            )
          : null,
      ),
    );
    if (cards.length > 0) {
      window.setTimeout(() => {
        if (this.done) return;
        this.gridEl?.classList.remove('is-arming');
        this.subEl.replaceChildren('Slot a relic into your memory card. Press ', kbd('1'), ' ', kbd('2'), ' or ', kbd('3'), '.');
        cards[0]?.focus({ preventScroll: true });
      }, UNLOCK_DELAY_MS);
    }
  }

  private toggleBanishMode(): void {
    if (this.done || !this.extras.onBanish || (this.extras.banishesLeft ?? 0) <= 0) return;
    this.banishMode = !this.banishMode;
    this.gridEl?.classList.toggle('is-banish-mode', this.banishMode);
    if (this.banishBtn) {
      this.banishBtn.classList.toggle('is-active', this.banishMode);
      this.banishBtn.setAttribute('aria-pressed', String(this.banishMode));
    }
  }

  private reroll(): void {
    if (this.done || (this.extras.rerollsLeft ?? 0) <= 0 || !this.extras.onReroll) return;
    if (performance.now() - this.openedAt < UNLOCK_DELAY_MS) return;
    this.done = true;
    this.extras.onReroll();
  }

  private pick(i: number): void {
    if (this.done || performance.now() - this.openedAt < UNLOCK_DELAY_MS) return;
    const up = this.choices[i];
    if (!up) return;
    this.done = true;
    if (this.banishMode && this.extras.onBanish) {
      this.extras.onBanish(i);
    } else {
      this.onPick(up, i);
    }
  }

  private skip(): void {
    if (this.done) return;
    this.done = true;
    this.onPick(null, -1);
  }

  handleKey(e: KeyboardEvent): boolean {
    const n = Number(e.key);
    if (n >= 1 && n <= 3) {
      this.pick(n - 1);
      return true;
    }
    if (e.key.toLowerCase() === 'r' && this.extras.onReroll) {
      this.reroll();
      return true;
    }
    if (e.key.toLowerCase() === 'x' && this.extras.onBanish && (this.extras.banishesLeft ?? 0) > 0) {
      this.toggleBanishMode();
      return true;
    }
    if (this.choices.length === 0 && (e.key === 'Enter' || e.key === ' ')) {
      this.skip();
      return true;
    }
    return false;
  }
}
