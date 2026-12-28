import { describe, expect, it } from 'vitest';
import { BeatClock } from '../src/audio/BeatClock';
import { GENRES } from '../src/data/genres';
import {
  CHEST_CREDITS,
  CHEST_GROOVE,
  CRATE_CAP,
  SHRINE_CREDITS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  GameEngine,
  buildStageProps,
  type GameEvent,
} from '../src/game/GameEngine';
import type { ArenaCrate, ParentGenreId, Pickup, PlayerState, SongTrack } from '../src/types/game';

function track(overrides: Partial<SongTrack> = {}): SongTrack {
  return {
    id: 'arena',
    title: 'Arena Test',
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

type MutablePlayer = { -readonly [K in keyof PlayerState]: PlayerState[K] };

const player = (e: GameEngine) => e.getRenderWorld().player as MutablePlayer;

function collect(e: GameEngine): GameEvent[] {
  const events: GameEvent[] = [];
  e.on((ev) => events.push(ev));
  return events;
}

/** Kills an enemy through the engine's own death path (rewards + drops). */
function kill(e: GameEngine, enemy: unknown): void {
  (e as unknown as { killEnemy(en: unknown, rewards: boolean): void }).killEnemy(enemy, true);
}

function resolveLevelUps(e: GameEngine): void {
  while (e.getStatus() === 'LEVEL_UP') e.chooseUpgrade(e.getSnapshot().pendingUpgradeChoices[0].id);
}

/** Lands the sim exactly on `beat` (120 BPM → 0.5s/beat) with the attack cooldown cleared. */
function landOnBeat(e: GameEngine, clock: BeatClock, beatTime: number): void {
  for (let tries = 0; tries < 5; tries++) {
    clock.seek(beatTime - 0.15);
    e.update(0);
    e.update(0.075);
    e.update(0.075);
    if (e.getStatus() !== 'LEVEL_UP') return;
    resolveLevelUps(e);
  }
}

/** Places a fresh crate right in front of the player along the current aim. */
function crateInFront(e: GameEngine, hp = 1): ArenaCrate {
  const crate = e.getArenaObjects().crates[0] as ArenaCrate;
  const p = player(e);
  crate.x = p.x + 40;
  crate.y = p.y;
  crate.hp = hp;
  e.aimAt(crate.x, crate.y);
  return crate;
}

const sumValues = (list: ReadonlyArray<Pickup>) => list.reduce((n, pk) => n + pk.value, 0);
const BASE_DROP: Record<Pickup['kind'], number> = { xp: 6, heal: 12, groove: 20 };

describe('Phase E — Destructible vinyl crates', () => {
  it('spawns 4–6 crates at run start, away from the player and inside the arena', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const e = new GameEngine({ track: track(), seed });
      expect(e.getArenaObjects().crates.length).toBe(0); // nothing before start()
      e.start();
      const { crates } = e.getArenaObjects();
      expect(crates.length).toBeGreaterThanOrEqual(4);
      expect(crates.length).toBeLessThanOrEqual(6);
      const p = player(e);
      for (const c of crates) {
        expect(c.x).toBeGreaterThan(0);
        expect(c.x).toBeLessThan(WORLD_WIDTH);
        expect(c.y).toBeGreaterThan(0);
        expect(c.y).toBeLessThan(WORLD_HEIGHT);
        expect(Math.hypot(c.x - p.x, c.y - p.y)).toBeGreaterThanOrEqual(150);
        expect(c.hp).toBe(c.maxHp);
        expect(['crate', 'boombox']).toContain(c.variant);
      }
    }
  });

  it('shatters on a PERFECT strike and drops double-value pickups', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: track(), seed: 3, clock });
    const events = collect(e);
    e.start();
    clock.seek(1.0); // exactly on beat 2
    e.update(0);
    const crate = crateInFront(e);
    const before = [...e.getRenderWorld().pickups];
    expect(e.triggerAttack()).toBe('PERFECT');

    const shattered = events.find((ev) => ev.type === 'crate_shattered');
    expect(shattered).toBeDefined();
    if (shattered?.type !== 'crate_shattered') throw new Error('unreachable');
    expect(shattered.uid).toBe(crate.uid);
    expect(shattered.perfect).toBe(true);
    const dropped = e.getRenderWorld().pickups.filter((pk) => !before.includes(pk));
    expect(dropped.length).toBeGreaterThan(0);
    expect(dropped.every((pk) => pk.kind === shattered.drop)).toBe(true);
    expect(sumValues(dropped)).toBe(BASE_DROP[shattered.drop] * 2);
    // Removed from the arena on the next tick.
    e.update(0.016);
    expect(e.getArenaObjects().crates.some((c) => c.uid === crate.uid)).toBe(false);
  });

  it('drops normal-value pickups when shattered off-beat', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: track(), seed: 9, clock });
    const events = collect(e);
    e.start();
    clock.seek(1.25); // halfway between beats
    e.update(0);
    crateInFront(e);
    const before = [...e.getRenderWorld().pickups];
    expect(e.triggerAttack()).toBe('OFF');
    const shattered = events.find((ev) => ev.type === 'crate_shattered');
    if (shattered?.type !== 'crate_shattered') throw new Error('crate did not shatter');
    expect(shattered.perfect).toBe(false);
    const dropped = e.getRenderWorld().pickups.filter((pk) => !before.includes(pk));
    expect(sumValues(dropped)).toBe(BASE_DROP[shattered.drop]);
  });

  it('takes multiple hits at full HP and is smashed by a Break Burst', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: track(), seed: 4, clock });
    const events = collect(e);
    e.start();
    clock.seek(1.25);
    e.update(0);
    const crate = crateInFront(e, 30);
    e.triggerAttack(); // OFF strike: 7.2 dmg
    expect(crate.hp).toBeLessThan(30);
    expect(crate.hp).toBeGreaterThan(0);
    expect(crate.hitFlashTimer).toBeGreaterThan(0);

    player(e).groove = 100;
    expect(e.triggerBreakBurst()).toBe(true);
    expect(crate.hp).toBeLessThanOrEqual(0);
    expect(events.some((ev) => ev.type === 'crate_shattered' && ev.uid === crate.uid)).toBe(true);
  });

  it('trickles in new crates over time and never exceeds the cap', () => {
    const e = new GameEngine({ track: track({ durationSec: 600 }), seed: 12 });
    e.start();
    const initial = e.getArenaObjects().crates.length;
    let peak = initial;
    for (let i = 0; i < 10 * 220; i++) {
      const p = player(e);
      p.hp = p.maxHp;
      resolveLevelUps(e);
      e.update(0.1);
      const n = e.getArenaObjects().crates.length;
      peak = Math.max(peak, n);
      expect(n).toBeLessThanOrEqual(CRATE_CAP);
    }
    expect(peak).toBeGreaterThan(initial);
    expect(peak).toBe(CRATE_CAP);
  });
});

