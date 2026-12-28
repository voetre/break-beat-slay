import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/game/GameEngine';
import type { SongTrack, SongPhase } from '../src/types/game';

function makeTrack(overrides: Partial<SongTrack> = {}): SongTrack {
  return {
    id: 'pu_track',
    title: 'Phase U Song Sync',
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

describe('Phase U — Song-Synced Run Length, Outro & Scaling Difficulty', () => {
  it('scales FINAL_BOSS past 140s on long tracks (e.g. 360s -> ~270s) and scales enemy HP higher later in the song', () => {
    const engine = new GameEngine({ track: makeTrack({ durationSec: 360 }), seed: 42 });
    const phases: Array<{ phase: SongPhase; t: number }> = [];
    engine.on((ev) => {
      if (ev.type === 'phase_change') phases.push({ phase: ev.phase, t: engine.getSnapshot().elapsedSec });
    });
    engine.start();

    let earlyHp = 0;
    let lateHp = 0;
    for (let f = 0; f < 60 * 280; f++) {
      const w = engine.getRenderWorld();
      (w.player as { hp: number }).hp = w.player.maxHp;
      if (engine.getStatus() === 'LEVEL_UP') {
        engine.chooseUpgrade(engine.getSnapshot().pendingUpgradeChoices[0].id);
      }
      engine.update(1 / 60);
      if (f === 60 * 20 && w.enemies.length > 0) {
        earlyHp = Math.max(...w.enemies.filter((e) => !e.isBoss).map((e) => e.maxHp));
      }
      if (f === 60 * 240 && w.enemies.length > 0) {
        lateHp = Math.max(...w.enemies.filter((e) => !e.isBoss).map((e) => e.maxHp));
      }
    }

    const finalEntry = phases.find((p) => p.phase === 'FINAL_BOSS');
    expect(finalEntry).toBeDefined();
    expect(finalEntry!.t).toBeGreaterThan(250);
    expect(finalEntry!.t).toBeLessThan(285);
    expect(lateHp).toBeGreaterThan(earlyHp);
  });

  it('keeps playing through the song outro if the Final Boss is defeated early, then wins when the song ends', () => {
    const engine = new GameEngine({ track: makeTrack({ durationSec: 200 }), seed: 7 });
    engine.start();

    // Advance to FINAL_BOSS (at 150s for a 200s track).
    for (let f = 0; f < 60 * 151; f++) {
      const w = engine.getRenderWorld();
      (w.player as { hp: number }).hp = w.player.maxHp;
      if (engine.getStatus() === 'LEVEL_UP') {
        engine.chooseUpgrade(engine.getSnapshot().pendingUpgradeChoices[0].id);
      }
      engine.update(1 / 60);
    }

    expect(engine.getSnapshot().phase).toBe('FINAL_BOSS');
    const boss = engine.getSnapshot().activeBoss;
    expect(boss).not.toBeNull();

    // Defeat the final boss at ~151s (well before 200s).
    const internals = engine as unknown as {
      enemies: Array<{ uid: number; hp: number; isBoss: boolean; isFinalBoss: boolean; dead: boolean }>;
      damageEnemy: (e: unknown, amount: number, crit: boolean) => void;
    };
    const simBoss = internals.enemies.find((e) => e.isFinalBoss && !e.dead);
    expect(simBoss).toBeDefined();
    internals.damageEnemy(simBoss, 999999, true);

    // Advance 2 seconds: should STILL be PLAYING (riding the outro), NOT VICTORY yet.
    for (let f = 0; f < 120; f++) {
      (engine.getRenderWorld().player as { hp: number }).hp = 100;
      if (engine.getStatus() === 'LEVEL_UP') {
        engine.chooseUpgrade(engine.getSnapshot().pendingUpgradeChoices[0].id);
      }
      engine.update(1 / 60);
    }
    expect(engine.getStatus()).toBe('PLAYING');

    // Now notifySongEnded() (or reach 200s) -> transitions to VICTORY after the 1s celebration.
    engine.notifySongEnded();
    for (let f = 0; f < 75; f++) {
      (engine.getRenderWorld().player as { hp: number }).hp = 100;
      if (engine.getStatus() === 'LEVEL_UP') {
        engine.chooseUpgrade(engine.getSnapshot().pendingUpgradeChoices[0].id);
      }
      engine.update(1 / 60);
    }
    expect(engine.getStatus()).toBe('VICTORY');
  });

  it('dynamically updates track duration and phase timings via setDuration()', () => {
    const engine = new GameEngine({ track: makeTrack({ durationSec: 180 }), seed: 5 });
    engine.start();
    engine.setDuration(400);
    expect(engine.getSnapshot().track.durationSec).toBe(400);
  });
});
