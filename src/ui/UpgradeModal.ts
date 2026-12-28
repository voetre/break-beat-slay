import type { UpgradeDefinition } from '../types/game';
import { h, kbd } from './dom';

/**
 * Level-up picker: up to 3 "Memory Card / Vinyl Relic" cards.
 * Keys 1/2/3 choose; the modal ignores input for a short grace period so a
 * held attack click doesn't instantly pick a card.
 */
export class UpgradeModal {
  readonly el: HTMLElement;
  private readonly openedAt = performance.now();
  private done = false;

  constructor(
    private readonly choices: UpgradeDefinition[],
    stacks: Record<string, number>,
    level: number,
    /** `up` is null when no choices exist and the player just continues. */
    private readonly onPick: (up: UpgradeDefinition | null, index: number) => void,
  ) {
    const cards = choices.slice(0, 3).map((up, i) => {
      const owned = stacks[up.id] ?? 0;
      const rarity = up.rarity.toLowerCase();
      const card = h(
        'button',
        {
          class: `relic-card r-${rarity}`,
          attrs: { type: 'button', 'aria-label': `${i + 1}: ${up.name}, ${up.rarity}. ${up.description}` },
          on: { click: () => this.pick(i) },
        },
        h('span', { class: 'rc-key' }, kbd(String(i + 1))),
        h('span', { class: 'rc-rarity' }, up.rarity),
        h('span', { class: 'rc-label' }, h('span', { class: 'rc-icon', attrs: { 'aria-hidden': 'true' } }, up.icon || '◆'), h('span', { class: 'rc-name' }, up.name)),
        h('span', { class: 'rc-desc' }, up.description),
        h('span', { class: 'rc-stack' }, owned > 0 ? `OWNED ${owned}/${up.maxStacks} → ${owned + 1}` : `NEW · MAX ${up.maxStacks}`),
        h('span', { class: 'rc-teeth', attrs: { 'aria-hidden': 'true' } }),
      );
      return card;
    });

    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Choose an upgrade' } },
      h(
        'div',
        { class: 'ps1-win' },
        h('h2', { class: 'ps1-title', style: 'text-align:center;font-size:16px' }, `★ LEVEL ${level} ★`),
        h('p', { class: 'ps1-sub', style: 'text-align:center' }, 'Slot a relic into your memory card. Press ', kbd('1'), ' ', kbd('2'), ' or ', kbd('3'), '.'),
        cards.length > 0
          ? h('div', { class: 'upgrade-grid' }, cards)
          : h('div', { class: 'empty-state' }, 'ALL RELICS MAXED. +SCORE!', h('br'), h('button', { class: 'ps1-btn', attrs: { type: 'button' }, on: { click: () => this.skip() } }, 'Continue')),
      ),
    );
    window.setTimeout(() => cards[0]?.focus({ preventScroll: true }), 260);
  }

  private pick(i: number): void {
    if (this.done || performance.now() - this.openedAt < 250) return;
    const up = this.choices[i];
    if (!up) return;
    this.done = true;
    this.onPick(up, i);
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
    if (this.choices.length === 0 && (e.key === 'Enter' || e.key === ' ')) {
      this.skip();
      return true;
    }
    return false;
  }
}