describe('Phase E — Beat Shrines', () => {
  it('spawns in CHORUS, charges on-beat inside the ring, and pays out on completion', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: track(), seed: 5, clock });
    const events = collect(e);
    e.start();
    expect(e.getArenaObjects().shrines.length).toBe(0);

    clock.seek(56); // CHORUS starts at 55s on a 200s track
    e.update(0);
    expect(e.getSnapshot().phase).toBe('CHORUS');
    const shrines = e.getArenaObjects().shrines;
    expect(shrines.length).toBe(1);
    const shrine = shrines[0];
    expect(events.some((ev) => ev.type === 'shrine_spawn')).toBe(true);
    // Away from the arena edges.
    expect(shrine.x).toBeGreaterThanOrEqual(200);
    expect(shrine.x).toBeLessThanOrEqual(WORLD_WIDTH - 200);
    expect(shrine.y).toBeGreaterThanOrEqual(160);
    expect(shrine.y).toBeLessThanOrEqual(WORLD_HEIGHT - 160);

    // An on-beat strike OUTSIDE the ring does nothing.
    landOnBeat(e, clock, 57);
    let p = player(e);
    p.x = shrine.x + shrine.radius + 60;
    p.y = shrine.y;
    p.invulnTimer = 99;
    expect(e.triggerAttack()).toBe('PERFECT');
    expect(shrine.charge).toBe(0);

    // An OFF strike inside the ring does nothing either.
    clock.seek(57.55); // lands 250ms off-beat
    e.update(0);
    e.update(0.1);
    e.update(0.1);
    resolveLevelUps(e);
    p = player(e);
    p.x = shrine.x;
    p.y = shrine.y;
    expect(e.triggerAttack()).toBe('OFF');
    expect(shrine.charge).toBe(0);

    const creditsBefore = e.getBonusCredits();
    for (let i = 0; i < 4; i++) {
      landOnBeat(e, clock, 59 + i * 0.5);
      p = player(e);
      p.x = shrine.x;
      p.y = shrine.y;
      p.invulnTimer = 99;
      if (i === 3) p.hp = 40;
      const j = e.triggerAttack();
      expect(j === 'PERFECT' || j === 'GOOD').toBe(true);
      expect(shrine.charge).toBe(i + 1);
      expect(e.getRenderWorld().floatingTexts.some((t) => t.text === `SHRINE ${i + 1}/4`)).toBe(true);
    }

    const charges = events.filter((ev) => ev.type === 'shrine_charge').map((ev) => (ev.type === 'shrine_charge' ? ev.charge : 0));
    expect(charges).toEqual([1, 2, 3, 4]);
    expect(events.some((ev) => ev.type === 'shrine_complete')).toBe(true);
    expect(shrine.completed).toBe(true);
    expect(e.getBonusCredits() - creditsBefore).toBe(SHRINE_CREDITS);
    const s = e.getSnapshot();
    expect(s.feverActive).toBe(true);
    expect(s.player.hp).toBeGreaterThanOrEqual(55);
    // Bonus Relic draft with a guaranteed RARE/LEGENDARY pick.
    expect(s.status).toBe('LEVEL_UP');
    expect(s.pendingUpgradeChoices.length).toBeGreaterThan(0);
    expect(s.pendingUpgradeChoices.some((u) => u.rarity === 'RARE' || u.rarity === 'LEGENDARY')).toBe(true);
    expect(events.filter((ev) => ev.type === 'level_up').length).toBeGreaterThan(0);

    // Completed shrine erupts and then clears out; only one active at a time.
    resolveLevelUps(e);
    for (let i = 0; i < 30; i++) e.update(0.05);
    expect(e.getArenaObjects().shrines.filter((sh) => !sh.completed).length).toBeLessThanOrEqual(1);
  });

  it('spawns again when the BRIDGE begins and periodically in ENCORE', () => {
    const e = new GameEngine({ track: track({ durationSec: 600 }), seed: 21 });
    const spawnPhases: string[] = [];
    e.on((ev) => ev.type === 'shrine_spawn' && spawnPhases.push(e.getSnapshot().phase));
    e.start();
    // Play through to BRIDGE, killing the mini-boss once it appears.
    for (let i = 0; i < 10 * 125 && e.getSnapshot().phase !== 'BRIDGE'; i++) {
      const p = player(e);
      p.hp = p.maxHp;
      resolveLevelUps(e);
      // Let the CHORUS shrine expire first so BRIDGE gets a fresh one.
      const boss = e.getRenderWorld().activeBoss;
      if (boss && e.getSnapshot().elapsedSec > 92) kill(e, boss);
      e.update(0.1);
    }
    expect(e.getSnapshot().phase).toBe('BRIDGE');
    expect(spawnPhases).toContain('CHORUS');
    expect(spawnPhases).toContain('BRIDGE');
    expect(e.getArenaObjects().shrines.filter((s) => !s.completed).length).toBeLessThanOrEqual(1);

    // Jump into ENCORE and expect a shrine within ~55s (plus any still-active one fading).
    (e as unknown as { status: string }).status = 'VICTORY';
    expect(e.continueEncore()).toBe(true);
    for (let i = 0; i < 10 * 130 && !spawnPhases.includes('ENCORE'); i++) {
      const p = player(e);
      p.hp = p.maxHp;
      p.invulnTimer = 99;
      resolveLevelUps(e);
      e.update(0.1);
    }
    expect(spawnPhases).toContain('ENCORE');
  });
});

