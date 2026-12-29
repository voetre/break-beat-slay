/**
 * Web Gamepad API poller + brand detection + dual-rumble haptics + 2D spatial menu nav
 * + PS1-styled on-screen touch controls.
 *
 * Gamepad layout follows the W3C "standard" mapping:
 *   A / X / R1 / R2 → attack · B / L1 / L2 → dash · Y / R3 → break burst
 *   Start → pause · Select/View → tap BPM
 *   Left stick or D-pad → move · Right stick → aim
 *   Menu: D-pad/Stick → 2D spatial nav · A → confirm · B → back · L1/R1 → prev/next tab
 */

import type { GameStateSnapshot, TouchControlsMode } from '../types/game';
import { h } from './dom';

export type ControllerBrand = 'xbox' | 'playstation' | 'nintendo' | 'generic';

export interface PadGlyphs {
  confirm: string;
  back: string;
  attack: string;
  dash: string;
  breakBtn: string;
  pause: string;
  tap: string;
  lb: string;
  rb: string;
  card1: string;
  card2: string;
  card3: string;
}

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
  tapBpmPressed: boolean;
  confirmPressed: boolean;
  backPressed: boolean;
  xPressed: boolean;
  yPressed: boolean;
  tabPrevPressed: boolean;
  tabNextPressed: boolean;
  /** True when any button is pressed or either stick exceeds deadzone. */
  anyInput: boolean;
}

export const GAMEPAD_DEADZONE = 0.2;

/** Standard-mapping button indices. */
export const BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  L1: 4,
  R1: 5,
  L2: 6,
  R2: 7,
  SELECT: 8,
  START: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
} as const;

const EMPTY_FRAME: Readonly<GamepadFrame> = Object.freeze({
  moveX: 0,
  moveY: 0,
  aimAngle: null,
  attackPressed: false,
  dashPressed: false,
  breakPressed: false,
  pausePressed: false,
  tapBpmPressed: false,
  confirmPressed: false,
  backPressed: false,
  xPressed: false,
  yPressed: false,
  tabPrevPressed: false,
  tabNextPressed: false,
  anyInput: false,
});

export function detectControllerBrand(id: string): ControllerBrand {
  const s = id.toLowerCase();
  if (/dualsense|dualshock|playstation|ps4|ps5|054c/.test(s)) return 'playstation';
  if (/nintendo|pro controller|joy-con|switch|057e/.test(s)) return 'nintendo';
  if (/xbox|xinput|045e/.test(s)) return 'xbox';
  return 'generic';
}

export function getPadGlyphs(brand: ControllerBrand): PadGlyphs {
  switch (brand) {
    case 'playstation':
      return {
        confirm: '✕',
        back: '○',
        attack: '✕/□/R1',
        dash: '○/L2/R2',
        breakBtn: '△',
        pause: 'OPT',
        tap: 'SHARE',
        lb: 'L1',
        rb: 'R1',
        card1: '△',
        card2: '□',
        card3: '○',
      };
    case 'nintendo':
      return {
        confirm: 'B',
        back: 'A',
        attack: 'B/Y/R',
        dash: 'A/ZL/ZR',
        breakBtn: 'X',
        pause: '+',
        tap: '-',
        lb: 'L',
        rb: 'R',
        card1: 'X',
        card2: 'Y',
        card3: 'A',
      };
    case 'xbox':
    case 'generic':
    default:
      return {
        confirm: 'A',
        back: 'B',
        attack: 'A/X/RB',
        dash: 'B/LT/RT',
        breakBtn: 'Y',
        pause: 'START',
        tap: 'VIEW',
        lb: 'LB',
        rb: 'RB',
        card1: 'Y',
        card2: 'X',
        card3: 'B',
      };
  }
}

export type RumblePreset = 'perfect' | 'dash' | 'hit' | 'break' | 'bossKill';

