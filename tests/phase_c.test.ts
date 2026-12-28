import { describe, expect, it } from 'vitest';
import { BeatClock } from '../src/audio/BeatClock';
import { UPGRADES } from '../src/data/upgrades';
import { CHARACTER_LIST } from '../src/data/characters';
import { META_UPGRADES } from '../src/data/metaShop';
import { GameEngine, computeRunCredits, styleRankFor, type GameEvent } from '../src/game/GameEngine';
import { SaveManager, SAVE_KEY, sanitizeSave } from '../src/game/SaveManager';
import { evaluateTrophies, awardTrophies } from '../src/game/TrophyChecker';
import type { RunSummary, SongTrack, UpgradeDefinition } from '../src/types/game';

function track(overrides: Partial<SongTrack> = {}): SongTrack {
  return {
    id: 'pc',
    title: 'Phase C',
    artist: 'Tester',
    source: 'synth',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 200,
    parentGenre: 'electronic',
    subgenres: [],
    ...overrides,
  };
}

function memStorage(initial?: Record<string, string>) {
  const mem = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    mem,
    storage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
  };
}

/** Drives an engine until it opens a level-up (bot keeps itself alive). */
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

describe('SaveManager meta-progression', () => {
  it('migrates an old save with safe defaults', () => {
    const old = { discoveredEnemies: ['a'], runHistory: [], highScore: 10, settings: {} };
    const { storage } = memStorage({ [SAVE_KEY]: JSON.stringify(old) });
    const d = new SaveManager(storage).getData();
    expect(d.discoveredEnemies).toEqual(['a']);
    expect(d.beatCredits).toBe(0);
    expect(d.metaLevels).toEqual({});
    expect(d.unlockedCharacters).toEqual(['vinyl_knight', 'bass_crusher']);
    expect(d.selectedCharacter).toBe('vinyl_knight');
    expect(d.unlockedTrophies).toEqual([]);
  });

  it('sanitizes bad meta data', () => {
    const d = sanitizeSave({
      beatCredits: -50,
      metaLevels: { max_hp: 99, bogus: 3, damage: 'x' },
      unlockedCharacters: ['synth_mage', 'nope'],
      selectedCharacter: 'bomber_808',
      unlockedTrophies: ['first_blood', 'fake'],
    });
    expect(d.beatCredits).toBe(0);
    expect(d.metaLevels).toEqual({ max_hp: 5 });
    expect(d.unlockedCharacters).toEqual(['vinyl_knight', 'bass_crusher', 'synth_mage']);
    expect(d.selectedCharacter).toBe('vinyl_knight'); // bomber not unlocked
    expect(d.unlockedTrophies).toEqual(['first_blood']);
  });

  it('buys meta upgrades, unlocks/selects characters, unlocks trophies and persists', () => {
    const { storage } = memStorage();
    const sm = new SaveManager(storage);
    expect(sm.buyMetaUpgrade('max_hp')).toEqual({ ok: false, reason: 'insufficient' });
    expect(sm.addCredits(500)).toBe(500);
    const r = sm.buyMetaUpgrade('max_hp');
    expect(r).toEqual({ ok: true, level: 1, cost: 40, credits: 460 });
    expect(sm.getMetaLevel('max_hp')).toBe(1);
    expect(sm.buyMetaUpgrade('nope').ok).toBe(false);

    expect(sm.setSelectedCharacter('tempo_assassin')).toBe(false);
    expect(sm.unlockCharacter('tempo_assassin')).toEqual({ ok: true, cost: 150, credits: 310 });
    expect(sm.unlockCharacter('tempo_assassin').ok).toBe(false);
    expect(sm.setSelectedCharacter('tempo_assassin')).toBe(true);

    expect(sm.unlockTrophy('first_blood')).toBe(true);
    expect(sm.unlockTrophy('first_blood')).toBe(false);
    expect(sm.getCredits()).toBe(310 + 25); // trophy credit reward

    const sm2 = new SaveManager(storage);
    expect(sm2.getSelectedCharacter()).toBe('tempo_assassin');
    expect(sm2.getMetaLevel('max_hp')).toBe(1);
    expect(sm2.isTrophyUnlocked('first_blood')).toBe(true);
    expect(sm2.getCredits()).toBe(335);
  });

  it('caps meta upgrades at max level', () => {
    const sm = new SaveManager(memStorage().storage);
    sm.addCredits(100000);
    const def = META_UPGRADES[0];
    for (let i = 0; i < def.maxLevel; i++) expect(sm.buyMetaUpgrade(def.id).ok).toBe(true);
    expect(sm.buyMetaUpgrade(def.id)).toEqual({ ok: false, reason: 'maxed' });
  });
});