describe('Phase E — Boss Memory-Card Chests', () => {
  it('drops when a Mini-Boss dies and grants credits, HP, Groove and a relic draft when collected', () => {
    const clock = new BeatClock();
    const e = new GameEngine({ track: track(), seed: 8, clock });
    const events = collect(e);
    e.start();
    clock.seek(91); // MINIBOSS spawns at 90s
    e.update(0);
    resolveLevelUps(e);
    const boss = e.getRenderWorld().activeBoss as { x: number; y: number; hp: number; radius: number; isFinalBoss: boolean } | null;
    expect(boss).not.toBeNull();
    if (!boss) return;
    expect(boss.isFinalBoss).toBe(false);

    clock.seek(92.0);
    e.update(0);
    e.update(0.1);
    e.update(0.1);
    resolveLevelUps(e);
    const p = player(e);
    p.x = boss.x - boss.radius - 20;
    p.y = boss.y;
    boss.hp = 1;
    e.aimAt(boss.x, boss.y);
    expect(e.triggerAttack()).not.toBeNull();
    expect(boss.hp).toBeLessThanOrEqual(0);

    const drop = events.find((ev) => ev.type === 'chest_drop');
    if (drop?.type !== 'chest_drop') throw new Error('no chest dropped');
    expect(e.getArenaObjects().chests.length).toBe(1);
    expect(Math.hypot(drop.x - boss.x, drop.y - boss.y)).toBeLessThan(1);

    // Walk onto the chest.
    const creditsBefore = e.getBonusCredits();
    let collected = false;
    for (let i = 0; i < 120 && !collected; i++) {
      const pl = player(e);
      pl.x = drop.x;
      pl.y = drop.y;
      pl.hp = 10;
      pl.groove = 0;
      pl.invulnTimer = 99;
      const wasLevelUp = e.getStatus() === 'LEVEL_UP';
      if (wasLevelUp) resolveLevelUps(e);
      e.update(1 / 60);
      collected = events.some((ev) => ev.type === 'chest_collected');
    }
    expect(collected).toBe(true);
    expect(e.getArenaObjects().chests.length).toBe(0);
    expect(e.getBonusCredits() - creditsBefore).toBe(CHEST_CREDITS);
    const s = e.getSnapshot();
    expect(s.player.groove).toBeGreaterThanOrEqual(CHEST_GROOVE);
    expect(s.player.hp).toBeGreaterThanOrEqual(30);
    expect(s.status).toBe('LEVEL_UP');
    expect(s.pendingUpgradeChoices.length).toBeGreaterThan(0);
    // Credits flow into the run total.
    expect(e.getCreditsEarned()).toBeGreaterThanOrEqual(CHEST_CREDITS);
  });

  it('does not drop a chest for the (non-encore) Final Boss', () => {
    const e = new GameEngine({ track: track({ durationSec: 100 }), seed: 2 });
    const events = collect(e);
    e.start();
    for (let i = 0; i < 10 * 120 && e.getStatus() !== 'VICTORY'; i++) {
      const p = player(e);
      p.hp = p.maxHp;
      resolveLevelUps(e);
      const boss = e.getRenderWorld().activeBoss;
      if (boss) kill(e, boss);
      e.update(0.1);
    }
    expect(events.some((ev) => ev.type === 'boss_defeated' && ev.isFinal)).toBe(true);
    const drops = events.filter((ev) => ev.type === 'chest_drop').length;
    const miniKills = events.filter((ev) => ev.type === 'boss_defeated' && !ev.isFinal).length;
    expect(miniKills).toBeGreaterThanOrEqual(1);
    expect(drops).toBe(miniKills);
  });
});

