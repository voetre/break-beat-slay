import type { SynergyDefinition } from '../data/synergies';
import type { UpgradeDefinition } from '../types/game';
import { h } from './dom';
import type { ControllerBrand, PadGlyphs } from './GamepadInput';

export type PadVisualBrand = ControllerBrand | 'keyboard';
export type TriangleSlot = 'top' | 'left' | 'right' | 'bottom';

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
  /** Controller brand or 'keyboard' for SVG face-button & shoulder rendering. */
  padBrand?: PadVisualBrand;
}

/**
 * Level-up picker: A1 Compact Panel ("Pad-Mirror Triangle") with up to 3 relic cards.
 * Top = Unlock 1 (Y / △ / 1), Bottom-Left = Unlock 2 (X / □ / 2), Bottom-Right = Unlock 3 (B / ○ / 3).
 * L1/LB/R = Reroll, R1/RB/X = Banish. No D-pad selection; ignores input for 500ms and auto-picks after 10s.
 */
export const UNLOCK_DELAY_MS = 500;
export const UPGRADE_TIMEOUT_MS = 10_000;

interface FaceBtnSpec {
  label: string;
  fill: string;
  dark: string;
  text: string;
  rim: string;
  kind: 'circle' | 'ps-tri' | 'ps-sq' | 'ps-cir' | 'ps-x' | 'key';
}

const FACE_BUTTONS: Record<PadVisualBrand, Record<TriangleSlot, FaceBtnSpec>> = {
  xbox: {
    top: { label: 'Y', fill: '#eab308', dark: '#854d0e', text: '#111827', rim: '#fef08a', kind: 'circle' },
    left: { label: 'X', fill: '#0284c7', dark: '#075985', text: '#f8fafc', rim: '#7dd3fc', kind: 'circle' },
    right: { label: 'B', fill: '#dc2626', dark: '#7f1d1d', text: '#f8fafc', rim: '#fca5a5', kind: 'circle' },
    bottom: { label: 'A', fill: '#374151', dark: '#1f2937', text: '#6b7280', rim: '#4b5563', kind: 'circle' },
  },
  generic: {
    top: { label: 'Y', fill: '#eab308', dark: '#854d0e', text: '#111827', rim: '#fef08a', kind: 'circle' },
    left: { label: 'X', fill: '#0284c7', dark: '#075985', text: '#f8fafc', rim: '#7dd3fc', kind: 'circle' },
    right: { label: 'B', fill: '#dc2626', dark: '#7f1d1d', text: '#f8fafc', rim: '#fca5a5', kind: 'circle' },
    bottom: { label: 'A', fill: '#374151', dark: '#1f2937', text: '#6b7280', rim: '#4b5563', kind: 'circle' },
  },
  playstation: {
    top: { label: '△', fill: '#1e2433', dark: '#0d1018', text: '#34d399', rim: '#34d399', kind: 'ps-tri' },
    left: { label: '□', fill: '#1e2433', dark: '#0d1018', text: '#f472b6', rim: '#f472b6', kind: 'ps-sq' },
    right: { label: '○', fill: '#1e2433', dark: '#0d1018', text: '#fb7185', rim: '#fb7185', kind: 'ps-cir' },
    bottom: { label: '✕', fill: '#171b26', dark: '#0b0d14', text: '#4b5563', rim: '#374151', kind: 'ps-x' },
  },
  nintendo: {
    top: { label: 'X', fill: '#334155', dark: '#0f172a', text: '#f8fafc', rim: '#94a3b8', kind: 'circle' },
    left: { label: 'Y', fill: '#334155', dark: '#0f172a', text: '#f8fafc', rim: '#94a3b8', kind: 'circle' },
    right: { label: 'A', fill: '#334155', dark: '#0f172a', text: '#f8fafc', rim: '#94a3b8', kind: 'circle' },
    bottom: { label: 'B', fill: '#1e293b', dark: '#0f172a', text: '#64748b', rim: '#475569', kind: 'circle' },
  },
  keyboard: {
    top: { label: '1', fill: '#374151', dark: '#111827', text: '#fde047', rim: '#9ca3af', kind: 'key' },
    left: { label: '2', fill: '#374151', dark: '#111827', text: '#7dd3fc', rim: '#9ca3af', kind: 'key' },
    right: { label: '3', fill: '#374151', dark: '#111827', text: '#fca5a5', rim: '#9ca3af', kind: 'key' },
    bottom: { label: '·', fill: '#1f2937', dark: '#111827', text: '#4b5563', rim: '#374151', kind: 'key' },
  },
};

