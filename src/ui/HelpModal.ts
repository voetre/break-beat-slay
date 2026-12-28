import { button, h, kbd } from './dom';

export interface HelpModalOptions {
  /** Called when the user closes the manual (ESC, H, ?, backdrop click, or Close button). */
  onClose?: () => void;
  /** Optional host element to attach to when using `show()` directly. */
  mount?: HTMLElement;
}

interface RefRow {
  keys: (string | { sep: string })[];
  label: string;
  note?: string;
}

function renderKeySeq(keys: (string | { sep: string })[]): HTMLElement {
  const wrap = h('span', { class: 'help-keys' });
  for (const part of keys) {
    if (typeof part === 'string') {
      const k = kbd(part);
      k.className = 'help-keycap';
      wrap.appendChild(k);
    } else {
      wrap.appendChild(h('span', { class: 'help-key-sep' }, part.sep));
    }
  }
  return wrap;
}

function refRow(row: RefRow): HTMLElement {
  return h(
    'div',
    { class: 'help-row' },
    renderKeySeq(row.keys),
    h(
      'div',
      { class: 'help-row-text' },
      h('span', { class: 'help-row-label' }, row.label),
      row.note ? h('span', { class: 'help-row-note' }, row.note) : null,
    ),
  );
}

function section(title: string, icon: string, accentClass: string, ...body: (Node | null)[]): HTMLElement {
  return h(
    'section',
    { class: `help-section ${accentClass}`.trim() },
    h(
      'header',
      { class: 'help-section-head' },
      h('span', { class: 'help-section-icon', attrs: { 'aria-hidden': 'true' } }, icon),
      h('h3', { class: 'help-section-title' }, title),
    ),
    h('div', { class: 'help-section-body' }, body),
  );
}

function infoBullet(badge: string, badgeCls: string, title: string, desc: string): HTMLElement {
  return h(
    'div',
    { class: 'help-bullet' },
    h('span', { class: `help-pill ${badgeCls}`.trim() }, badge),
    h(
      'div',
      { class: 'help-bullet-text' },
      h('span', { class: 'help-bullet-title' }, title),
      h('span', { class: 'help-bullet-desc' }, desc),
    ),
  );
}

const COMBAT_CONTROLS: RefRow[] = [
  { keys: ['WASD', { sep: '/' }, 'Arrows'], label: 'Move', note: '8-way movement across the arena floor' },
  { keys: ['LMB', { sep: '/' }, 'J'], label: 'Beat-Synced Attack', note: 'Slash toward cursor or aim direction on the pulse' },
  { keys: ['Shift', { sep: '/' }, 'RMB'], label: 'Beat Dash / On-Beat Dash Parry', note: 'Invulnerable burst step; on-beat dash reflects enemy projectiles for bonus Groove & score' },
  { keys: ['Space', { sep: '/' }, 'E'], label: 'Break Burst', note: 'Radial shockwave & projectile clear at 100% Groove' },
];

const HOTKEY_ROWS: RefRow[] = [
  { keys: ['Tab'], label: 'Build / Synergy Drawer', note: 'Inspect active relics, overclocked & 1-away synergies' },
  { keys: ['R'], label: 'Relic Reroll', note: 'Re-roll level-up vinyl choices when rerolls remain' },
  { keys: ['X'], label: 'Relic Banish', note: 'In Level-Up modal, toggles banish mode to seal a relic out of the drop pool for the run' },
  { keys: ['T'], label: 'Tap BPM', note: 'Tap repeatedly on the beat to re-lock live tempo' },
  { keys: ['['], label: 'Offset -10 ms', note: 'Shift beat judgment window earlier' },
  { keys: [']'], label: 'Offset +10 ms', note: 'Shift beat judgment window later' },
  { keys: ['D'], label: 'Daily Challenge', note: 'Title hotkey — same seed, DJ & mutators for everyone' },
  { keys: ['A'], label: 'Album Tours', note: 'Title hotkey — 3-track back-to-back medley run' },
  { keys: ['M'], label: 'Mute Audio', note: 'Toggle music deck & synth mute' },
  { keys: ['H', { sep: '/' }, '?'], label: 'Instruction Manual', note: 'Open or close this quick reference sheet' },
  { keys: ['Esc'], label: 'Close / Pause', note: 'Closes open overlay first, then pauses the run' },
];

/**
 * PS1 Jewel-Case Instruction Manual & Quick Reference modal.
 * Compatible with `KeyModal` (`el`, `handleKey`, `destroy`) and also exposes
 * `show()`, `hide()`, `isOpen()`, and `destroy()` for direct control.
 */
