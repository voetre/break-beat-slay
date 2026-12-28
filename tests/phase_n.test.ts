import { describe, it, expect } from 'vitest';
import {
  encodeChallengeParams,
  encodeChallengeUrl,
  decodeChallengeSearch,
  rollRandomRun,
} from '../src/game/RunShare';
import { SaveManager } from '../src/game/SaveManager';
import { GENRES } from '../src/data/genres';
import { SUBGENRES } from '../src/data/subgenres';
import { CHARACTERS } from '../src/data/characters';

describe('Phase N — Shareable Challenge Links, Randomizer & Memory-Card Backup', () => {
  it('encodes and decodes ChallengeConfig URLs cleanly with full round-trip fidelity', () => {
    const url = encodeChallengeUrl('https://voetre.github.io/break-beat-slay/?old=1#hash', {
      parentGenre: 'synthwave',
      subgenres: ['acid', 'eurobeat'],
      characterId: 'neon_ronin',
      mutators: ['double_time', 'lucky_crates'],
      seed: 42069,
      bpm: 132,
      title: 'Midnight Drift Test',
    });

    expect(url.startsWith('https://voetre.github.io/break-beat-slay/?')).toBe(true);
    const search = url.slice(url.indexOf('?'));
    const decoded = decodeChallengeSearch(search);
    expect(decoded).not.toBeNull();
    expect(decoded?.parentGenre).toBe('synthwave');
    expect(decoded?.subgenres).toEqual(['acid', 'eurobeat']);
    expect(decoded?.characterId).toBe('neon_ronin');
    expect(decoded?.mutators).toEqual(['double_time', 'lucky_crates']);
    expect(decoded?.seed).toBe(42069);
    expect(decoded?.bpm).toBe(132);
    expect(decoded?.title).toBe('Midnight Drift Test');
  });

  it('rejects missing or invalid genres and caps/filters bad params safely', () => {
    expect(decodeChallengeSearch('')).toBeNull();
    expect(decodeChallengeSearch('?genre=not_a_real_genre')).toBeNull();

    const params = encodeChallengeParams({
      parentGenre: 'electronic',
      subgenres: ['acid', 'dubstep', 'trance', 'doom'],
      characterId: 'vinyl_knight',
      mutators: ['no_dash'],
      seed: 7,
    });
    const decoded = decodeChallengeSearch(`?${params}`);
    expect(decoded?.subgenres.length).toBeLessThanOrEqual(3);
  });

  it('rollRandomRun always produces valid 100-genre / 120-subgenre / 12-class runs', () => {
    for (let i = 0; i < 20; i++) {
      const roll = rollRandomRun();
      expect(GENRES[roll.track.parentGenre]).toBeDefined();
      expect(roll.track.subgenres.length).toBeGreaterThanOrEqual(1);
      expect(roll.track.subgenres.length).toBeLessThanOrEqual(3);
      for (const sub of roll.track.subgenres) {
        expect(SUBGENRES[sub]).toBeDefined();
      }
      expect(CHARACTERS[roll.characterId]).toBeDefined();
      expect(Number.isInteger(roll.seed)).toBe(true);
      expect(roll.seed).toBeGreaterThan(0);
    }
  });

  it('SaveManager exports and imports wrapped Memory Card JSON safely without corrupting on bad input', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const save = new SaveManager(storage);
    save.addCredits(970);
    expect(save.unlockCharacter('neon_ronin').ok).toBe(true);
    expect(save.setSelectedCharacter('neon_ronin')).toBe(true);
    save.updateSettings({ globalBeatOffsetMs: -15 });

    const exported = save.exportSaveJson();
    expect(exported).toContain('break-beat-slay-memcard-v1');

    // Fresh manager restores cleanly
    const restored = new SaveManager({
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    expect(restored.importSaveJson(exported)).toBe(true);
    expect(restored.getData().beatCredits).toBe(250);
    expect(restored.getData().selectedCharacter).toBe('neon_ronin');
    expect(restored.getData().settings.globalBeatOffsetMs).toBe(-15);

    // Rejects corrupt/invalid inputs without mutating existing state
    expect(restored.importSaveJson('{bad json')).toBe(false);
    expect(restored.importSaveJson('[]')).toBe(false);
    expect(restored.importSaveJson('"hello"')).toBe(false);
    expect(restored.importSaveJson('{"format":"wrong-format","data":{}}')).toBe(false);
    expect(restored.getData().beatCredits).toBe(250);
  });
});
