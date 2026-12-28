import { describe, it, expect } from 'vitest';
import { GameEngine } from '../src/game/GameEngine';
import { SynthEngine } from '../src/audio/SynthEngine';
import { BeatClock } from '../src/audio/BeatClock';
import { GENRE_LIST } from '../src/data/genres';
import type { MutatorId } from '../src/data/mutators';
import type { SongPhase, SongTrack } from '../src/types/game';

function createShortTrack(): SongTrack {
  return {
    id: 'phase_o_short',
    title: 'Phase O Boss Rush',
    artist: 'Test Runner',
    source: 'synth',
    bpm: 128,
    beatOffsetMs: 0,
    durationSec: 120,
    parentGenre: 'electronic',
    subgenres: ['acid', 'dnb'],
  };
}

interface SimResult {
  firstBossSpawnSec: number | null;
  finalBossSpawnSec: number | null;
  bossSeen: boolean;
  lastActiveBossHp: number | null;
  lastActiveBossMaxHp: number | null;
  score: number;
  songTime: number;
  status: string;
}

function runBossSim(mutators: MutatorId[], maxSec: number): SimResult {
  const engine = new GameEngine({
    track: createShortTrack(),
    seed: 1337,
    mutators,
  });

  // Auto-pick the first upgrade on level up so the simulation stays active.
  engine.on((ev) => {
    if (ev.type === 'level_up' && ev.choices.length > 0) {
      engine.chooseUpgrade(ev.choices[0].id);
    }
  });

  engine.start();

  const dt = 1 / 60;
  const totalFrames = Math.ceil(maxSec / dt);
  let firstBossSpawnSec: number | null = null;
  let finalBossSpawnSec: number | null = null;
  let lastActiveBossHp: number | null = null;
  let lastActiveBossMaxHp: number | null = null;

  for (let frame = 0; frame < totalFrames; frame++) {
    const snap = engine.getSnapshot();
    if (snap.status === 'GAME_OVER' || snap.status === 'VICTORY') break;

    // Orbit gently and attack/dash regularly to keep the player alive & fighting.
    const angle = frame * 0.04;
    engine.move(Math.cos(angle), Math.sin(angle));

    if (snap.activeBoss) {
      engine.aimAt(snap.activeBoss.x, snap.activeBoss.y);
      if (firstBossSpawnSec === null) {
        firstBossSpawnSec = snap.elapsedSec;
      }
      if (snap.phase === 'FINAL_BOSS' && finalBossSpawnSec === null) {
        finalBossSpawnSec = snap.elapsedSec;
      }
      lastActiveBossHp = snap.activeBoss.hp;
      lastActiveBossMaxHp = snap.activeBoss.maxHp;
      expect(Number.isNaN(snap.activeBoss.hp)).toBe(false);
      expect(Number.isNaN(snap.activeBoss.maxHp)).toBe(false);
      expect(Number.isFinite(snap.activeBoss.x)).toBe(true);
      expect(Number.isFinite(snap.activeBoss.y)).toBe(true);
    } else {
      engine.aim(angle + Math.PI / 2);
    }

    if (frame % 15 === 0) {
      engine.triggerAttack();
    }
    if (frame % 90 === 0) {
      engine.triggerDash();
    }

    engine.update(dt);

    const post = engine.getSnapshot();
    // Assert zero NaNs across core numeric state during every tick.
    expect(Number.isFinite(post.elapsedSec)).toBe(true);
    expect(Number.isFinite(post.score)).toBe(true);
    expect(Number.isFinite(post.player.x)).toBe(true);
    expect(Number.isFinite(post.player.y)).toBe(true);
    expect(Number.isFinite(post.player.hp)).toBe(true);
    expect(Number.isFinite(post.player.maxHp)).toBe(true);
    expect(Number.isFinite(post.enemyCount)).toBe(true);
    expect(post.score).toBeGreaterThanOrEqual(0);
    if (post.activeBoss) {
      expect(Number.isFinite(post.activeBoss.hp)).toBe(true);
      expect(Number.isFinite(post.activeBoss.maxHp)).toBe(true);
      expect(post.activeBoss.maxHp).toBeGreaterThan(0);
    }
  }

  const end = engine.getSnapshot();
  return {
    firstBossSpawnSec,
    finalBossSpawnSec,
    bossSeen: firstBossSpawnSec !== null,
    lastActiveBossHp,
    lastActiveBossMaxHp,
    score: end.score,
    songTime: end.elapsedSec,
    status: end.status,
  };
}

describe('Phase O — Boss Rush + Turbo Bosses & Sound Test 100-Genre Cycle', () => {
  it('spawns bosses significantly earlier with boss_rush + turbo_bosses and produces zero NaNs', () => {
    const rush = runBossSim(['boss_rush', 'turbo_bosses'], 75);
    const normal = runBossSim([], 75);

    expect(rush.bossSeen).toBe(true);
    expect(rush.firstBossSpawnSec).not.toBeNull();
    expect(rush.lastActiveBossMaxHp).not.toBeNull();
    expect(rush.lastActiveBossMaxHp!).toBeGreaterThan(0);
    expect(Number.isFinite(rush.lastActiveBossHp!)).toBe(true);
    expect(Number.isFinite(rush.score)).toBe(true);
    expect(rush.score).toBeGreaterThanOrEqual(0);

    // Boss Rush compresses phase times so the boss arrives far earlier than baseline.
    if (normal.firstBossSpawnSec !== null) {
      expect(rush.firstBossSpawnSec!).toBeLessThan(normal.firstBossSpawnSec * 0.75);
    } else {
      // Normal run didn't even spawn a boss within the simulated window.
      expect(rush.firstBossSpawnSec!).toBeLessThan(40);
    }
  });

  it('cycles all 140 GENRE_LIST entries through a single SynthEngine + BeatClock safely in Node', () => {
    expect(GENRE_LIST).toHaveLength(140);

    const synth = new SynthEngine();
    const clock = new BeatClock();
    const phases: SongPhase[] = ['INTRO', 'VERSE', 'CHORUS', 'FINAL_BOSS', 'ENCORE'];

    for (const genre of GENRE_LIST) {
      expect(() => {
        synth.setGenre(genre.id);
        clock.start(genre.defaultBpm, 0);
        clock.update(0.05);
        for (const phase of phases) {
          synth.setIntensity(phase, phase === 'ENCORE');
        }
      }).not.toThrow();

      expect(synth.getSpectrum()).toBeNull();
    }
  });
});