describe('Phase E — Stage props', () => {
  it('places deterministic, in-bounds, genre-themed props', () => {
    const ids = Object.keys(GENRES) as ParentGenreId[];
    const layouts = new Set<string>();
    for (const id of ids) {
      const g = GENRES[id];
      const a = buildStageProps(g);
      const b = buildStageProps(g);
      expect(a).toEqual(b);
      expect(a.length).toBeGreaterThanOrEqual(8);
      for (const prop of a) {
        expect(['speaker_stack', 'lantern', 'obelisk', 'amp_wall']).toContain(prop.kind);
        expect(prop.x).toBeGreaterThanOrEqual(0);
        expect(prop.x).toBeLessThanOrEqual(WORLD_WIDTH);
        expect(prop.y).toBeGreaterThanOrEqual(0);
        expect(prop.y).toBeLessThanOrEqual(WORLD_HEIGHT);
        expect([g.palette.accent, g.palette.highlight]).toContain(prop.color);
      }
      layouts.add(JSON.stringify(a));
    }
    expect(layouts.size).toBeGreaterThan(1);
    const e = new GameEngine({ track: track(), seed: 1 });
    expect(e.getRenderWorld().stageProps).toEqual(buildStageProps(GENRES.electronic));
    expect(e.getSnapshot().arena?.stageProps.length).toBe(e.getRenderWorld().stageProps?.length);
  });
});

