import { describe, it, expect } from 'vitest';
import { MUTATORS, MUTATOR_MAP, computeMutatorMultipliers } from '../src/data/mutators';
import { GameEngine } from '../src/game/GameEngine';
import { computeCalibrationOffset } from '../src/ui/CalibrationModal';
import type { SongTrack } from '../src/types/game';

function testTrack(): SongTrack {
  return {
    id: 'mutator_test',
    title: 'Mutator Audit',
    artist: 'Test Runner',
    source: 'synth',
    bpm: 128,
    beatOffsetMs: 0,
    durationSec: 120,
    parentGenre: 'electronic',
    subgenres: ['acid'],
  };
}

describe('Phase L — 12 Remix Mutators & Beat Calibration Wizard', () => {
  it('defines 12 unique Remix Mutators with valid multipliers', () => {
    expect(MUTATORS).toHaveLength(12);
    const ids = new Set(MUTATORS.map((m) => m.id));
    expect(ids.size).toBe(12);

    const expected = [
      'double_time', 'glass_cannon', 'boss_rush', 'chaos_mods', 'iron_beat', 'encore_horde',
      'turbo_bosses', 'hyper_groove', 'vampiric_arena', 'no_dash', 'lucky_crates', 'bullet_storm',
    ];
    for (const id of expected) {
      expect(MUTATOR_MAP[id as keyof typeof MUTATOR_MAP]).toBeDefined();
    }

    const mult = computeMutatorMultipliers(['turbo_bosses', 'hyper_groove', 'vampiric_arena', 'no_dash', 'lucky_crates', 'bullet_storm']);
    expect(mult.bossAttackRateMult).toBeGreaterThan(1);
    expect(mult.grooveGainMult).toBe(2);
    expect(mult.vampiricArena).toBe(true);
    expect(mult.noDash).toBe(true);
    expect(mult.crateSpawnMult).toBe(2);
    expect(mult.enemyProjectileSpeedMult).toBeGreaterThan(1);
    expect(mult.scoreMult).toBeGreaterThan(2);
  });

  it('enforces no_dash and lucky_crates mutators in headless GameEngine simulation', () => {
    const noDashEngine = new GameEngine({ track: testTrack(), seed: 7, mutators: ['no_dash'] });
    noDashEngine.start();
    expect(noDashEngine.triggerDash()).toBe(false);

    const luckyEngine = new GameEngine({ track: testTrack(), seed: 7, mutators: ['lucky_crates'] });
    luckyEngine.start();
    const baseEngine = new GameEngine({ track: testTrack(), seed: 7, mutators: [] });
    baseEngine.start();
    expect(luckyEngine.getArenaObjects().crates.length).toBeGreaterThan(baseEngine.getArenaObjects().crates.length);
  });

  it('drains HP under vampiric_arena and survives all 6 new mutators without NaNs', () => {
    const engine = new GameEngine({
      track: testTrack(),
      seed: 12,
      mutators: ['turbo_bosses', 'hyper_groove', 'vampiric_arena', 'no_dash', 'lucky_crates', 'bullet_storm'],
    });
    engine.start();
    const startHp = engine.getSnapshot().player.hp;
    for (let f = 0; f < 60 * 6; f++) {
      engine.update(1 / 60);
    }
    const snap = engine.getSnapshot();
    expect(snap.player.hp).toBeLessThan(startHp);
    expect(Number.isFinite(snap.player.x)).toBe(true);
    expect(Number.isFinite(snap.player.y)).toBe(true);
  });

  it('computeCalibrationOffset filters outliers, computes median, rounds, and clamps cleanly', () => {
    expect(computeCalibrationOffset([])).toBe(0);
    expect(computeCalibrationOffset([900, -500, NaN])).toBe(0);
    expect(computeCalibrationOffset([22, 24, 26, 400, -400])).toBe(24);
    expect(computeCalibrationOffset([-18, -22, -20])).toBe(-20);
    expect(computeCalibrationOffset([240, 245, 249])).toBe(200);
    expect(computeCalibrationOffset([-240, -245, -249])).toBe(-200);
  });
});
