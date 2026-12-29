import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyDeadzone,
  BTN,
  detectControllerBrand,
  findNextSpatialFocus,
  GamepadInput,
  getPadGlyphs,
  getRumbleParams,
  TouchControls,
} from '../src/ui/GamepadInput';

function makePad(overrides: {
  id?: string;
  index?: number;
  connected?: boolean;
  axes?: number[];
  pressed?: number[];
  values?: Record<number, number>;
  playEffect?: ReturnType<typeof vi.fn>;
} = {}): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, i) => {
    const val = overrides.values?.[i] ?? (overrides.pressed?.includes(i) ? 1 : 0);
    return { pressed: val > 0.5, touched: val > 0, value: val } as GamepadButton;
  });
  return {
    id: overrides.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)',
    index: overrides.index ?? 0,
    connected: overrides.connected ?? true,
    mapping: 'standard',
    axes: overrides.axes ?? [0, 0, 0, 0],
    buttons,
    timestamp: 0,
    hapticActuators: [],
    vibrationActuator: overrides.playEffect ? { playEffect: overrides.playEffect } : undefined,
  } as unknown as Gamepad;
}

describe('Controller support (GamepadInput)', () => {
  const origGetGamepads = navigator.getGamepads;

  afterEach(() => {
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: origGetGamepads,
    });
  });

  it('detects controller brands and returns matching glyphs', () => {
    expect(detectControllerBrand('DualSense Wireless Controller (054c)')).toBe('playstation');
    expect(detectControllerBrand('Nintendo Switch Pro Controller (057e)')).toBe('nintendo');
    expect(detectControllerBrand('Xbox Series X Controller (045e)')).toBe('xbox');
    expect(detectControllerBrand('Generic USB Pad')).toBe('generic');

    expect(getPadGlyphs('playstation').confirm).toBe('✕');
    expect(getPadGlyphs('playstation').attack).toBe('✕/□/R1');
    expect(getPadGlyphs('playstation').dash).toBe('○/L2/R2');
    expect(getPadGlyphs('playstation').card1).toBe('△');
    expect(getPadGlyphs('playstation').card2).toBe('□');
    expect(getPadGlyphs('playstation').card3).toBe('○');
    expect(getPadGlyphs('nintendo').confirm).toBe('B');
    expect(getPadGlyphs('xbox').attack).toBe('A/X/RB');
    expect(getPadGlyphs('xbox').dash).toBe('B/LT/RT');
    expect(getPadGlyphs('xbox').card1).toBe('Y');
    expect(getPadGlyphs('xbox').card2).toBe('X');
    expect(getPadGlyphs('xbox').card3).toBe('B');
  });

  it('applies radial deadzone and rescales smoothly', () => {
    expect(applyDeadzone(0.1, 0.1)).toEqual({ x: 0, y: 0, mag: 0 });
    const full = applyDeadzone(1, 0);
    expect(full.x).toBeCloseTo(1, 5);
    expect(full.mag).toBeCloseTo(1, 5);
    const mid = applyDeadzone(0.6, 0, 0.2);
    expect(mid.x).toBeCloseTo(0.5, 5);
  });

  it('polls L2/R2 triggers, SELECT tap BPM, L1/R1 tabs, and edge-triggers once per press', () => {
    let pads: (Gamepad | null)[] = [];
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => pads,
    });

    const gp = new GamepadInput();
    pads = [makePad({ values: { [BTN.R2]: 0.85, [BTN.L2]: 0.75 }, pressed: [BTN.SELECT, BTN.L1, BTN.R1, BTN.A, BTN.B, BTN.X, BTN.Y] })];
    const f1 = gp.poll();
    expect(gp.connected).toBe(true);
    expect(gp.brand).toBe('xbox');
    expect(f1.attackPressed).toBe(true); // A & X
    expect(f1.dashPressed).toBe(true); // L2 & R2 & B
    expect(f1.tapBpmPressed).toBe(true);
    expect(f1.tabPrevPressed).toBe(true);
    expect(f1.tabNextPressed).toBe(true);
    expect(f1.confirmPressed).toBe(true);
    expect(f1.backPressed).toBe(true);
    expect(f1.xPressed).toBe(true);
    expect(f1.yPressed).toBe(true);
    expect(f1.anyInput).toBe(true);

    // R2 alone on a fresh poll fires dashPressed and NOT attackPressed
    const gp2 = new GamepadInput();
    pads = [makePad({ values: { [BTN.R2]: 0.9 } })];
    const fR2 = gp2.poll();
    expect(fR2.dashPressed).toBe(true);
    expect(fR2.attackPressed).toBe(false);

    // Holding same buttons on next frame does not re-fire edge triggers
    const f2 = gp.poll();
    expect(f2.attackPressed).toBe(false);
    expect(f2.dashPressed).toBe(false);
    expect(f2.tapBpmPressed).toBe(false);
    expect(f2.anyInput).toBe(true);
  });

  it('fires dual-rumble haptics safely when supported', () => {
    const playEffect = vi.fn().mockResolvedValue('complete');
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [makePad({ playEffect })],
    });

    const gp = new GamepadInput();
    gp.rumblePreset('hit');
    const expected = getRumbleParams('hit');
    expect(playEffect).toHaveBeenCalledWith('dual-rumble', {
      startDelay: 0,
      duration: expected.durationMs,
      weakMagnitude: expected.weak,
      strongMagnitude: expected.strong,
    });
  });

  it('navigates 2D UI grids spatially and wraps around edges', () => {
    const mkBtn = (left: number, top: number): HTMLElement =>
      ({
        getBoundingClientRect: () => ({ left, top, width: 80, height: 40, right: left + 80, bottom: top + 40 }),
      }) as unknown as HTMLElement;

    const a1 = mkBtn(0, 0);
    const a2 = mkBtn(100, 0);
    const a3 = mkBtn(200, 0);
    const b1 = mkBtn(0, 60);
    const b2 = mkBtn(100, 60);
    const b3 = mkBtn(200, 60);
    const all = [a1, a2, a3, b1, b2, b3];

    expect(findNextSpatialFocus(a1, all, 1, 0)).toBe(a2);
    expect(findNextSpatialFocus(a2, all, 0, 1)).toBe(b2);
    expect(findNextSpatialFocus(b2, all, -1, 0)).toBe(b1);
    expect(findNextSpatialFocus(a3, all, 1, 0)).toBe(a1); // wraps horizontally
  });

  it('supports Firefox/Zen Linux raw mapping (axes d-pad, resting -1 triggers, xpad buttons)', () => {
    let pads: (Gamepad | null)[] = [];
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => pads,
    });

    const gp = new GamepadInput();
    // Raw Linux pad: 11 buttons, 8 axes, resting triggers at -1.0 on axes[2] and axes[5]
    pads = [
      {
        id: '045e-02fd-Xbox Wireless Controller',
        index: 0,
        connected: true,
        mapping: '',
        axes: [0, 0, -1, 0, 0, -1, 0, 0],
        buttons: Array.from({ length: 11 }, () => ({ pressed: false, touched: false, value: 0 })),
      } as unknown as Gamepad,
    ];

    const idle = gp.poll();
    expect(gp.connected).toBe(true);
    expect(gp.mapping).toBe('linux-raw');
    expect(idle.aimAngle).toBeNull();
    expect(idle.attackPressed).toBe(false);
    expect(idle.dashPressed).toBe(false);
    expect(idle.anyInput).toBe(false);

    // Move D-pad on axes[6]/axes[7], aim on axes[3]/axes[4], squeeze R2 on axes[5], press xpad START=7 & SELECT=6
    const buttons = Array.from({ length: 11 }, (_, i) => ({
      pressed: i === 6 || i === 7,
      touched: i === 6 || i === 7,
      value: i === 6 || i === 7 ? 1 : 0,
    }));
    pads = [
      {
        id: '045e-02fd-Xbox Wireless Controller',
        index: 0,
        connected: true,
        mapping: '',
        axes: [0, 0, -1, 1, 0, 0.85, -1, 1],
        buttons,
      } as unknown as Gamepad,
    ];

    const active = gp.poll();
    expect(active.moveX).toBe(-1);
    expect(active.moveY).toBe(1);
    expect(active.aimAngle).toBeCloseTo(0, 5);
    expect(active.attackPressed).toBe(false);
    expect(active.dashPressed).toBe(true); // R2 trigger on axes[5] now dashes
    expect(active.tapBpmPressed).toBe(true);
    expect(active.pausePressed).toBe(true);
    expect(active.anyInput).toBe(true);
  });

  it('ignores ghost HID devices, caches gamepadconnected pads, and rescans cleanly', () => {
    let pads: (Gamepad | null)[] = [
      {
        id: 'Ghost HID Sensor',
        index: 0,
        connected: true,
        mapping: '',
        axes: [],
        buttons: [],
      } as unknown as Gamepad,
    ];
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => pads,
    });

    const gp = new GamepadInput();
    gp.poll();
    expect(gp.connected).toBe(false);

    // onConnected caches a pad even before navigator.getGamepads() exposes it
    const eventPad = makePad({ index: 1, pressed: [BTN.A] });
    const fConn = gp.onConnected(eventPad);
    expect(gp.connected).toBe(true);
    expect(gp.brand).toBe('xbox');
    expect(fConn.attackPressed).toBe(true);

    // onDisconnected clears it cleanly
    gp.onDisconnected(1);
    expect(gp.connected).toBe(false);

    // rescan() detects an already-connected controller immediately on reload
    pads = [makePad({ index: 0, pressed: [BTN.Y] })];
    const fRescan = gp.rescan();
    expect(gp.connected).toBe(true);
    expect(fRescan.yPressed).toBe(true);
  });

  it('resolves TouchControls.shouldShow across auto/on/off modes', () => {
    expect(TouchControls.shouldShow('on', false)).toBe(true);
    expect(TouchControls.shouldShow('off', true)).toBe(false);
    expect(TouchControls.shouldShow('auto', true)).toBe(true);
    expect(TouchControls.isTouchDevice()).toBe(false);
  });
});