function makeFaceButtonSvg(slot: TriangleSlot, brand: PadVisualBrand, size: number): string {
  const btn = FACE_BUTTONS[brand][slot];
  if (btn.kind === 'key') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="5" fill="#0d1018"/><rect x="3" y="3" width="26" height="24" rx="4" fill="${btn.fill}" stroke="${btn.rim}" stroke-width="2"/><path d="M6 5 H26" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.5" stroke-linecap="round"/><text x="16" y="20" text-anchor="middle" fill="${btn.text}" font-family="ui-monospace, monospace" font-weight="900" font-size="14">${btn.label}</text></svg>`;
  }
  let innerGlyph = `<text x="16" y="21" text-anchor="middle" fill="${btn.text}" font-family="ui-monospace, monospace" font-weight="900" font-size="15">${btn.label}</text>`;
  if (btn.kind === 'ps-tri') {
    innerGlyph = `<polygon points="16,8 23.5,21.5 8.5,21.5" fill="none" stroke="${btn.text}" stroke-width="2.5" stroke-linejoin="round"/>`;
  } else if (btn.kind === 'ps-sq') {
    innerGlyph = `<rect x="9.5" y="9.5" width="13" height="13" rx="1" fill="none" stroke="${btn.text}" stroke-width="2.5"/>`;
  } else if (btn.kind === 'ps-cir') {
    innerGlyph = `<circle cx="16" cy="16" r="6.8" fill="none" stroke="${btn.text}" stroke-width="2.5"/>`;
  } else if (btn.kind === 'ps-x') {
    innerGlyph = `<path d="M11 11 L21 21 M21 11 L11 21" stroke="${btn.text}" stroke-width="2.5" stroke-linecap="round"/>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="17" r="14" fill="#090b10"/><circle cx="16" cy="15.5" r="13" fill="${btn.dark}" stroke="${btn.rim}" stroke-width="2"/><circle cx="16" cy="14.5" r="10.8" fill="${btn.fill}"/><path d="M9 9.5 A9 9 0 0 1 23 9.5" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.8" stroke-linecap="round"/>${innerGlyph}</svg>`;
}

function makeShoulderSvg(label: string, side: 'left' | 'right'): string {
  const path =
    side === 'left'
      ? 'M3 19 L3 11 Q3 4 14 4 L43 4 Q46 4 46 7 L46 19 Q46 21 44 21 L5 21 Q3 21 3 19 Z'
      : 'M3 19 L3 7 Q3 4 6 4 L35 4 Q46 4 46 11 L46 19 Q46 21 44 21 L5 21 Q3 21 3 19 Z';
  const hi = side === 'left' ? 'M12 7 H41' : 'M8 7 H37';
  return `<svg width="48" height="24" viewBox="0 0 49 24" aria-hidden="true"><path d="${path}" fill="#2a3142" stroke="#9aa6c4" stroke-width="2"/><path d="${hi}" stroke="#ffffff" stroke-opacity="0.3" stroke-width="1.5" stroke-linecap="round"/><text x="24.5" y="16.5" text-anchor="middle" fill="#f8fafc" font-family="ui-monospace, monospace" font-weight="900" font-size="11.5">${label}</text></svg>`;
}

function makeActionIconSvg(kind: 'dice' | 'banish'): string {
  if (kind === 'dice') {
    return `<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2" fill="#fef3c7" stroke="#78350f" stroke-width="1.5"/><circle cx="5.5" cy="5.5" r="1.2" fill="#1e1b4b"/><circle cx="10.5" cy="5.5" r="1.2" fill="#1e1b4b"/><circle cx="8" cy="8" r="1.2" fill="#dc2626"/><circle cx="5.5" cy="10.5" r="1.2" fill="#1e1b4b"/><circle cx="10.5" cy="10.5" r="1.2" fill="#1e1b4b"/></svg>`;
  }
  return `<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="#450a0a" stroke="#f87171" stroke-width="1.8"/><line x1="4.2" y1="11.8" x2="11.8" y2="4.2" stroke="#fca5a5" stroke-width="2" stroke-linecap="round"/></svg>`;
}

