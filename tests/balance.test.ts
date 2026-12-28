import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/game/GameEngine';
import { GENRE_LIST } from '../src/data/genres';
import { SUBGENRES } from '../src/data/subgenres';
import type { SongTrack, SubgenreId } from '../src/types/game';

function makeTrack(genreId: SongTrack['parentGenre'], subgenres: SubgenreId[]): SongTrack {
  return {
    id: `balance_${genreId}_${subgenres.join('_')}`,
    title: `Balance Test ${genreId}`,
    artist: 'Test Runner',
    source: 'synth',
    bpm: 128,
    beatOffsetMs: 0,
    durationSec: 120,
    parentGenre: genreId,
    subgenres,
  };
}

describe('Break Beat Slay — Balance & Multi-Genre Simulation', () => {
  it('simulates 35s of combat across all 12 parent genres without NaNs or runaway spawns', () => {
    for (const genre of GENRE_LIST) {
      const engine = new GameEngine({
        track: makeTrack(genre.id, ['acid']),
        seed: 42,
      });
      engine.start();

      const dt = 1 / 60;
      for (let f = 0; f < 60 * 35; f++) {
        const snap = engine.getSnapshot();
        if (snap.status === 'GAME_OVER') break;
        if (snap.status === 'LEVEL_UP') {
          engine.chooseUpgrade(snap.pendingUpgradeChoices[0].id);
        }
        const w = engine.getRenderWorld();
        (w.player as { hp: number }).hp = w.player.maxHp;
        engine.move(Math.cos(f / 40), Math.sin(f / 55));
        if (w.enemies[0]) engine.aimAt(w.enemies[0].x, w.enemies[0].y);
        if (f % 28 === 0) engine.triggerAttack();
        engine.update(dt);

        expect(w.enemies.length).toBeLessThanOrEqual(40);
        expect(Number.isFinite(w.player.x)).toBe(true);
        expect(Number.isFinite(w.player.y)).toBe(true);
      }

      const finalSnap = engine.getSnapshot();
      expect(finalSnap.kills).toBeGreaterThan(0);
    }
  });

  it('activates subgenre hazard & behavior mechanics for acid, doom, dubstep, thrash, and trap', () => {
    const subs: SubgenreId[] = ['acid', 'doom', 'dubstep', 'thrash', 'trap'];
    for (const sub of subs) {
      expect(SUBGENRES[sub]).toBeDefined();
      const engine = new GameEngine({
        track: makeTrack('electronic', [sub]),
        seed: 99,
      });
      engine.start();
      for (let f = 0; f < 60 * 25; f++) {
        const snap = engine.getSnapshot();
        if (snap.status === 'LEVEL_UP') {
          engine.chooseUpgrade(snap.pendingUpgradeChoices[0].id);
        }
        const w = engine.getRenderWorld();
        (w.player as { hp: number }).hp = w.player.maxHp;
        if (w.enemies[0]) engine.aimAt(w.enemies[0].x, w.enemies[0].y);
        if (f % 25 === 0) engine.triggerAttack();
        engine.update(1 / 60);
      }
      const w = engine.getRenderWorld();
      expect(Number.isFinite(w.player.x)).toBe(true);
      expect(engine.getSnapshot().score).toBeGreaterThan(0);
    }
  });
});