describe('Phase E — full simulation', () => {
  it('runs a full song with every arena system active without NaNs or crashes', () => {
    const e = new GameEngine({ track: track({ subgenres: ['acid', 'dubstep', 'synthwave'] }), seed: 77 });
    const types = new Set<GameEvent['type']>();
    e.on((ev) => types.add(ev.type));
    e.start();
    const finite = (...v: number[]) => v.every((n) => Number.isFinite(n));
    let badFrame = -1;
    for (let frame = 0; frame < 60 * 210 && e.getStatus() !== 'VICTORY' && e.getStatus() !== 'GAME_OVER'; frame++) {
      resolveLevelUps(e);
      const w = e.getRenderWorld();
      const p = w.player as MutablePlayer;
      p.hp = p.maxHp;
      // Bot: chase shrines/chests, else the nearest crate, else wander toward enemies.
      const arena = e.getArenaObjects();
      const target =
        arena.chests[0] ?? arena.shrines.find((s) => !s.completed) ?? arena.crates[0] ?? w.enemies[0] ?? null;
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        if (Math.hypot(dx, dy) > 20) e.move(dx, dy);
        else e.move(0, 0);
        e.aimAt(target.x, target.y);
      }
      if (frame % 15 === 0) e.triggerAttack();
      if (frame % 240 === 0) e.triggerDash();
      e.triggerBreakBurst();
      const boss = w.activeBoss;
      if (boss && !boss.isFinalBoss && w.songTime > 100) kill(e, boss);
      e.update(1 / 60);

      // Plain checks per frame (cheap); a single assertion afterwards names the first failure.
      if (badFrame < 0) {
        const now = e.getArenaObjects();
        const ok =
          now.crates.length <= CRATE_CAP &&
          now.crates.every((c) => finite(c.x, c.y, c.hp)) &&
          now.shrines.every((s) => finite(s.x, s.y, s.charge, s.life)) &&
          now.chests.every((ch) => finite(ch.x, ch.y, ch.age)) &&
          w.enemies.every((en) => finite(en.x, en.y, en.hp)) &&
          w.particles.every((pt) => finite(pt.x, pt.y)) &&
          finite(w.player.x, w.player.y, w.camera.x, w.camera.y);
        if (!ok) badFrame = frame;
      }
    }
    expect(badFrame).toBe(-1);
    expect(types.has('crate_shattered')).toBe(true);
    expect(types.has('shrine_spawn')).toBe(true);
    expect(types.has('chest_drop')).toBe(true);
    const snap = e.getSnapshot();
    expect(Number.isFinite(snap.score)).toBe(true);
    expect(Number.isFinite(snap.creditsEarned ?? NaN)).toBe(true);
    expect(snap.arena).toBeDefined();
  });
});