describe('GameEngine Phase C systems', () => {
  it('keeps classic stats when no loadout is given', () => {
    const s = new GameEngine({ track: track(), seed: 1 }).getSnapshot();
    expect(s.player.maxHp).toBe(100);
    expect(s.player.groove).toBe(0);
    expect(s.rerollsLeft).toBe(1);
    expect(s.styleRank).toBe('D');
    expect(s.characterId).toBeUndefined();
  });

  it('applies DJ class, meta and mutator stats', () => {
    const e = new GameEngine({
      track: track(),
      seed: 1,
      characterId: 'bass_crusher',
      mutators: ['glass_cannon'],
      metaLevels: { max_hp: 2, groove_start: 1, rerolls: 2 },
    });
    const s = e.getSnapshot();
    expect(s.player.maxHp).toBe(Math.round(150 * 0.5 + 20));
    expect(s.player.groove).toBe(15);
    expect(s.rerollsLeft).toBe(3);
    expect(s.characterId).toBe('bass_crusher');
    expect(s.mutators).toEqual(['glass_cannon']);
    expect(e.getMutatorMultipliers().scoreMult).toBeCloseTo(1.35);
  });

  it('simulates every DJ class with mutators without NaNs', () => {
    for (const c of CHARACTER_LIST) {
      const e = new GameEngine({
        track: track({ subgenres: ['acid'] }),
        seed: 5,
        characterId: c.id,
        mutators: ['double_time', 'chaos_mods', 'encore_horde', 'boss_rush', 'iron_beat'],
      });
      e.start();
      for (let f = 0; f < 60 * 12; f++) {
        if (e.getStatus() === 'LEVEL_UP') e.chooseUpgrade(e.getSnapshot().pendingUpgradeChoices[0].id);
        const w = e.getRenderWorld();
        (w.player as { hp: number }).hp = w.player.maxHp;
        if (w.enemies[0]) e.aimAt(w.enemies[0].x, w.enemies[0].y);
        if (f % 15 === 0) e.triggerAttack();
        e.update(1 / 60);
        for (const en of w.enemies) expect(Number.isFinite(en.hp) && Number.isFinite(en.x)).toBe(true);
      }
      expect(Number.isFinite(e.getSnapshot().score)).toBe(true);
    }
  });

  it('starts Double Time synth tracks at a faster BPM', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: track({ bpm: 120 }), seed: 1, clock, mutators: ['double_time'] });
    e.start();
    expect(clock.getBpm()).toBeCloseTo(150);
  });

  it('rerolls level-up choices and consumes charges', () => {
    const e = new GameEngine({ track: track(), seed: 11, metaLevels: { rerolls: 1 } });
    const events: GameEvent[] = [];
    e.on((ev) => ev.type === 'reroll' && events.push(ev));
    e.start();
    expect(e.rerollUpgrades()).toBe(false); // not in LEVEL_UP
    expect(runUntilLevelUp(e)).toBe(true);
    const before = e.getSnapshot().pendingUpgradeChoices.map((u) => u.id);
    expect(e.rerollUpgrades()).toBe(true);
    const after = e.getSnapshot().pendingUpgradeChoices.map((u) => u.id);
    expect(after.length).toBe(before.length);
    expect(after.some((id) => before.includes(id))).toBe(false);
    expect(e.getRerollsLeft()).toBe(1);
    expect(e.rerollUpgrades()).toBe(true);
    expect(e.rerollUpgrades()).toBe(false);
    expect(events.length).toBe(2);
  });

  it('activates synergies when both relics are owned', () => {
    const e = new GameEngine({ track: track(), seed: 3 });
    const synergyEvents: string[] = [];
    e.on((ev) => ev.type === 'synergy' && synergyEvents.push(ev.id));
    e.start();
    const internals = e as unknown as { pendingChoices: UpgradeDefinition[] };
    const byId = (id: string) => UPGRADES.find((u) => u.id === id) as UpgradeDefinition;

    expect(runUntilLevelUp(e)).toBe(true);
    internals.pendingChoices = [byId('hot_stylus')];
    expect(e.synergiesCompletedBy('hot_stylus')).toEqual([]);
    expect(e.chooseUpgrade('hot_stylus')).toBe(true);

    expect(runUntilLevelUp(e)).toBe(true);
    internals.pendingChoices = [byId('gold_record')];
    expect(e.synergiesCompletedBy('gold_record').map((s) => s.id)).toEqual(['superheated_master']);
    expect(e.chooseUpgrade('gold_record')).toBe(true);
    expect(synergyEvents).toEqual(['superheated_master']);
    expect(e.getSnapshot().activeSynergies).toEqual(['superheated_master']);
  });

  it('climbs style ranks and triggers FEVER OVERDRIVE', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: track(), seed: 1, clock });
    const fever: boolean[] = [];
    e.on((ev) => ev.type === 'fever' && fever.push(ev.active));
    e.start();
    for (let b = 1; b <= 40; b++) {
      // Advance the sim 0.15s landing exactly on beat b (clears the attack cooldown).
      // A level-up freezes the sim mid-step, so resolve it and redo the step.
      for (let tries = 0; tries < 5; tries++) {
        clock.seek(b * 0.5 - 0.15);
        e.update(0);
        e.update(0.075); // engine clamps dt to 0.1s
        e.update(0.075);
        if (e.getStatus() !== 'LEVEL_UP') break;
        while (e.getStatus() === 'LEVEL_UP') e.chooseUpgrade(e.getSnapshot().pendingUpgradeChoices[0].id);
      }
      const p = e.getRenderWorld().player as { hp: number; invulnTimer: number };
      p.hp = 100;
      p.invulnTimer = 99; // keep combo intact
      expect(e.triggerAttack()).toBe('PERFECT');
    }
    const s = e.getSnapshot();
    expect(s.combo).toBe(40);
    expect(['S', 'SS', 'SSS']).toContain(s.styleRank);
    expect(s.feverActive).toBe(true);
    expect(fever[0]).toBe(true);
  });

  it('maps style scores and computes credits', () => {
    expect(styleRankFor(0)).toBe('D');
    expect(styleRankFor(50)).toBe('A');
    expect(styleRankFor(100)).toBe('SSS');
    const base = computeRunCredits({ score: 4000, kills: 100, bossesDefeated: 2, victory: true, levelReached: 11 });
    expect(base).toBe(Math.round(10 + 35 + 40 + 15 + 50));
    expect(computeRunCredits({ score: 4000, kills: 100, bossesDefeated: 2, victory: true, levelReached: 11, mutatorCreditMult: 2, metaCreditMult: 1.5 })).toBe(Math.round(150 * 3));
  });

  it('reports run extras in the summary', () => {
    const e = new GameEngine({ track: track(), seed: 2, characterId: 'synth_mage', mutators: ['iron_beat'] });
    e.start();
    e.update(0.5);
    const sum = e.getRunSummary();
    expect(sum.characterId).toBe('synth_mage');
    expect(sum.mutators).toEqual(['iron_beat']);
    expect(typeof sum.creditsEarned).toBe('number');
    expect(sum.peakStyleRank).toBe('D');
  });
});

