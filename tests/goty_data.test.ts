import { describe, it, expect } from 'vitest';
import { CHARACTERS, CHARACTER_LIST, type PlayableCharacterId } from '../src/data/characters';
import { SYNERGIES, findActiveSynergies } from '../src/data/synergies';
import { UPGRADES } from '../src/data/upgrades';

describe('GOTY Data — DJ Classes & Relic Synergies', () => {
  it('defines 16 unique playable DJ classes with valid stats and starter unlocks', () => {
    const expectedIds: PlayableCharacterId[] = [
      'vinyl_knight',
      'bass_crusher',
      'tempo_assassin',
      'synth_mage',
      'scratch_necro',
      'bomber_808',
      'turntable_monk',
      'cyber_shredder',
      'dub_alchemist',
      'clockwork_maestro',
      'pixel_paladin',
      'neon_ronin',
      'amapiano_sage',
      'gabber_berserker',
      'breakcore_phantom',
      'valkyrie_maestro',
    ];

    expect(CHARACTER_LIST).toHaveLength(16);
    const seenIds = new Set<string>();
    const seenStyles = new Set<string>();

    for (const id of expectedIds) {
      expect(CHARACTERS[id]).toBeDefined();
      expect(CHARACTERS[id].id).toBe(id);
    }

    for (const ch of CHARACTER_LIST) {
      expect(seenIds.has(ch.id)).toBe(false);
      seenIds.add(ch.id);
      seenStyles.add(ch.weaponStyle);

      expect(ch.name.length).toBeGreaterThan(0);
      expect(ch.primaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(ch.accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(ch.visorColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(ch.baseHp).toBeGreaterThan(0);
      expect(ch.moveSpeed).toBeGreaterThan(0);
      expect(ch.damageMult).toBeGreaterThan(0);
      expect(ch.attackRange).toBeGreaterThan(0);
      expect(ch.attackArc).toBeGreaterThan(0);
      expect(ch.grooveGainMult).toBeGreaterThan(0);
      expect(ch.critPerfectBonus).toBeGreaterThanOrEqual(0);
      expect(ch.startingOrbitals).toBeGreaterThanOrEqual(0);
      expect(ch.unlockCost).toBeGreaterThanOrEqual(0);
    }

    expect(seenStyles.size).toBe(6);
    expect(CHARACTERS.vinyl_knight.unlockCost).toBe(0);
    expect(CHARACTERS.bass_crusher.unlockCost).toBe(0);
    expect(CHARACTERS.scratch_necro.startingOrbitals).toBeGreaterThanOrEqual(1);
  });

  it('defines 36 unique synergies referencing real existing upgrade IDs', () => {
    const validUpgradeIds = new Set(UPGRADES.map((u) => u.id));
    expect(SYNERGIES).toHaveLength(36);

    const seenSynergyIds = new Set<string>();
    for (const syn of SYNERGIES) {
      expect(seenSynergyIds.has(syn.id)).toBe(false);
      seenSynergyIds.add(syn.id);

      const [first, second] = syn.requiredUpgrades;
      expect(first).not.toBe(second);
      expect(validUpgradeIds.has(first)).toBe(true);
      expect(validUpgradeIds.has(second)).toBe(true);
      expect(syn.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(Object.keys(syn.statBonuses).length).toBeGreaterThan(0);
    }
  });

  it('activates synergies accurately via findActiveSynergies', () => {
    expect(findActiveSynergies({})).toEqual([]);
    expect(findActiveSynergies({ hot_stylus: 2 })).toEqual([]);

    const active = findActiveSynergies({
      hot_stylus: 1,
      gold_record: 1,
      orbit_cd: 2,
      echo_chord: 1,
      vampire_vinyl: 1,
    });
    const activeIds = active.map((s) => s.id);
    expect(activeIds).toContain('superheated_master');
    expect(activeIds).toContain('disc_singularity');
    expect(activeIds).not.toContain('blood_diamond_drop');
    expect(active).toHaveLength(2);
  });
});
