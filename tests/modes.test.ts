import { describe, it, expect } from 'vitest';
import { ALBUM_TOURS, getDailyChallenge } from '../src/data/tours';
import { GENRES } from '../src/data/genres';
import { SUBGENRES } from '../src/data/subgenres';
import { CHARACTERS } from '../src/data/characters';
import { MUTATOR_MAP } from '../src/data/mutators';

describe('Phase F — Album Tours & Daily Challenge', () => {
  it('defines 20 themed Album Tours with 3+ valid curated tracks each', () => {
    expect(ALBUM_TOURS.length).toBe(20);
    const ids = new Set<string>();
    for (const tour of ALBUM_TOURS) {
      expect(ids.has(tour.id)).toBe(false);
      ids.add(tour.id);
      expect(tour.tracks.length).toBeGreaterThanOrEqual(3);
      expect(tour.creditBonus).toBeGreaterThan(0);
      for (const track of tour.tracks) {
        expect(track.source).toBe('youtube');
        expect(track.youtubeId).toMatch(/^[a-zA-Z0-9_-]{11}$/);
        expect(GENRES[track.parentGenre]).toBeDefined();
        for (const sub of track.subgenres) {
          expect(SUBGENRES[sub]).toBeDefined();
        }
      }
    }
  });

  it('generates deterministic Daily Challenges from date strings', () => {
    const a = getDailyChallenge('2026-12-28');
    const b = getDailyChallenge('2026-12-28');
    const c = getDailyChallenge('2026-12-29');

    expect(a).toEqual(b);
    expect(a.dateStr).toBe('2026-12-28');
    expect(a.creditBonus).toBe(100);
    expect(GENRES[a.track.parentGenre]).toBeDefined();
    expect(a.track.subgenres.length).toBeGreaterThanOrEqual(1);
    for (const sub of a.track.subgenres) {
      expect(SUBGENRES[sub]).toBeDefined();
    }
    expect(CHARACTERS[a.characterId as keyof typeof CHARACTERS]).toBeDefined();
    for (const m of a.mutators) {
      expect(MUTATOR_MAP[m as keyof typeof MUTATOR_MAP]).toBeDefined();
    }
    // Different dates should vary seed
    expect(c.seed).not.toBe(a.seed);
  });
});
