import { describe, expect, it } from 'vitest';
import { BeatClock } from '../audio/BeatClock';
import { estimateBpmFromSamples, parseYouTubeId } from '../audio/YouTubeBridge';
import { SynthEngine } from '../audio/SynthEngine';
import { GameEngine, type GameEvent } from './GameEngine';
import { SaveManager, SAVE_KEY } from './SaveManager';
import type { SongPhase, SongTrack, SubgenreId } from '../types/game';

const ALL_SUBS: SubgenreId[] = [
  'acid', 'dnb', 'dubstep', 'trance', 'synthwave', 'thrash', 'doom', 'blackmetal', 'trap', 'boombap',
  'industrial', 'shoegaze', 'psychedelic', 'ska', 'chiptune', 'bebop', 'baroque', 'cinematic',
  'afrobeat', 'bluegrass', 'phonk', 'jungle', 'idolpop', 'darkwave',
];

function track(overrides: Partial<SongTrack> = {}): SongTrack {
  return {
    id: 't1',
    title: 'Test Track',
    artist: 'Tester',
    source: 'synth',
    bpm: 120,
    beatOffsetMs: 0,
    durationSec: 200,
    parentGenre: 'electronic',
    subgenres: ['acid', 'dubstep'],
    ...overrides,
  };
}

describe('BeatClock', () => {
  it('tracks beats and judges timing windows', () => {
    const c = new BeatClock();
    c.start(120, 0); // 0.5s per beat
    c.update(0.25);
    c.update(0.25);
    expect(c.getBeatIndex()).toBe(1);
    expect(c.getBeatProgress()).toBeCloseTo(0, 5);
    expect(c.judgeTiming()).toBe('PERFECT');
    c.seek(0.62); // 120ms late
    expect(c.judgeTiming()).toBe('GOOD');
    c.seek(0.75); // 250ms off
    expect(c.judgeTiming()).toBe('OFF');
    expect(c.judgeTiming(2)).toBe('GOOD');
  });

  it('follows an external time source', () => {
    const c = new BeatClock();
    c.start(100, 0);
    c.update(0.016, 30);
    expect(c.getSongTime()).toBeCloseTo(30, 1);
    expect(c.isUsingExternalTime()).toBe(true);
  });

  it('pauses internal time', () => {
    const c = new BeatClock();
    c.start(120);
    c.update(1);
    c.pause();
    c.update(1);
    expect(c.getSongTime()).toBeCloseTo(0.25, 5); // dt is clamped to 0.25 per update
  });
});

describe('SynthEngine (headless)', () => {
  it('is a safe no-op without Web Audio', () => {
    const s = new SynthEngine();
    expect(s.init()).toBe(false);
    s.playSlash('PERFECT');
    s.playBossSpawn();
    s.update(new BeatClock());
  });
});

describe('YouTubeBridge helpers', () => {
  it('parses ids', () => {
    expect(parseYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('nope')).toBeNull();
  });

  it('estimates BPM from a synthetic click track', () => {
    const sr = 8000;
    const bpm = 128;
    const samples = new Float32Array(sr * 20);
    const period = (60 / bpm) * sr;
    for (let b = 0; b * period < samples.length; b++) {
      const start = Math.round(b * period);
      for (let i = 0; i < 200 && start + i < samples.length; i++) samples[start + i] = Math.sin(i * 0.5) * (1 - i / 200);
    }
    const r = estimateBpmFromSamples(samples, sr);
    expect(Math.abs(r.bpm - bpm)).toBeLessThan(2);
  });
});

describe('SaveManager', () => {
  it('falls back to memory storage and persists via injected storage', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    const sm = new SaveManager(storage);
    expect(sm.discoverEnemy('x')).toBe(true);
    expect(sm.discoverEnemy('x')).toBe(false);
    sm.updateSettings({ strictBeatMode: true, masterVolume: 5 });
    expect(mem.has(SAVE_KEY)).toBe(true);
    const sm2 = new SaveManager(storage);
    expect(sm2.getData().discoveredEnemies).toEqual(['x']);
    expect(sm2.getSettings().strictBeatMode).toBe(true);
    expect(sm2.getSettings().masterVolume).toBe(1);
    expect(new SaveManager().getData().highScore).toBe(0);
  });

  it('survives corrupt data', () => {
    const storage = { getItem: () => '{not json', setItem: () => undefined, removeItem: () => undefined };
    expect(new SaveManager(storage).getData().runHistory).toEqual([]);
  });
});