export class HelpModal {
  readonly el: HTMLElement;
  private open = false;
  private destroyed = false;
  private readonly onClose?: () => void;
  private readonly mount?: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;

  constructor(options: HelpModalOptions | (() => void) = {}) {
    if (typeof options === 'function') {
      this.onClose = options;
    } else {
      this.onClose = options.onClose;
      this.mount = options.mount;
    }

    this.closeBtn = button(['Close ', kbd('ESC')], () => this.requestClose(), 'ps1-btn--go help-close-btn');

    const header = h(
      'header',
      { class: 'help-head' },
      h(
        'div',
        { class: 'help-head-left' },
        h(
          'div',
          { class: 'help-jewel-tag' },
          h('span', { class: 'help-slps' }, 'SLPS-01998'),
          h('span', { class: 'help-disc-label' }, 'DISC 1 · MANUAL'),
        ),
        h('h2', { class: 'ps1-title help-title' }, 'INSTRUCTION MANUAL'),
        h('p', { class: 'help-subtitle' }, 'BREAK BEAT SLAY — QUICK REFERENCE & FIELD GUIDE'),
      ),
      h('div', { class: 'disc disc--small disc--vinyl help-disc', attrs: { 'aria-hidden': 'true' } }),
    );

    const leftCol = h(
      'div',
      { class: 'help-col' },
      section(
        'COMBAT & RHYTHM',
        '♪',
        'is-cyan',
        h('div', { class: 'help-list' }, COMBAT_CONTROLS.map(refRow)),
        h(
          'div',
          { class: 'help-timing-grid' },
          h(
            'div',
            { class: 'help-timing-card is-perfect' },
            h('span', { class: 'help-timing-name' }, 'PERFECT'),
            h('span', { class: 'help-timing-mult' }, '1.5× DMG · ++GROOVE'),
            h('span', { class: 'help-timing-desc' }, 'Tight on-beat hit. Max score, streak & heal triggers.'),
          ),
          h(
            'div',
            { class: 'help-timing-card is-good' },
            h('span', { class: 'help-timing-name' }, 'GOOD'),
            h('span', { class: 'help-timing-mult' }, '1.1× DMG · +GROOVE'),
            h('span', { class: 'help-timing-desc' }, 'Solid window. Keeps your combo alive safely.'),
          ),
          h(
            'div',
            { class: 'help-timing-card is-off' },
            h('span', { class: 'help-timing-name' }, 'OFF BEAT'),
            h('span', { class: 'help-timing-mult' }, '0.6× DMG · 0 DMG STRICT'),
            h('span', { class: 'help-timing-desc' }, 'Breaks combo rhythm. Disabled in Strict Beat Mode.'),
          ),
        ),
        h(
          'div',
          { class: 'help-meter-note' },
          infoBullet(
            'D → SSS',
            'is-gold',
            'Style Rank',
            'Chain clean hits & dodges without taking damage to climb D → C → B → A → S → SS → SSS for massive score multipliers.',
          ),
          infoBullet(
            'FEVER',
            'is-magenta',
            'FEVER Overdrive',
            'Sustained on-beat combos ignite FEVER: boosted speed, golden visual overdrive, extra Groove & faster credit payouts.',
          ),
        ),
      ),
      section(
        'ARENA OBJECTS & SYSTEMS',
        '◈',
        'is-green',
        infoBullet(
          'CRATES',
          'is-orange',
          'Vinyl Crates & Boomboxes',
          'Smash destructible crates & boomboxes scattered across the floor for healing vinyl, XP orbs, and bonus Beat Credits.',
        ),
        infoBullet(
          'SHRINE',
          'is-gold',
          'Risk/Reward Beat Shrines',
          'Strike a Beat Shrine with 4 on-beat hits to claim +25¢, instant FEVER, or a free RARE / LEGENDARY relic!',
        ),
        infoBullet(
          'CHEST',
          'is-magenta',
          'Boss Chests',
          'Defeating Mini-Bosses & Final Bosses drops high-value chests packed with credits, XP bursts, and trophy progress.',
        ),
        infoBullet(
          '120',
          'is-cyan',
          '120 Subgenre Modifiers',
          'Every track combines a Parent Genre & Subgenre modifiers that alter enemy speeds, hazards, synth palette, and loot.',
        ),
        infoBullet(
          'SHOP',
          'is-green',
          'Beat Shop & 12 Remix Mutators',
          'Spend Beat Credits (¢) on permanent upgrades, DJ Classes & Trophies. Stack up to 12 Remix Mutators for huge score/¢ bonuses.',
        ),
      ),
    );

    const rightCol = h(
      'div',
      { class: 'help-col' },
      section(
        'HOTKEYS & QUICK CONTROLS',
        '⌨',
        'is-yellow',
        h('div', { class: 'help-list help-list--compact' }, HOTKEY_ROWS.map(refRow)),
      ),
      section(
        'GAMEPAD & MOBILE TOUCH',
        '🎮',
        'is-magenta',
        h(
          'div',
          { class: 'help-pad-grid' },
          h(
            'div',
            { class: 'help-pad-box' },
            h('div', { class: 'help-pad-title' }, 'WEB GAMEPAD'),
            h('ul', { class: 'help-mini-list' },
              h('li', null, h('strong', null, 'Left Stick / D-Pad: '), 'Move & menu nav'),
              h('li', null, h('strong', null, 'Right Stick: '), '360° manual aim'),
              h('li', null, h('strong', null, 'A / RT: '), 'Beat-synced Attack'),
              h('li', null, h('strong', null, 'B / LB: '), 'Beat Dash (back in menus)'),
              h('li', null, h('strong', null, 'X / Y / RB: '), 'Break Burst (100% Groove)'),
              h('li', null, h('strong', null, 'Start: '), 'Pause / Resume / Quick Jam'),
            ),
          ),
          h(
            'div',
            { class: 'help-pad-box' },
            h('div', { class: 'help-pad-title' }, 'MOBILE TOUCH LAYOUT'),
            h('ul', { class: 'help-mini-list' },
              h('li', null, h('strong', null, 'Left Thumb D-Pad: '), 'Move & aim heading'),
              h('li', null, h('strong', null, 'SLASH: '), 'Trigger beat-synced attack'),
              h('li', null, h('strong', null, 'DASH: '), 'Invulnerable beat dash'),
              h('li', null, h('strong', null, 'BREAK: '), 'Release Break Burst at full Groove'),
              h('li', null, h('strong', null, 'Tip: '), 'Use Title → Calibrate Beat if Bluetooth audio lags.'),
            ),
          ),
        ),
      ),
    );

    const footer = h(
      'footer',
      { class: 'help-footer' },
      h(
        'span',
        { class: 'help-footer-hint' },
        'Press ',
        kbd('H'),
        ' / ',
        kbd('?'),
        ' anywhere to toggle · ',
        kbd('ESC'),
        ' to return to action',
      ),
      this.closeBtn,
    );

    const win = h(
      'div',
      { class: 'ps1-win help-win' },
      header,
      h('div', { class: 'help-grid' }, leftCol, rightCol),
      footer,
    );

    this.el = h(
      'div',
      {
        class: 'modal-backdrop help-backdrop',
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Instruction Manual and Quick Reference' },
        on: {
          click: (ev: MouseEvent) => {
            if (ev.target === this.el) this.requestClose();
          },
        },
      },
      win,
    );

    this.open = true;
    window.setTimeout(() => {
      if (!this.destroyed && this.open) this.closeBtn.focus({ preventScroll: true });
    }, 30);
  }

  /** Shows the manual (re-attaching to `mount` when supplied). */
  show(): void {
    if (this.destroyed) return;
    this.open = true;
    this.el.hidden = false;
    this.el.removeAttribute('aria-hidden');
    if (this.mount && !this.el.isConnected) this.mount.appendChild(this.el);
    window.setTimeout(() => {
      if (!this.destroyed && this.open) this.closeBtn.focus({ preventScroll: true });
    }, 30);
  }

  /** Hides the manual without permanently destroying its DOM. */
  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.el.hidden = true;
    this.el.setAttribute('aria-hidden', 'true');
  }

  /** Returns whether the manual is currently open. */
  isOpen(): boolean {
    return this.open && !this.destroyed;
  }

  /** Handles keyboard input while the manual is the active modal. */
  handleKey(e: KeyboardEvent): boolean {
    const key = e.key.toLowerCase();
    if (key === 'escape' || key === 'h' || e.key === '?') {
      this.requestClose();
      return true;
    }
    return false;
  }

  /** Removes the modal element and marks it destroyed. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.open = false;
    this.el.remove();
  }

  private requestClose(): void {
    if (this.onClose) {
      this.onClose();
    } else {
      this.hide();
    }
  }
}