function svgBox(cls: string, svgHtml: string): HTMLElement {
  const el = h('span', { class: cls, attrs: { 'aria-hidden': 'true' } });
  el.innerHTML = svgHtml;
  return el;
}

function makeMiniCompass(brand: PadVisualBrand): HTMLElement {
  return h(
    'div',
    { class: 'upgrade-compass', attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'upgrade-compass-ring' }),
    svgBox('compass-btn is-top', makeFaceButtonSvg('top', brand, 21)),
    svgBox('compass-btn is-left', makeFaceButtonSvg('left', brand, 21)),
    svgBox('compass-btn is-right', makeFaceButtonSvg('right', brand, 21)),
    svgBox('compass-btn is-bottom', makeFaceButtonSvg('bottom', brand, 17)),
  );
}

const SLOT_ORDER: TriangleSlot[] = ['top', 'left', 'right'];

function makeRarityParticles(rarity: string, isSynergy: boolean): HTMLElement | null {
  const highTier = rarity === 'legendary' || isSynergy;
  const count = highTier ? 11 : rarity === 'rare' ? 6 : 0;
  if (count === 0) return null;
  const sparks: HTMLElement[] = [];
  for (let idx = 0; idx < count; idx++) {
    const x = 6 + ((idx * 37 + 13) % 88);
    const delay = -(((idx * 7 + 3) % 22) * 0.11);
    const dur = 1.6 + ((idx * 5) % 12) * 0.1;
    const size = 3 + (idx % 3);
    const isStar = highTier && idx % 3 === 0;
    sparks.push(
      h('span', {
        class: `rc-spark${isStar ? ' is-star' : ''}`,
        style: {
          '--x': `${x}%`,
          '--d': `${delay.toFixed(2)}s`,
          '--t': `${dur.toFixed(2)}s`,
          '--s': `${size}px`,
        },
      }),
    );
  }
  return h('span', { class: 'rc-particles', attrs: { 'aria-hidden': 'true' } }, ...sparks);
}

export class UpgradeModal {
  readonly el: HTMLElement;
  private readonly openedAt = performance.now();
  private done = false;
  private banishMode = false;
  private armTimer = 0;
  private timeoutTimer = 0;
  private rafId = 0;
  private readonly brand: PadVisualBrand;
  private readonly winEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly gridEl: HTMLElement | null;
  private readonly banishBtn: HTMLButtonElement | null;
  private readonly banishLabelEl: HTMLElement | null = null;
  private readonly subEl: HTMLElement;
  private readonly timerFillEl: HTMLElement;
  private readonly timerLabelEl: HTMLElement;

