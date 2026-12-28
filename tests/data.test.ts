import { describe, it, expect } from 'vitest';
import { GENRES, GENRE_LIST } from '../src/data/genres';
import { SUBGENRES, SUBGENRE_LIST } from '../src/data/subgenres';
import { ENEMIES, ENEMIES_BY_GENRE, BOSSES_BY_GENRE, ENEMY_MAP } from '../src/data/enemies';
import { UPGRADES } from '../src/data/upgrades';
import { CURATED_TRACKS } from '../src/data/jukebox';

describe('Break Beat Slay — Core Data Integrity', () => {
  it('defines at least 12 parent genres with valid palettes and BPM ranges', () => {
    expect(GENRE_LIST.length).toBeGreaterThanOrEqual(12);
    for (const genre of GENRE_LIST) {
      expect(GENRES[genre.id]).toBeDefined();
      expect(genre.bpmRange[0]).toBeLessThanOrEqual(genre.defaultBpm);
      expect(genre.bpmRange[1]).toBeGreaterThanOrEqual(genre.defaultBpm);
      expect(genre.palette.bg).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(genre.palette.accent).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('defines at least 24 subgenre modifiers including acid', () => {
    expect(SUBGENRE_LIST.length).toBeGreaterThanOrEqual(24);
    expect(SUBGENRES.acid).toBeDefined();
    expect(SUBGENRES.acid.behaviorTag).toBe('acid_pool');
    for (const sub of SUBGENRE_LIST) {
      expect(sub.statMultipliers.hp).toBeGreaterThan(0);
      expect(sub.statMultipliers.speed).toBeGreaterThan(0);
      expect(sub.statMultipliers.damage).toBeGreaterThan(0);
      expect(sub.keywords.length).toBeGreaterThan(0);
    }
  });

  it('defines exactly 5 base enemies and 3 bosses per parent genre (96 unique total)', () => {
    const seenIds = new Set<string>();
    for (const genre of GENRE_LIST) {
      const base = ENEMIES_BY_GENRE[genre.id];
      const bosses = BOSSES_BY_GENRE[genre.id];
      expect(base).toHaveLength(5);
      expect(bosses).toHaveLength(3);

      for (const e of base) {
        expect(e.isBoss).toBe(false);
        expect(e.genreId).toBe(genre.id);
        expect(e.hp).toBeGreaterThan(0);
        expect(seenIds.has(e.id)).toBe(false);
        seenIds.add(e.id);
        expect(ENEMY_MAP[e.id]).toBe(e);
      }
      for (const b of bosses) {
        expect(b.isBoss).toBe(true);
        expect(b.genreId).toBe(genre.id);
        expect(b.hp).toBeGreaterThan(50);
        expect(seenIds.has(b.id)).toBe(false);
        seenIds.add(b.id);
        expect(ENEMY_MAP[b.id]).toBe(b);
      }
    }
    expect(ENEMIES.length).toBe(GENRE_LIST.length * 8);
    expect(seenIds.size).toBe(96);
  });

  it('defines at least 24 roguelite upgrades', () => {
    expect(UPGRADES.length).toBeGreaterThanOrEqual(24);
    const ids = new Set(UPGRADES.map((u) => u.id));
    expect(ids.size).toBe(UPGRADES.length);
  });

  it('curated jukebox covers all 12 parent genres with valid YouTube IDs', () => {
    const covered = new Set(CURATED_TRACKS.map((t) => t.parentGenre));
    for (const genre of GENRE_LIST) {
      expect(covered.has(genre.id)).toBe(true);
    }
    for (const track of CURATED_TRACKS) {
      if (track.source === 'youtube') {
        expect(track.youtubeId).toMatch(/^[a-zA-Z0-9_-]{11}$/);
      }
      expect(track.bpm).toBeGreaterThanOrEqual(50);
      expect(track.bpm).toBeLessThanOrEqual(240);
    }
  });
});