describe('Trophy checks', () => {
  const run = (over: Partial<RunSummary> = {}): RunSummary => ({
    id: 'r',
    timestamp: 0,
    trackTitle: 't',
    parentGenre: 'electronic',
    subgenres: ['acid'],
    victory: true,
    score: 1000,
    kills: 3,
    maxCombo: 10,
    accuracyPct: 90,
    durationSec: 100,
    levelReached: 3,
    mutators: ['glass_cannon', 'boss_rush', 'iron_beat'],
    peakStyleRank: 'SSS',
    synergies: ['superheated_master'],
    maxPerfectChain: 30,
    ...over,
  });

  it('evaluates run and career trophies', () => {
    const sm = new SaveManager(memStorage().storage);
    sm.recordCareer(run());
    const ids = evaluateTrophies(sm.getData(), run());
    for (const id of ['first_blood', 'perfect_chain_25', 'acid_survivor', 'sss_style_rank', 'synergy_alchemist', 'glass_victor', 'mutator_maniac', 'iron_metronome']) {
      expect(ids).toContain(id);
    }
    expect(ids).not.toContain('perfect_chain_100');
    expect(ids).not.toContain('deck_collector');
    const awarded = awardTrophies(sm, run());
    expect(awarded.length).toBe(ids.length);
    expect(evaluateTrophies(sm.getData(), run())).toEqual([]);
    expect(sm.getCredits()).toBe(awarded.reduce((n, t) => n + t.creditReward, 0));
  });
});
