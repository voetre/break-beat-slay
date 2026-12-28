/**
 * Phase F input: Web Gamepad API poller + PS1-styled on-screen touch controls.
 *
 * Gamepad layout follows the W3C "standard" mapping:
 *   A / X / R1 → attack · B / L1 → dash · Y → break burst · Start → pause
 *   Left stick or D-pad → move · Right stick → aim
 */

import { h } from './dom';

export interface GamepadFrame {
  /** -1..1, deadzone-filtered and rescaled. */
  moveX: number;
  moveY: number;
  /** Radians from the right stick, or null when it is centred. */
  aimAngle: number | null;
  /** Edge-triggered: true only on the frame the button went down. */
  attackPressed: boolean;
  dashPressed: boolean;
  breakPressed: boolean;
  pausePressed: boolean;
}

export const GAMEPAD_DEADZONE = 0.2;

/** Standard-mapping button indices. */
const BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  L1: 4,
  R1: 5,
  START: 9,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
} as const;

const ATTACK_BUTTONS = [BTN.A, BTN.X, BTN.R1];
const DASH_BUTTONS = [BTN.B, BTN.L1];
const BREAK_BUTTONS = [BTN.Y];
const PAUSE_BUTTONS = [BTN.START];

const EMPTY_FRAME: Readonly<GamepadFrame> = Object.freeze({
  moveX: 0,
  moveY: 0,
  aimAngle: null,
  attackPressed: false,
  dashPressed: false,
  breakPressed: false,
  pausePressed: false,
});

/** Radial deadzone with rescale so motion starts smoothly at the deadzone edge. */
export function applyDeadzone(x: number, y: number, deadzone = GAMEPAD_DEADZONE): { x: number; y: number; mag: number } {
  const fx = Number.isFinite(x) ? x : 0;
  const fy = Number.isFinite(y) ? y : 0;
  const len = Math.hypot(fx, fy);
  if (len <= deadzone) return { x: 0, y: 0, mag: 0 };
  const mag = Math.min(1, (len - deadzone) / (1 - deadzone));
  return { x: (fx / len) * mag, y: (fy / len) * mag, mag };
}

function pressed(pad: Gamepad, i: number): boolean {
  const b = pad.buttons[i];
  return !!b && (b.pressed || b.value > 0.5);
}

export class GamepadInput {
  private prev = new Map<number, boolean[]>();
  private wasConnected = false;

  constructor(private readonly deadzone = GAMEPAD_DEADZONE) {}

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
  }

  /** True if any pad was seen on the most recent poll. */
  get connected(): boolean {
    return this.wasConnected;
  }

  /** Reads every connected pad and merges them into a single frame. Call once per rAF. */
  poll(): GamepadFrame {
    if (!GamepadInput.isSupported()) return { ...EMPTY_FRAME };
    let pads: (Gamepad | null)[];
    try {
      pads = Array.from(navigator.getGamepads());
    } catch {
      return { ...EMPTY_FRAME }; // blocked by permissions policy
    }

    const out: GamepadFrame = { ...EMPTY_FRAME };
    const seen = new Set<number>();
    let bestAim = 0;

    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      seen.add(pad.index);
      const prev = this.prev.get(pad.index) ?? [];
      const now = pad.buttons.map((_, i) => pressed(pad, i));
      const edge = (ids: readonly number[]): boolean => ids.some((i) => now[i] && !prev[i]);

      // Movement: left stick, D-pad wins when held (digital precision).
      const stick = applyDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, this.deadzone);
      let mx = stick.x;
      let my = stick.y;
      const dx = (now[BTN.RIGHT] ? 1 : 0) - (now[BTN.LEFT] ? 1 : 0);
      const dy = (now[BTN.DOWN] ? 1 : 0) - (now[BTN.UP] ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        mx = dx;
        my = dy;
      }
      if (Math.hypot(mx, my) > Math.hypot(out.moveX, out.moveY)) {
        out.moveX = mx;
        out.moveY = my;
      }

      // Aim: right stick (strongest pad wins).
      const aim = applyDeadzone(pad.axes[2] ?? 0, pad.axes[3] ?? 0, this.deadzone);
      if (aim.mag > bestAim) {
        bestAim = aim.mag;
        out.aimAngle = Math.atan2(aim.y, aim.x);
      }

      out.attackPressed ||= edge(ATTACK_BUTTONS);
      out.dashPressed ||= edge(DASH_BUTTONS);
      out.breakPressed ||= edge(BREAK_BUTTONS);
      out.pausePressed ||= edge(PAUSE_BUTTONS);
      this.prev.set(pad.index, now);
    }

    for (const idx of [...this.prev.keys()]) if (!seen.has(idx)) this.prev.delete(idx);
    this.wasConnected = seen.size > 0;
    return out;
  }

  /** Forget held-button state (e.g. after a modal swallowed the press). */
  reset(): void {
    this.prev.clear();
  }
}

