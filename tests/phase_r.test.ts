import { describe, expect, it } from 'vitest';
import { BeatClock } from '../src/audio/BeatClock';
import { META_UPGRADES, computeMetaBonuses } from '../src/data/metaShop';
import { GameEngine, FREE_BANISHES, type GameEvent } from '../src/game/GameEngine';
import type { Projectile, SongTrack } from '../src/types/game';

function makeTrack(): SongTrack {
  return {
    id: 'pr',
    title: 'Phase R Test',
    artist: 'Tester',
    source: 'synth',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 200,
    parentGenre: 'electronic',
    subgenres: [],
  };
}

function runUntilLevelUp(engine: GameEngine, maxFrames = 60 * 120): boolean {
  for (let f = 0; f < maxFrames; f++) {
    if (engine.getStatus() === 'LEVEL_UP') return true;
    const w = engine.getRenderWorld();
    (w.player as { hp: number }).hp = w.player.maxHp;
    if (w.enemies[0]) engine.aimAt(w.enemies[0].x, w.enemies[0].y);
    if (f % 30 === 0) engine.triggerAttack();
    engine.update(1 / 60);
  }
  return engine.getStatus() === 'LEVEL_UP';
}

describe('Phase R — Scratch Parry, Relic Banish & Meta Upgrades', () => {
  it('defines 10 meta upgrades and computes parry & banish bonuses accurately', () => {
    expect(META_UPGRADES).toHaveLength(10);
    const ids = META_UPGRADES.map((m) => m.id);
    expect(ids).toContain('parry_mastery');
    expect(ids).toContain('banish_seal');

    const base = computeMetaBonuses({});
    expect(base.parryRadiusMult).toBeCloseTo(1);
    expect(base.parryGrooveBonus).toBe(0);
    expect(base.relicBanishes).toBe(0);

    const boosted = computeMetaBonuses({ parry_mastery: 3, banish_seal: 2 });
    expect(boosted.parryRadiusMult).toBeCloseTo(1.6);
    expect(boosted.parryGrooveBonus).toBe(12);
    expect(boosted.relicBanishes).toBe(2);
  });

  it('parries enemy projectiles during an on-beat dash and awards Groove, score, and parry event', () => {
    const clock = new BeatClock();
    const e = new GameEngine({
      track: makeTrack(),
      seed: 7,
      clock,
      metaLevels: { parry_mastery: 2 },
    });
    const events: GameEvent[] = [];
    e.on((ev) => {
      if (ev.type === 'parry') events.push(ev);
    });
    e.start();
    // Seek clock cleanly onto beat 1 (0.5s at 120 BPM) so triggerDash judges PERFECT.
    clock.seek(0.5);

    const w = e.getRenderWorld();
    const p = w.player;
    const proj: Projectile & { hitSet?: Set<number> } = {
      uid: 9999,
      fromPlayer: false,
      x: p.x + 12,
      y: p.y,
      vx: -80,
      vy: 0,
      radius: 5,
      damage: 10,
      life: 2,
      maxLife: 2,
      color: '#ff4444',
      pierce: 0,
      hitSet: new Set<number>(),
    };
    (e as unknown as { projectiles: Projectile[] }).projectiles.push(proj);

    const scoreBefore = e.getSnapshot().score;
    const grooveBefore = p.groove;

    expect(e.triggerDash()).toBe(true);
    e.update(1 / 60);

    expect(proj.fromPlayer).toBe(true);
    expect(proj.vx).toBeGreaterThan(0);
    expect(proj.damage).toBeGreaterThanOrEqual(25);
    expect(events).toHaveLength(1);

    const snap = e.getSnapshot();
    expect(snap.parries).toBe(1);
    expect(snap.score).toBeGreaterThanOrEqual(scoreBefore + 150);
    expect(snap.player.groove).toBeGreaterThan(grooveBefore);
    expect(e.getRunSummary().parries).toBe(1);
  });

  it('banishes a relic slot, decrements banishesLeft, and excludes it from future rolls/rerolls', () => {
    const e = new GameEngine({
      track: makeTrack(),
      seed: 19,
      metaLevels: { banish_seal: 1, rerolls: 3 },
    });
    const banishEvents: GameEvent[] = [];
    e.on((ev) => {
      if (ev.type === 'banish') banishEvents.push(ev);
    });
    e.start();
    expect(e.getBanishesLeft()).toBe(FREE_BANISHES + 1);
    expect(e.banishUpgrade(0)).toBe(false); // not in LEVEL_UP

    expect(runUntilLevelUp(e)).toBe(true);
    const beforeIds = e.getSnapshot().pendingUpgradeChoices.map((u) => u.id);
    const targetId = beforeIds[0];

    expect(e.banishUpgrade(0)).toBe(true);
    expect(e.getBanishesLeft()).toBe(FREE_BANISHES);
    expect(banishEvents).toHaveLength(1);

    const afterIds = e.getSnapshot().pendingUpgradeChoices.map((u) => u.id);
    expect(afterIds).not.toContain(targetId);

    // Reroll several times and verify the banished relic never returns.
    for (let i = 0; i < 3; i++) {
      expect(e.rerollUpgrades()).toBe(true);
      const rolled = e.getSnapshot().pendingUpgradeChoices.map((u) => u.id);
      expect(rolled).not.toContain(targetId);
    }

    // Consume last banish, then verify further banishes fail.
    expect(e.banishUpgrade(0)).toBe(true);
    expect(e.getBanishesLeft()).toBe(0);
    expect(e.banishUpgrade(0)).toBe(false);
  });
});