export function getRumbleParams(kind: RumblePreset): { strong: number; weak: number; durationMs: number } {
  switch (kind) {
    case 'perfect':
      return { strong: 0.08, weak: 0.22, durationMs: 45 };
    case 'dash':
      return { strong: 0.16, weak: 0.28, durationMs: 65 };
    case 'hit':
      return { strong: 0.65, weak: 0.45, durationMs: 140 };
    case 'break':
      return { strong: 0.7, weak: 0.85, durationMs: 220 };
    case 'bossKill':
      return { strong: 0.85, weak: 0.9, durationMs: 320 };
  }
}

/** 2D spatial focus navigation across rendered UI elements, with edge wrapping. */
export function findNextSpatialFocus(
  current: HTMLElement | null,
  candidates: readonly HTMLElement[],
  dirX: number,
  dirY: number,
): HTMLElement | null {
  if (candidates.length === 0) return null;
  if (!current || !candidates.includes(current)) return candidates[0];

  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  const horizontal = Math.abs(dirX) >= Math.abs(dirY);
  const sign = horizontal ? Math.sign(dirX) : Math.sign(dirY);
  if (sign === 0) return current;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  let wrapCandidate: HTMLElement | null = null;
  let wrapMetric = sign > 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;

  for (const el of candidates) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    const dx = ex - cx;
    const dy = ey - cy;

    const primary = horizontal ? dx * sign : dy * sign;
    const perp = horizontal ? Math.abs(dy) : Math.abs(dx);

    if (primary > 4) {
      const score = primary + perp * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    // Track extreme element along the primary axis (with slight perp tie-break) for clean wrapping
    const pos = horizontal ? ex : ey;
    if ((sign > 0 && pos < wrapMetric) || (sign < 0 && pos > wrapMetric)) {
      wrapMetric = pos;
      wrapCandidate = el;
    }
  }

  return best ?? wrapCandidate ?? current;
}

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
  private triggerTouched = new Map<number, { l2: boolean; r2: boolean }>();
  private eventPads = new Map<number, Gamepad>();
  private wasConnected = false;
  private activeBrand: ControllerBrand = 'generic';
  private activeName = '';
  private activeMapping = '';

  constructor(private readonly deadzone = GAMEPAD_DEADZONE) {}

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
  }

  /** True if any pad was seen on the most recent poll. */
  get connected(): boolean {
    return this.wasConnected;
  }

  get brand(): ControllerBrand {
    return this.activeBrand;
  }

  get padName(): string {
    return this.activeName;
  }

  get mapping(): string {
    return this.activeMapping;
  }

  getStatusSummary(): string {
    if (!this.wasConnected) return 'None detected — press any button on your controller';
    const mode = this.activeMapping === 'standard' ? 'standard' : 'linux-raw';
    const label = this.activeName ? this.activeName.slice(0, 34) : this.activeBrand.toUpperCase();
    return `Connected: ${label} (${mode})`;
  }

  /** Caches a pad delivered by `gamepadconnected` in case `navigator.getGamepads()` lags on reload. */
  onConnected(pad?: Gamepad | null): GamepadFrame {
    if (pad && pad.connected && ((pad.buttons?.length ?? 0) > 0 || (pad.axes?.length ?? 0) > 0)) {
      this.eventPads.set(pad.index, pad);
    }
    return this.poll();
  }

  /** Clears cached state for a disconnected pad index and re-polls. */
  onDisconnected(index?: number): GamepadFrame {
    if (typeof index === 'number') {
      this.eventPads.delete(index);
      this.prev.delete(index);
      this.triggerTouched.delete(index);
    }
    return this.poll();
  }

  /** Clears stale pad state and polls `navigator.getGamepads()` fresh (useful on reload/focus/pageshow). */
  rescan(): GamepadFrame {
    this.prev.clear();
    this.triggerTouched.clear();
    return this.poll();
  }

  /** Reads every connected pad and merges them into a single frame. Call once per rAF. */
  poll(): GamepadFrame {
    if (!GamepadInput.isSupported()) return { ...EMPTY_FRAME };
    let livePads: (Gamepad | null)[];
    try {
      livePads = Array.from(navigator.getGamepads());
    } catch {
      return { ...EMPTY_FRAME }; // blocked by permissions policy
    }

    const merged = new Map<number, Gamepad>();
    for (const pad of livePads) {
      if (!pad) continue;
      if (!pad.connected) {
        this.eventPads.delete(pad.index);
        continue;
      }
      if ((pad.buttons?.length ?? 0) === 0 && (pad.axes?.length ?? 0) === 0) continue;
      this.eventPads.delete(pad.index);
      merged.set(pad.index, pad);
    }
    for (const [idx, pad] of this.eventPads) {
      if (!pad.connected) {
        this.eventPads.delete(idx);
        continue;
      }
      if (!merged.has(idx)) merged.set(idx, pad);
    }

    const out: GamepadFrame = { ...EMPTY_FRAME };
    const seen = new Set<number>();
    let bestAim = 0;

    for (const pad of merged.values()) {
      seen.add(pad.index);
      const isStandard = pad.mapping === 'standard';
      if (seen.size === 1) {
        this.activeBrand = detectControllerBrand(pad.id ?? '');
        this.activeName = pad.id ?? '';
        this.activeMapping = isStandard ? 'standard' : 'linux-raw';
      }

      const prev = this.prev.get(pad.index) ?? [];
      const rawBtns = pad.buttons.map((_, i) => pressed(pad, i));
      const axes = pad.axes ?? [];

      // Normalize buttons & Linux/Firefox raw evdev quirks into 11 canonical slots:
      // 0:A, 1:B, 2:X, 3:Y, 4:L1, 5:R1, 6:L2, 7:R2, 8:SELECT, 9:START, 10:R3
      let l2Pressed = !!rawBtns[BTN.L2];
      let r2Pressed = !!rawBtns[BTN.R2];
      let selectPressed = !!rawBtns[BTN.SELECT];
      let startPressed = !!rawBtns[BTN.START];
      let r3Pressed = !!rawBtns[BTN.R3];

      let aimRawX = axes[2] ?? 0;
      let aimRawY = axes[3] ?? 0;

      let dx = (rawBtns[BTN.RIGHT] ? 1 : 0) - (rawBtns[BTN.LEFT] ? 1 : 0);
      let dy = (rawBtns[BTN.DOWN] ? 1 : 0) - (rawBtns[BTN.UP] ? 1 : 0);

      if (!isStandard) {
        // Firefox/Zen on Linux: right stick is axes[3], axes[4]; L2=axes[2], R2=axes[5]
        if (axes.length >= 5) {
          aimRawX = axes[3] ?? 0;
          aimRawY = axes[4] ?? 0;
        }
        // On raw 11-button xpad, buttons[6]/[7] are SELECT/START, not L2/R2
        if (pad.buttons.length <= 12) {
          l2Pressed = false;
          r2Pressed = false;
          selectPressed = !!rawBtns[6];
          startPressed = !!rawBtns[7];
          r3Pressed = !!rawBtns[10];
        }
        if (axes.length >= 6) {
          const touched = this.triggerTouched.get(pad.index) ?? { l2: false, r2: false };
          const l2Ax = axes[2] ?? 0;
          const r2Ax = axes[5] ?? 0;
          if (Math.abs(l2Ax) > 0.05) touched.l2 = true;
          if (Math.abs(r2Ax) > 0.05) touched.r2 = true;
          this.triggerTouched.set(pad.index, touched);
          l2Pressed ||= touched.l2 && l2Ax > 0.15;
          r2Pressed ||= touched.r2 && r2Ax > 0.15;
        }
        // Linux evdev D-pad hat on axes[6], axes[7]
        if (axes.length > 6 && dx === 0) {
          const ax6 = axes[6] ?? 0;
          dx = (ax6 > 0.5 ? 1 : 0) - (ax6 < -0.5 ? 1 : 0);
        }
        if (axes.length > 7 && dy === 0) {
          const ax7 = axes[7] ?? 0;
          dy = (ax7 > 0.5 ? 1 : 0) - (ax7 < -0.5 ? 1 : 0);
        }
      }

      const norm = [
        !!rawBtns[BTN.A],
        !!rawBtns[BTN.B],
        !!rawBtns[BTN.X],
        !!rawBtns[BTN.Y],
        !!rawBtns[BTN.L1],
        !!rawBtns[BTN.R1],
        l2Pressed,
        r2Pressed,
        selectPressed,
        startPressed,
        r3Pressed,
      ];
      const edge = (indices: readonly number[]): boolean => indices.some((i) => norm[i] && !prev[i]);

      // Movement: left stick, D-pad wins when held (digital precision).
      const stick = applyDeadzone(axes[0] ?? 0, axes[1] ?? 0, this.deadzone);
      let mx = stick.x;
      let my = stick.y;
      if (dx !== 0 || dy !== 0) {
        mx = dx;
        my = dy;
      }
      if (Math.hypot(mx, my) > Math.hypot(out.moveX, out.moveY)) {
        out.moveX = mx;
        out.moveY = my;
      }

      // Aim: right stick (strongest pad wins).
      const aim = applyDeadzone(aimRawX, aimRawY, this.deadzone);
      if (aim.mag > bestAim) {
        bestAim = aim.mag;
        out.aimAngle = Math.atan2(aim.y, aim.x);
      }

      out.attackPressed ||= edge([0, 2, 5]); // A, X, R1
      out.dashPressed ||= edge([1, 4, 6, 7]); // B, L1, L2, R2
      out.breakPressed ||= edge([3, 10]); // Y, R3
      out.pausePressed ||= edge([9]); // START
      out.tapBpmPressed ||= edge([8]); // SELECT
      out.confirmPressed ||= edge([0]); // A
      out.backPressed ||= edge([1]); // B
      out.xPressed ||= edge([2]); // X
      out.yPressed ||= edge([3]); // Y
      out.tabPrevPressed ||= edge([4]); // L1
      out.tabNextPressed ||= edge([5]); // R1
      out.anyInput ||= stick.mag > 0 || aim.mag > 0 || dx !== 0 || dy !== 0 || norm.some(Boolean);
      this.prev.set(pad.index, norm);
    }

    for (const idx of [...this.prev.keys()]) {
      if (!seen.has(idx)) {
        this.prev.delete(idx);
        this.triggerTouched.delete(idx);
      }
    }
    this.wasConnected = seen.size > 0;
    if (!this.wasConnected) {
      this.activeBrand = 'generic';
      this.activeName = '';
      this.activeMapping = '';
    }
    return out;
  }

  /** Fires a dual-rumble haptic pulse on connected gamepads (safe no-op if unsupported). */
  rumble(strong: number, weak: number, durationMs: number): void {
    if (!GamepadInput.isSupported()) return;
    let pads: (Gamepad | null)[];
    try {
      pads = Array.from(navigator.getGamepads());
    } catch {
      return;
    }
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const actuator = (pad as Gamepad & {
        vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> | unknown };
      }).vibrationActuator;
      if (actuator && typeof actuator.playEffect === 'function') {
        try {
          void Promise.resolve(
            actuator.playEffect('dual-rumble', {
              startDelay: 0,
              duration: Math.max(10, Math.round(durationMs)),
              weakMagnitude: Math.max(0, Math.min(1, weak)),
              strongMagnitude: Math.max(0, Math.min(1, strong)),
            }),
          ).catch(() => {});
        } catch {
          // ignore browser/driver errors
        }
      }
    }
  }

  /** Fires a named haptic preset. */
  rumblePreset(kind: RumblePreset): void {
    const p = getRumbleParams(kind);
    this.rumble(p.strong, p.weak, p.durationMs);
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
  onTapBpm?: () => void;
  onBuild?: () => void;
  onFullscreen?: () => void;
}

