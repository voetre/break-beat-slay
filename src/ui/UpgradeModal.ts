import type { SynergyDefinition } from '../data/synergies';
import type { UpgradeDefinition } from '../types/game';
import { button, h, kbd } from './dom';
import type { PadGlyphs } from './GamepadInput';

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
  /** Optional controller glyphs to display on cards & reroll/banish buttons. */
  padGlyphs?: PadGlyphs;
}

/**
 * Level-up picker: up to 3 "Memory Card / Vinyl Relic" cards.
 * Keys 1/2/3 choose; the modal ignores input for a short grace period so a
 * held attack click doesn't instantly pick a card, and auto-picks after 10s
 * so the music & flow never stay interrupted for long.
 */
export const UNLOCK_DELAY_MS = 750;
export const UPGRADE_TIMEOUT_MS = 10_000;

export class UpgradeModal {
  readonly el: HTMLElement;
  private readonly openedAt = performance.now();
  private done = false;
  private banishMode = false;
  private selectedIndex = 0;
  private armTimer = 0;
  private timeoutTimer = 0;
  private rafId = 0;
  private readonly cards: HTMLButtonElement[];
  private readonly gridEl: HTMLElement | null;
  private readonly banishBtn: HTMLButtonElement | null;
  private readonly subEl: HTMLElement;
  private readonly timerFillEl: HTMLElement;
  private readonly timerLabelEl: HTMLElement;

  constructor(
    private readonly choices: UpgradeDefinition[],
    stacks: Record<string, number>,
    level: number,
    /** `up` is null when no choices exist and the player just continues. */
    private readonly onPick: (up: UpgradeDefinition | null, index: number) => void,
    private readonly extras: UpgradeModalExtras = {},
  ) {
    const padCardGlyphs = extras.padGlyphs ? [extras.padGlyphs.card1, extras.padGlyphs.card2, extras.padGlyphs.card3] : null;
    const cards = choices.slice(0, 3).map((up, i) => {
      const owned = stacks[up.id] ?? 0;
      const rarity = up.rarity.toLowerCase();
      const syn = extras.synergyHints?.[up.id] ?? [];
      const synText = syn.map((s) => `${s.icon} ${s.name}`).join(' + ');
      const padG = padCardGlyphs?.[i];
      const card = h(
        'button',
        {
          class: `relic-card r-${rarity}${syn.length ? ' is-synergy' : ''}`,
          style: syn.length ? { '--syn-color': syn[0].color } : undefined,
          attrs: {
            type: 'button',
            'aria-label': `${i + 1}: ${up.name}, ${up.rarity}. ${up.description}${syn.length ? ` Completes synergy: ${synText}.` : ''}`,
          },
          on: {
            click: () => this.pick(i),
            focus: () => this.selectIndex(i),
            mouseenter: () => this.selectIndex(i),
          },
        },
        syn.length ? h('span', { class: 'rc-synergy' }, `⚡ SYNERGY! ${synText}`) : null,
        h('span', { class: 'rc-key' }, kbd(padG ? `${i + 1} / ${padG}` : String(i + 1))),
        h('span', { class: 'rc-rarity' }, up.rarity),
        h('span', { class: 'rc-label' }, h('span', { class: 'rc-icon', attrs: { 'aria-hidden': 'true' } }, up.icon || '◆'), h('span', { class: 'rc-name' }, up.name)),
        h('span', { class: 'rc-desc' }, up.description),
        h('span', { class: 'rc-stack' }, owned > 0 ? `OWNED ${owned}/${up.maxStacks} → ${owned + 1}` : `NEW · MAX ${up.maxStacks}`),
        h('span', { class: 'rc-teeth', attrs: { 'aria-hidden': 'true' } }),
      );
      return card;
    });

    this.cards = cards;
    this.syncSelected();
    this.gridEl = cards.length > 0 ? h('div', { class: 'upgrade-grid is-arming' }, cards) : null;
    this.subEl = h(
      'p',
      { class: 'ps1-sub', style: 'text-align:center' },
      cards.length > 0 ? 'HOLD ON — READING RELICS…' : 'ALL RELICS MAXED.',
    );
    this.timerFillEl = h('div', { class: 'upgrade-timer-fill', style: 'width:100%' });
    this.timerLabelEl = h('span', { class: 'upgrade-timer-label', attrs: { 'aria-live': 'off' } }, `${(UPGRADE_TIMEOUT_MS / 1000).toFixed(1)}s`);
    const timerWrap = h(
      'div',
      { class: 'upgrade-timer-wrap', attrs: { title: 'Auto-picks a relic when time expires' } },
      h('div', { class: 'upgrade-timer-track' }, this.timerFillEl),
      this.timerLabelEl,
    );
    const banishesLeft = Math.max(0, extras.banishesLeft ?? 0);
    const g = extras.padGlyphs;
    this.banishBtn =
      extras.onBanish && cards.length > 0
        ? button(
            ['🚫 Banish ', kbd(g ? `X / ${g.rb}` : 'X'), ` ×${banishesLeft}`],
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
        timerWrap,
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
                    ['🎲 Reroll ', kbd(g ? `R / ${g.lb}` : 'R'), ` ×${Math.max(0, extras.rerollsLeft ?? 0)}`],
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
      this.armTimer = window.setTimeout(() => {
        if (this.done) return;
        this.gridEl?.classList.remove('is-arming');
        if (g) {
          this.subEl.replaceChildren('Pick a relic: ', kbd(g.card1), ' ', kbd(g.card2), ' ', kbd(g.card3), ' (or ', kbd('1'), ' ', kbd('2'), ' ', kbd('3'), ').');
        } else {
          this.subEl.replaceChildren('Slot a relic into your memory card. Press ', kbd('1'), ' ', kbd('2'), ' or ', kbd('3'), '.');
        }
        cards[0]?.focus({ preventScroll: true });
      }, UNLOCK_DELAY_MS);
    }

    this.timeoutTimer = window.setTimeout(() => {
      this.autoPickOnTimeout();
    }, UPGRADE_TIMEOUT_MS);

    if (typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(this.tickTimer);
    }
  }