/* -------------------------------------------------------------------------- */
/* Touch controls                                                             */
/* -------------------------------------------------------------------------- */

export interface TouchControlHandlers {
  onAttack(): void;
  onDash(): void;
  onBreak(): void;
}

/**
 * Minimal translucent PS1 touch overlay: an analog D-PAD on the left and
 * ATK / DASH / BREAK buttons on the right. Only mounts on coarse-pointer touch devices.
 */
export class TouchControls {
  readonly el: HTMLElement;
  private readonly pad: HTMLElement;
  private readonly knob: HTMLElement;
  private moveX = 0;
  private moveY = 0;
  private padPointer: number | null = null;

  /** True on touch-first devices (phones / tablets) — never on desktop mice. */
  static shouldShow(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const touch = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
    return coarse && touch;
  }

  constructor(private readonly handlers: TouchControlHandlers) {
    this.knob = h('div', { class: 'touch-knob' });
    this.pad = h(
      'div',
      { class: 'touch-dpad', attrs: { role: 'group', 'aria-label': 'Movement pad' } },
      h('span', { class: 'touch-dpad-arrow is-up' }, '▲'),
      h('span', { class: 'touch-dpad-arrow is-down' }, '▼'),
      h('span', { class: 'touch-dpad-arrow is-left' }, '◀'),
      h('span', { class: 'touch-dpad-arrow is-right' }, '▶'),
      h('span', { class: 'touch-dpad-label' }, 'D-PAD'),
      this.knob,
    );
    this.pad.addEventListener('pointerdown', this.onPadDown);
    this.pad.addEventListener('pointermove', this.onPadMove);
    this.pad.addEventListener('pointerup', this.onPadUp);
    this.pad.addEventListener('pointercancel', this.onPadUp);
    this.pad.addEventListener('lostpointercapture', this.onPadUp);

    this.el = h(
      'div',
      { class: 'touch-controls', attrs: { 'aria-hidden': 'false' } },
      this.pad,
      h(
        'div',
        { class: 'touch-actions' },
        this.action('BREAK', 'is-break', () => this.handlers.onBreak()),
        this.action('DASH', 'is-dash', () => this.handlers.onDash()),
        this.action('ATK', 'is-atk', () => this.handlers.onAttack()),
      ),
    );
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.setVisible(false);
  }

  /** Current analog direction (-1..1 each axis). */
  getMove(): { x: number; y: number } {
    return { x: this.moveX, y: this.moveY };
  }

  /** True while a finger is on the D-PAD. */
  isSteering(): boolean {
    return this.padPointer !== null;
  }

  setVisible(visible: boolean): void {
    this.el.hidden = !visible;
    if (!visible) this.release();
  }

  destroy(): void {
    this.release();
    this.el.remove();
  }

  private action(label: string, cls: string, fire: () => void): HTMLButtonElement {
    const b = h('button', { class: `touch-btn ${cls}`, attrs: { type: 'button', 'aria-label': label } }, label);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); // fire on touch-down for tight beat timing; no ghost click
      b.classList.add('is-down');
      fire();
    });
    const up = (): void => b.classList.remove('is-down');
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
    return b;
  }

  private readonly onPadDown = (e: PointerEvent): void => {
    if (this.padPointer !== null) return;
    e.preventDefault();
    this.padPointer = e.pointerId;
    try {
      this.pad.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events */
    }
    this.steer(e);
  };

  private readonly onPadMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.padPointer) return;
    e.preventDefault();
    this.steer(e);
  };

  private readonly onPadUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.padPointer) return;
    this.release();
  };

  private steer(e: PointerEvent): void {
    const r = this.pad.getBoundingClientRect();
    const radius = Math.max(1, r.width / 2);
    const nx = (e.clientX - (r.left + r.width / 2)) / radius;
    const ny = (e.clientY - (r.top + r.height / 2)) / radius;
    const v = applyDeadzone(Math.max(-1.5, Math.min(1.5, nx)), Math.max(-1.5, Math.min(1.5, ny)), 0.18);
    this.moveX = v.x;
    this.moveY = v.y;
    this.knob.style.transform = `translate(calc(-50% + ${(v.x * 32).toFixed(1)}px), calc(-50% + ${(v.y * 32).toFixed(1)}px))`;
    this.pad.classList.add('is-active');
  }

  private release(): void {
    if (this.padPointer !== null) {
      try {
        this.pad.releasePointerCapture(this.padPointer);
      } catch {
        /* already released */
      }
    }
    this.padPointer = null;
    this.moveX = 0;
    this.moveY = 0;
    this.knob.style.transform = '';
    this.pad.classList.remove('is-active');
  }
}
