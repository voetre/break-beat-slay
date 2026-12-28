import { describe, it, expect } from 'vitest';
import { GENRE_LIST } from '../src/data/genres';
import { SUBGENRE_LIST } from '../src/data/subgenres';
import { ENEMIES } from '../src/data/enemies';
import { CHARACTER_LIST } from '../src/data/characters';
import { UPGRADES } from '../src/data/upgrades';
import { SYNERGIES } from '../src/data/synergies';
import { ALBUM_TOURS, getDailyChallenge } from '../src/data/tours';
import { TROPHIES } from '../src/data/trophies';
import { awardTrophies } from '../src/game/TrophyChecker';
import { SaveManager } from '../src/game/SaveManager';
import { SynthEngine } from '../src/audio/SynthEngine';
import { mapGenreNameToParent } from '../src/audio/YouTubeBridge';
import type { SongPhase, RunSummary } from '../src/types/game';

describe('Break Beat Slay — Full System Audit', () => {
  it('verifies all 100 genres run cleanly through SynthEngine.setIntensity and YouTubeBridge.guessGenreFromText', () => {
    const synth = new SynthEngine();
    const phases: SongPhase[] = ['INTRO', 'VERSE', 'CHORUS', 'MINIBOSS', 'BRIDGE', 'FINAL_BOSS', 'ENCORE'];

    for (const genre of GENRE_LIST) {
      expect(() => {
        synth.setGenre(genre.id);
        for (const phase of phases) {
          synth.setIntensity(phase, phase === 'CHORUS');
        }
      }).not.toThrow();

      const guessed = mapGenreNameToParent(genre.name);
      expect(guessed).toBeDefined();
    }
  });

  it('verifies exact Century+ content roster invariants', () => {
    expect(GENRE_LIST).toHaveLength(100);
    expect(SUBGENRE_LIST).toHaveLength(144);
    expect(ENEMIES).toHaveLength(1200);
    expect(CHARACTER_LIST).toHaveLength(12);
    expect(UPGRADES).toHaveLength(100);
    expect(SYNERGIES).toHaveLength(36);
    expect(ALBUM_TOURS).toHaveLength(12);
    expect(TROPHIES).toHaveLength(36);
  });

  it('verifies TrophyChecker awards trophies cleanly against SaveManager without throwing', () => {
    const save = new SaveManager({
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    const summary: RunSummary = {
      id: 'audit_run_1',
      timestamp: Date.now(),
      trackTitle: 'Audit Jam',
      parentGenre: 'electronic',
      subgenres: ['acid'],
      victory: true,
      score: 120000,
      kills: 250,
      maxCombo: 220,
      accuracyPct: 100,
      durationSec: 180,
      levelReached: 20,
      peakStyleRank: 'SSS',
      synergies: SYNERGIES.slice(0, 5).map((s) => s.id),
      bossesDefeated: 2,
      feverCount: 3,
      maxPerfectChain: 60,
    };

    const earned = awardTrophies(save, summary);
    expect(earned.length).toBeGreaterThan(0);
    const trophyIds = new Set(TROPHIES.map((t) => t.id));
    for (const trophy of earned) {
      expect(trophyIds.has(trophy.id)).toBe(true);
    }
  });

  it('verifies Daily Challenge determinism across multiple dates', () => {
    const d1 = getDailyChallenge('2026-01-01');
    const d2 = getDailyChallenge('2026-06-15');
    const d3 = getDailyChallenge('2026-12-31');
    expect(d1).toEqual(getDailyChallenge('2026-01-01'));
    expect(new Set([d1.seed, d2.seed, d3.seed]).size).toBe(3);
  });
});