describe('GameEngine (headless)', () => {
  it('runs a full song with every subgenre without NaNs and walks through phases', () => {
    const engine = new GameEngine({ track: track({ subgenres: ALL_SUBS }), seed: 7 });
    const phases = new Set<SongPhase>();
    const events: GameEvent['type'][] = [];
    engine.on((e) => {
      events.push(e.type);
      if (e.type === 'phase_change') phases.add(e.phase);
    });
    engine.start();
    const dt = 1 / 60;
    let frame = 0;
    // God-mode bot: wander, aim at nearest enemy, attack on beats, choose upgrades.
    while (frame < 60 * 220 && engine.getStatus() !== 'VICTORY') {
      const snap = engine.getSnapshot();
      if (snap.status === 'GAME_OVER') break;
      if (snap.status === 'LEVEL_UP') {
        engine.chooseUpgrade(snap.pendingUpgradeChoices[0].id);
      }
      const w = engine.getRenderWorld();
      (w.player as { hp: number }).hp = w.player.maxHp; // keep the bot alive
      engine.move(Math.cos(frame / 90), Math.sin(frame / 130));
      const target = w.enemies[0];
      if (target) engine.aimAt(target.x, target.y);
      if (frame % 30 === 0) engine.triggerAttack();
      if (frame % 200 === 0) engine.triggerDash();
      engine.triggerBreakBurst();
      engine.update(dt);
      frame++;

      for (const e of w.enemies) {
        expect(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp)).toBe(true);
      }
      expect(Number.isFinite(w.player.x) && Number.isFinite(w.camera.x)).toBe(true);
    }
    const snap = engine.getSnapshot();
    expect(phases.has('VERSE')).toBe(true);
    expect(phases.has('CHORUS')).toBe(true);
    expect(phases.has('MINIBOSS')).toBe(true);
    expect(phases.has('FINAL_BOSS')).toBe(true);
    expect(events).toContain('boss_spawn');
    expect(events).toContain('level_up');
    expect(snap.kills).toBeGreaterThan(10);
    expect(snap.perfectHits + snap.goodHits + snap.offHits).toBeGreaterThan(100);
    const w = engine.getRenderWorld();
    expect(w.arenaWidth).toBe(800);
    expect(w.arenaHeight).toBe(540);
  });

  it('applies beat judgment multipliers and strict mode misses', () => {
    const clock = new BeatClock();
    const engine = new GameEngine({ track: track({ subgenres: [] }), seed: 1, clock, settings: { strictBeatMode: true } });
    engine.start();
    clock.seek(1.0); // exactly on beat 2
    engine.update(0);
    expect(engine.triggerAttack()).toBe('PERFECT');
    let s = engine.getSnapshot();
    expect(s.combo).toBe(1);
    expect(s.player.groove).toBe(12);
    engine.update(0.1);
    engine.update(0.1); // clear attack cooldown; now 200ms off-beat
    expect(engine.triggerAttack()).toBe('OFF');
    s = engine.getSnapshot();
    expect(s.combo).toBe(0);
    expect(s.offHits).toBe(1);
  });

  it('scales phase timings for short tracks', () => {
    const engine = new GameEngine({ track: track({ durationSec: 100 }), seed: 3 });
    const phases: SongPhase[] = [];
    engine.on((e) => e.type === 'phase_change' && phases.push(e.phase));
    engine.start();
    for (let i = 0; i < 60 * 80; i++) {
      (engine.getRenderWorld().player as { hp: number }).hp = 100;
      if (engine.getStatus() === 'LEVEL_UP') engine.chooseUpgrade(engine.getSnapshot().pendingUpgradeChoices[0].id);
      engine.update(1 / 60);
    }
    expect(phases).toContain('FINAL_BOSS'); // 75% of 100s = 75s
  });

  it('pauses and resumes', () => {
    const engine = new GameEngine({ track: track(), seed: 2 });
    engine.start();
    engine.update(0.5);
    engine.togglePause();
    expect(engine.getStatus()).toBe('PAUSED');
    const t = engine.getSnapshot().elapsedSec;
    engine.update(0.5);
    expect(engine.getSnapshot().elapsedSec).toBe(t);
    engine.togglePause();
    expect(engine.getStatus()).toBe('PLAYING');
  });

  it('supports debug enemy spawn disable, enemy clearing, and live map overrides on any song', () => {
    const engine = new GameEngine({
      track: track({ parentGenre: 'techno', subgenres: ['acid'] }),
      seed: 11,
      debugDisableEnemySpawns: true,
      debugMapOverride: 'battlefield',
    });
    engine.start();
    expect(engine.getRenderWorld().castleTerrain?.stage).toBe('battlefield');

    for (let i = 0; i < 60 * 35; i++) {
      engine.update(1 / 60);
    }
    expect(engine.getRenderWorld().enemies.length).toBe(0);

    engine.setDebugMapOverride('castle_hall');
    expect(engine.getRenderWorld().castleTerrain?.stage).toBe('castle_hall');

    engine.setDebugMapOverride('dungeon_lava_cross');
    expect(engine.getRenderWorld().castleTerrain?.stage).toBe('castle_dungeon');
    expect(engine.getRenderWorld().castleTerrain?.archetype).toBe('lava_cross');

    engine.setDebugDisableEnemySpawns(false);
    for (let i = 0; i < 60 * 10; i++) {
      (engine.getRenderWorld().player as { hp: number }).hp = 100;
      engine.update(1 / 60);
    }
    expect(engine.getRenderWorld().enemies.length).toBeGreaterThan(0);

    engine.clearAllEnemies();
    expect(engine.getRenderWorld().enemies.length).toBe(0);
  });
});