/**
 * Ergonomic GBA-styled phone/tablet touch overlay:
 * - Left floating analog thumbstick zone (snaps under thumb anywhere in bottom-left)
 * - Right rhythm action cluster (beat-pulsing SLASH with optional drag-aim, DASH cooldown,
 *   BREAK with live Groove % fill, plus compact TAP BPM & BUILD utility pills).
 */
export class TouchControls {
  readonly el: HTMLElement;
  private readonly moveZone: HTMLElement;
  private readonly pad: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly arrows: { up: HTMLElement; down: HTMLElement; left: HTMLElement; right: HTMLElement };
  private readonly atkBtn: HTMLButtonElement;
  private readonly dashBtn: HTMLButtonElement;
  private readonly breakBtn: HTMLButtonElement;
  private readonly breakPctEl: HTMLElement;
  private moveX = 0;
  private moveY = 0;
  private padPointer: number | null = null;
  private padOriginX = 0;
  private padOriginY = 0;
  private atkPointer: number | null = null;
  private atkOriginX = 0;
  private atkOriginY = 0;
  private aimAngle: number | null = null;
  private hapticsEnabled = true;
  private lastGroovePct = -1;
  private lastDashCooldown = false;
  private lastBeatPulse = -1;

  /** True on touch-first devices (phones / tablets). */
  static isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const coarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const anyCoarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(any-pointer: coarse)').matches;
    const hasTouch =
      'ontouchstart' in window || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0);
    const mobileUA =
      typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent ?? '');
    return coarse || (anyCoarse && hasTouch) || mobileUA;
  }

  /** Whether touch controls should mount/display for the current setting mode. */
  static shouldShow(mode: TouchControlsMode = 'auto', seenTouch = false): boolean {
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return seenTouch || TouchControls.isTouchDevice();
  }

  constructor(private readonly handlers: TouchControlHandlers) {
    this.knob = h('div', { class: 'touch-knob' });
    this.arrows = {
      up: h('span', { class: 'touch-dpad-arrow is-up' }, '▲'),
      down: h('span', { class: 'touch-dpad-arrow is-down' }, '▼'),
      left: h('span', { class: 'touch-dpad-arrow is-left' }, '◀'),
      right: h('span', { class: 'touch-dpad-arrow is-right' }, '▶'),
    };
    this.pad = h(
      'div',
      { class: 'touch-dpad', attrs: { role: 'group', 'aria-label': 'Movement pad' } },
      this.arrows.up,
      this.arrows.down,
      this.arrows.left,
      this.arrows.right,
      this.knob,
    );
    this.moveZone = h(
      'div',
      { class: 'touch-move-zone', attrs: { 'aria-label': 'Floating thumbstick zone' } },
      this.pad,
    );
    this.moveZone.addEventListener('pointerdown', this.onPadDown);
    this.moveZone.addEventListener('pointermove', this.onPadMove);
    this.moveZone.addEventListener('pointerup', this.onPadUp);
    this.moveZone.addEventListener('pointercancel', this.onPadUp);
    this.moveZone.addEventListener('lostpointercapture', this.onPadUp);

    this.breakPctEl = h('span', { class: 'touch-btn-sub' }, '0%');
    this.breakBtn = h(
      'button',
      { class: 'touch-btn is-break', attrs: { type: 'button', 'aria-label': 'Break burst' } },
      h('span', { class: 'touch-btn-lbl' }, 'BRK'),
      this.breakPctEl,
    );
    this.bindAction(this.breakBtn, () => {
      this.vibrate(24);
      this.handlers.onBreak();
    });

    this.dashBtn = h(
      'button',
      { class: 'touch-btn is-dash', attrs: { type: 'button', 'aria-label': 'Dash' } },
      h('span', { class: 'touch-btn-lbl' }, 'DASH'),
    );
    this.bindAction(this.dashBtn, () => {
      this.vibrate(14);
      this.handlers.onDash();
    });

    this.atkBtn = h(
      'button',
      { class: 'touch-btn is-atk', attrs: { type: 'button', 'aria-label': 'Slash on beat' } },
      h('span', { class: 'touch-btn-lbl' }, 'SLASH'),
    );
    this.atkBtn.addEventListener('pointerdown', this.onAtkDown);
    this.atkBtn.addEventListener('pointermove', this.onAtkMove);
    this.atkBtn.addEventListener('pointerup', this.onAtkUp);
    this.atkBtn.addEventListener('pointercancel', this.onAtkUp);
    this.atkBtn.addEventListener('lostpointercapture', this.onAtkUp);

    const utilButtons: HTMLElement[] = [];
    if (handlers.onTapBpm) {
      const tapBtn = h(
        'button',
        { class: 'touch-util-btn', attrs: { type: 'button', 'aria-label': 'Tap BPM' } },
        'TAP',
      );
      this.bindAction(tapBtn, () => {
        this.vibrate(6);
        handlers.onTapBpm?.();
      });
      utilButtons.push(tapBtn);
    }
    if (handlers.onBuild) {
      const buildBtn = h(
        'button',
        { class: 'touch-util-btn', attrs: { type: 'button', 'aria-label': 'Toggle build drawer' } },
        'BUILD',
      );
      this.bindAction(buildBtn, () => {
        this.vibrate(6);
        handlers.onBuild?.();
      });
      utilButtons.push(buildBtn);
    }
    if (handlers.onFullscreen) {
      const fsBtn = h(
        'button',
        { class: 'touch-util-btn touch-util-fs', attrs: { type: 'button', 'aria-label': 'Toggle fullscreen' } },
        '⛶',
      );
      this.bindAction(fsBtn, () => {
        this.vibrate(6);
        handlers.onFullscreen?.();
      });
      utilButtons.push(fsBtn);
    }

    const rightChildren: HTMLElement[] = [];
    if (utilButtons.length > 0) {
      rightChildren.push(h('div', { class: 'touch-util-row' }, utilButtons));
    }
    rightChildren.push(h('div', { class: 'touch-actions' }, this.breakBtn, this.dashBtn, this.atkBtn));

    this.el = h(
      'div',
      { class: 'touch-controls', attrs: { 'aria-hidden': 'false' } },
      this.moveZone,
      h('div', { class: 'touch-right' }, rightChildren),
    );
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.setVisible(false);
  }

  /** Current analog direction (-1..1 each axis). */
  getMove(): { x: number; y: number } {
    return { x: this.moveX, y: this.moveY };
  }

  /** Optional twin-stick aim angle from dragging the SLASH button >16px. */
  getAimAngle(): number | null {
    return this.aimAngle;
  }

  /** True while a finger is on the movement pad. */
  isSteering(): boolean {
    return this.padPointer !== null;
  }

  isVisible(): boolean {
    return !this.el.hidden;
  }

  setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  /** Syncs beat pulse, dash cooldown, and Break/Groove readiness from snapshot. */
  updateState(snap: GameStateSnapshot): void {
    if (this.el.hidden) return;
    const groovePct = Math.max(0, Math.min(100, Math.round(snap.player.groove)));
    if (groovePct !== this.lastGroovePct) {
      this.lastGroovePct = groovePct;
      this.breakBtn.style.setProperty('--groove-pct', `${groovePct}%`);
      this.breakPctEl.textContent = groovePct >= 100 ? 'READY!' : `${groovePct}%`;
      this.breakBtn.classList.toggle('is-ready', groovePct >= 100);
    }
    const onCooldown = snap.player.dashCooldown > 0.05;
    if (onCooldown !== this.lastDashCooldown) {
      this.lastDashCooldown = onCooldown;
      this.dashBtn.classList.toggle('is-cooldown', onCooldown);
    }
    const pulse = Math.max(0, Math.min(1, Math.round(Math.pow(1 - (snap.beatProgress ?? 0), 3) * 20) / 20));
    if (pulse !== this.lastBeatPulse) {
      this.lastBeatPulse = pulse;
      this.atkBtn.style.setProperty('--beat-pulse', String(pulse));
    }
  }

  setVisible(visible: boolean): void {
    this.el.hidden = !visible;
    if (!visible) {
      this.release();
      this.releaseAtk();
    }
  }

  destroy(): void {
    this.release();
    this.releaseAtk();
    this.el.remove();
  }

  private vibrate(ms: number): void {
    if (!this.hapticsEnabled || typeof navigator === 'undefined') return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* unsupported */
    }
  }

  private bindAction(b: HTMLButtonElement, fire: () => void): void {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); // fire on touch-down for tight beat timing; no ghost click
      b.classList.add('is-down');
      fire();
    });
    const up = (): void => b.classList.remove('is-down');
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
  }

  private readonly onAtkDown = (e: PointerEvent): void => {
    e.preventDefault();
    this.atkBtn.classList.add('is-down');
    this.atkPointer = e.pointerId;
    this.atkOriginX = e.clientX;
    this.atkOriginY = e.clientY;
    this.aimAngle = null;
    try {
      this.atkBtn.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events */
    }
    this.vibrate(8);
    this.handlers.onAttack();
  };

  private readonly onAtkMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.atkPointer) return;
    e.preventDefault();
    const dx = e.clientX - this.atkOriginX;
    const dy = e.clientY - this.atkOriginY;
    this.aimAngle = Math.hypot(dx, dy) > 16 ? Math.atan2(dy, dx) : null;
  };

  private readonly onAtkUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.atkPointer) return;
    this.releaseAtk();
  };

  private releaseAtk(): void {
    if (this.atkPointer !== null) {
      try {
        this.atkBtn.releasePointerCapture(this.atkPointer);
      } catch {
        /* already released */
      }
    }
    this.atkPointer = null;
    this.aimAngle = null;
    this.atkBtn.classList.remove('is-down');
  }

  private readonly onPadDown = (e: PointerEvent): void => {
    if (this.padPointer !== null) return;
    e.preventDefault();
    this.padPointer = e.pointerId;
    try {
      this.moveZone.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events */
    }
    // Snap the floating pad under the thumb inside the bottom-left zone
    const zr = this.moveZone.getBoundingClientRect();
    const pr = this.pad.getBoundingClientRect();
    const padHalf = Math.max(24, (pr.width || 112) / 2);
    if (zr.width > 0 && zr.height > 0) {
      const lx = Math.max(padHalf, Math.min(zr.width - padHalf, e.clientX - zr.left));
      const ly = Math.max(padHalf, Math.min(zr.height - padHalf, e.clientY - zr.top));
      this.pad.style.left = `${lx.toFixed(1)}px`;
      this.pad.style.top = `${ly.toFixed(1)}px`;
      this.pad.style.bottom = 'auto';
      this.padOriginX = zr.left + lx;
      this.padOriginY = zr.top + ly;
    } else {
      this.padOriginX = e.clientX;
      this.padOriginY = e.clientY;
    }
    this.pad.classList.add('is-floating');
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
    const radius = Math.max(1, (r.width || 112) / 2);
    const nx = (e.clientX - this.padOriginX) / radius;
    const ny = (e.clientY - this.padOriginY) / radius;
    const v = applyDeadzone(Math.max(-1.5, Math.min(1.5, nx)), Math.max(-1.5, Math.min(1.5, ny)), 0.16);
    this.moveX = v.x;
    this.moveY = v.y;
    const travel = Math.min(34, radius * 0.56);
    this.knob.style.transform = `translate(calc(-50% + ${(v.x * travel).toFixed(1)}px), calc(-50% + ${(v.y * travel).toFixed(1)}px))`;
    this.arrows.up.classList.toggle('is-lit', v.y < -0.35);
    this.arrows.down.classList.toggle('is-lit', v.y > 0.35);
    this.arrows.left.classList.toggle('is-lit', v.x < -0.35);
    this.arrows.right.classList.toggle('is-lit', v.x > 0.35);
    this.pad.classList.add('is-active');
  }

  private release(): void {
    if (this.padPointer !== null) {
      try {
        this.moveZone.releasePointerCapture(this.padPointer);
      } catch {
        /* already released */
      }
    }
    this.padPointer = null;
    this.moveX = 0;
    this.moveY = 0;
    this.knob.style.transform = '';
    this.pad.style.left = '';
    this.pad.style.top = '';
    this.pad.style.bottom = '';
    this.arrows.up.classList.remove('is-lit');
    this.arrows.down.classList.remove('is-lit');
    this.arrows.left.classList.remove('is-lit');
    this.arrows.right.classList.remove('is-lit');
    this.pad.classList.remove('is-active', 'is-floating');
  }
}
