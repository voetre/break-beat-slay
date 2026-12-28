import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/game/GameEngine';
import { GENRE_LIST } from '../src/data/genres';
import { SUBGENRE_LIST } from '../src/data/subgenres';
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

describe('Break Beat Slay — Balance & Mega Expansion Simulation (36 Genres × 60 Subgenres)', () => {
  it('simulates combat across ALL 36 parent genres without NaNs or runaway spawns', () => {
    for (const genre of GENRE_LIST) {
      const engine = new GameEngine({
        track: makeTrack(genre.id, ['acid']),
        seed: 42,
      });
      engine.start();

      const dt = 1 / 60;
      for (let f = 0; f < 60 * 18; f++) {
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

        expect(w.enemies.length).toBeLessThanOrEqual(45);
        expect(Number.isFinite(w.player.x)).toBe(true);
        expect(Number.isFinite(w.player.y)).toBe(true);
      }

      const finalSnap = engine.getSnapshot();
      expect(finalSnap.score).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(finalSnap.score)).toBe(true);
    }
  });

  it('simulates combat across ALL 60 subgenre modifiers cleanly', () => {
    // Test in batches of 3 subgenres so all 60 execute in under ~2s
    for (let i = 0; i < SUBGENRE_LIST.length; i += 3) {
      const batch = SUBGENRE_LIST.slice(i, i + 3).map((s) => s.id);
      const engine = new GameEngine({
        track: makeTrack('electronic', batch),
        seed: 99 + i,
      });
      engine.start();
      for (let f = 0; f < 60 * 15; f++) {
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
      expect(Number.isFinite(w.player.y)).toBe(true);
      expect(w.enemies.length).toBeLessThanOrEqual(45);
    }
  });
});