  constructor(
    private readonly choices: UpgradeDefinition[],
    stacks: Record<string, number>,
    private readonly level: number,
    /** `up` is null when no choices exist and the player just continues. */
    private readonly onPick: (up: UpgradeDefinition | null, index: number) => void,
    private readonly extras: UpgradeModalExtras = {},
  ) {
    this.brand = extras.padBrand ?? (extras.padGlyphs ? 'xbox' : 'keyboard');
    const g = extras.padGlyphs;
    const cards = choices.slice(0, 3).map((up, i) => {
      const owned = stacks[up.id] ?? 0;
      const rarity = up.rarity.toLowerCase();
      const syn = extras.synergyHints?.[up.id] ?? [];
      const synText = syn.map((s) => `${s.icon} ${s.name}`).join(' + ');
      const slot = SLOT_ORDER[i] ?? 'top';
      const keyLabel = FACE_BUTTONS[this.brand][slot].label;
      return h(
        'button',
        {
          class: `relic-card r-${rarity}${syn.length ? ' is-synergy' : ''}`,
          style: syn.length ? { '--syn-color': syn[0].color } : undefined,
          attrs: {
            type: 'button',
            'aria-label': `${keyLabel}: ${up.name}, ${up.rarity}. ${up.description}${syn.length ? ` Completes synergy: ${synText}.` : ''}`,
          },
          on: { click: () => this.pick(i) },
        },
        makeRarityParticles(rarity, syn.length > 0),
        svgBox('rc-pad-badge', makeFaceButtonSvg(slot, this.brand, 34)),
        syn.length ? h('span', { class: 'rc-synergy' }, `⚡ ${synText}`) : null,
        h(
          'span',
          { class: 'rc-label' },
          h('span', { class: 'rc-icon', attrs: { 'aria-hidden': 'true' } }, up.icon || '◆'),
          h('span', { class: 'rc-name' }, up.name),
        ),
        h('span', { class: 'rc-desc' }, up.description),
        h(
          'span',
          { class: 'rc-footer' },
          h('span', { class: 'rc-rarity' }, up.rarity),
          h('span', { class: 'rc-stack' }, owned > 0 ? `${owned}/${up.maxStacks} → ${owned + 1}` : `NEW · MAX ${up.maxStacks}`),
        ),
      );
    });

    this.titleEl = h('h2', { class: 'ps1-title upgrade-title' }, `★ LEVEL ${level} ★`);
    this.timerFillEl = h('div', { class: 'upgrade-timer-fill', style: 'width:100%' });
    this.timerLabelEl = h('span', { class: 'upgrade-timer-label', attrs: { 'aria-live': 'off' } }, `${(UPGRADE_TIMEOUT_MS / 1000).toFixed(1)}s`);
    const headerBar = h(
      'div',
      { class: 'upgrade-header-bar' },
      this.titleEl,
      h(
        'div',
        { class: 'upgrade-timer-wrap', attrs: { title: 'Auto-picks a relic when time expires' } },
        h('div', { class: 'upgrade-timer-track' }, this.timerFillEl),
        this.timerLabelEl,
      ),
    );

    this.subEl = h(
      'p',
      { class: 'ps1-sub upgrade-sub' },
      cards.length > 0 ? 'HOLD ON — READING RELICS…' : 'ALL RELICS MAXED.',
    );

    const rerollsLeft = Math.max(0, extras.rerollsLeft ?? 0);
    const lbLabel = g ? g.lb : 'R';
    const rerollBtn =
      extras.onReroll && cards.length > 0
        ? h(
            'button',
            {
              class: 'ps1-btn upgrade-shoulder-btn is-reroll',
              attrs: {
                type: 'button',
                ...(rerollsLeft <= 0 ? { disabled: 'true' } : {}),
                'aria-label': `Reroll relics (${lbLabel}), ${rerollsLeft} left`,
              },
              on: { click: () => this.reroll() },
            },
            svgBox('shoulder-svg', makeShoulderSvg(lbLabel, 'left')),
            h(
              'span',
              { class: 'shoulder-meta' },
              svgBox('shoulder-action-icon', makeActionIconSvg('dice')),
              h('span', { class: 'shoulder-text' }, `REROLL ×${rerollsLeft}`),
            ),
          )
        : h('div', { class: 'upgrade-shoulder-spacer', attrs: { 'aria-hidden': 'true' } });

    const banishesLeft = Math.max(0, extras.banishesLeft ?? 0);
    const rbLabel = g ? g.rb : 'X';
    if (extras.onBanish && cards.length > 0) {
      this.banishLabelEl = h('span', { class: 'shoulder-text' }, `BANISH ×${banishesLeft}`);
      this.banishBtn = h(
        'button',
        {
          class: 'ps1-btn upgrade-shoulder-btn is-banish',
          attrs: {
            type: 'button',
            ...(banishesLeft <= 0 ? { disabled: 'true' } : {}),
            'aria-pressed': 'false',
            'aria-label': `Toggle banish mode (${rbLabel}), ${banishesLeft} left`,
          },
          on: { click: () => this.toggleBanishMode() },
        },
        svgBox('shoulder-svg', makeShoulderSvg(rbLabel, 'right')),
        h(
          'span',
          { class: 'shoulder-meta' },
          svgBox('shoulder-action-icon', makeActionIconSvg('banish')),
          this.banishLabelEl,
        ),
      );
    } else {
      this.banishBtn = null;
    }

    const rightShoulder = this.banishBtn ?? h('div', { class: 'upgrade-shoulder-spacer', attrs: { 'aria-hidden': 'true' } });

    this.gridEl =
      cards.length > 0
        ? h(
            'div',
            { class: 'upgrade-triangle is-arming' },
            h(
              'div',
              { class: 'upgrade-row-top' },
              h('div', { class: 'upgrade-shoulder-left' }, rerollBtn),
              h('div', { class: 'upgrade-card-slot' }, cards[0]),
              h('div', { class: 'upgrade-shoulder-right' }, rightShoulder),
            ),
            h(
              'div',
              { class: 'upgrade-row-bottom' },
              cards[1] ? h('div', { class: 'upgrade-card-slot' }, cards[1]) : h('div', { class: 'upgrade-card-spacer' }),
              h('div', { class: 'upgrade-compass-slot' }, makeMiniCompass(this.brand)),
              cards[2] ? h('div', { class: 'upgrade-card-slot' }, cards[2]) : h('div', { class: 'upgrade-card-spacer' }),
            ),
          )
        : null;

    this.winEl = h(
      'div',
      { class: 'ps1-win upgrade-win' },
      headerBar,
      this.subEl,
      this.gridEl
        ? this.gridEl
        : h(
            'div',
            { class: 'empty-state' },
            'ALL RELICS MAXED. +SCORE!',
            h('br'),
            h('button', { class: 'ps1-btn', attrs: { type: 'button' }, on: { click: () => this.skip() } }, 'Continue'),
          ),
    );

    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Choose an upgrade' } },
      this.winEl,
    );

