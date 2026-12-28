import { describe, it, expect } from 'vitest';
import { GENRES, GENRE_LIST } from '../src/data/genres';
import { SUBGENRES, SUBGENRE_LIST } from '../src/data/subgenres';
import { ENEMIES, ENEMIES_BY_GENRE, BOSSES_BY_GENRE, ENEMY_MAP } from '../src/data/enemies';
import { UPGRADES } from '../src/data/upgrades';
import { CURATED_TRACKS } from '../src/data/jukebox';

describe('Break Beat Slay — Century Edition Data Integrity (100 Genres / 1,200 Creatures)', () => {
  it('defines exactly 100 parent genres with valid palettes, floor patterns, and BPM ranges', () => {
    expect(GENRE_LIST.length).toBe(100);
    const floorPatterns = new Set(GENRE_LIST.map((g) => g.floorPattern));
    expect(floorPatterns.size).toBe(20);
    for (const genre of GENRE_LIST) {
      expect(GENRES[genre.id]).toBeDefined();
      expect(genre.bpmRange[0]).toBeLessThanOrEqual(genre.defaultBpm);
      expect(genre.bpmRange[1]).toBeGreaterThanOrEqual(genre.defaultBpm);
      expect(genre.palette.bg).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(genre.palette.accent).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('defines exactly 144 subgenre modifiers including acid and all 36 behavior tags', () => {
    expect(SUBGENRE_LIST.length).toBe(144);
    expect(SUBGENRES.acid).toBeDefined();
    expect(SUBGENRES.acid.behaviorTag).toBe('acid_pool');
    const behaviorTags = new Set(SUBGENRE_LIST.map((s) => s.behaviorTag));
    expect(behaviorTags.size).toBe(36);
    for (const sub of SUBGENRE_LIST) {
      expect(sub.statMultipliers.hp).toBeGreaterThanOrEqual(0.7);
      expect(sub.statMultipliers.hp).toBeLessThanOrEqual(1.5);
      expect(sub.statMultipliers.speed).toBeGreaterThanOrEqual(0.7);
      expect(sub.statMultipliers.speed).toBeLessThanOrEqual(1.5);
      expect(sub.statMultipliers.damage).toBeGreaterThanOrEqual(0.7);
      expect(sub.statMultipliers.damage).toBeLessThanOrEqual(1.5);
      expect(sub.keywords.length).toBeGreaterThan(0);
    }
  });

  it('defines exactly 8 base enemies and 4 bosses per parent genre (1,200 unique total)', () => {
    const seenIds = new Set<string>();
    const seenSeeds = new Set<number>();
    const seenShapes = new Set<string>();
    const seenArchetypes = new Set<string>();

    for (const genre of GENRE_LIST) {
      const base = ENEMIES_BY_GENRE[genre.id];
      const bosses = BOSSES_BY_GENRE[genre.id];
      expect(base).toHaveLength(8);
      expect(bosses).toHaveLength(4);

      for (const e of base) {
        expect(e.isBoss).toBe(false);
        expect(e.genreId).toBe(genre.id);
        expect(e.hp).toBeGreaterThan(0);
        expect(seenIds.has(e.id)).toBe(false);
        seenIds.add(e.id);
        seenSeeds.add(e.spriteSeed);
        seenShapes.add(e.spriteShape);
        seenArchetypes.add(e.archetype);
        expect(ENEMY_MAP[e.id]).toBe(e);
      }
      for (const b of bosses) {
        expect(b.isBoss).toBe(true);
        expect(b.genreId).toBe(genre.id);
        expect(b.hp).toBeGreaterThan(100);
        expect(seenIds.has(b.id)).toBe(false);
        seenIds.add(b.id);
        seenSeeds.add(b.spriteSeed);
        seenShapes.add(b.spriteShape);
        seenArchetypes.add(b.archetype);
        expect(ENEMY_MAP[b.id]).toBe(b);
      }
    }
    expect(ENEMIES.length).toBe(1200);
    expect(seenIds.size).toBe(1200);
    expect(seenShapes.size).toBe(48);
    expect(seenArchetypes.size).toBe(10);
    expect(seenSeeds.size).toBeGreaterThanOrEqual(400);
  });

  it('defines at least 100 roguelite upgrades covering all 16 effect types', () => {
    expect(UPGRADES.length).toBeGreaterThanOrEqual(100);
    const ids = new Set(UPGRADES.map((u) => u.id));
    expect(ids.size).toBe(UPGRADES.length);
    const effects = new Set(UPGRADES.map((u) => u.effectType));
    expect(effects.size).toBe(16);
  });

  it('curated jukebox has 212+ tracks covering all 100 parent genres with valid YouTube IDs', () => {
    expect(CURATED_TRACKS.length).toBeGreaterThanOrEqual(212);
    const covered = new Set(CURATED_TRACKS.map((t) => t.parentGenre));
    for (const genre of GENRE_LIST) {
      expect(covered.has(genre.id)).toBe(true);
    }
    const trackIds = new Set<string>();
    for (const track of CURATED_TRACKS) {
      expect(trackIds.has(track.id)).toBe(false);
      trackIds.add(track.id);
      if (track.source === 'youtube') {
        expect(track.youtubeId).toMatch(/^[a-zA-Z0-9_-]{11}$/);
      }
      expect(track.bpm).toBeGreaterThanOrEqual(50);
      expect(track.bpm).toBeLessThanOrEqual(240);
    }
  });
});
