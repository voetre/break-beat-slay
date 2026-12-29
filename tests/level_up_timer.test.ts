import { afterEach, describe, expect, it, vi } from 'vitest';
import { BeatClock } from '../src/audio/BeatClock';
import { UPGRADES } from '../src/data/upgrades';
import { GameEngine } from '../src/game/GameEngine';
import type { SongTrack } from '../src/types/game';
import { UNLOCK_DELAY_MS, UPGRADE_TIMEOUT_MS, UpgradeModal } from '../src/ui/UpgradeModal';

function makeTrack(): SongTrack {
  return {
    id: 'lvl_track',
    title: 'Level Up Flow Test',
    artist: 'Tester',
    source: 'synth',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 200,
    parentGenre: 'electronic',
    subgenres: ['acid'],
  };
}

function installMinimalDom() {
  class FakeNode {}
  vi.stubGlobal('Node', FakeNode);
  const mkEl = (tag: string) => {
    const el = Object.assign(new FakeNode(), {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      style: { setProperty: () => {} },
      dataset: {},
      children: [] as unknown[],
      classList: {
        add: () => {},
        remove: () => {},
        toggle: () => {},
      },
      setAttribute: () => {},
      removeAttribute: () => {},
      addEventListener: () => {},
      appendChild: (c: unknown) => {
        (el.children as unknown[]).push(c);
        return c;
      },
      replaceChildren: () => {},
      focus: () => {},
    });
    return el;
  };
  vi.stubGlobal('document', {
    createElement: (tag: string) => mkEl(tag),
    createTextNode: (t: string) => Object.assign(new FakeNode(), { textContent: t }),
    activeElement: null,
  });
  vi.stubGlobal('window', {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  });
  vi.stubGlobal('KeyboardEvent', class {
    key: string;
    constructor(_type: string, init: { key?: string } = {}) {
      this.key = init.key ?? '';
    }
  });
}

describe('Level-up continuous music & 10s timer', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps advancing songTime and beatIndex during LEVEL_UP without pausing BeatClock', () => {
    const clock = new BeatClock();
    const engine = new GameEngine({ track: makeTrack(), seed: 7, clock });
    engine.start();
    for (let i = 0; i < 10; i++) engine.update(0.1);

    const internals = engine as unknown as { openLevelUp: () => void };
    internals.openLevelUp();
    expect(engine.getStatus()).toBe('LEVEL_UP');

    const tBefore = engine.getSnapshot().elapsedSec;
    const bBefore = engine.getSnapshot().beatIndex;
    for (let i = 0; i < 15; i++) engine.update(0.1);
    const tAfter = engine.getSnapshot().elapsedSec;
    const bAfter = engine.getSnapshot().beatIndex;

    expect(tAfter).toBeGreaterThan(tBefore + 1.0);
    expect(bAfter).toBeGreaterThan(bBefore);
  });

  it('guards against spam clicks for 750ms and auto-picks at 10s', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    installMinimalDom();
    const onPick = vi.fn();
    const choices = UPGRADES.slice(0, 3);
    const modal = new UpgradeModal(choices, {}, 2, onPick);

    // Spam click / key within 750ms is ignored
    modal.handleKey(new KeyboardEvent('keydown', { key: '1' }));
    expect(onPick).not.toHaveBeenCalled();

    // Advance past 750ms grace period -> manual pick works
    vi.advanceTimersByTime(UNLOCK_DELAY_MS + 50);
    modal.handleKey(new KeyboardEvent('keydown', { key: '2' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(choices[1], 1);

    // Fresh modal: let 10s expire -> auto-picks choice 0
    const onTimeoutPick = vi.fn();
    const modal2 = new UpgradeModal(choices, {}, 3, onTimeoutPick);
    vi.advanceTimersByTime(UPGRADE_TIMEOUT_MS - 10);
    expect(onTimeoutPick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10);
    expect(onTimeoutPick).toHaveBeenCalledTimes(1);
    expect(onTimeoutPick).toHaveBeenCalledWith(choices[0], 0);
    modal2.destroy();
  });

  it('supports direct controller moveSelection and confirmSelection on UpgradeModal', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    installMinimalDom();
    const onPick = vi.fn();
    const choices = UPGRADES.slice(0, 3);
    const modal = new UpgradeModal(choices, {}, 4, onPick);

    // Move selection 0 -> 1 -> 2 -> wraps to 0 -> 1
    modal.moveSelection(1);
    modal.moveSelection(1);
    modal.moveSelection(1);
    modal.moveSelection(1);

    // Blocked during 750ms spam guard
    modal.confirmSelection();
    expect(onPick).not.toHaveBeenCalled();

    // Confirmed after 750ms picks index 1
    vi.advanceTimersByTime(UNLOCK_DELAY_MS + 50);
    modal.confirmSelection();
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(choices[1], 1);

    // Timeout auto-picks whichever card was selected by controller
    const onTimeoutPick = vi.fn();
    const modal2 = new UpgradeModal(choices, {}, 5, onTimeoutPick);
    modal2.moveSelection(2);
    vi.advanceTimersByTime(UPGRADE_TIMEOUT_MS + 10);
    expect(onTimeoutPick).toHaveBeenCalledTimes(1);
    expect(onTimeoutPick).toHaveBeenCalledWith(choices[2], 2);
    modal2.destroy();
  });

  it('supports direct face-button pickByIndex and banish toggle on UpgradeModal', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    installMinimalDom();
    const onPick = vi.fn();
    const onBanish = vi.fn();
    const choices = UPGRADES.slice(0, 3);
    const modal = new UpgradeModal(choices, {}, 6, onPick, { banishesLeft: 1, onBanish });

    // Face-button pick blocked during 750ms guard
    modal.pickByIndex(2);
    expect(onPick).not.toHaveBeenCalled();

    // After 750ms, pickByIndex(2) picks card 3 directly
    vi.advanceTimersByTime(UNLOCK_DELAY_MS + 50);
    modal.pickByIndex(2);
    expect(onPick).toHaveBeenCalledWith(choices[2], 2);

    // Toggle banish mode via shoulder button helper, then pickByIndex(0) banishes card 1
    const modal2 = new UpgradeModal(choices, {}, 7, onPick, { banishesLeft: 1, onBanish });
    vi.advanceTimersByTime(UNLOCK_DELAY_MS + 50);
    modal2.triggerBanishToggle();
    modal2.pickByIndex(0);
    expect(onBanish).toHaveBeenCalledWith(0);
    modal2.destroy();
  });
});