    if (cards.length > 0) {
      this.armTimer = window.setTimeout(() => {
        if (this.done) return;
        this.gridEl?.classList.remove('is-arming');
        this.updatePromptText();
      }, UNLOCK_DELAY_MS);
    }

    this.timeoutTimer = window.setTimeout(() => {
      this.autoPickOnTimeout();
    }, UPGRADE_TIMEOUT_MS);

    if (typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(this.tickTimer);
    }
  }

  private updatePromptText(): void {
    if (this.banishMode) {
      this.subEl.textContent = this.brand === 'keyboard' ? 'PRESS 1 · 2 · 3 OR CLICK TO BANISH' : 'PRESS FACE BUTTON TO BANISH';
      return;
    }
    this.subEl.textContent = this.brand === 'keyboard' ? 'PRESS 1 · 2 · 3 OR CLICK TO PICK' : 'PRESS FACE BUTTON TO PICK';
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

  /** Controller helper: picks a specific card slot directly (respects 750ms grace & banish mode). */
  pickByIndex(index: number): void {
    this.pick(index);
  }

  /** Controller helper: continues when all relics are maxed (0 choices). */
  skipIfEmpty(): void {
    if (this.done || this.choices.length > 0) return;
    this.skip();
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
    const up = this.choices[0];
    this.done = true;
    this.cleanupTimers();
    this.onPick(up ?? null, up ? 0 : -1);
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
    this.winEl.classList.toggle('is-banish-mode', this.banishMode);
    this.gridEl?.classList.toggle('is-banish-mode', this.banishMode);
    this.titleEl.classList.toggle('is-banish', this.banishMode);
    this.titleEl.textContent = this.banishMode ? '🚫 BANISH RELIC' : `★ LEVEL ${this.level} ★`;
    if (this.banishBtn) {
      this.banishBtn.classList.toggle('is-active', this.banishMode);
      this.banishBtn.setAttribute('aria-pressed', String(this.banishMode));
    }
    if (this.banishLabelEl) {
      const left = Math.max(0, this.extras.banishesLeft ?? 0);
      this.banishLabelEl.textContent = this.banishMode ? 'CANCEL' : `BANISH ×${left}`;
    }
    if (performance.now() - this.openedAt >= UNLOCK_DELAY_MS) {
      this.updatePromptText();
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
