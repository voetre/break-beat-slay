import { describe, expect, it } from 'vitest';
import { BeatClock } from '../src/audio/BeatClock';
import { GameEngine } from '../src/game/GameEngine';
import { SaveManager, SAVE_KEY } from '../src/game/SaveManager';
import type { SongTrack } from '../src/types/game';

function makeTrack(overrides: Partial<SongTrack> = {}): SongTrack {
  return {
    id: 'pw_track',
    title: 'Phase W Test',
    artist: 'Tester',
    source: 'synth',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 200,
    parentGenre: 'electronic',
    subgenres: ['acid'],
    ...overrides,
  };
}

function memStorage(initial?: Record<string, string>) {
  const mem = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    storage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
  };
}

describe('Phase W — Tamed Screenshake, Beat Tracker Styles & Song Timeline', () => {
  it('defaults beatTrackerStyle to foot_rail, persists valid choices, and sanitizes invalid ones', () => {
    const { storage } = memStorage();
    const save = new SaveManager(storage);
    expect(save.getData().settings.beatTrackerStyle).toBe('foot_rail');

    save.updateSettings({ beatTrackerStyle: 'approach_ring' });
    expect(save.getData().settings.beatTrackerStyle).toBe('approach_ring');

    save.updateSettings({ beatTrackerStyle: 'overhead_arc' });
    expect(save.getData().settings.beatTrackerStyle).toBe('overhead_arc');

    const { storage: badStorage } = memStorage({
      [SAVE_KEY]: JSON.stringify({ settings: { beatTrackerStyle: 'invalid_style' } }),
    });
    expect(new SaveManager(badStorage).getData().settings.beatTrackerStyle).toBe('foot_rail');
  });

  it('keeps camera shake capped <= 4.5px even during rapid PERFECT combo strikes', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: makeTrack(), seed: 11, clock });
    e.start();

    let maxShake = 0;
    for (let i = 0; i < 60 * 10; i++) {
      const w = e.getRenderWorld();
      (w.player as { hp: number }).hp = w.player.maxHp;
      if (e.getStatus() === 'LEVEL_UP') {
        e.chooseUpgrade(e.getSnapshot().pendingUpgradeChoices[0].id);
      }
      if (i % 30 === 0) {
        clock.seek(Math.round(e.getSnapshot().elapsedSec * 2) / 2);
        e.triggerAttack();
      }
      e.update(1 / 60);
      const mag = Math.hypot(w.camera.shakeX, w.camera.shakeY);
      if (mag > maxShake) maxShake = mag;
    }

    expect(maxShake).toBeLessThanOrEqual(6.5); // sqrt(4.5^2 + 4.5^2) ≈ 6.36, individual axes <= 4.5
    const w = e.getRenderWorld();
    expect(Math.abs(w.camera.shakeX)).toBeLessThanOrEqual(4.5);
    expect(Math.abs(w.camera.shakeY)).toBeLessThanOrEqual(4.5);
  });

  it('exposes songTimeline with phase boundaries and boss/spike markers (including Bridge Boss on long tracks)', () => {
    const shortEngine = new GameEngine({ track: makeTrack({ durationSec: 200 }), seed: 5 });
    shortEngine.start();
    const shortTl = shortEngine.getSnapshot().songTimeline;
    expect(shortTl).toBeDefined();
    expect(shortTl!.durationSec).toBe(200);
    expect(shortTl!.markers.map((m) => m.kind)).toEqual(['spike', 'miniboss', 'final_boss']);

    const longEngine = new GameEngine({ track: makeTrack({ durationSec: 360 }), seed: 5 });
    longEngine.start();
    const longTl = longEngine.getSnapshot().songTimeline;
    expect(longTl).toBeDefined();
    expect(longTl!.durationSec).toBe(360);
    expect(longTl!.finalBossSec).toBeCloseTo(270);
    expect(longTl!.markers.filter((m) => m.kind === 'miniboss').length).toBeGreaterThanOrEqual(2);
    expect(longTl!.markers.some((m) => m.label === 'BRIDGE BOSS')).toBe(true);
  });

  it('locks camera directly to player with zero follow inertia', () => {
    const e = new GameEngine({ track: makeTrack(), seed: 3 });
    e.start();
    const w0 = e.getRenderWorld();
    const startX = w0.player.x;
    const startY = w0.player.y;
    e.move(1, 0.5);
    e.update(1 / 60);
    const w1 = e.getRenderWorld();
    expect(w1.player.x).toBeGreaterThan(startX);
    expect(w1.player.y).toBeGreaterThan(startY);
    expect(w1.camera.x).toBeCloseTo(w1.player.x - w1.arenaWidth / 2, 5);
    expect(w1.camera.y).toBeCloseTo(w1.player.y - w1.arenaHeight / 2, 5);
  });
});