  private readonly tickTimer = (): void => {
    this.rafId = 0;
    if (this.done) return;
    const elapsed = Math.max(0, performance.now() - this.openedAt);
    const remainingMs = Math.max(0, UPGRADE_TIMEOUT_MS - elapsed);
    const pct = Math.max(0, Math.min(100, (remainingMs / UPGRADE_TIMEOUT_MS) * 100));
    this.timerFillEl.style.width = `${pct.toFixed(1)}%`;
    this.timerFillEl.classList.toggle('is-urgent', remainingMs <= 3000);
    this.timerLabelEl.classList.toggle('is-urgent', remainingMs <= 3000);
    this.timerLabelEl.textContent = `${(remainingMs / 1000).toFixed(1)}s`;
    if (remainingMs > 0 && typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(this.tickTimer);
    }
  };

  private selectIndex(i: number): void {
    if (i < 0 || i >= this.cards.length) return;
    this.selectedIndex = i;
    this.syncSelected();
  }

  private syncSelected(): void {
    for (let i = 0; i < this.cards.length; i++) {
      const active = i === this.selectedIndex;
      this.cards[i].classList.toggle('is-pad-selected', active);
      if (active) this.cards[i].setAttribute('aria-current', 'true');
      else this.cards[i].removeAttribute('aria-current');
    }
  }

  /** Controller helper: picks a specific card slot directly (respects 750ms grace & banish mode). */
  pickByIndex(index: number): void {
    this.pick(index);
  }

  /** Controller helper: cycles highlighted relic card. */
  moveSelection(delta: number): void {
    if (this.done || this.cards.length === 0) return;
    const len = this.cards.length;
    this.selectedIndex = (this.selectedIndex + delta + len * 4) % len;
    this.syncSelected();
    this.cards[this.selectedIndex]?.focus({ preventScroll: true });
  }

  /** Controller helper: confirms the currently highlighted relic (respects 750ms grace). */
  confirmSelection(): void {
    if (this.done) return;
    if (this.choices.length === 0) {
      this.skip();
      return;
    }
    this.pick(this.selectedIndex);
  }

  /** Controller helper: triggers reroll (respects 750ms grace). */
  triggerReroll(): void {
    this.reroll();
  }

  /** Controller helper: toggles banish mode. */
  triggerBanishToggle(): void {
    this.toggleBanishMode();
  }

  private autoPickOnTimeout(): void {
    if (this.done) return;
    if (this.choices.length === 0) {
      this.skip();
      return;
    }
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const focusedIdx =
      typeof HTMLButtonElement !== 'undefined' && active instanceof HTMLButtonElement
        ? this.cards.indexOf(active)
        : -1;
    const fallback = this.selectedIndex >= 0 && this.selectedIndex < this.choices.length ? this.selectedIndex : 0;
    const idx = focusedIdx >= 0 && focusedIdx < this.choices.length ? focusedIdx : fallback;
    const up = this.choices[idx];
    this.done = true;
    this.cleanupTimers();
    this.onPick(up ?? null, up ? idx : -1);
  }

  private cleanupTimers(): void {
    if (this.armTimer) {
      window.clearTimeout(this.armTimer);
      this.armTimer = 0;
    }
    if (this.timeoutTimer) {
      window.clearTimeout(this.timeoutTimer);
      this.timeoutTimer = 0;
    }
    if (this.rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  destroy(): void {
    this.done = true;
    this.cleanupTimers();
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
    this.cleanupTimers();
    this.extras.onReroll();
  }

  private pick(i: number): void {
    if (this.done || performance.now() - this.openedAt < UNLOCK_DELAY_MS) return;
    const up = this.choices[i];
    if (!up) return;
    this.done = true;
    this.cleanupTimers();
    if (this.banishMode && this.extras.onBanish) {
      this.extras.onBanish(i);
    } else {
      this.onPick(up, i);
    }
  }

  private skip(): void {
    if (this.done) return;
    this.done = true;
    this.cleanupTimers();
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
