import { CHARACTERS } from '../data/characters';
import { CastleTerrain, isMetalCastleGenre } from '../game/CastleTerrain';
import { HD2D_Y_SQUASH, isInHd2dView, projectHd2d, unprojectHd2d } from './Hd2dProjection';
import { Hd2dWebGlStage } from './Hd2dWebGlStage';
import {
  ArenaCrate,
  BeatShrine,
  BeatTrackerStyle,
  BossChest,
  EnemyEntity,
  FloatingText,
  GameStateSnapshot,
  GenreDefinition,
  HazardZone,
  Particle,
  Pickup,
  Projectile,
  StageProp,
  SubgenreModifier,
} from '../types/game';
import {
  getEntityHitFlashSprite,
  getEntitySprite,
  getFloorTile,
  getPlayerHitFlashSprite,
  getPlayerSprite,
  getArenaCrateSprite,
  getBeatShrineSprite,
  getMemoryCardChestSprite,
  getStagePropSprite,
  getWhiteFlashSprite,
} from './PixelArtEngine';

const SHRINE_GOLD = '#ffd23f';

export const INTERNAL_WIDTH = 480;
export const INTERNAL_HEIGHT = 270;

export interface RenderWorld {
  width: number;
  height: number;
  cameraX: number;
  cameraY: number;
  enemies: EnemyEntity[];
  projectiles: Projectile[];
  hazards: HazardZone[];
  pickups: Pickup[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  hitstop: number;
  shake: number;
  orbitals: { x: number; y: number }[];
  slashArc?: {
    x: number;
    y: number;
    angle: number;
    range: number;
    arc: number;
    timer: number;
    color: string;
  };
  // ---- Phase E (optional; falls back to GameStateSnapshot.arena when omitted)
  crates?: ReadonlyArray<ArenaCrate>;
  shrines?: ReadonlyArray<BeatShrine>;
  chests?: ReadonlyArray<BossChest>;
  stageProps?: ReadonlyArray<StageProp>;
  castleTerrain?: CastleTerrain;
}

function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  align: CanvasTextAlign = 'center',
  font: string = 'bold 7px monospace'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0d0a12';
  ctx.fillText(text, rx - 1, ry);
  ctx.fillText(text, rx + 1, ry);
  ctx.fillText(text, rx, ry - 1);
  ctx.fillText(text, rx, ry + 1);
  ctx.fillStyle = fill;
  ctx.fillText(text, rx, ry);
}

interface AfterimageGhost {
  x: number;
  y: number;
  frame: number;
  facing: number;
  attacking: boolean;
  life: number;
  maxLife: number;
  color: string;
}

interface FloorDecal {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  seed: number;
  isBoss: boolean;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
  isNote: boolean;
}

interface TrackedEnemyPos {
  x: number;
  y: number;
  radius: number;
  color: string;
  isBoss: boolean;
}

interface VoidStar {
  x: number;
  y: number;
  size: number;
  isWhite: boolean;
  phase: number;
  alpha: number;
}

interface SkylineMonolith {
  x: number;
  w: number;
  baseH: number;
  stepH: number;
  stepW: number;
  hasAntenna: boolean;
  pulsePhase: number;
  ledRows: number;
}

interface BossShatterSpark {
  angle: number;
  speed: number;
  size: number;
  color: string;
  phase: number;
  tumbleSpeed: number;
}

interface BossShatterHalo {
  x: number;
  y: number;
  age: number;
  duration: number;
  accent: string;
  sparks: BossShatterSpark[];
}

interface VictoryConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  phase: number;
  swayAmp: number;
  swayFreq: number;
  tumbleSpeed: number;
}

const MAX_AFTERIMAGES = 14;
const MAX_DECALS = 48;
const MAX_GLOW_CACHE = 64;
const DUST_COUNT = 26;
const VOID_STAR_COUNT = 72;
const SKYLINE_STRIP_WIDTH = 576;
const SKYLINE_COL_WIDTH = 16;
const BOSS_WARNING_DURATION = 1.8;
const BOSS_SHATTER_DURATION = 1.1;
const BOSS_SHATTER_SPARK_COUNT = 28;
const VICTORY_CONFETTI_COUNT = 64;
const VICTORY_CONFETTI_COLORS = [
  '#ffd84d',
  '#ff4d9a',
  '#00f0ff',
  '#a6ff00',
  '#ffffff',
  '#ff9b42',
  '#9d6bff',
];
const SYNERGY_BANNER_DURATION = 2.0;
const COMBO_CALLOUT_DURATION = 1.6;
const WEATHER_PARTICLE_COUNT = 28;
const PARRY_FLASH_POOL_SIZE = 4;
const PARRY_FLASH_DURATION = 0.28;
const PARRY_FLASH_BURST_SEC = 0.045;
const PARRY_SPARK_COUNT = 10;

type WeatherStyle = 'neon_rain' | 'embers' | 'petals' | 'fireflies' | 'starlight';

interface WeatherParticle {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
  alpha: number;
  variant: number;
}

interface ParrySpark {
  angle: number;
  speed: number;
  size: number;
  color: string;
}

interface ParryFlash {
  active: boolean;
  x: number;
  y: number;
  age: number;
  duration: number;
  sparks: ParrySpark[];
}

const COMBO_MILESTONES: ReadonlyArray<{ threshold: number; text: string; color: string }> = [
  { threshold: 25, text: '25 HIT — ON FIRE!', color: '#ff9b42' },
  { threshold: 50, text: '50 HIT — GROOVE MASTER!', color: '#00f0ff' },
  { threshold: 100, text: '100 HIT — CENTURY BREAK!', color: '#ffe066' },
  { threshold: 150, text: '150 HIT — UNSTOPPABLE!', color: '#ff2bd6' },
  { threshold: 200, text: '200 HIT — RHYTHM GOD!', color: '#a6ff00' },
  { threshold: 300, text: '300 HIT — TRANSCENDENT!', color: '#ffffff' },
];

export class Renderer {
  private scanlineCanvas: HTMLCanvasElement | null = null;
  private vignetteCanvas: HTMLCanvasElement | null = null;
  private glStage: Hd2dWebGlStage | null = null;
  private cachedCastleKey = '';
  private cachedCastle: CastleTerrain | null = null;
  private lastPlayerGroundZ: number | null = null;
  private playerHopTimer = 0;
  private playerHopFromZ = 0;
  private playerHopToZ = 0;
  private lastRenderTime = 0;
  private glowCache = new Map<string, HTMLCanvasElement>();
  private afterimages: AfterimageGhost[] = [];
  private decals: FloorDecal[] = [];
  private dustMotes: DustMote[] = [];
  private voidStars: VoidStar[] = [];
  private skylineMonoliths: SkylineMonolith[] = [];
  private prevEnemies = new Map<number, TrackedEnemyPos>();
  private lastElapsedSec = -1;
  private ghostTimer = 0;
  private speedLineTimer = 0;
  private chromaFlashTimer = 0;
  private lastKillCount = 0;
  private lastBossUid: number | null = null;
  private lastBossAlivePos: { x: number; y: number; uid: number } | null = null;
  private bossShatterHalos: BossShatterHalo[] = [];
  private bossWarningTimer = 0;
  private bossWarningName = '';
  private victoryConfetti: VictoryConfettiPiece[] = [];
  private victoryAnimTime = 0;
  private lastSynergyCount = 0;
  private lastSynergyIds = new Set<string>();
  private synergyBannerTimer = 0;
  private synergyBannerName = '';
  private lastComboMilestone = 0;
  private comboCalloutTimer = 0;
  private comboCalloutText = '';
  private comboCalloutColor = '#ffe066';
  private weatherParticles: WeatherParticle[] = [];
  private weatherStyle: WeatherStyle = 'starlight';
  private parryFlashes: ParryFlash[] = [];
  private nextParrySlot = 0;

  constructor() {
    this.initWeatherParticles();
    this.initParryFlashPool();
  }

  private initWeatherParticles(): void {
    let seed = 0x9e3779b9;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    this.weatherParticles.length = 0;
    for (let i = 0; i < WEATHER_PARTICLE_COUNT; i++) {
      this.weatherParticles.push({
        x: rand() * INTERNAL_WIDTH,
        y: rand() * INTERNAL_HEIGHT,
        speed: 0.72 + rand() * 0.68,
        size: i % 4 === 0 ? 2 : 1,
        phase: rand() * Math.PI * 2,
        alpha: 0.34 + rand() * 0.44,
        variant: i % 3,
      });
    }
  }

  private initParryFlashPool(): void {
    this.parryFlashes.length = 0;
    for (let s = 0; s < PARRY_FLASH_POOL_SIZE; s++) {
      const sparks: ParrySpark[] = [];
      for (let i = 0; i < PARRY_SPARK_COUNT; i++) {
        sparks.push({
          angle: (i / PARRY_SPARK_COUNT) * Math.PI * 2,
          speed: 54 + (i % 3) * 20,
          size: i % 3 === 0 ? 2 : 1,
          color: i % 2 === 0 ? '#fde047' : '#ffffff',
        });
      }
      this.parryFlashes.push({
        active: false,
        x: 0,
        y: 0,
        age: 0,
        duration: PARRY_FLASH_DURATION,
        sparks,
      });
    }
    this.nextParrySlot = 0;
  }

  public triggerParryFlash(x: number, y: number): void {
    const slot = this.parryFlashes[this.nextParrySlot];
    this.nextParrySlot = (this.nextParrySlot + 1) % PARRY_FLASH_POOL_SIZE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.age = 0;
    slot.duration = PARRY_FLASH_DURATION;
    for (let i = 0; i < PARRY_SPARK_COUNT; i++) {
      const sp = slot.sparks[i];
      sp.angle = (i / PARRY_SPARK_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      sp.speed = 52 + Math.random() * 64;
      sp.size = i % 3 === 0 ? 2 : 1;
      sp.color = i % 2 === 0 ? '#fde047' : '#ffffff';
    }
  }

  private resolveWeatherStyle(parentGenre: string, floorPattern: string): WeatherStyle {
    const g = parentGenre.toLowerCase();
    const f = floorPattern.toLowerCase();
    const has = (tokens: ReadonlyArray<string>): boolean => {
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (g.includes(tok) || f.includes(tok)) return true;
      }
      return false;
    };

    if (
      has([
        'synthwave',
        'cyber',
        'techno',
        'dnb',
        'industrial',
        'trap',
        'acid_techno',
        'gabber',
        'breakcore',
        'darksynth',
        'dubstep',
        'neurofunk',
        'footwork',
        'grime',
        'drill',
        'phonk',
        'hardcore',
        'breakbeat',
        'garage',
        'idm',
        'hyperpop',
        'electronic',
        'grid',
        'neon',
        'circuit',
      ])
    ) {
      return 'neon_rain';
    }
    if (
      has([
        'metal',
        'rock',
        'lava',
        'volcanic',
        'thrash',
        'hardstyle',
        'doommetal',
        'deathmetal',
        'blackmetal',
        'numetal',
        'punk',
        'grunge',
        'stoner',
        'emo',
        'postpunk',
        'magma',
        'forge',
        'inferno',
      ])
    ) {
      return 'embers';
    }
    if (
      has([
        'jpop',
        'kpop',
        'citypop',
        'bossa',
        'fado',
        'dreampop',
        'stained_glass',
        'shoegaze',
        'vaporwave',
        'enka',
        'chillwave',
        'flamenco',
        'tango',
        'salsa',
        'sakura',
        'blossom',
        'cathedral',
      ])
    ) {
      return 'petals';
    }
    if (
      has([
        'folk',
        'ambient',
        'celtic',
        'lofi',
        'country',
        'qawwali',
        'highlife',
        'amapiano',
        'bluegrass',
        'reggae',
        'dub',
        'afrobeat',
        'gamelan',
        'tuareg',
        'klezmer',
        'calypso',
        'polka',
        'world',
        'forest',
        'meadow',
      ])
    ) {
      return 'fireflies';
    }
    return 'starlight';
  }

  public reset(): void {
    this.afterimages.length = 0;
    this.decals.length = 0;
    this.prevEnemies.clear();
    this.lastElapsedSec = -1;
    this.ghostTimer = 0;
    this.speedLineTimer = 0;
    this.chromaFlashTimer = 0;
    this.lastKillCount = 0;
    this.lastBossUid = null;
    this.lastBossAlivePos = null;
    this.bossShatterHalos.length = 0;
    this.bossWarningTimer = 0;
    this.bossWarningName = '';
    this.victoryConfetti.length = 0;
    this.victoryAnimTime = 0;
    this.lastSynergyCount = 0;
    this.lastSynergyIds.clear();
    this.synergyBannerTimer = 0;
    this.synergyBannerName = '';
    this.lastComboMilestone = 0;
    this.comboCalloutTimer = 0;
    this.comboCalloutText = '';
    this.comboCalloutColor = '#ffe066';
    for (let i = 0; i < this.parryFlashes.length; i++) {
      this.parryFlashes[i].active = false;
      this.parryFlashes[i].age = 0;
    }
  }

  private formatSynergyName(raw: string): string {
    return raw.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  }

  private getGlowSprite(color: string): HTMLCanvasElement {
    const existing = this.glowCache.get(color);
    if (existing) return existing;

    if (this.glowCache.size >= MAX_GLOW_CACHE) {
      const firstKey = this.glowCache.keys().next().value;
      if (firstKey !== undefined) this.glowCache.delete(firstKey);
    }

    const size = 48;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d')!;
    const grad = gctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    this.glowCache.set(color, c);
    return c;
  }

  private drawGlow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    alpha: number
  ): void {
    if (alpha <= 0.01 || radius <= 1) return;
    const sprite = this.getGlowSprite(color);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const d = Math.round(radius * 2);
    ctx.drawImage(sprite, Math.round(x - radius), Math.round(y - radius), d, d);
    ctx.restore();
  }

  private ensureDustMotes(): void {
    if (this.dustMotes.length > 0) return;
    for (let i = 0; i < DUST_COUNT; i++) {
      this.dustMotes.push({
        x: Math.random() * INTERNAL_WIDTH,
        y: Math.random() * INTERNAL_HEIGHT,
        vx: 8 + Math.random() * 14,
        vy: -5 - Math.random() * 10,
        size: i % 5 === 0 ? 2 : 1,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.18 + Math.random() * 0.34,
        isNote: i % 9 === 0,
      });
    }
  }

  private updateEffects(
    state: GameStateSnapshot,
    world: RenderWorld,
    palette: GenreDefinition['palette'],
    subgenreMap: Map<string, SubgenreModifier>
  ): void {
    const elapsed = state.elapsedSec;
    const isReset = this.lastElapsedSec < 0 || elapsed + 0.25 < this.lastElapsedSec || state.status === 'MENU';
    const dt = isReset ? 0.016 : Math.max(0, Math.min(0.08, elapsed - this.lastElapsedSec));
    this.lastElapsedSec = elapsed;

    if (isReset) {
      this.afterimages.length = 0;
      this.decals.length = 0;
      this.prevEnemies.clear();
      this.speedLineTimer = 0;
      this.chromaFlashTimer = 0;
      this.lastKillCount = state.kills;
      this.ghostTimer = 0;
      this.lastBossUid = null;
      this.lastBossAlivePos = null;
      this.bossShatterHalos.length = 0;
      this.bossWarningTimer = 0;
      this.bossWarningName = '';
      this.victoryConfetti.length = 0;
      this.victoryAnimTime = 0;
      this.lastSynergyCount = 0;
      this.lastSynergyIds.clear();
      this.synergyBannerTimer = 0;
      this.synergyBannerName = '';
      this.lastComboMilestone = 0;
      this.comboCalloutTimer = 0;
      this.comboCalloutText = '';
      this.comboCalloutColor = '#ffe066';
      for (let i = 0; i < this.parryFlashes.length; i++) {
        this.parryFlashes[i].active = false;
        this.parryFlashes[i].age = 0;
      }
      this.ensureDustMotes();
    }

    // Track boss spawn for PS1 BOSS WARNING splash banner & Boss Shatter Halo on defeat
    if (state.elapsedSec < 1) {
      this.lastBossUid = null;
      this.lastBossAlivePos = null;
      this.bossShatterHalos.length = 0;
      this.bossWarningTimer = 0;
      this.bossWarningName = '';
    } else if (state.activeBoss && state.activeBoss.hp > 0) {
      this.lastBossAlivePos = {
        x: state.activeBoss.x,
        y: state.activeBoss.y,
        uid: state.activeBoss.uid,
      };
      if (state.activeBoss.uid !== this.lastBossUid) {
        this.lastBossUid = state.activeBoss.uid;
        this.bossWarningTimer = BOSS_WARNING_DURATION;
        this.bossWarningName = state.activeBoss.name.toUpperCase();
      }
    } else {
      if (!isReset && this.lastBossAlivePos !== null && state.kills > this.lastKillCount) {
        this.spawnBossShatterHalo(this.lastBossAlivePos.x, this.lastBossAlivePos.y, palette.accent);
        this.chromaFlashTimer = Math.max(this.chromaFlashTimer, 0.22);
        this.speedLineTimer = Math.max(this.speedLineTimer, 0.25);
      }
      this.lastBossAlivePos = null;
      this.lastBossUid = null;
      this.bossWarningTimer = 0;
      this.bossWarningName = '';
    }
    if (this.bossWarningTimer > 0) {
      this.bossWarningTimer = Math.max(0, this.bossWarningTimer - dt);
    }

    // Advance Boss Shatter Halos
    for (let i = this.bossShatterHalos.length - 1; i >= 0; i--) {
      this.bossShatterHalos[i].age += dt;
      if (this.bossShatterHalos[i].age >= this.bossShatterHalos[i].duration) {
        this.bossShatterHalos.splice(i, 1);
      }
    }

    // Advance pooled Parry Impact Flashes
    for (let i = 0; i < this.parryFlashes.length; i++) {
      const pf = this.parryFlashes[i];
      if (!pf.active) continue;
      pf.age += dt;
      if (pf.age >= pf.duration) {
        pf.active = false;
        pf.age = 0;
      }
    }

    // Update PS1 Victory Confetti Shower
    if (state.status === 'VICTORY' && state.elapsedSec >= 1) {
      const confettiDt = dt > 0.0005 ? dt : 1 / 60;
      this.victoryAnimTime += confettiDt;
      this.ensureVictoryConfetti();
      for (const c of this.victoryConfetti) {
        c.x += (c.vx + Math.sin(this.victoryAnimTime * c.swayFreq + c.phase) * c.swayAmp) * confettiDt;
        c.y += c.vy * confettiDt;
        if (c.y > INTERNAL_HEIGHT + 8) {
          c.y = -6 - Math.random() * 14;
          c.x = Math.random() * INTERNAL_WIDTH;
        }
        if (c.x < -8) c.x = INTERNAL_WIDTH + 6;
        if (c.x > INTERNAL_WIDTH + 8) c.x = -6;
      }
    } else if (this.victoryConfetti.length > 0 || this.victoryAnimTime > 0) {
      this.victoryConfetti.length = 0;
      this.victoryAnimTime = 0;
    }

    // Track newly unlocked Overclock Synergies for PS1 splash ribbon banner
    const activeSynergies = state.activeSynergies ?? [];
    if (state.elapsedSec < 1) {
      this.lastSynergyCount = 0;
      this.lastSynergyIds.clear();
      this.synergyBannerTimer = 0;
      this.synergyBannerName = '';
    } else {
      if (activeSynergies.length > this.lastSynergyCount) {
        const newId =
          activeSynergies.find((id) => !this.lastSynergyIds.has(id)) ??
          activeSynergies[activeSynergies.length - 1];
        if (newId) {
          this.synergyBannerName = this.formatSynergyName(newId);
          this.synergyBannerTimer = SYNERGY_BANNER_DURATION;
        }
      }
      this.lastSynergyCount = activeSynergies.length;
      this.lastSynergyIds.clear();
      for (const id of activeSynergies) {
        this.lastSynergyIds.add(id);
      }
    }
    if (this.synergyBannerTimer > 0) {
      this.synergyBannerTimer = Math.max(0, this.synergyBannerTimer - dt);
    }

    // Track Arcade Combo Milestone callouts
    if (state.elapsedSec < 1 || state.combo < 25) {
      this.lastComboMilestone = 0;
      if (state.elapsedSec < 1) {
        this.comboCalloutTimer = 0;
        this.comboCalloutText = '';
      }
    } else {
      let crossed: { threshold: number; text: string; color: string } | null = null;
      for (let i = COMBO_MILESTONES.length - 1; i >= 0; i--) {
        if (state.combo >= COMBO_MILESTONES[i].threshold) {
          crossed = COMBO_MILESTONES[i];
          break;
        }
      }
      if (crossed && crossed.threshold > this.lastComboMilestone) {
        this.lastComboMilestone = crossed.threshold;
        this.comboCalloutText = crossed.text;
        this.comboCalloutColor = crossed.color;
        this.comboCalloutTimer = COMBO_CALLOUT_DURATION;
      }
    }
    if (this.comboCalloutTimer > 0) {
      this.comboCalloutTimer = Math.max(0, this.comboCalloutTimer - dt);
    }

    // Track enemy deaths between frames to spawn fading arena floor decals
    const currentUids = new Set<number>();
    const didKill = state.kills > this.lastKillCount;
    for (const enemy of world.enemies) {
      currentUids.add(enemy.uid);
      const firstSub = enemy.subgenres.length > 0 ? subgenreMap.get(enemy.subgenres[0]) : undefined;
      this.prevEnemies.set(enemy.uid, {
        x: enemy.x,
        y: enemy.y,
        radius: enemy.radius,
        color: firstSub?.colorTint ?? palette.accent,
        isBoss: enemy.isBoss,
      });
    }

    if (!isReset && state.status === 'PLAYING') {
      for (const [uid, info] of this.prevEnemies.entries()) {
        if (!currentUids.has(uid)) {
          if (didKill || info.isBoss) {
            this.decals.push({
              x: info.x,
              y: info.y + info.radius * 0.4,
              radius: info.isBoss ? Math.max(16, info.radius * 1.4) : Math.max(7, info.radius * 0.95),
              color: info.color,
              life: info.isBoss ? 18 : 10,
              maxLife: info.isBoss ? 18 : 10,
              seed: uid * 131,
              isBoss: info.isBoss,
            });
            if (this.decals.length > MAX_DECALS) {
              this.decals.shift();
            }
          }
          this.prevEnemies.delete(uid);
        }
      }
    }
    this.lastKillCount = state.kills;

    // Fade decals
    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) this.decals.splice(i, 1);
    }

    // Player afterimage ghosts (fast movement / dash / high combo)
    const p = state.player;
    const speed = Math.hypot(p.vx, p.vy);
    const shouldGhost = state.status === 'PLAYING' && (speed > 135 || state.combo >= 10 || p.attackAnimTimer > 0.08);
    this.ghostTimer -= dt;
    if (shouldGhost && this.ghostTimer <= 0) {
      this.ghostTimer = speed > 170 ? 0.024 : 0.042;
      const frame = speed > 8 ? Math.floor(p.walkPhase * 8) : Math.floor(state.beatIndex) & 1;
      const ghostColor =
        state.combo >= 20
          ? '#ffd84d'
          : this.afterimages.length % 2 === 0
            ? '#42f5e6'
            : '#ff4d9a';
      this.afterimages.push({
        x: p.x,
        y: p.y,
        frame,
        facing: p.facing,
        attacking: p.attackAnimTimer > 0,
        life: 0.24,
        maxLife: 0.24,
        color: ghostColor,
      });
      if (this.afterimages.length > MAX_AFTERIMAGES) {
        this.afterimages.shift();
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    // Big-hit speed lines & chromatic edge burst
    if (world.hitstop > 0.015 || world.shake >= 3.2) {
      this.speedLineTimer = Math.max(this.speedLineTimer, 0.16);
      this.chromaFlashTimer = Math.max(this.chromaFlashTimer, 0.12);
    } else if (state.player.groove >= 100 && state.beatProgress < 0.18) {
      this.speedLineTimer = Math.max(this.speedLineTimer, 0.1);
    }
    this.speedLineTimer = Math.max(0, this.speedLineTimer - dt);
    this.chromaFlashTimer = Math.max(0, this.chromaFlashTimer - dt);

    // Drift ambient dust motes
    this.ensureDustMotes();
    for (const m of this.dustMotes) {
      m.x += m.vx * dt;
      m.y += (m.vy + Math.sin(elapsed * 1.8 + m.phase) * 5) * dt;
      if (m.x > INTERNAL_WIDTH + 6) m.x = -6;
      if (m.y < -6) m.y = INTERNAL_HEIGHT + 6;
      if (m.y > INTERNAL_HEIGHT + 6) m.y = -6;
    }

    // Update pooled genre-themed weather particles (zero per-frame allocations)
    const safeDt = dt > 0 ? Math.min(0.08, dt) : 0;
    const style = this.weatherStyle;
    for (let i = 0; i < this.weatherParticles.length; i++) {
      const wp = this.weatherParticles[i];
      if (style === 'neon_rain') {
        wp.x -= 52 * wp.speed * safeDt;
        wp.y += 168 * wp.speed * safeDt;
        if (wp.y > INTERNAL_HEIGHT + 8) {
          wp.y = -8;
          wp.x = ((i * 73 + Math.round(elapsed * 31)) % (INTERNAL_WIDTH + 32));
        } else if (wp.x < -8) {
          wp.x = INTERNAL_WIDTH + 6;
        }
      } else if (style === 'embers') {
        wp.x += Math.sin(elapsed * 2.4 + wp.phase) * 14 * safeDt;
        wp.y -= (24 + wp.speed * 22) * safeDt;
        if (wp.y < -6) {
          wp.y = INTERNAL_HEIGHT + 4;
          wp.x = (i * 53 + Math.round(elapsed * 19)) % INTERNAL_WIDTH;
        }
        if (wp.x < -4) wp.x = INTERNAL_WIDTH + 2;
        if (wp.x > INTERNAL_WIDTH + 4) wp.x = -2;
      } else if (style === 'petals') {
        wp.x += (16 + Math.sin(elapsed * 1.9 + wp.phase) * 12) * wp.speed * safeDt;
        wp.y += (18 + Math.cos(elapsed * 1.4 + wp.phase) * 4) * wp.speed * safeDt;
        if (wp.y > INTERNAL_HEIGHT + 6) {
          wp.y = -6;
          wp.x = (i * 61 + Math.round(elapsed * 13)) % INTERNAL_WIDTH;
        }
        if (wp.x > INTERNAL_WIDTH + 6) wp.x = -6;
      } else if (style === 'fireflies') {
        wp.x += Math.sin(elapsed * 0.9 + wp.phase) * 10 * safeDt;
        wp.y += Math.cos(elapsed * 1.3 + wp.phase * 1.3) * 8 * safeDt;
        if (wp.x < -6) wp.x = INTERNAL_WIDTH + 4;
        if (wp.x > INTERNAL_WIDTH + 6) wp.x = -4;
        if (wp.y < -6) wp.y = INTERNAL_HEIGHT + 4;
        if (wp.y > INTERNAL_HEIGHT + 6) wp.y = -4;
      } else {
        wp.x += 4 * wp.speed * safeDt;
        wp.y += Math.sin(elapsed * 0.8 + wp.phase) * 3 * safeDt;
        if (wp.x > INTERNAL_WIDTH + 4) wp.x = -4;
        if (wp.y < -4) wp.y = INTERNAL_HEIGHT + 4;
        if (wp.y > INTERNAL_HEIGHT + 4) wp.y = -4;
      }
    }
  }

  private ensureVoidBackdrop(): void {
    if (this.voidStars.length > 0 && this.skylineMonoliths.length > 0) return;

    // Deterministic PRNG so the distant concert skyline stays rock-steady across runs
    let seed = 0x51a7f319;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    this.voidStars.length = 0;
    for (let i = 0; i < VOID_STAR_COUNT; i++) {
      this.voidStars.push({
        x: rand() * INTERNAL_WIDTH,
        y: rand() * INTERNAL_HEIGHT,
        size: i % 11 === 0 ? 2 : 1,
        isWhite: i % 3 === 0,
        phase: rand() * Math.PI * 2,
        alpha: 0.28 + rand() * 0.52,
      });
    }

    this.skylineMonoliths.length = 0;
    const cols = Math.floor(SKYLINE_STRIP_WIDTH / SKYLINE_COL_WIDTH);
    for (let i = 0; i < cols; i++) {
      const r = rand();
      const baseH = Math.round(18 + r * 54);
      const stepH = Math.round(6 + rand() * 14);
      const stepW = Math.max(4, Math.round(6 + rand() * 6));
      this.skylineMonoliths.push({
        x: i * SKYLINE_COL_WIDTH,
        w: SKYLINE_COL_WIDTH - 2,
        baseH,
        stepH: r > 0.35 ? stepH : 0,
        stepW,
        hasAntenna: i % 5 === 2 && r > 0.45,
        pulsePhase: i * 0.58,
        ledRows: 2 + Math.floor(rand() * 4),
      });
    }
  }

  private drawParallaxVoid(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    world: RenderWorld,
    palette: GenreDefinition['palette'],
    beatPulse: number,
    camX: number,
    camY: number
  ): void {
    // Skip if viewport is completely inside the arena floor
    if (
      camX >= 0 &&
      camY >= 0 &&
      camX + INTERNAL_WIDTH <= world.width &&
      camY + INTERNAL_HEIGHT <= world.height
    ) {
      return;
    }

    this.ensureVoidBackdrop();
    const W = INTERNAL_WIDTH;
    const H = INTERNAL_HEIGHT;
    const t = state.elapsedSec;
    const scrollX = camX * 0.35;
    const scrollY = camY * 0.35;

    ctx.save();

    // 1. Sleek dark atmospheric void gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#05030a');
    bgGrad.addColorStop(0.58, palette.bg);
    bgGrad.addColorStop(1, '#090612');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Soft horizon glow band in genre.palette.accent
    const horizonY = Math.round(
      Math.max(H * 0.36, Math.min(H * 0.78, H * 0.62 - ((scrollY * 0.22) % 44)))
    );
    const glowHalf = 46;
    const hzGrad = ctx.createLinearGradient(0, horizonY - glowHalf, 0, horizonY + glowHalf);
    hzGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hzGrad.addColorStop(0.45, palette.accent);
    hzGrad.addColorStop(0.5, palette.highlight);
    hzGrad.addColorStop(0.58, palette.accent);
    hzGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.14 + beatPulse * 0.09;
    ctx.fillStyle = hzGrad;
    ctx.fillRect(0, horizonY - glowHalf, W, glowHalf * 2);

    // Crisp faint horizon line
    ctx.globalAlpha = 0.24 + beatPulse * 0.18;
    ctx.fillStyle = palette.highlight;
    ctx.fillRect(0, horizonY, W, 1);

    // 3. Subtle pixel starfield / drifting dust speckles at 0.35x camera speed
    for (const s of this.voidStars) {
      const sx = Math.round((((s.x - scrollX + t * 2.4) % W) + W) % W);
      const sy = Math.round((((s.y - scrollY) % H) + H) % H);
      const twinkle = 0.68 + 0.32 * Math.sin(t * 2.6 + s.phase);
      ctx.globalAlpha = Math.min(0.9, s.alpha * twinkle * (0.85 + beatPulse * 0.35));
      ctx.fillStyle = s.isWhite ? '#ffffff' : palette.highlight;
      ctx.fillRect(sx, sy, s.size, s.size);
    }

    // 4. Distant stepped equalizer monolith skyline silhouettes pulsing subtly with beatProgress
    const beatWave = Math.sin(state.beatProgress * Math.PI * 2);
    const stripOffset = ((Math.round(scrollX) % SKYLINE_STRIP_WIDTH) + SKYLINE_STRIP_WIDTH) % SKYLINE_STRIP_WIDTH;
    const skylineBaseY = horizonY + 18;

    // Draw up to 2 wraps so the strip seamlessly fills 480px
    for (let wrap = -1; wrap <= 1; wrap++) {
      const baseX = wrap * SKYLINE_STRIP_WIDTH - stripOffset;
      if (baseX > W || baseX + SKYLINE_STRIP_WIDTH < 0) continue;

      for (const m of this.skylineMonoliths) {
        const mx = baseX + m.x;
        if (mx + m.w < 0 || mx > W) continue;

        const eqMod =
          0.5 +
          0.5 * Math.sin(state.beatProgress * Math.PI * 2 + m.pulsePhase) * 0.7 +
          beatPulse * 0.45 +
          beatWave * 0.12;
        const pulseH = Math.round(eqMod * 8);
        const h = m.baseH + pulseH;
        const topY = skylineBaseY - h;

        // Monolith body silhouette
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#090611';
        ctx.fillRect(mx, topY, m.w, H - topY);

        // Stepped upper crown silhouette
        if (m.stepH > 0) {
          const sx = mx + Math.floor((m.w - m.stepW) / 2);
          ctx.fillRect(sx, topY - m.stepH, m.stepW, m.stepH);
          // Accent cap pixel on crown
          ctx.globalAlpha = 0.42 + beatPulse * 0.35;
          ctx.fillStyle = palette.accent;
          ctx.fillRect(sx, topY - m.stepH, m.stepW, 1);
          if (m.hasAntenna) {
            ctx.fillStyle = palette.highlight;
            ctx.fillRect(sx + Math.floor(m.stepW / 2), topY - m.stepH - 5, 1, 5);
          }
        }

        // Subtle equalizer top edge rim
        ctx.globalAlpha = 0.35 + beatPulse * 0.3;
        ctx.fillStyle = beatPulse > 0.45 ? palette.highlight : palette.accent;
        ctx.fillRect(mx, topY, m.w, 1);

        // Faint side edge depth
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = palette.accent;
        ctx.fillRect(mx, topY + 1, 1, Math.min(26, h));

        // Subtle pulsed equalizer window slits
        for (let r = 0; r < m.ledRows; r++) {
          const ly = topY + 4 + r * 5;
          if (ly >= skylineBaseY - 4) break;
          ctx.globalAlpha = 0.14 + beatPulse * 0.22 * (1 - r / Math.max(1, m.ledRows));
          ctx.fillStyle = r === 0 ? palette.highlight : palette.accent;
          ctx.fillRect(mx + 3, ly, m.w - 6, 1);
        }
      }
    }

    // 5. Subtle receding horizon grid lines beneath the skyline
    ctx.fillStyle = palette.accent;
    for (let i = 1; i <= 4; i++) {
      const gy = skylineBaseY + i * i * 3;
      if (gy >= H) break;
      ctx.globalAlpha = Math.max(0.05, 0.18 - i * 0.03 + beatPulse * 0.04);
      ctx.fillRect(0, gy, W, 1);
    }

    ctx.restore();
  }

  private drawArenaRimWalls(
    ctx: CanvasRenderingContext2D,
    world: RenderWorld,
    genre: GenreDefinition,
    beatPulse: number,
    beatProgress: number,
    camX: number,
    camY: number
  ): void {
    const p = genre.palette;
    const w = world.width;
    const h = world.height;
    const rim = 8; // chunky beveled rail width around arena
    const outerLip = 2;
    const apron = 14; // deeper south floating stage lip

    // Only draw if any edge is within view
    if (
      camX > 0 &&
      camY > 0 &&
      camX + INTERNAL_WIDTH < w &&
      camY + INTERNAL_HEIGHT < h
    ) {
      return;
    }

    ctx.save();

    // 1. Floating stage drop shadow & chunky dark outer slab lip (#0d0a12)
    ctx.fillStyle = '#0d0a12';
    // Outer border enclosure around beveled rim
    ctx.fillRect(-rim - outerLip, -rim - outerLip, w + (rim + outerLip) * 2, rim + outerLip); // top
    ctx.fillRect(-rim - outerLip, h, w + (rim + outerLip) * 2, rim + outerLip + apron); // bottom slab
    ctx.fillRect(-rim - outerLip, -rim, rim + outerLip, h + rim * 2 + apron); // left
    ctx.fillRect(w, -rim, rim + outerLip, h + rim * 2 + apron); // right

    // South elevated stage fascia panels (gives thick floating platform depth)
    const fasciaY = h + rim + outerLip;
    ctx.fillStyle = '#181224';
    ctx.fillRect(-rim, fasciaY, w + rim * 2, 4);
    ctx.fillStyle = '#231b34';
    ctx.fillRect(-rim, fasciaY, w + rim * 2, 1);
    ctx.fillStyle = '#120d1b';
    ctx.fillRect(-rim, fasciaY + 4, w + rim * 2, apron - 5);
    ctx.fillStyle = '#06040a';
    ctx.fillRect(-rim, fasciaY + apron - 1, w + rim * 2, 1);

    // Vertical structural ribs along visible south fascia
    const ribStart = Math.max(0, Math.floor(camX / 48) * 48);
    const ribEnd = Math.min(w, camX + INTERNAL_WIDTH + 48);
    ctx.fillStyle = '#2a213d';
    for (let rx = ribStart; rx <= ribEnd; rx += 48) {
      ctx.fillRect(rx - 3, fasciaY + 1, 6, apron - 3);
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(rx - 4, fasciaY + 1, 1, apron - 3);
      ctx.fillRect(rx + 3, fasciaY + 1, 1, apron - 3);
      ctx.fillStyle = '#2a213d';
    }

    // 2. Chunky beveled metal/stone perimeter rail
    // Base body
    ctx.fillStyle = '#241e32';
    ctx.fillRect(-rim, -rim, w + rim * 2, rim); // top
    ctx.fillRect(-rim, h, w + rim * 2, rim); // bottom
    ctx.fillRect(-rim, 0, rim, h); // left
    ctx.fillRect(w, 0, rim, h); // right

    // Outer bevel highlight (top & left catch light)
    ctx.fillStyle = '#4e4566';
    ctx.fillRect(-rim, -rim, w + rim * 2, 1);
    ctx.fillRect(-rim, -rim, 1, h + rim * 2);
    // Outer bevel mid-shade
    ctx.fillStyle = '#362f49';
    ctx.fillRect(-rim + 1, -rim + 1, w + (rim - 1) * 2, 1);
    ctx.fillRect(-rim + 1, -rim + 1, 1, h + (rim - 1) * 2);

    // Outer bevel dark shadow (bottom & right)
    ctx.fillStyle = '#15101f';
    ctx.fillRect(-rim + 1, h + rim - 2, w + (rim - 1) * 2, 2);
    ctx.fillRect(w + rim - 2, -rim + 1, 2, h + (rim - 1) * 2);

    // Recessed LED channel trough (2px tall dark strip centered inside the 8px rim)
    ctx.fillStyle = '#0d0a12';
    ctx.fillRect(-5, -5, w + 10, 2); // top trough
    ctx.fillRect(-5, h + 3, w + 10, 2); // bottom trough
    ctx.fillRect(-5, -5, 2, h + 10); // left trough
    ctx.fillRect(w + 3, -5, 2, h + 10); // right trough

    // 3. Beat-reactive accent LED dashed strip along all 4 rails
    const dashStep = 12;
    const dashLen = 6;
    const phaseShift = Math.floor(beatProgress * 2);
    const ledBaseAlpha = 0.55 + beatPulse * 0.45;
    const x0 = Math.max(0, Math.floor(camX / dashStep) * dashStep);
    const x1 = Math.min(w - dashLen, camX + INTERNAL_WIDTH + dashStep);
    const y0 = Math.max(0, Math.floor(camY / dashStep) * dashStep);
    const y1 = Math.min(h - dashLen, camY + INTERNAL_HEIGHT + dashStep);

    // Top & bottom LED strips
    for (let dx = x0, idx = 0; dx <= x1; dx += dashStep, idx++) {
      const lit = (idx + phaseShift) % 2 === 0;
      ctx.globalAlpha = lit ? ledBaseAlpha : 0.25 + beatPulse * 0.2;
      ctx.fillStyle = lit && beatPulse > 0.45 ? p.highlight : p.accent;
      ctx.fillRect(dx, -5, dashLen, 2);
      ctx.fillRect(dx, h + 3, dashLen, 2);
    }
    // Left & right LED strips
    for (let dy = y0, idx = 0; dy <= y1; dy += dashStep, idx++) {
      const lit = (idx + phaseShift) % 2 === 0;
      ctx.globalAlpha = lit ? ledBaseAlpha : 0.25 + beatPulse * 0.2;
      ctx.fillStyle = lit && beatPulse > 0.45 ? p.highlight : p.accent;
      ctx.fillRect(-5, dy, 2, dashLen);
      ctx.fillRect(w + 3, dy, 2, dashLen);
    }
    ctx.globalAlpha = 1;

    // 4. Inner highlight rim separating the playable arena floor cleanly
    ctx.fillStyle = '#0d0a12';
    ctx.fillRect(-1, -1, w + 2, 1);
    ctx.fillRect(-1, h, w + 2, 1);
    ctx.fillRect(-1, 0, 1, h);
    ctx.fillRect(w, 0, 1, h);

    ctx.strokeStyle = beatPulse > 0.55 ? '#ffffff' : p.highlight;
    ctx.globalAlpha = 0.65 + beatPulse * 0.35;
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    // 5. Small bolted metal plates along the rim every 96px
    const boltStartX = Math.max(96, Math.floor(camX / 96) * 96);
    const boltEndX = Math.min(w - 96, camX + INTERNAL_WIDTH + 96);
    for (let bx = boltStartX; bx <= boltEndX; bx += 96) {
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(bx - 3, -7, 6, 6);
      ctx.fillRect(bx - 3, h + 1, 6, 6);
      ctx.fillStyle = '#5a5173';
      ctx.fillRect(bx - 2, -6, 4, 4);
      ctx.fillRect(bx - 2, h + 2, 4, 4);
      ctx.fillStyle = p.highlight;
      ctx.fillRect(bx - 1, -5, 2, 1);
      ctx.fillRect(bx - 1, h + 3, 2, 1);
    }

    // 6. Chunky beveled corner stanchions with beat-reactive beacon studs
    const corners: Array<[number, number]> = [
      [-10, -10],
      [w - 4, -10],
      [-10, h - 4],
      [w - 4, h - 4],
    ];
    for (const [cx, cy] of corners) {
      if (cx + 16 < camX || cx - 2 > camX + INTERNAL_WIDTH || cy + 16 < camY || cy - 2 > camY + INTERNAL_HEIGHT) {
        continue;
      }
      // Outer dark casing
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(cx - 1, cy - 1, 16, 16);
      // Chunky steel block
      ctx.fillStyle = '#2d263e';
      ctx.fillRect(cx, cy, 14, 14);
      // Bevel highlights (top-left)
      ctx.fillStyle = '#6c628a';
      ctx.fillRect(cx, cy, 14, 2);
      ctx.fillRect(cx, cy, 2, 14);
      // Bevel shadow (bottom-right)
      ctx.fillStyle = '#171221';
      ctx.fillRect(cx + 2, cy + 12, 12, 2);
      ctx.fillRect(cx + 12, cy + 2, 2, 12);
      // Inner recessed beacon socket
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(cx + 4, cy + 4, 6, 6);
      // Glowing beat-reactive LED core
      ctx.fillStyle = beatPulse > 0.4 ? '#ffffff' : p.highlight;
      ctx.fillRect(cx + 5, cy + 5, 4, 4);
      ctx.fillStyle = p.accent;
      ctx.globalAlpha = 0.45 + beatPulse * 0.4;
      ctx.fillRect(cx + 4, cy + 4, 6, 1);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private ensureOverlays(): void {
    if (!this.scanlineCanvas) {
      const c = document.createElement('canvas');
      c.width = INTERNAL_WIDTH;
      c.height = INTERNAL_HEIGHT;
      const sctx = c.getContext('2d')!;
      sctx.fillStyle = 'rgba(0, 0, 0, 0.19)';
      for (let y = 0; y < INTERNAL_HEIGHT; y += 2) {
        sctx.fillRect(0, y, INTERNAL_WIDTH, 1);
      }
      this.scanlineCanvas = c;
    }
    if (!this.vignetteCanvas) {
      const c = document.createElement('canvas');
      c.width = INTERNAL_WIDTH;
      c.height = INTERNAL_HEIGHT;
      const vctx = c.getContext('2d')!;
      const grad = vctx.createRadialGradient(
        INTERNAL_WIDTH / 2,
        INTERNAL_HEIGHT / 2,
        INTERNAL_HEIGHT * 0.36,
        INTERNAL_WIDTH / 2,
        INTERNAL_HEIGHT / 2,
        INTERNAL_WIDTH * 0.62
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(8,5,16,0.48)');
      vctx.fillStyle = grad;
      vctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);
      this.vignetteCanvas = c;
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    world: RenderWorld,
    genre: GenreDefinition,
    subgenres: SubgenreModifier[],
    crtScanlines: boolean,
    spectrum?: Uint8Array | null,
    beatTrackerStyle: BeatTrackerStyle = 'foot_rail',
    hd2dMode = true
  ): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const palette = genre.palette;
    const beatPulse = Math.max(0, 1 - state.beatProgress * 2.2);
    const subgenreMap = new Map<string, SubgenreModifier>();
    for (const sg of subgenres) subgenreMap.set(sg.id, sg);

    this.weatherStyle = this.resolveWeatherStyle(
      state.track?.parentGenre ?? '',
      genre.floorPattern ?? ''
    );
    this.updateEffects(state, world, palette, subgenreMap);

    // Clear outer backdrop
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);

    // Screen shake (integer snapped, capped at 4.5px on 480x270 canvas)
    const shakeMag = Math.min(4.5, Math.max(0, world.shake));
    const shakeX = shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;
    const shakeY = shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;
    const camX = Math.round(world.cameraX - INTERNAL_WIDTH / 2) + shakeX;
    const camY = Math.round(world.cameraY - INTERNAL_HEIGHT / 2) + shakeY;

    // 0. PS1 Parallax void & distant concert skyline horizon (behind the floating stage)
    this.drawParallaxVoid(ctx, state, world, palette, beatPulse, camX, camY);

    if (hd2dMode) {
      this.renderHd2dWorld(ctx, state, world, genre, subgenreMap, palette, beatPulse, camX, camY, beatTrackerStyle);
    } else {
      ctx.save();
      ctx.translate(-camX, -camY);

      // 1. Tiled arena floor
      this.drawFloor(ctx, world, genre, beatPulse, camX, camY);

      // 1a. Chunky beveled PS1 concert-stage rim walls
      this.drawArenaRimWalls(ctx, world, genre, beatPulse, state.beatProgress, camX, camY);

      // 1b. Fading arena floor decals from defeated enemies
      this.drawDecals(ctx);

      // 1b2. Genre-themed atmospheric weather particles (just above floor, behind entities/HUD)
      ctx.save();
      ctx.translate(camX, camY);
      this.drawWeatherParticles(ctx, state, palette, beatPulse);
      ctx.restore();

      // 1c. Phase E arena objects (world-provided, else snapshot-provided)
      const arena = state.arena;
      const crates = world.crates ?? arena?.crates ?? [];
      const shrines = world.shrines ?? arena?.shrines ?? [];
      const chests = world.chests ?? arena?.chests ?? [];
      const stageProps = world.stageProps ?? arena?.stageProps ?? [];
      const inView = (x: number, y: number, m: number) =>
        x > camX - m && x < camX + INTERNAL_WIDTH + m && y > camY - m && y < camY + INTERNAL_HEIGHT + m;
      for (const s of shrines) {
        if (inView(s.x, s.y, s.radius + 280)) this.drawShrineRing(ctx, s, state.elapsedSec, beatPulse, palette.highlight);
      }

      // 2. Subtle beat-synced pulse ring around player
      this.drawBeatPulseRing(ctx, state, palette.accent, beatPulse);

      // 2b. Soft additive glow pools (world-space)
      this.drawWorldGlows(ctx, state, world, palette, subgenreMap, beatPulse);

      // 3. Hazard zones
      for (const hz of world.hazards) {
        this.drawHazard(ctx, hz, state.elapsedSec);
      }

      // 4. Enemy beat-synced attack telegraphs (under sprites)
      for (const e of world.enemies) {
        if (e.telegraphTimer > 0) {
          this.drawTelegraph(ctx, e, beatPulse);
        }
      }

      // 5. Pickups
      for (const p of world.pickups) {
        this.drawPickup(ctx, p, state.elapsedSec);
      }

      // 5b. Dash & high-combo afterimage ghosts behind player
      this.drawAfterimages(ctx, state);

      // 6. Y-sorted entities (player + enemies/bosses)
      const drawList: Array<{ y: number; draw: () => void }> = [];

      const player = state.player;
      drawList.push({
        y: player.y,
        draw: () => this.drawPlayer(ctx, state, beatPulse),
      });

      for (const enemy of world.enemies) {
        drawList.push({
          y: enemy.y,
          draw: () => this.drawEnemy(ctx, enemy, state, palette, subgenreMap, beatPulse),
        });
      }

      for (const prop of stageProps) {
        if (!inView(prop.x, prop.y, 60)) continue;
        drawList.push({ y: prop.y, draw: () => this.drawStageProp(ctx, prop, state.elapsedSec, beatPulse) });
      }
      for (const c of crates) {
        if (c.hp <= 0 || !inView(c.x, c.y, 30)) continue;
        drawList.push({ y: c.y, draw: () => this.drawCrate(ctx, c, genre.palette, beatPulse) });
      }
      for (const s of shrines) {
        if (!inView(s.x, s.y, 50)) continue;
        drawList.push({ y: s.y, draw: () => this.drawShrineObelisk(ctx, s, genre.palette, state.elapsedSec, beatPulse) });
      }
      for (const ch of chests) {
        if (ch.collected || !inView(ch.x, ch.y, 40)) continue;
        drawList.push({ y: ch.y, draw: () => this.drawChest(ctx, ch, state.elapsedSec) });
      }

      drawList.sort((a, b) => a.y - b.y);
      for (const item of drawList) item.draw();

      // 7. Slash arc VFX
      if (world.slashArc && world.slashArc.timer > 0) {
        this.drawSlashArc(ctx, world.slashArc);
      }

      // 7b. Aim reticle beat-pulse diamond pip
      if (state.status === 'PLAYING') {
        this.drawAimReticle(ctx, state, palette.highlight, beatPulse);
      }

      // 8. Orbital discs
      for (let i = 0; i < world.orbitals.length; i++) {
        this.drawOrbital(ctx, world.orbitals[i], state.elapsedSec, i, palette.highlight);
      }

      // 9. Projectiles
      for (const proj of world.projectiles) {
        this.drawProjectile(ctx, proj);
      }

      // 10. Particles
      for (const pt of world.particles) {
        this.drawParticle(ctx, pt);
      }

      // 10b. Boss Shatter Radiant Halo (triple expanding rings + 28 pixel confetti sparks)
      if (this.bossShatterHalos.length > 0) {
        this.drawBossShatterHalos(ctx);
      }

      // 10c. Parry Impact Flash (world-space crisp hit-stop burst + double golden ring + 10 radial sparks)
      this.drawParryFlashes(ctx);

      // 10d. On-character mini beat tracker (world-space, active gameplay only)
      if (state.status === 'PLAYING') {
        this.drawPlayerBeatTracker(ctx, state, palette, beatPulse, beatTrackerStyle);
      }

      // 11. Floating text
      for (const ft of world.floatingTexts) {
        const alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife)));
        ctx.save();
        ctx.globalAlpha = alpha;
        drawOutlinedText(ctx, ft.text, ft.x, ft.y, ft.color, 'center', 'bold 7px monospace');
        ctx.restore();
      }

      ctx.restore(); // end camera transform
    }

    // 11a. Sweeping additive stage spotlights + off-screen shrine/chest markers
    const shrinesForMarkers = world.shrines ?? state.arena?.shrines ?? [];
    const chestsForMarkers = world.chests ?? state.arena?.chests ?? [];
    this.drawStageSpotlights(ctx, state, palette, beatPulse);
    this.drawOffscreenMarkers(ctx, shrinesForMarkers, chestsForMarkers, camX, camY, state.elapsedSec);

    // 11b. Ambient drifting dust motes / music notes
    this.drawAmbientDust(ctx, palette, beatPulse);

    // 11c. Perimeter beat spectrum equalizer (live Web Audio FFT when available)
    this.drawPerimeterEqualizer(ctx, state, palette, beatPulse, spectrum);

    // 12. Chromatic edge flash & Katana ZERO radial speed lines on big hits / Groove 100
    if (this.speedLineTimer > 0) {
      this.drawSpeedLines(ctx, state, palette);
    }
    if (this.chromaFlashTimer > 0) {
      this.drawChromaticEdges(ctx);
    }

    // Subtle beat border flash on hitstop
    if (world.hitstop > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);
    }

    // 13. Boss HP bar at top
    if (state.activeBoss && state.activeBoss.hp > 0) {
      this.drawBossBar(ctx, state.activeBoss, genre, beatPulse, state.elapsedSec);
    }

    // 13b. PS1 BOSS WARNING splash banner
    if (this.bossWarningTimer > 0 && this.bossWarningName.length > 0) {
      this.drawBossWarningBanner(ctx, state.elapsedSec, genre, beatPulse);
    }

    // 13c. PS1 OVERCLOCK SYNERGY splash ribbon banner
    if (this.synergyBannerTimer > 0 && this.synergyBannerName.length > 0) {
      this.drawSynergyBanner(ctx, state.elapsedSec, genre, beatPulse);
    }

    // 13d. PS1 Arcade Combo Milestone stamp callout
    if (this.comboCalloutTimer > 0 && this.comboCalloutText.length > 0) {
      this.drawComboMilestoneCallout(ctx, state.elapsedSec, beatPulse);
    }

    // 13e. PS1 Victory Confetti Shower
    if (state.status === 'VICTORY' && this.victoryConfetti.length > 0) {
      this.drawVictoryConfetti(ctx);
    }

    // 14. Optional PS1 CRT scanlines, vignette & FEVER corner pulse
    this.ensureOverlays();
    if (crtScanlines && this.scanlineCanvas) {
      ctx.drawImage(this.scanlineCanvas, 0, 0);
    }
    if (this.vignetteCanvas) {
      ctx.drawImage(this.vignetteCanvas, 0, 0);
    }
    if (
      state.status === 'PLAYING' &&
      state.player.maxHp > 0 &&
      state.player.hp > 0 &&
      state.player.hp / state.player.maxHp <= 0.25
    ) {
      this.drawLowHpVignette(ctx, state.beatProgress, state.player.hp / state.player.maxHp);
    }
    if (state.feverActive) {
      this.drawFeverVignettePulse(ctx, state.beatProgress, state.elapsedSec);
    }

    ctx.restore();
  }

  private renderHd2dWorld(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    world: RenderWorld,
    genre: GenreDefinition,
    subgenreMap: Map<string, SubgenreModifier>,
    palette: GenreDefinition['palette'],
    beatPulse: number,
    camX: number,
    camY: number,
    beatTrackerStyle: BeatTrackerStyle
  ): void {
    const camCX = camX + INTERNAL_WIDTH / 2;
    const camCY = camY + INTERNAL_HEIGHT / 2;
    let castleTerrain = world.castleTerrain ?? null;
    if (!castleTerrain && isMetalCastleGenre(genre.id)) {
      const cKey = `${world.width}|${world.height}`;
      if (cKey !== this.cachedCastleKey || !this.cachedCastle) {
        this.cachedCastleKey = cKey;
        this.cachedCastle = new CastleTerrain(world.width, world.height);
      }
      castleTerrain = this.cachedCastle;
    }
    const gz = (wx: number, wy: number) => (castleTerrain ? castleTerrain.sampleHeight(wx, wy) : 0);

    // A. True 3D perspective-correct floor + extruded arena/castle walls (WebGL with 2D fallback)
    if (!this.glStage) {
      this.glStage = new Hd2dWebGlStage(INTERNAL_WIDTH, INTERNAL_HEIGHT);
    }
    const glCanvas = this.glStage.render({
      width: world.width,
      height: world.height,
      tileCanvas: getFloorTile(genre.floorPattern, genre.palette, beatPulse),
      camCX,
      camCY,
      playerX: state.player.x,
      playerY: state.player.y,
      beatPulse,
      beatProgress: state.beatProgress,
      accentHex: palette.accent,
      highlightHex: palette.highlight,
      bgHex: palette.bg,
      castleTerrain,
      elapsedSec: state.elapsedSec,
    });
    if (glCanvas) {
      ctx.drawImage(glCanvas, 0, 0);
    } else {
      this.drawHd2dFloor(ctx, world, genre, beatPulse, camCX, camCY);
      this.drawHd2dArenaWalls(ctx, world, genre, beatPulse, state.beatProgress, camCX, camCY);
    }

    // B. Ground-plane projected effects
    for (const d of this.decals) {
      this.withHd2dGround(ctx, d.x, d.y, gz(d.x, d.y), camCX, camCY, () => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(0.65, d.life / Math.max(0.01, d.maxLife)));
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.radius, d.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    this.drawWeatherParticles(ctx, state, palette, beatPulse);

    const arena = state.arena;
    const crates = world.crates ?? arena?.crates ?? [];
    const shrines = world.shrines ?? arena?.shrines ?? [];
    const chests = world.chests ?? arena?.chests ?? [];
    const stageProps = world.stageProps ?? arena?.stageProps ?? [];

    for (const s of shrines) {
      const sz = gz(s.x, s.y);
      if (isInHd2dView(s.x, s.y, camCX, camCY, s.radius + 160, INTERNAL_WIDTH, INTERNAL_HEIGHT, sz)) {
        this.withHd2dGround(ctx, s.x, s.y, sz, camCX, camCY, () =>
          this.drawShrineRing(ctx, s, state.elapsedSec, beatPulse, palette.highlight)
        );
      }
    }

    this.withHd2dGround(ctx, state.player.x, state.player.y, gz(state.player.x, state.player.y), camCX, camCY, () =>
      this.drawBeatPulseRing(ctx, state, palette.accent, beatPulse)
    );

    for (const hz of world.hazards) {
      this.withHd2dGround(ctx, hz.x, hz.y, gz(hz.x, hz.y), camCX, camCY, () => this.drawHazard(ctx, hz, state.elapsedSec));
    }

    for (const e of world.enemies) {
      const ez = gz(e.x, e.y);
      if (e.telegraphTimer > 0 && isInHd2dView(e.x, e.y, camCX, camCY, 80, INTERNAL_WIDTH, INTERNAL_HEIGHT, ez)) {
        this.withHd2dGround(ctx, e.x, e.y, ez, camCX, camCY, () => this.drawTelegraph(ctx, e, beatPulse));
      }
    }

    for (const p of world.pickups) {
      const pz = gz(p.x, p.y);
      if (isInHd2dView(p.x, p.y, camCX, camCY, 40, INTERNAL_WIDTH, INTERNAL_HEIGHT, pz)) {
        const occluded = castleTerrain?.isOccludedBy3D(p.x, p.y, pz) ?? false;
        this.withHd2dBillboard(ctx, p.x, p.y, pz + 2, camCX, camCY, () => {
          if (occluded) {
            ctx.save();
            ctx.globalAlpha = 0.28;
            ctx.filter = 'brightness(0.5) saturate(0.6)';
            this.drawPickup(ctx, p, state.elapsedSec);
            ctx.restore();
          } else {
            this.drawPickup(ctx, p, state.elapsedSec);
          }
        });
      }
    }

    for (const g of this.afterimages) {
      this.withHd2dBillboard(ctx, g.x, g.y, gz(g.x, g.y), camCX, camCY, () => {
        const cls = state.characterId ? CHARACTERS[state.characterId as keyof typeof CHARACTERS] : undefined;
        const spr = getPlayerSprite(g.frame, g.facing, g.attacking, cls?.primaryColor, cls?.accentColor, cls?.visorColor, cls?.weaponStyle);
        ctx.save();
        ctx.globalAlpha = (g.life / Math.max(0.01, g.maxLife)) * 0.42;
        ctx.drawImage(spr, Math.round(g.x - spr.width / 2), Math.round(g.y + 8 - spr.height));
        ctx.restore();
      }, 8);
    }

    // C. Y-sorted upright HD-2D billboard sprites with directional shadows & beat bounce
    const drawList: Array<{ y: number; draw: () => void }> = [];
    const p = state.player;
    const pBaseZ = gz(p.x, p.y);
    const dt = state.elapsedSec >= this.lastRenderTime ? Math.min(0.05, state.elapsedSec - this.lastRenderTime) : 0;
    this.lastRenderTime = state.elapsedSec;
    if (state.elapsedSec < 0.2) this.lastPlayerGroundZ = null;
    if (this.lastPlayerGroundZ !== null && pBaseZ < this.lastPlayerGroundZ - 14) {
      this.playerHopFromZ = this.lastPlayerGroundZ;
      this.playerHopToZ = pBaseZ;
      this.playerHopTimer = 0.24;
    }
    this.lastPlayerGroundZ = pBaseZ;

    let pVisualZ = pBaseZ + (Math.hypot(p.vx, p.vy) > 10 ? beatPulse * 2.4 : beatPulse * 0.9);
    let pShadowR = 9;
    if (this.playerHopTimer > 0) {
      this.playerHopTimer = Math.max(0, this.playerHopTimer - dt);
      const u = 1 - this.playerHopTimer / 0.24;
      const arc = Math.sin(u * Math.PI);
      pVisualZ = this.playerHopFromZ + (this.playerHopToZ - this.playerHopFromZ) * u + arc * 18;
      pShadowR = 9 * (1 - arc * 0.3);
    }

    drawList.push({
      y: p.y,
      draw: () => {
        const occluded = castleTerrain?.isOccludedBy3D(p.x, p.y, pBaseZ) ?? false;
        if (!occluded) {
          this.drawHd2dDirectionalShadow(ctx, p.x, p.y, pBaseZ, pShadowR, camCX, camCY);
        }
        this.withHd2dBillboard(ctx, p.x, p.y, pVisualZ, camCX, camCY, () => {
          if (occluded) {
            ctx.save();
            ctx.globalAlpha = 0.36;
            ctx.filter = 'brightness(0.55) saturate(0.65)';
            this.drawPlayer(ctx, state, beatPulse);
            ctx.restore();
          } else {
            this.drawPlayer(ctx, state, beatPulse);
          }
        }, 8);
      },
    });

    if (castleTerrain && castleTerrain.biome !== 'cyber_grid' && castleTerrain.biome !== 'neon_tokyo') {
      for (const b of castleTerrain.braziers) {
        if (!isInHd2dView(b.x, b.y, camCX, camCY, 60, INTERNAL_WIDTH, INTERNAL_HEIGHT, b.z + 18)) continue;
        drawList.push({
          y: b.y,
          draw: () => {
            this.withHd2dBillboard(ctx, b.x, b.y, b.z + 18, camCX, camCY, () => {
              const flick = Math.round(Math.sin(state.elapsedSec * 12 + b.x) * 2 + beatPulse * 3);
              ctx.save();
              ctx.fillStyle = 'rgba(255, 110, 20, 0.28)';
              ctx.beginPath();
              ctx.arc(b.x, b.y - 6, 16 + flick, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ff5e1f';
              ctx.fillRect(Math.round(b.x - 4), Math.round(b.y - 8 - flick), 8, 8 + flick);
              ctx.fillStyle = '#fde047';
              ctx.fillRect(Math.round(b.x - 2), Math.round(b.y - 5 - Math.max(0, flick - 2)), 4, 5 + Math.max(0, flick - 2));
              ctx.restore();
            });
          },
        });
      }

      for (const t of castleTerrain.torches) {
        if (!isInHd2dView(t.x, t.y, camCX, camCY, 60, INTERNAL_WIDTH, INTERNAL_HEIGHT, t.z + 7)) continue;
        drawList.push({
          y: t.y,
          draw: () => {
            this.withHd2dBillboard(ctx, t.x, t.y, t.z + 7, camCX, camCY, () => {
              const flick = Math.round(Math.sin(state.elapsedSec * 14 + t.x * 0.37) * 1.5 + beatPulse * 2);
              ctx.save();
              ctx.fillStyle = 'rgba(255, 130, 35, 0.24)';
              ctx.beginPath();
              ctx.arc(t.x, t.y - 4, 13 + flick, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ff5e1f';
              ctx.fillRect(Math.round(t.x - 3), Math.round(t.y - 6 - flick), 6, 6 + flick);
              ctx.fillStyle = '#fde047';
              ctx.fillRect(Math.round(t.x - 1.5), Math.round(t.y - 4 - Math.max(0, flick - 1)), 3, 4 + Math.max(0, flick - 1));
              ctx.restore();
            });
          },
        });
      }
    }

    for (const enemy of world.enemies) {
      const ez = gz(enemy.x, enemy.y);
      if (!isInHd2dView(enemy.x, enemy.y, camCX, camCY, 80, INTERNAL_WIDTH, INTERNAL_HEIGHT, ez)) continue;
      const eHop = beatPulse * (enemy.isBoss ? 1.5 : 2.2);
      const footLift = Math.min(8, enemy.radius * 0.65);
      drawList.push({
        y: enemy.y,
        draw: () => {
          const occluded = castleTerrain?.isOccludedBy3D(enemy.x, enemy.y, ez) ?? false;
          if (!occluded) {
            this.drawHd2dDirectionalShadow(ctx, enemy.x, enemy.y, ez, Math.max(7, enemy.radius * 0.95), camCX, camCY);
          }
          this.withHd2dBillboard(ctx, enemy.x, enemy.y, ez + eHop, camCX, camCY, () => {
            if (occluded) {
              ctx.save();
              ctx.globalAlpha = 0.28;
              ctx.filter = 'brightness(0.5) saturate(0.6)';
              this.drawEnemy(ctx, enemy, state, palette, subgenreMap, beatPulse);
              ctx.restore();
            } else {
              this.drawEnemy(ctx, enemy, state, palette, subgenreMap, beatPulse);
            }
          }, footLift);
        },
      });
    }

    if (!castleTerrain) {
      for (const prop of stageProps) {
        const prz = gz(prop.x, prop.y);
        if (!isInHd2dView(prop.x, prop.y, camCX, camCY, 70, INTERNAL_WIDTH, INTERNAL_HEIGHT, prz)) continue;
        drawList.push({
          y: prop.y,
          draw: () => {
            this.drawHd2dDirectionalShadow(ctx, prop.x, prop.y, prz, 12, camCX, camCY);
            this.withHd2dBillboard(ctx, prop.x, prop.y, prz, camCX, camCY, () =>
              this.drawStageProp(ctx, prop, state.elapsedSec, beatPulse)
            );
          },
        });
      }
    }

    for (const c of crates) {
      const cz = gz(c.x, c.y);
      if (c.hp <= 0 || !isInHd2dView(c.x, c.y, camCX, camCY, 40, INTERNAL_WIDTH, INTERNAL_HEIGHT, cz)) continue;
      drawList.push({
        y: c.y,
        draw: () => {
          const occluded = castleTerrain?.isOccludedBy3D(c.x, c.y, cz) ?? false;
          if (!occluded) {
            this.drawHd2dDirectionalShadow(ctx, c.x, c.y, cz, 9, camCX, camCY);
          }
          this.withHd2dBillboard(ctx, c.x, c.y, cz, camCX, camCY, () => {
            if (occluded) {
              ctx.save();
              ctx.globalAlpha = 0.28;
              ctx.filter = 'brightness(0.5) saturate(0.6)';
              this.drawCrate(ctx, c, palette, beatPulse);
              ctx.restore();
            } else {
              this.drawCrate(ctx, c, palette, beatPulse);
            }
          });
        },
      });
    }

    for (const s of shrines) {
      const sz = gz(s.x, s.y);
      if (!isInHd2dView(s.x, s.y, camCX, camCY, 60, INTERNAL_WIDTH, INTERNAL_HEIGHT, sz)) continue;
      drawList.push({
        y: s.y,
        draw: () => {
          this.drawHd2dDirectionalShadow(ctx, s.x, s.y, sz, 11, camCX, camCY);
          this.withHd2dBillboard(ctx, s.x, s.y, sz, camCX, camCY, () =>
            this.drawShrineObelisk(ctx, s, palette, state.elapsedSec, beatPulse)
          );
        },
      });
    }

    for (const ch of chests) {
      const chz = gz(ch.x, ch.y);
      if (ch.collected || !isInHd2dView(ch.x, ch.y, camCX, camCY, 50, INTERNAL_WIDTH, INTERNAL_HEIGHT, chz)) continue;
      drawList.push({
        y: ch.y,
        draw: () => {
          const occluded = castleTerrain?.isOccludedBy3D(ch.x, ch.y, chz) ?? false;
          if (!occluded) {
            this.drawHd2dDirectionalShadow(ctx, ch.x, ch.y, chz, 10, camCX, camCY);
          }
          this.withHd2dBillboard(ctx, ch.x, ch.y, chz, camCX, camCY, () => {
            if (occluded) {
              ctx.save();
              ctx.globalAlpha = 0.28;
              ctx.filter = 'brightness(0.5) saturate(0.6)';
              this.drawChest(ctx, ch, state.elapsedSec);
              ctx.restore();
            } else {
              this.drawChest(ctx, ch, state.elapsedSec);
            }
          });
        },
      });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // D. Projected slash arc, reticle, orbitals, projectiles, particles, BPM tracker, & text
    if (world.slashArc && world.slashArc.timer > 0) {
      this.withHd2dGround(ctx, world.slashArc.x, world.slashArc.y, gz(world.slashArc.x, world.slashArc.y), camCX, camCY, () =>
        this.drawSlashArc(ctx, world.slashArc!)
      );
    }

    if (state.status === 'PLAYING') {
      const aimX = p.x + Math.cos(p.aimAngle) * 34;
      const aimY = p.y + Math.sin(p.aimAngle) * 34;
      this.withHd2dGround(ctx, aimX, aimY, gz(aimX, aimY), camCX, camCY, () =>
        this.drawAimReticle(ctx, state, palette.highlight, beatPulse)
      );
    }

    for (let i = 0; i < world.orbitals.length; i++) {
      const orb = world.orbitals[i];
      this.withHd2dBillboard(ctx, orb.x, orb.y, gz(orb.x, orb.y) + 6, camCX, camCY, () =>
        this.drawOrbital(ctx, orb, state.elapsedSec, i, palette.highlight)
      );
    }

    for (const proj of world.projectiles) {
      const prz = gz(proj.x, proj.y);
      if (isInHd2dView(proj.x, proj.y, camCX, camCY, 30, INTERNAL_WIDTH, INTERNAL_HEIGHT, prz)) {
        this.withHd2dBillboard(ctx, proj.x, proj.y, prz + 5, camCX, camCY, () => this.drawProjectile(ctx, proj));
      }
    }

    for (const pt of world.particles) {
      const ptz = gz(pt.x, pt.y);
      if (isInHd2dView(pt.x, pt.y, camCX, camCY, 30, INTERNAL_WIDTH, INTERNAL_HEIGHT, ptz)) {
        this.withHd2dBillboard(ctx, pt.x, pt.y, ptz + 4, camCX, camCY, () => this.drawParticle(ctx, pt));
      }
    }

    if (state.status === 'PLAYING') {
      this.withHd2dBillboard(ctx, p.x, p.y, pBaseZ, camCX, camCY, () =>
        this.drawPlayerBeatTracker(ctx, state, palette, beatPulse, beatTrackerStyle)
      );
    }

    for (const ft of world.floatingTexts) {
      const ftz = gz(ft.x, ft.y);
      if (!isInHd2dView(ft.x, ft.y, camCX, camCY, 40, INTERNAL_WIDTH, INTERNAL_HEIGHT, ftz)) continue;
      const alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife)));
      const pt = projectHd2d(ft.x, ft.y, ftz + 14, camCX, camCY);
      ctx.save();
      ctx.globalAlpha = alpha;
      drawOutlinedText(ctx, ft.text, pt.sx, pt.sy, ft.color, 'center', 'bold 7px monospace');
      ctx.restore();
    }

    // E. Octopath Tilt-Shift depth-of-field darkening (top horizon & bottom foreground)
    const gTop = ctx.createLinearGradient(0, 0, 0, 58);
    gTop.addColorStop(0, 'rgba(8, 7, 16, 0.56)');
    gTop.addColorStop(1, 'rgba(8, 7, 16, 0)');
    ctx.fillStyle = gTop;
    ctx.fillRect(0, 0, INTERNAL_WIDTH, 58);

    const gBot = ctx.createLinearGradient(0, INTERNAL_HEIGHT - 44, 0, INTERNAL_HEIGHT);
    gBot.addColorStop(0, 'rgba(8, 7, 16, 0)');
    gBot.addColorStop(1, 'rgba(8, 7, 16, 0.52)');
    ctx.fillStyle = gBot;
    ctx.fillRect(0, INTERNAL_HEIGHT - 44, INTERNAL_WIDTH, 44);
  }

  private withHd2dGround(
    ctx: CanvasRenderingContext2D,
    wx: number,
    wy: number,
    wz: number,
    camCX: number,
    camCY: number,
    fn: () => void
  ): void {
    const pt = projectHd2d(wx, wy, wz, camCX, camCY);
    ctx.save();
    ctx.translate(pt.sx, pt.sy);
    ctx.scale(pt.scale, pt.scale * HD2D_Y_SQUASH);
    ctx.translate(-wx, -wy);
    fn();
    ctx.restore();
  }

  private withHd2dBillboard(
    ctx: CanvasRenderingContext2D,
    wx: number,
    wy: number,
    wz: number,
    camCX: number,
    camCY: number,
    fn: () => void,
    footLiftPx = 0
  ): void {
    const pt = projectHd2d(wx, wy, wz, camCX, camCY);
    ctx.save();
    ctx.translate(pt.sx, pt.sy - footLiftPx * pt.scale);
    ctx.scale(pt.scale, pt.scale);
    ctx.translate(-wx, -wy);
    fn();
    ctx.restore();
  }

  private drawHd2dDirectionalShadow(
    ctx: CanvasRenderingContext2D,
    wx: number,
    wy: number,
    wz: number,
    radius: number,
    camCX: number,
    camCY: number
  ): void {
    const pt = projectHd2d(wx + 3, wy + 2, wz, camCX, camCY);
    ctx.save();
    ctx.fillStyle = 'rgba(6, 5, 14, 0.42)';
    ctx.beginPath();
    ctx.ellipse(pt.sx, pt.sy, radius * pt.scale * 1.15, radius * pt.scale * 0.36, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawHd2dFloor(
    ctx: CanvasRenderingContext2D,
    world: RenderWorld,
    genre: GenreDefinition,
    beatPulse: number,
    camCX: number,
    camCY: number
  ): void {
    const tile = getFloorTile(genre.floorPattern, genre.palette, beatPulse);
    const pattern = ctx.createPattern(tile, 'repeat');
    if (!pattern) return;

    const topP = projectHd2d(0, 0, 0, camCX, camCY);
    const botP = projectHd2d(0, world.height, 0, camCX, camCY);
    const startSy = Math.max(0, Math.floor(topP.sy));
    const endSy = Math.min(INTERNAL_HEIGHT, Math.ceil(botP.sy));

    for (let sy = startSy; sy < endSy; sy += 1) {
      const { wy } = unprojectHd2d(INTERNAL_WIDTH * 0.5, sy, camCX, camCY);
      if (wy < 0 || wy > world.height) continue;
      const pL = projectHd2d(0, wy, 0, camCX, camCY);
      const pR = projectHd2d(world.width, wy, 0, camCX, camCY);
      const left = Math.max(0, Math.floor(pL.sx));
      const right = Math.min(INTERNAL_WIDTH, Math.ceil(pR.sx));
      if (right <= left) continue;

      const sc = pL.scale;
      const wxStart = Math.max(0, (left - INTERNAL_WIDTH * 0.5) / sc + camCX);
      const wxEnd = Math.min(world.width, (right - INTERNAL_WIDTH * 0.5) / sc + camCX);
      if (wxEnd <= wxStart) continue;

      const tileY = ((wy % 32) + 32) % 32;
      ctx.save();
      ctx.translate(INTERNAL_WIDTH * 0.5 - camCX * sc, sy - tileY);
      ctx.scale(sc, 1);
      ctx.fillStyle = pattern;
      ctx.fillRect(wxStart, tileY, wxEnd - wxStart, 1);
      ctx.restore();
    }

    // Distance atmospheric darkening toward the back horizon
    if (endSy > startSy) {
      const grad = ctx.createLinearGradient(0, startSy, 0, Math.min(endSy, startSy + 95));
      grad.addColorStop(0, 'rgba(10, 9, 20, 0.52)');
      grad.addColorStop(1, 'rgba(10, 9, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, startSy, INTERNAL_WIDTH, Math.min(95, endSy - startSy));
    }
  }

  private drawHd2dArenaWalls(
    ctx: CanvasRenderingContext2D,
    world: RenderWorld,
    genre: GenreDefinition,
    beatPulse: number,
    beatProgress: number,
    camCX: number,
    camCY: number
  ): void {
    const pal = genre.palette;
    const wallH = 34;
    const nw0 = projectHd2d(0, 0, 0, camCX, camCY);
    const nw1 = projectHd2d(0, 0, wallH, camCX, camCY);
    const ne0 = projectHd2d(world.width, 0, 0, camCX, camCY);
    const ne1 = projectHd2d(world.width, 0, wallH, camCX, camCY);
    const sw0 = projectHd2d(0, world.height, 0, camCX, camCY);
    const sw1 = projectHd2d(0, world.height, wallH, camCX, camCY);
    const se0 = projectHd2d(world.width, world.height, 0, camCX, camCY);
    const se1 = projectHd2d(world.width, world.height, wallH, camCX, camCY);

    // North back-stage wall facade
    if (nw0.sy > -40 && nw0.sy < INTERNAL_HEIGHT + 40) {
      ctx.fillStyle = '#25272e';
      ctx.beginPath();
      ctx.moveTo(nw1.sx, nw1.sy);
      ctx.lineTo(ne1.sx, ne1.sy);
      ctx.lineTo(ne0.sx, ne0.sy);
      ctx.lineTo(nw0.sx, nw0.sy);
      ctx.closePath();
      ctx.fill();

      // Top bevel cap & neon beat rail
      ctx.fillStyle = '#3a3e4b';
      ctx.fillRect(Math.max(0, nw1.sx), Math.round(nw1.sy - 4), Math.min(INTERNAL_WIDTH, ne1.sx) - Math.max(0, nw1.sx), 4);
      ctx.fillStyle = beatProgress < 0.2 ? pal.highlight : pal.accent;
      ctx.globalAlpha = 0.55 + beatPulse * 0.45;
      ctx.fillRect(Math.max(0, nw1.sx), Math.round((nw1.sy + nw0.sy) * 0.5), Math.min(INTERNAL_WIDTH, ne1.sx) - Math.max(0, nw1.sx), 2);
      ctx.globalAlpha = 1;

      // Floor ambient-occlusion strip under north wall
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(Math.max(0, nw0.sx), Math.round(nw0.sy), Math.min(INTERNAL_WIDTH, ne0.sx) - Math.max(0, nw0.sx), 6);
    }

    // Left & Right perspective side walls
    ctx.fillStyle = '#1e2028';
    ctx.beginPath();
    ctx.moveTo(nw1.sx, nw1.sy); ctx.lineTo(sw1.sx, sw1.sy);
    ctx.lineTo(sw0.sx, sw0.sy); ctx.lineTo(nw0.sx, nw0.sy);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ne1.sx, ne1.sy); ctx.lineTo(se1.sx, se1.sy);
    ctx.lineTo(se0.sx, se0.sy); ctx.lineTo(ne0.sx, ne0.sy);
    ctx.closePath();
    ctx.fill();

    // South foreground lip
    if (sw0.sy > 0 && sw0.sy < INTERNAL_HEIGHT + 20) {
      ctx.fillStyle = '#14151a';
      ctx.fillRect(Math.max(0, sw0.sx), Math.round(sw0.sy), Math.min(INTERNAL_WIDTH, se0.sx) - Math.max(0, sw0.sx), 8);
    }
  }

  private drawFloor(
    ctx: CanvasRenderingContext2D,
    world: RenderWorld,
    genre: GenreDefinition,
    beatPulse: number,
    camX: number,
    camY: number
  ): void {
    const tile = getFloorTile(genre.floorPattern, genre.palette, beatPulse);
    const tileSize = 32;

    const startX = Math.max(0, Math.floor(camX / tileSize) * tileSize);
    const startY = Math.max(0, Math.floor(camY / tileSize) * tileSize);
    const endX = Math.min(world.width, camX + INTERNAL_WIDTH + tileSize);
    const endY = Math.min(world.height, camY + INTERNAL_HEIGHT + tileSize);

    for (let y = startY; y < endY; y += tileSize) {
      for (let x = startX; x < endX; x += tileSize) {
        ctx.drawImage(tile, x, y);
      }
    }
  }

  private drawBeatPulseRing(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    accent: string,
    beatPulse: number
  ): void {
    const r = 14 + state.beatProgress * 26;
    const alpha = Math.max(0, (1 - state.beatProgress) * (0.28 + beatPulse * 0.16));
    if (alpha <= 0.02) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = state.lastJudgment === 'PERFECT' ? '#fff380' : accent;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(Math.round(state.player.x), Math.round(state.player.y + 3), Math.round(r), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawHazard(ctx: CanvasRenderingContext2D, hz: HazardZone, time: number): void {
    const lifeFrac = Math.max(0, Math.min(1, hz.life / Math.max(0.01, hz.maxLife)));
    const x = Math.round(hz.x);
    const y = Math.round(hz.y);
    const r = Math.max(2, Math.round(hz.radius));

    ctx.save();
    switch (hz.kind) {
      case 'acid': {
        ctx.globalAlpha = 0.55 * lifeFrac + 0.15;
        ctx.fillStyle = hz.color;
        ctx.beginPath();
        ctx.ellipse(x, y, r, Math.max(2, Math.round(r * 0.72)), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d9ff80';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Bubbling pixels
        ctx.globalAlpha = Math.min(1, lifeFrac + 0.25);
        ctx.fillStyle = '#eaffb0';
        const bx = Math.round(x + Math.sin(time * 5 + hz.uid) * r * 0.45);
        const by = Math.round(y + Math.cos(time * 4 + hz.uid) * r * 0.25);
        ctx.fillRect(bx, by, 2, 2);
        break;
      }

      case 'tar': {
        ctx.globalAlpha = 0.7 * lifeFrac + 0.15;
        ctx.fillStyle = '#181022';
        ctx.beginPath();
        ctx.ellipse(x, y, r, Math.max(2, Math.round(r * 0.7)), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hz.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#4e3b6e';
        ctx.fillRect(x - Math.round(r * 0.35), y - 2, 3, 1);
        break;
      }

      case 'wobble':
      case 'nova': {
        const ringAlpha = Math.max(0.15, lifeFrac);
        ctx.globalAlpha = ringAlpha;
        ctx.strokeStyle = hz.color;
        ctx.lineWidth = hz.kind === 'nova' ? 3 : 2;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, r - 2), 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'flame': {
        ctx.globalAlpha = 0.65 * lifeFrac + 0.15;
        ctx.fillStyle = '#ff5a1f';
        ctx.beginPath();
        ctx.ellipse(x, y, r, Math.max(2, Math.round(r * 0.72)), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd84d';
        const flicker = Math.round(Math.sin(time * 20 + hz.uid) * 2);
        ctx.fillRect(x - 2, y - 3 + flicker, 4, 3);
        ctx.fillRect(x + 3, y - 1 - flicker, 2, 2);
        break;
      }

      case 'laser': {
        const pulse = 0.85 + 0.15 * Math.sin(time * 36 + hz.uid * 1.7);
        const outerR = Math.max(4, Math.round(r * (1.55 + 0.18 * Math.sin(time * 28 + hz.uid))));
        const midR = Math.max(2, Math.round(r * 1.05));
        const coreR = Math.max(1, Math.round(r * 0.48 * pulse));
        const beamLen = Math.max(r * 1.9, 10);

        // Glowing outer bloom (additive for crisp energy falloff)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.36 * lifeFrac;
        ctx.fillStyle = hz.color;
        ctx.beginPath();
        ctx.arc(x, y, outerR, 0, Math.PI * 2);
        ctx.fill();

        // Cross-flare beam streaks along the laser radius/length
        ctx.globalAlpha = 0.5 * lifeFrac * pulse;
        ctx.fillStyle = hz.color;
        ctx.fillRect(Math.round(x - beamLen), y - 2, Math.round(beamLen * 2), 4);
        ctx.fillRect(x - 2, Math.round(y - beamLen * 0.72), 4, Math.round(beamLen * 1.44));

        // White-hot horizontal/vertical filament
        ctx.globalAlpha = 0.82 * lifeFrac;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(x - beamLen * 0.82), y - 1, Math.round(beamLen * 1.64), 2);
        ctx.fillRect(x - 1, Math.round(y - beamLen * 0.58), 2, Math.round(beamLen * 1.16));
        ctx.restore();

        // Solid laser body
        ctx.globalAlpha = 0.9 * lifeFrac;
        ctx.fillStyle = hz.color;
        ctx.beginPath();
        ctx.arc(x, y, midR, 0, Math.PI * 2);
        ctx.fill();

        // Hot tint ring
        ctx.globalAlpha = 0.92 * lifeFrac;
        ctx.fillStyle = '#ffeef8';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, Math.round(midR * 0.68)), 0, Math.PI * 2);
        ctx.fill();

        // Bright white-hot inner core
        ctx.globalAlpha = 0.98 * lifeFrac;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, coreR, 0, Math.PI * 2);
        ctx.fill();

        // Animated impact spark dots crackling along its radius/length
        const sparkCount = 6;
        for (let i = 0; i < sparkCount; i++) {
          const seed = hz.uid * 13.7 + i * 2.13;
          const phase = (time * 5.2 + seed) % 1;
          const angle = i * (Math.PI * 2 / sparkCount) + Math.floor(time * 12 + i) * 0.45;
          const dist = r * 0.55 + phase * (beamLen * 0.65);
          const sx = Math.round(x + Math.cos(angle) * dist);
          const sy = Math.round(y + Math.sin(angle) * dist * 0.85);
          ctx.globalAlpha = (1 - phase) * lifeFrac;
          ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#fff08a';
          ctx.fillRect(sx, sy, 2, 2);
        }
        break;
      }
    }
    ctx.restore();
  }

  private drawTelegraph(ctx: CanvasRenderingContext2D, e: EnemyEntity, beatPulse: number): void {
    const x = Math.round(e.x);
    const y = Math.round(e.y);
    const alpha = 0.45 + beatPulse * 0.45;
    const len = e.isBoss ? 56 : 34;
    const ex = Math.round(x + Math.cos(e.telegraphAngle) * len);
    const ey = Math.round(y + Math.sin(e.telegraphAngle) * len);

    ctx.save();
    ctx.globalAlpha = alpha;
    // Danger ring
    ctx.strokeStyle = beatPulse > 0.5 ? '#ffffff' : '#ff3b6b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, Math.round(e.radius + 4 + beatPulse * 3), 0, Math.PI * 2);
    ctx.stroke();

    // Aim line
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#ff3b6b';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tip diamond
    ctx.fillStyle = '#fff380';
    ctx.fillRect(ex - 1, ey - 1, 3, 3);
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, p: Pickup, time: number): void {
    const bob = Math.round(Math.sin(time * 5 + p.uid) * 1.5);
    const x = Math.round(p.x);
    const y = Math.round(p.y + bob);

    // Contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 2, Math.round(p.y) + 3, 5, 2);

    // Dark outline
    ctx.fillStyle = '#0d0a12';
    ctx.fillRect(x - 3, y - 3, 7, 7);

    if (p.kind === 'xp') {
      ctx.fillStyle = '#42f5e6';
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 1, 2, 2);
    } else if (p.kind === 'heal') {
      ctx.fillStyle = '#ff4d7d';
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y - 2, 1, 5);
      ctx.fillRect(x - 2, y, 5, 1);
    } else {
      ctx.fillStyle = '#ffd84d';
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = '#fff9c4';
      ctx.fillRect(x - 1, y - 2, 2, 2);
    }
  }

  private drawDecals(ctx: CanvasRenderingContext2D): void {
    for (const d of this.decals) {
      const lifeFrac = Math.max(0, Math.min(1, d.life / Math.max(0.01, d.maxLife)));
      const x = Math.round(d.x);
      const y = Math.round(d.y);
      const r = Math.round(d.radius);

      ctx.save();
      ctx.globalAlpha = lifeFrac * (d.isBoss ? 0.34 : 0.24);
      // Faint dark scorch base
      ctx.fillStyle = '#09060f';
      ctx.beginPath();
      ctx.ellipse(x, y, r, Math.max(2, Math.round(r * 0.6)), 0, 0, Math.PI * 2);
      ctx.fill();

      // Tinted neon splatter speckles
      ctx.fillStyle = d.color;
      ctx.globalAlpha = lifeFrac * (d.isBoss ? 0.28 : 0.18);
      for (let i = 0; i < (d.isBoss ? 7 : 4); i++) {
        const ang = (d.seed + i * 2.39996) % (Math.PI * 2);
        const dist = (0.35 + ((d.seed * (i + 3)) % 100) / 140) * r;
        const sx = Math.round(x + Math.cos(ang) * dist);
        const sy = Math.round(y + Math.sin(ang) * dist * 0.6);
        const sz = i === 0 ? 3 : 2;
        ctx.fillRect(sx, sy, sz, sz);
      }
      ctx.restore();
    }
  }

  private drawWorldGlows(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    world: RenderWorld,
    palette: GenreDefinition['palette'],
    subgenreMap: Map<string, SubgenreModifier>,
    beatPulse: number
  ): void {
    // Player spotlight glow
    const playerGlow = state.player.groove >= 100 ? '#ffd84d' : palette.highlight;
    this.drawGlow(ctx, state.player.x, state.player.y + 1, 22 + beatPulse * 7, playerGlow, 0.2 + beatPulse * 0.1);

    // Boss menacing glow pool
    for (const enemy of world.enemies) {
      if (!enemy.isBoss) continue;
      const firstSub = enemy.subgenres.length > 0 ? subgenreMap.get(enemy.subgenres[0]) : undefined;
      this.drawGlow(
        ctx,
        enemy.x,
        enemy.y + 2,
        enemy.radius * 2.2 + beatPulse * 10,
        firstSub?.colorTint ?? palette.accent,
        0.24 + beatPulse * 0.12
      );
    }

    // Hazards (acid / flame / nova / laser)
    for (const hz of world.hazards) {
      if (hz.kind === 'tar') continue;
      const lifeFrac = Math.max(0, Math.min(1, hz.life / Math.max(0.01, hz.maxLife)));
      const col = hz.kind === 'flame' ? '#ff6a1a' : hz.color;
      const glowRadius = hz.kind === 'laser' ? hz.radius * 2.35 : hz.radius * 1.45;
      const glowAlpha = hz.kind === 'laser' ? 0.3 * lifeFrac + 0.09 : 0.18 * lifeFrac + 0.05;
      this.drawGlow(ctx, hz.x, hz.y, glowRadius, col, glowAlpha);
    }

    // Pickups
    for (const p of world.pickups) {
      const col = p.kind === 'xp' ? '#42f5e6' : p.kind === 'heal' ? '#ff4d7d' : '#ffd84d';
      this.drawGlow(ctx, p.x, p.y, 11 + beatPulse * 2, col, 0.22);
    }

    // Active projectiles
    for (const proj of world.projectiles) {
      this.drawGlow(ctx, proj.x, proj.y, proj.radius * 3.2, proj.color, 0.22);
    }
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, state: GameStateSnapshot): void {
    const cls = state.characterId ? CHARACTERS[state.characterId as keyof typeof CHARACTERS] : undefined;
    for (const g of this.afterimages) {
      const t = Math.max(0, Math.min(1, g.life / Math.max(0.01, g.maxLife)));
      const sprite = getPlayerHitFlashSprite(
        g.frame,
        g.facing,
        g.attacking,
        cls?.primaryColor,
        cls?.accentColor,
        cls?.visorColor,
        cls?.weaponStyle
      );
      const drawX = Math.round(g.x - sprite.width / 2);
      const drawY = Math.round(g.y - sprite.height / 2 - 2);
      ctx.save();
      ctx.globalAlpha = t * 0.34;
      ctx.drawImage(sprite, drawX, drawY);
      ctx.restore();
      this.drawGlow(ctx, g.x, g.y, 12, g.color, t * 0.16);
    }
  }

  private drawWeatherParticles(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    palette: GenreDefinition['palette'],
    beatPulse: number
  ): void {
    const style = this.weatherStyle;
    const t = state.elapsedSec;
    ctx.save();
    for (let i = 0; i < this.weatherParticles.length; i++) {
      const wp = this.weatherParticles[i];
      const rx = Math.round(wp.x);
      const ry = Math.round(wp.y);

      if (style === 'neon_rain') {
        ctx.globalAlpha = wp.alpha * (0.65 + beatPulse * 0.25);
        ctx.fillStyle = wp.variant === 0 ? '#67e8f9' : palette.accent;
        ctx.fillRect(rx, ry, 1, 2);
        ctx.fillRect(rx + 1, ry - 2, 1, 2);
      } else if (style === 'embers') {
        const flicker = 0.65 + 0.35 * Math.sin(t * 9 + wp.phase);
        ctx.globalAlpha = wp.alpha * flicker;
        ctx.fillStyle = wp.variant === 0 ? '#fde047' : wp.variant === 1 ? '#fb923c' : '#ef4444';
        ctx.fillRect(rx, ry, wp.size, wp.size);
      } else if (style === 'petals') {
        ctx.globalAlpha = wp.alpha * 0.85;
        ctx.fillStyle = wp.variant === 0 ? '#fdf2f8' : wp.variant === 1 ? '#f9a8d4' : '#f472b6';
        ctx.fillRect(rx, ry, wp.size, 1);
        if (wp.size > 1) ctx.fillRect(rx + 1, ry + 1, 1, 1);
      } else if (style === 'fireflies') {
        const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3.8 + wp.phase));
        ctx.globalAlpha = wp.alpha * glow;
        ctx.fillStyle = wp.variant === 0 ? '#fde047' : wp.variant === 1 ? '#6ee7b7' : '#a7f3d0';
        ctx.fillRect(rx, ry, wp.size, wp.size);
      } else {
        const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.6 + wp.phase));
        ctx.globalAlpha = wp.alpha * twinkle;
        ctx.fillStyle = wp.variant === 0 ? '#cffafe' : wp.variant === 1 ? '#fde047' : palette.highlight;
        ctx.fillRect(rx, ry, wp.size, wp.size);
      }
    }
    ctx.restore();
  }

  private drawPlayerBeatTracker(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    palette: GenreDefinition['palette'],
    beatPulse: number,
    style: BeatTrackerStyle
  ): void {
    const px = Math.round(state.player.x);
    const py = Math.round(state.player.y);
    const p = Math.max(0, Math.min(1, state.beatProgress));
    const recentAge = state.elapsedSec - state.lastJudgmentTime;
    const recentPerfect = state.lastJudgment === 'PERFECT' && recentAge < 0.24;
    const recentGood = state.lastJudgment === 'GOOD' && recentAge < 0.24;

    let accentColor = palette.accent;
    if (recentPerfect) {
      accentColor = '#fde047';
    } else if (recentGood) {
      accentColor = '#5cf2ff';
    } else if (state.feverActive) {
      const alt = ((state.beatIndex + (p >= 0.5 ? 1 : 0)) & 1) === 0;
      accentColor = alt ? '#fde047' : '#f472b6';
    }

    ctx.save();

    if (style === 'approach_ring') {
      // Concept B: crisp 1px pixel circle shrinking from r=28 down to r=14 on the beat
      const lockR = 14;
      const outerR = Math.round(28 - p * 14);
      const onBeatFlash = recentPerfect || recentGood || beatPulse > 0.55;

      // Subtle inner lock ring at r=14
      ctx.globalAlpha = onBeatFlash ? 0.92 : 0.38 + beatPulse * 0.32;
      this.strokePixelCircle(ctx, px, py, lockR, onBeatFlash ? accentColor : palette.accent);

      // Tiny cardinal lock ticks on inner ring
      ctx.fillStyle = accentColor;
      ctx.globalAlpha = onBeatFlash ? 1 : 0.55;
      ctx.fillRect(px, py - lockR - 1, 1, 3);
      ctx.fillRect(px, py + lockR - 1, 1, 3);
      ctx.fillRect(px - lockR - 1, py, 3, 1);
      ctx.fillRect(px + lockR - 1, py, 3, 1);

      // Outer shrinking approach ring
      const nearLock = p > 0.82;
      const outerColor = nearLock ? '#fde047' : state.feverActive ? '#f472b6' : palette.highlight;
      ctx.globalAlpha = Math.max(0.25, Math.min(1, 0.3 + p * 0.7));
      this.strokePixelCircle(ctx, px, py, outerR, outerColor);
    } else if (style === 'overhead_arc') {
      // Concept C: compact curved half-moon pixel arc above the player
      const arcCy = py - 18;
      const r = 14;

      // Dim upper half-moon backing arc (dark border feel + colored guide)
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = '#09070f';
      for (let i = 0; i <= 28; i++) {
        const a = -Math.PI + (i / 28) * Math.PI;
        const ax = Math.round(px + Math.cos(a) * r);
        const ay = Math.round(arcCy + Math.sin(a) * r);
        ctx.fillRect(ax - 1, ay - 1, 3, 3);
      }
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = palette.highlight;
      for (let i = 0; i <= 28; i++) {
        const a = -Math.PI + (i / 28) * Math.PI;
        const ax = Math.round(px + Math.cos(a) * r);
        const ay = Math.round(arcCy + Math.sin(a) * r);
        ctx.fillRect(ax, ay, 1, 1);
      }

      // End ticks on the arc
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(px - r, arcCy - 1, 1, 3);
      ctx.fillRect(px + r, arcCy - 1, 1, 3);

      // Top-center notch target
      const notchY = arcCy - r;
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#09070f';
      ctx.fillRect(px - 2, notchY - 2, 5, 5);
      ctx.fillStyle = accentColor;
      ctx.fillRect(px - 1, notchY - 1, 3, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px, notchY, 1, 1);

      // Sweeping metronome pip snapping to top-center notch on each beat
      const side = (state.beatIndex & 1) === 0 ? -1 : 1;
      const angle = -Math.PI / 2 + side * (1 - p) * (Math.PI * 0.5);
      const pipX = Math.round(px + Math.cos(angle) * r);
      const pipY = Math.round(arcCy + Math.sin(angle) * r);
      const nearNotch = p > 0.82;
      const pipColor = nearNotch ? '#fde047' : state.feverActive ? '#f472b6' : accentColor;

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#09070f';
      ctx.fillRect(pipX - 2, pipY - 2, 4, 4);
      ctx.fillStyle = pipColor;
      ctx.fillRect(pipX - 1, pipY - 1, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pipX, pipY, 1, 1);
    } else {
      // Concept A (default): compact 36px translucent dark foot rail at (px, py + 15)
      const cy = py + 15;
      const halfW = 18;
      const leftX = px - halfW;
      const railW = halfW * 2;

      // Translucent dark backing rail
      ctx.globalAlpha = 0.62;
      ctx.fillStyle = '#09070f';
      ctx.fillRect(leftX, cy - 2, railW, 5);

      // Thin horizontal guide line
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = palette.highlight;
      ctx.fillRect(leftX + 1, cy, railW - 2, 1);

      // Crisp end-ticks
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(leftX, cy - 3, 1, 7);
      ctx.fillRect(leftX + railW - 1, cy - 3, 1, 7);

      // 2 symmetric pairs of 2px pixel pips gliding inward from ±18px to 0
      for (let i = 0; i < 2; i++) {
        const distFrac = (i + (1 - p)) / 2;
        const offset = Math.round(distFrac * halfW);
        const fadeIn = distFrac > 0.82 ? Math.max(0, (1 - distFrac) / 0.18) : 1;
        const nearCenter = distFrac < 0.18;
        const pipColor = nearCenter ? '#fde047' : state.feverActive ? '#f472b6' : palette.highlight;

        ctx.globalAlpha = Math.max(0, Math.min(1, fadeIn * (nearCenter ? 1 : 0.88)));
        ctx.fillStyle = pipColor;
        ctx.fillRect(px - offset - 1, cy - 1, 2, 2);
        ctx.fillRect(px + offset - 1, cy - 1, 2, 2);
      }

      // Glowing center diamond target
      const diamondR = recentPerfect || beatPulse > 0.55 ? 3 : 2;
      ctx.globalAlpha = 0.9;
      this.fillPixelDiamond(ctx, px, cy, diamondR + 1, '#09070f');
      ctx.globalAlpha = 1;
      this.fillPixelDiamond(ctx, px, cy, diamondR, accentColor);
      this.fillPixelDiamond(ctx, px, cy, 1, '#ffffff');
    }

    ctx.restore();
  }

  private strokePixelCircle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string
  ): void {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    let x = Math.round(r);
    let y = 0;
    let err = 1 - x;
    ctx.fillStyle = color;
    while (x >= y) {
      ctx.fillRect(ix + x, iy + y, 1, 1);
      ctx.fillRect(ix + y, iy + x, 1, 1);
      ctx.fillRect(ix - y, iy + x, 1, 1);
      ctx.fillRect(ix - x, iy + y, 1, 1);
      ctx.fillRect(ix - x, iy - y, 1, 1);
      ctx.fillRect(ix - y, iy - x, 1, 1);
      ctx.fillRect(ix + y, iy - x, 1, 1);
      ctx.fillRect(ix + x, iy - y, 1, 1);
      y++;
      if (err < 0) {
        err += 2 * y + 1;
      } else {
        x--;
        err += 2 * (y - x) + 1;
      }
    }
  }

  private fillPixelDiamond(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string
  ): void {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const span = r - Math.abs(dy);
      ctx.fillRect(ix - span, iy + dy, span * 2 + 1, 1);
    }
  }

  private drawParryFlashes(ctx: CanvasRenderingContext2D): void {
    let anyActive = false;
    for (let i = 0; i < this.parryFlashes.length; i++) {
      if (this.parryFlashes[i].active) {
        anyActive = true;
        break;
      }
    }
    if (!anyActive) return;

    ctx.save();
    for (let i = 0; i < this.parryFlashes.length; i++) {
      const pf = this.parryFlashes[i];
      if (!pf.active) continue;
      const px = Math.round(pf.x);
      const py = Math.round(pf.y);
      const t = Math.max(0, Math.min(1, pf.age / pf.duration));
      const easeOut = 1 - Math.pow(1 - t, 3);

      // Crisp ~45ms hit-stop white/gold glow burst
      if (pf.age <= PARRY_FLASH_BURST_SEC) {
        const bEnv = 1 - pf.age / PARRY_FLASH_BURST_SEC;
        this.drawGlow(ctx, px, py, 24 + bEnv * 10, '#ffffff', bEnv * 0.85);
        this.drawGlow(ctx, px, py, 18 + bEnv * 8, '#fde047', bEnv * 0.72);
        ctx.globalAlpha = bEnv;
        this.fillPixelDiamond(ctx, px, py, 6, '#ffffff');
      }

      // Expanding double golden ring (#fde047 outer, #ffffff inner)
      const ringAlpha = Math.max(0, (1 - t) * (1 - t * 0.3));
      const outerR = Math.round(6 + easeOut * 28);
      const innerR = Math.round(3 + easeOut * 21);

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = ringAlpha;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(1, 2.5 * (1 - t * 0.65));
      ctx.beginPath();
      ctx.arc(px, py, outerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 1.8 * (1 - t * 0.6));
      ctx.beginPath();
      ctx.arc(px, py, innerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';

      // 10 radial spark pixels flying outward
      const sparkAlpha = Math.max(0, 1 - t * 1.15);
      ctx.globalAlpha = sparkAlpha;
      const distEase = 1 - (1 - t) * (1 - t);
      for (let s = 0; s < pf.sparks.length; s++) {
        const sp = pf.sparks[s];
        const dist = sp.speed * distEase * pf.duration;
        const sx = Math.round(px + Math.cos(sp.angle) * dist);
        const sy = Math.round(py + Math.sin(sp.angle) * dist);
        ctx.fillStyle = sp.color;
        ctx.fillRect(sx, sy, sp.size, sp.size);
      }
    }
    ctx.restore();
  }

  private drawAmbientDust(
    ctx: CanvasRenderingContext2D,
    palette: GenreDefinition['palette'],
    beatPulse: number
  ): void {
    ctx.save();
    for (const m of this.dustMotes) {
      const twinkle = 0.75 + 0.25 * Math.sin(this.lastElapsedSec * 3.5 + m.phase);
      ctx.globalAlpha = m.alpha * twinkle * (0.85 + beatPulse * 0.45);
      const rx = Math.round(m.x);
      const ry = Math.round(m.y);
      ctx.fillStyle = m.isNote ? palette.highlight : palette.accent;
      if (m.isNote) {
        // Tiny pixel music note
        ctx.fillRect(rx, ry, 2, 1);
        ctx.fillRect(rx + 1, ry - 2, 1, 2);
      } else {
        ctx.fillRect(rx, ry, m.size, m.size);
      }
    }
    ctx.restore();
  }

  private drawPerimeterEqualizer(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    palette: GenreDefinition['palette'],
    beatPulse: number,
    spectrum?: Uint8Array | null
  ): void {
    const bars = 24;
    const barW = Math.floor(INTERNAL_WIDTH / bars);
    const maxBarH = state.player.groove >= 100 ? 11 : 8;
    const t = state.elapsedSec;

    // Detect live Web Audio FFT energy
    let hasLiveFft = false;
    if (spectrum && spectrum.length > 0) {
      let energySum = 0;
      const sampleEnd = Math.min(spectrum.length, 64);
      for (let i = 0; i < sampleEnd; i++) {
        energySum += spectrum[i];
      }
      hasLiveFft = energySum > 0;
    }

    ctx.save();
    const half = bars / 2;
    const proceduralEnergy = 0.3 + beatPulse * 0.75 + Math.min(0.45, state.combo * 0.015);
    const usableBins = spectrum ? Math.max(half, Math.floor(spectrum.length * 0.72)) : 0;

    for (let i = 0; i < bars; i++) {
      let h: number;
      let peakNorm = beatPulse;

      if (hasLiveFft && spectrum) {
        // Mirror bass in the center, mids outward, treble at the left/right edges
        const dist = i < half ? half - 1 - i : i - half;
        const frac0 = Math.pow(dist / half, 1.25);
        const frac1 = Math.pow((dist + 1) / half, 1.25);
        const b0 = Math.min(spectrum.length - 1, Math.floor(frac0 * usableBins));
        const b1 = Math.min(spectrum.length - 1, Math.max(b0, Math.floor(frac1 * usableBins)));
        let sum = 0;
        let count = 0;
        for (let b = b0; b <= b1; b++) {
          sum += spectrum[b];
          count++;
        }
        const norm = Math.pow((count > 0 ? sum / count : 0) / 255, 0.85);
        peakNorm = norm;
        h = Math.max(1, Math.round(norm * (maxBarH + 3)));
      } else {
        const wave =
          0.35 +
          0.45 * Math.abs(Math.sin(t * 7.5 + i * 0.55)) +
          0.2 * Math.abs(Math.cos(t * 11 - i * 0.38));
        h = Math.max(1, Math.round(wave * proceduralEnergy * (state.player.groove >= 100 ? 9 : 6)));
      }

      const x = i * barW + 1;
      const w = Math.max(2, barW - 3);
      const color = i % 2 === 0 ? palette.accent : palette.highlight;

      // Bottom edge bars
      ctx.globalAlpha = hasLiveFft ? 0.3 + peakNorm * 0.35 : 0.26 + beatPulse * 0.2;
      ctx.fillStyle = color;
      ctx.fillRect(x, INTERNAL_HEIGHT - h, w, h);

      // Crisp bright cap pixel
      ctx.globalAlpha = hasLiveFft ? 0.6 + peakNorm * 0.38 : 0.55 + beatPulse * 0.3;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, INTERNAL_HEIGHT - h, w, 1);

      // Mirrored subtle top edge bars
      const th = Math.max(1, Math.round(h * 0.55));
      ctx.globalAlpha = hasLiveFft ? 0.16 + peakNorm * 0.2 : 0.14 + beatPulse * 0.12;
      ctx.fillStyle = color;
      ctx.fillRect(x, 0, w, th);
    }
    ctx.restore();
  }

  private spawnBossShatterHalo(x: number, y: number, accent: string): void {
    const sparkPalette = ['#ffffff', '#ffd84d', '#fff6a8', accent, '#00f0ff'];
    const sparks: BossShatterSpark[] = [];
    for (let i = 0; i < BOSS_SHATTER_SPARK_COUNT; i++) {
      const baseAngle = (i / BOSS_SHATTER_SPARK_COUNT) * Math.PI * 2;
      sparks.push({
        angle: baseAngle + (Math.random() - 0.5) * 0.22,
        speed: 62 + Math.random() * 128,
        size: i % 4 === 0 ? 4 : i % 2 === 0 ? 3 : 2,
        color: sparkPalette[i % sparkPalette.length],
        phase: Math.random() * Math.PI * 2,
        tumbleSpeed: 10 + Math.random() * 14,
      });
    }
    this.bossShatterHalos.push({
      x,
      y,
      age: 0,
      duration: BOSS_SHATTER_DURATION,
      accent,
      sparks,
    });
  }

  private drawBossShatterHalos(ctx: CanvasRenderingContext2D): void {
    const easeOutCubic = (v: number): number => 1 - Math.pow(1 - v, 3);
    const easeOutQuad = (v: number): number => 1 - (1 - v) * (1 - v);

    ctx.save();
    for (const halo of this.bossShatterHalos) {
      const t = Math.max(0, Math.min(1, halo.age / halo.duration));
      const hx = Math.round(halo.x);
      const hy = Math.round(halo.y);

      // Early white-gold core flare
      if (t < 0.32) {
        const flashEnv = 1 - t / 0.32;
        this.drawGlow(ctx, hx, hy, 26 + easeOutCubic(t / 0.32) * 48, '#ffffff', flashEnv * 0.65);
        this.drawGlow(ctx, hx, hy, 18 + easeOutCubic(t / 0.32) * 32, '#ffd84d', flashEnv * 0.5);
      }

      // Triple expanding radiant shockwave rings: white, gold, accent
      const rings: ReadonlyArray<{ delay: number; maxR: number; color: string; maxW: number }> = [
        { delay: 0, maxR: 168, color: '#ffffff', maxW: 4 },
        { delay: 0.06, maxR: 136, color: '#ffd84d', maxW: 3.5 },
        { delay: 0.14, maxR: 108, color: halo.accent, maxW: 3 },
      ];

      ctx.globalCompositeOperation = 'lighter';
      for (const ring of rings) {
        if (t <= ring.delay) continue;
        const rt = Math.max(0, Math.min(1, (t - ring.delay) / (1 - ring.delay)));
        const r = Math.max(4, Math.round(8 + easeOutCubic(rt) * ring.maxR));
        const alpha = Math.pow(1 - rt, 1.45) * 0.92;
        if (alpha <= 0.01) continue;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = Math.max(1, ring.maxW * (1 - rt * 0.72));
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      // 28 glowing pixel confetti sparks flying outward
      const distEase = easeOutQuad(t);
      const gravityDrop = t * t * 34;
      const sparkAlpha = Math.max(0, Math.min(1, (1 - t) * 1.35));

      for (const sp of halo.sparks) {
        const dist = sp.speed * distEase * 0.92;
        const sx = Math.round(hx + Math.cos(sp.angle) * dist);
        const sy = Math.round(hy + Math.sin(sp.angle) * dist * 0.88 + gravityDrop);
        const tumble = Math.cos(halo.age * sp.tumbleSpeed + sp.phase);
        const w = Math.max(1, Math.round(sp.size * (0.45 + Math.abs(tumble) * 0.75)));
        const h = Math.max(1, Math.round(sp.size * (tumble >= 0 ? 1 : 0.6)));

        ctx.globalAlpha = sparkAlpha;
        ctx.fillStyle = sp.color;
        ctx.fillRect(sx - Math.floor(w / 2), sy - Math.floor(h / 2), w, h);

        // Hot white core glint
        if (t < 0.65 && Math.abs(tumble) > 0.55) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx, sy, 1, 1);
        }
      }
    }
    ctx.restore();
  }

  private ensureVictoryConfetti(): void {
    if (this.victoryConfetti.length >= VICTORY_CONFETTI_COUNT) return;
    while (this.victoryConfetti.length < VICTORY_CONFETTI_COUNT) {
      const idx = this.victoryConfetti.length;
      this.victoryConfetti.push({
        x: Math.random() * INTERNAL_WIDTH,
        y: Math.random() * (INTERNAL_HEIGHT + 24) - 24,
        vx: (Math.random() - 0.5) * 14,
        vy: 26 + Math.random() * 34,
        w: idx % 3 === 0 ? 4 : 3,
        h: idx % 4 === 0 ? 3 : 2,
        color: VICTORY_CONFETTI_COLORS[idx % VICTORY_CONFETTI_COLORS.length],
        phase: Math.random() * Math.PI * 2,
        swayAmp: 12 + Math.random() * 18,
        swayFreq: 2.2 + Math.random() * 2.6,
        tumbleSpeed: 4 + Math.random() * 7,
      });
    }
  }

  private drawVictoryConfetti(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const c of this.victoryConfetti) {
      const tumble = Math.cos(this.victoryAnimTime * c.tumbleSpeed + c.phase);
      const cw = Math.max(1, Math.round(c.w * Math.abs(tumble)));
      const ch = Math.max(1, Math.round(c.h * (0.65 + 0.35 * Math.abs(Math.sin(this.victoryAnimTime * c.tumbleSpeed + c.phase)))));
      const rx = Math.round(c.x - cw / 2);
      const ry = Math.round(c.y - ch / 2);

      // Subtle dark pixel shadow for crisp PS1 contrast
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(rx + 1, ry + 1, cw, ch);

      // Celebratory strip body
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = c.color;
      ctx.fillRect(rx, ry, cw, ch);

      // Bright glint when flat side faces the camera
      if (Math.abs(tumble) > 0.68 && c.color !== '#ffffff') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(rx, ry, 1, 1);
      }
    }
    ctx.restore();
  }

  private drawSpeedLines(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    palette: GenreDefinition['palette']
  ): void {
    const alpha = Math.max(0, Math.min(0.42, (this.speedLineTimer / 0.16) * 0.35));
    if (alpha <= 0.01) return;
    const cx = INTERNAL_WIDTH / 2;
    const cy = INTERNAL_HEIGHT / 2;
    const count = 18;
    const col = state.player.groove >= 100 ? '#ffd84d' : palette.highlight;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.floor(state.elapsedSec * 24) * 0.17;
      const innerR = 92 + ((i * 29) % 36);
      const outerR = INTERNAL_WIDTH * 0.65;
      ctx.beginPath();
      ctx.moveTo(Math.round(cx + Math.cos(ang) * innerR), Math.round(cy + Math.sin(ang) * innerR));
      ctx.lineTo(Math.round(cx + Math.cos(ang) * outerR), Math.round(cy + Math.sin(ang) * outerR));
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawChromaticEdges(ctx: CanvasRenderingContext2D): void {
    const alpha = Math.max(0, Math.min(0.28, (this.chromaFlashTimer / 0.12) * 0.28));
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ff2a6d';
    ctx.fillRect(0, 0, 4, INTERNAL_HEIGHT);
    ctx.fillStyle = '#05d9e8';
    ctx.fillRect(INTERNAL_WIDTH - 4, 0, 4, INTERNAL_HEIGHT);
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, state: GameStateSnapshot, beatPulse: number): void {
    const p = state.player;
    const x = Math.round(p.x);
    const y = Math.round(p.y);

    // Blink briefly when invulnerable (after damage)
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 && p.hitFlashTimer <= 0) {
      return;
    }

    // Grounded contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // FEVER OVERDRIVE: pulsing golden aura behind the player
    if (state.feverActive) {
      const r = 15 + beatPulse * 5;
      ctx.save();
      ctx.globalAlpha = 0.35 + beatPulse * 0.3;
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.ellipse(x, y - 4, r, r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#fff6a8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y - 4, r + 3, (r + 3) * 0.9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const speed = Math.hypot(p.vx, p.vy);
    const frame = speed > 8 ? Math.floor(p.walkPhase * 8) : Math.floor(state.beatIndex) & 1;
    const attacking = p.attackAnimTimer > 0;
    const cls = state.characterId ? CHARACTERS[state.characterId as keyof typeof CHARACTERS] : undefined;
    const sprite =
      p.hitFlashTimer > 0
        ? getPlayerHitFlashSprite(
            frame,
            p.facing,
            attacking,
            cls?.primaryColor,
            cls?.accentColor,
            cls?.visorColor,
            cls?.weaponStyle
          )
        : getPlayerSprite(
            frame,
            p.facing,
            attacking,
            cls?.primaryColor,
            cls?.accentColor,
            cls?.visorColor,
            cls?.weaponStyle
          );

    // Subtle beat-synced squash-and-stretch anchored near feet
    const squash = beatPulse * 0.08 + (attacking ? 0.06 : 0);
    const scaleX = 1 + squash;
    const scaleY = 1 - squash;
    const dw = Math.max(1, Math.round(sprite.width * scaleX));
    const dh = Math.max(1, Math.round(sprite.height * scaleY));
    const footY = y + 8;
    ctx.drawImage(sprite, Math.round(x - dw / 2), Math.round(footY - dh), dw, dh);
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyEntity,
    state: GameStateSnapshot,
    palette: GenreDefinition['palette'],
    subgenreMap: Map<string, SubgenreModifier>,
    beatPulse: number
  ): void {
    const x = Math.round(enemy.x);
    const y = Math.round(enemy.y);
    const firstSub = enemy.subgenres.length > 0 ? subgenreMap.get(enemy.subgenres[0]) : undefined;
    const tint = firstSub?.colorTint;

    // Grounded contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(
      x,
      y + Math.round(enemy.radius * 0.72),
      Math.max(5, Math.round(enemy.radius * 0.82)),
      Math.max(2, Math.round(enemy.radius * 0.34)),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Boss imposing beat aura (dual pulsing ground rings)
    if (enemy.isBoss) {
      ctx.save();
      const auraColor = tint ?? palette.highlight;
      const baseRx = enemy.radius + 7 + beatPulse * 5;
      const baseRy = (enemy.radius + 7) * 0.48 + beatPulse * 2;
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = 0.25 + beatPulse * 0.25;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y + Math.round(enemy.radius * 0.52), Math.round(baseRx + 4), Math.round(baseRy + 2), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.5 + beatPulse * 0.4;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + Math.round(enemy.radius * 0.52), Math.round(baseRx), Math.round(baseRy), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (tint) {
      // Subgenre subtle aura ring
      ctx.save();
      ctx.strokeStyle = tint;
      ctx.globalAlpha = 0.32 + beatPulse * 0.25;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y + Math.round(enemy.radius * 0.6),
        Math.round(enemy.radius + 2),
        Math.round(enemy.radius * 0.42),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    const frame = (Math.floor(state.beatIndex) + enemy.uid) & 1;
    const sprite =
      enemy.hitFlashTimer > 0
        ? getEntityHitFlashSprite(enemy.spriteShape, enemy.spriteSeed, palette, tint, enemy.isBoss, frame)
        : getEntitySprite(enemy.spriteShape, enemy.spriteSeed, palette, tint, enemy.isBoss, frame);

    const drawX = Math.round(x - sprite.width / 2);
    const drawY = Math.round(y - sprite.height / 2 - (enemy.isBoss ? 2 : 0));

    // Subtle beat-synced squash-and-stretch anchored at enemy base
    const hitSquash = enemy.hitFlashTimer > 0 ? 0.14 : 0;
    const phaseBeat = Math.max(0, beatPulse - ((enemy.uid & 1) * 0.18));
    const squash = (enemy.isBoss ? phaseBeat * 0.06 : phaseBeat * 0.11) + hitSquash;
    const dw = Math.max(1, Math.round(sprite.width * (1 + squash)));
    const dh = Math.max(1, Math.round(sprite.height * (1 - squash)));
    const baseY = drawY + sprite.height;
    ctx.drawImage(sprite, Math.round(x - dw / 2), Math.round(baseY - dh), dw, dh);

    // Subtle shimmering crown / beat halo above bosses
    if (enemy.isBoss) {
      const haloY = drawY - 4 + Math.round(Math.sin(state.elapsedSec * 6 + enemy.uid) * 1);
      const haloW = Math.round(10 + beatPulse * 4);
      ctx.save();
      ctx.globalAlpha = 0.55 + beatPulse * 0.4;
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, haloY, haloW, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Shimmering sparkles along the halo
      const sparkOffset = Math.sin(state.elapsedSec * 9 + enemy.uid) * haloW * 0.8;
      ctx.fillStyle = '#fff9c4';
      ctx.fillRect(Math.round(x + sparkOffset), haloY - 1, 2, 2);
      ctx.fillStyle = tint ?? palette.highlight;
      ctx.fillRect(Math.round(x - sparkOffset), haloY, 2, 1);
      ctx.restore();

      // Crackling enrage lightning arcs around low-HP bosses (<= 35% HP)
      if (enemy.hp > 0 && enemy.hp / Math.max(1, enemy.maxHp) <= 0.35) {
        this.drawBossEnrageLightning(
          ctx,
          x,
          drawY + sprite.height / 2,
          sprite.width,
          sprite.height,
          enemy.uid,
          state.elapsedSec,
          beatPulse
        );
      }
    }

    // Slow indicator ring
    if (enemy.slowTimer > 0) {
      ctx.fillStyle = 'rgba(130, 170, 255, 0.35)';
      ctx.fillRect(drawX, drawY, sprite.width, sprite.height);
    }

    // Small HP bar above damaged non-boss enemies
    if (!enemy.isBoss && enemy.hp < enemy.maxHp) {
      const bw = Math.max(12, Math.min(20, Math.round(enemy.radius * 1.6)));
      const bx = Math.round(x - bw / 2);
      const by = drawY - 4;
      const pct = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      ctx.fillStyle = '#33243b';
      ctx.fillRect(bx, by, bw, 2);
      ctx.fillStyle = tint ?? '#ff4d6d';
      ctx.fillRect(bx, by, Math.ceil(bw * pct), 2);
    }
  }

  private drawSlashArc(
    ctx: CanvasRenderingContext2D,
    slash: NonNullable<RenderWorld['slashArc']>
  ): void {
    const t = Math.max(0, Math.min(1, slash.timer / 0.16));
    const start = slash.angle - slash.arc / 2;
    const end = slash.angle + slash.arc / 2;
    const x = Math.round(slash.x);
    const y = Math.round(slash.y);

    ctx.save();
    ctx.globalAlpha = t * 0.9;
    ctx.strokeStyle = slash.color;
    ctx.lineWidth = Math.max(2, Math.round(9 * t));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, Math.round(slash.range * 0.85), start, end);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, Math.round(3 * t));
    ctx.beginPath();
    ctx.arc(x, y, Math.round(slash.range * 0.92), start + 0.08, end - 0.08);
    ctx.stroke();
    ctx.restore();
  }

  private drawOrbital(
    ctx: CanvasRenderingContext2D,
    orb: { x: number; y: number },
    time: number,
    index: number,
    highlight: string
  ): void {
    const x = Math.round(orb.x);
    const y = Math.round(orb.y);
    ctx.fillStyle = '#0d0a12';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#251e33';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();

    const ang = time * 8 + index * 2;
    ctx.fillStyle = highlight;
    ctx.fillRect(Math.round(x + Math.cos(ang) * 2), Math.round(y + Math.sin(ang) * 2), 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 1, 1);
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile): void {
    const x = Math.round(proj.x);
    const y = Math.round(proj.y);
    const r = Math.max(2, Math.round(proj.radius));

    // Tiny motion trail
    const tx = Math.round(x - proj.vx * 0.025);
    const ty = Math.round(y - proj.vy * 0.025);
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = proj.color;
    ctx.fillRect(tx - 1, ty - 1, 3, 3);
    ctx.restore();

    // Outline
    ctx.fillStyle = '#0d0a12';
    ctx.beginPath();
    ctx.arc(x, y, r + 1, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = proj.color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Hot center
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  }

  private drawParticle(ctx: CanvasRenderingContext2D, pt: Particle): void {
    const alpha = Math.max(0, Math.min(1, pt.life / Math.max(0.01, pt.maxLife)));
    const sz = Math.max(1, Math.round(pt.size * (0.4 + alpha * 0.6)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
    ctx.restore();
  }

  private drawBossEnrageLightning(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spriteW: number,
    spriteH: number,
    uid: number,
    elapsedSec: number,
    beatPulse: number
  ): void {
    // Re-randomize cleanly on an animated discrete tick (~15 Hz)
    const tick = Math.floor(elapsedSec * 15);
    const hash = (n: number): number => {
      const s = Math.sin(n * 127.1 + uid * 311.7 + tick * 74.7) * 43758.5453123;
      return s - Math.floor(s);
    };

    const drawPixelStepLine = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      size: number
    ): void => {
      let px = Math.round(x0);
      let py = Math.round(y0);
      const tx = Math.round(x1);
      const ty = Math.round(y1);
      const dx = Math.abs(tx - px);
      const dy = Math.abs(ty - py);
      const sx = px < tx ? 1 : -1;
      const sy = py < ty ? 1 : -1;
      let err = dx - dy;
      const half = Math.floor(size / 2);
      for (let guard = 0; guard < 48; guard++) {
        ctx.fillRect(px - half, py - half, size, size);
        if (px === tx && py === ty) break;
        const e2 = err * 2;
        if (e2 > -dy) {
          err -= dy;
          px += sx;
        }
        if (e2 < dx) {
          err += dx;
          py += sy;
        }
      }
    };

    const arcCount = beatPulse < 0.12 ? 2 : 3;
    const rx = Math.max(10, spriteW * 0.52);
    const ry = Math.max(10, spriteH * 0.48);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let a = 0; a < arcCount; a++) {
      const seedBase = a * 31 + 7;
      const isCrimson = (a + tick) % 2 === 0;
      const arcColor = isCrimson ? '#ff2a4b' : '#ffe066';
      const coreColor = isCrimson ? '#ff99aa' : '#fff7cc';

      const startAngle = hash(seedBase) * Math.PI * 2;
      const dir = hash(seedBase + 1) > 0.5 ? 1 : -1;
      const sweep = (0.75 + hash(seedBase + 2) * 0.85) * dir;
      const segs = 5 + (hash(seedBase + 3) > 0.5 ? 2 : 0);

      const pts: Array<{ x: number; y: number }> = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const ang = startAngle + sweep * u;
        const jitter =
          s === 0 || s === segs
            ? 0.96 + hash(seedBase + 10 + s) * 0.18
            : (s % 2 === 0 ? 1.12 : 0.86) + (hash(seedBase + 10 + s) - 0.5) * 0.34;
        pts.push({
          x: Math.round(cx + Math.cos(ang) * rx * jitter),
          y: Math.round(cy + Math.sin(ang) * ry * jitter),
        });
      }

      // Soft additive pixel glow halo
      ctx.globalAlpha = 0.28 + beatPulse * 0.16;
      ctx.fillStyle = arcColor;
      for (let s = 0; s < pts.length - 1; s++) {
        drawPixelStepLine(pts[s].x, pts[s].y, pts[s + 1].x, pts[s + 1].y, 3);
      }

      // Crisp alternating crimson/gold bolt
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = arcColor;
      for (let s = 0; s < pts.length - 1; s++) {
        drawPixelStepLine(pts[s].x, pts[s].y, pts[s + 1].x, pts[s + 1].y, 1);
      }

      // Hot electric vertex sparks
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = coreColor;
      for (let s = 1; s < pts.length - 1; s += 2) {
        ctx.fillRect(pts[s].x, pts[s].y, 1, 1);
      }
    }

    ctx.restore();
  }

  private drawBossBar(
    ctx: CanvasRenderingContext2D,
    boss: EnemyEntity,
    genre: GenreDefinition,
    beatPulse: number,
    elapsedSec = 0
  ): void {
    const barW = 240;
    const barH = 9;
    const bx = Math.round((INTERNAL_WIDTH - barW) / 2);
    const by = 14;
    const pct = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    const isEnraged = pct <= 0.35;
    const pulsePhase = Math.sin(elapsedSec * 14 + beatPulse * 3);
    const borderPrimary = pulsePhase >= 0 ? '#ff2a4b' : '#ffe066';
    const borderSecondary = pulsePhase >= 0 ? '#ffe066' : '#ff2a4b';

    // Nameplate
    const bossName = boss.name.toUpperCase();
    const nameFont = 'bold 7px monospace';
    const nameColor = isEnraged
      ? pulsePhase >= 0
        ? '#ffe066'
        : '#ff526c'
      : beatPulse > 0.6
        ? '#fff6a1'
        : genre.palette.highlight;
    drawOutlinedText(ctx, bossName, INTERNAL_WIDTH / 2, by - 5, nameColor, 'center', nameFont);

    // Crisp mini ENRAGED tag next to boss name when HP <= 35%
    if (isEnraged) {
      ctx.save();
      ctx.font = nameFont;
      const nameW = ctx.measureText(bossName).width;
      const tagLabel = 'ENRAGED';
      const tagFont = 'bold 5px monospace';
      ctx.font = tagFont;
      const tagW = Math.ceil(ctx.measureText(tagLabel).width) + 6;
      const tagH = 8;
      const tagX = Math.min(
        INTERNAL_WIDTH - tagW - 4,
        Math.round(INTERNAL_WIDTH / 2 + nameW / 2 + 5)
      );
      const tagY = Math.round(by - 9);

      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(tagX - 1, tagY - 1, tagW + 2, tagH + 2);
      ctx.fillStyle = borderPrimary;
      ctx.fillRect(tagX, tagY, tagW, tagH);
      ctx.fillStyle = '#1b070e';
      ctx.fillRect(tagX + 1, tagY + 1, tagW - 2, tagH - 2);
      ctx.fillStyle = borderSecondary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagLabel, Math.round(tagX + tagW / 2), Math.round(tagY + tagH / 2 + 0.5));
      ctx.restore();
    }

    // Outer beveled frame (pulses crimson/gold when enraged)
    if (isEnraged) {
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(bx - 3, by - 3, barW + 6, barH + 6);
      ctx.fillStyle = borderPrimary;
      ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
      ctx.fillStyle = borderSecondary;
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      // Corner spark pixels
      ctx.fillStyle = '#fff6c2';
      ctx.fillRect(bx - 2, by - 2, 1, 1);
      ctx.fillRect(bx + barW + 1, by - 2, 1, 1);
      ctx.fillRect(bx - 2, by + barH + 1, 1, 1);
      ctx.fillRect(bx + barW + 1, by + barH + 1, 1, 1);
    } else {
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
      ctx.fillStyle = '#2d1e3b';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    }

    // Background track
    ctx.fillStyle = '#160f1f';
    ctx.fillRect(bx, by, barW, barH);

    // HP fill
    const fillW = Math.ceil(barW * pct);
    ctx.fillStyle = isEnraged ? (pulsePhase >= 0 ? '#ff2a4b' : '#d91e3b') : genre.palette.accent;
    ctx.fillRect(bx, by, fillW, barH);

    // Top highlight strip
    ctx.fillStyle = isEnraged ? (beatPulse > 0.45 ? '#ffe066' : '#ff7b8e') : genre.palette.highlight;
    ctx.fillRect(bx, by, fillW, 2);

    // Subtle 75% divider tick inside track
    ctx.fillStyle = 'rgba(13, 10, 18, 0.45)';
    ctx.fillRect(bx + Math.round(barW * 0.75), by, 1, barH);

    // Crisp vertical pixel phase notches at 50% and 25% HP
    const phaseNotches: Array<{ frac: number; color: string }> = [
      { frac: 0.5, color: '#f5eeff' },
      { frac: 0.25, color: isEnraged ? borderPrimary : '#ffe066' },
    ];
    for (const notch of phaseNotches) {
      const nx = bx + Math.round(barW * notch.frac);
      // Dark outline caps above and below the bar
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(nx - 1, by - 2, 3, 2);
      ctx.fillRect(nx - 1, by + barH, 3, 2);
      ctx.fillRect(nx - 1, by, 3, barH);
      // Crisp bright pixel column
      ctx.fillStyle = notch.color;
      ctx.fillRect(nx, by - 2, 1, barH + 4);
    }

    // HP numbers
    drawOutlinedText(
      ctx,
      `${Math.max(0, Math.ceil(boss.hp))} / ${Math.ceil(boss.maxHp)}`,
      INTERNAL_WIDTH / 2,
      by + barH / 2 + 0.5,
      '#ffffff',
      'center',
      'bold 6px monospace'
    );
  }

  private drawBossWarningBanner(
    ctx: CanvasRenderingContext2D,
    elapsedSec: number,
    genre: GenreDefinition,
    beatPulse: number
  ): void {
    const t = Math.max(0, Math.min(1, 1 - this.bossWarningTimer / BOSS_WARNING_DURATION));
    const intro = Math.min(1, t / 0.12);
    const outro = Math.min(1, (1 - t) / 0.16);
    const env = Math.max(0, Math.min(intro, outro));
    const ease = 1 - (1 - env) * (1 - env);

    const centerY = 84;
    const stripeH = 8;
    const fullBodyH = 28;
    const bodyH = Math.max(2, Math.round(fullBodyH * ease));
    const topY = Math.round(centerY - bodyH / 2);
    const bottomY = topY + bodyH;
    const flash = Math.floor(elapsedSec * 14) % 2 === 0;

    ctx.save();

    // Subtle pulsing crimson alert wash across viewport
    ctx.fillStyle = `rgba(180, 12, 34, ${(0.08 + beatPulse * 0.08) * env})`;
    ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);

    // Top & bottom caution tape strips with horizontal scrolling diagonal stripes
    const drawTapeStrip = (sy: number, dir: number): void => {
      const h = Math.max(1, Math.round(stripeH * ease));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, sy, INTERNAL_WIDTH, h);
      ctx.clip();

      // Yellow base
      ctx.fillStyle = '#ffd84d';
      ctx.fillRect(0, sy, INTERNAL_WIDTH, h);

      // Scrolling diagonal red & black caution bars
      const period = 24;
      const offset = ((elapsedSec * 72 * dir) % period + period) % period;
      for (let x = -period - h; x < INTERNAL_WIDTH + period; x += period) {
        const px = Math.round(x + offset);
        // Black chevron bar
        ctx.fillStyle = '#0d0a12';
        ctx.beginPath();
        ctx.moveTo(px, sy);
        ctx.lineTo(px + 9, sy);
        ctx.lineTo(px + 9 + h, sy + h);
        ctx.lineTo(px + h, sy + h);
        ctx.closePath();
        ctx.fill();

        // Red accent bar
        ctx.fillStyle = '#d91e36';
        ctx.beginPath();
        ctx.moveTo(px + 12, sy);
        ctx.lineTo(px + 17, sy);
        ctx.lineTo(px + 17 + h, sy + h);
        ctx.lineTo(px + 12 + h, sy + h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    const tapeH = Math.max(1, Math.round(stripeH * ease));
    drawTapeStrip(topY - tapeH, 1);
    drawTapeStrip(bottomY, -1);

    // Dark center warning band
    ctx.fillStyle = `rgba(13, 10, 18, ${0.9 * env})`;
    ctx.fillRect(0, topY, INTERNAL_WIDTH, bodyH);

    // Crisp horizontal bevel borders
    ctx.fillStyle = flash ? '#ff3b5c' : '#ffd84d';
    ctx.fillRect(0, topY, INTERNAL_WIDTH, 1);
    ctx.fillRect(0, bottomY - 1, INTERNAL_WIDTH, 1);

    // Subtle red scan tint inside banner
    ctx.fillStyle = `rgba(217, 30, 54, ${(0.16 + 0.08 * beatPulse) * env})`;
    ctx.fillRect(0, topY + 1, INTERNAL_WIDTH, Math.max(0, bodyH - 2));

    if (ease > 0.55) {
      ctx.globalAlpha = Math.min(1, (ease - 0.55) / 0.35);
      drawOutlinedText(
        ctx,
        '⚠ WARNING — BOSS APPROACHES ⚠',
        INTERNAL_WIDTH / 2,
        centerY - 7,
        flash ? '#ffd84d' : '#ff6b81',
        'center',
        'bold 7px monospace'
      );
      drawOutlinedText(
        ctx,
        this.bossWarningName,
        INTERNAL_WIDTH / 2,
        centerY + 5,
        beatPulse > 0.65 ? '#fff6b8' : genre.palette.highlight || '#ffffff',
        'center',
        'bold 10px monospace'
      );
    }

    ctx.restore();
  }

  private drawSynergyBanner(
    ctx: CanvasRenderingContext2D,
    elapsedSec: number,
    genre: GenreDefinition,
    beatPulse: number
  ): void {
    const t = Math.max(0, Math.min(1, 1 - this.synergyBannerTimer / SYNERGY_BANNER_DURATION));

    // Eased horizontal slide-in from left, hold centered, slide-out to right
    let slideOffset = 0;
    let alphaEnv = 1;
    if (t < 0.16) {
      const p = t / 0.16;
      const easeOut = 1 - Math.pow(1 - p, 3);
      slideOffset = -(1 - easeOut) * (INTERNAL_WIDTH + 24);
      alphaEnv = Math.min(1, p * 1.6);
    } else if (t > 0.82) {
      const p = (t - 0.82) / 0.18;
      const easeIn = p * p * p;
      slideOffset = easeIn * (INTERNAL_WIDTH + 24);
      alphaEnv = Math.max(0, 1 - p * 1.25);
    }

    const centerY = 128; // Lower-upper viewport, below top boss bar & BOSS WARNING banner (ends ~y=106)
    const minBannerW = 290;
    const estTextW = this.synergyBannerName.length * 7 + 56;
    const bannerW = Math.min(INTERNAL_WIDTH - 24, Math.max(minBannerW, estTextW));
    const bannerH = 30;
    const notch = 12;

    const x = Math.round(INTERNAL_WIDTH / 2 - bannerW / 2 + slideOffset);
    const y = Math.round(centerY - bannerH / 2);
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 12);
    const trimPulse = Math.max(pulse, beatPulse);
    const isCyanPhase = Math.floor(elapsedSec * 8) % 2 === 0;

    const traceRibbon = (rx: number, ry: number, rw: number, rh: number, rn: number): void => {
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + rw, ry);
      ctx.lineTo(rx + rw - rn, ry + rh / 2);
      ctx.lineTo(rx + rw, ry + rh);
      ctx.lineTo(rx, ry + rh);
      ctx.lineTo(rx + rn, ry + rh / 2);
      ctx.closePath();
    };

    ctx.save();
    ctx.globalAlpha = alphaEnv;

    // Subtle soft aura glow behind ribbon
    ctx.fillStyle = `rgba(56, 242, 255, ${(0.06 + trimPulse * 0.08) * alphaEnv})`;
    ctx.fillRect(x + 8, y - 3, Math.max(0, bannerW - 16), bannerH + 6);

    // Crisp PS1 drop shadow
    ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
    traceRibbon(x + 2, y + 3, bannerW, bannerH, notch);
    ctx.fill();

    // Outer dark bevel frame
    ctx.fillStyle = '#090d1a';
    traceRibbon(x - 1, y - 1, bannerW + 2, bannerH + 2, notch);
    ctx.fill();

    // Main dark navy body
    const bodyGrad = ctx.createLinearGradient(0, y, 0, y + bannerH);
    bodyGrad.addColorStop(0, '#101d3b');
    bodyGrad.addColorStop(0.5, '#192c58');
    bodyGrad.addColorStop(1, '#0c152b');
    ctx.fillStyle = bodyGrad;
    traceRibbon(x, y, bannerW, bannerH, notch);
    ctx.fill();

    // Clipped interior details (sheen, horizontal bevel bands, inner cyan/gold trim)
    ctx.save();
    traceRibbon(x, y, bannerW, bannerH, notch);
    ctx.clip();

    // Upper navy-gold specular highlight band
    ctx.fillStyle = 'rgba(255, 224, 128, 0.14)';
    ctx.fillRect(x, y + 1, bannerW, 6);

    // Lower deep bevel shadow band
    ctx.fillStyle = 'rgba(4, 7, 16, 0.42)';
    ctx.fillRect(x, y + bannerH - 6, bannerW, 6);

    // Scrolling diagonal metallic sheen
    const sheenX = x - 60 + ((t * (bannerW + 180)) % (bannerW + 180));
    ctx.fillStyle = 'rgba(180, 245, 255, 0.16)';
    ctx.beginPath();
    ctx.moveTo(Math.round(sheenX), y);
    ctx.lineTo(Math.round(sheenX + 26), y);
    ctx.lineTo(Math.round(sheenX + 8), y + bannerH);
    ctx.lineTo(Math.round(sheenX - 18), y + bannerH);
    ctx.closePath();
    ctx.fill();

    // Gold/cyan pulsing inner trim strips
    ctx.fillStyle = isCyanPhase ? '#38f2ff' : '#ffd84d';
    ctx.fillRect(x + notch, y + 2, Math.max(0, bannerW - notch * 2), 1);
    ctx.fillStyle = isCyanPhase ? '#ffd84d' : '#38f2ff';
    ctx.fillRect(x + notch, y + bannerH - 3, Math.max(0, bannerW - notch * 2), 1);

    ctx.restore();

    // Outer beveled border trim: gold base + pulsing golden-cyan edge
    ctx.lineWidth = 1;
    ctx.strokeStyle = trimPulse > 0.65 ? '#5cf6ff' : '#ffd84d';
    traceRibbon(x + 0.5, y + 0.5, bannerW - 1, bannerH - 1, notch);
    ctx.stroke();

    // Corner gold pixel rivets
    const rivetColor = '#fff2a6';
    const rLeft = x + notch + 6;
    const rRight = x + bannerW - notch - 8;
    ctx.fillStyle = rivetColor;
    ctx.fillRect(rLeft, y + 4, 2, 2);
    ctx.fillRect(rLeft, y + bannerH - 6, 2, 2);
    ctx.fillRect(rRight, y + 4, 2, 2);
    ctx.fillRect(rRight, y + bannerH - 6, 2, 2);

    // Drifting pixel star sparkles around & across the ribbon
    const sparkleCount = 12;
    for (let i = 0; i < sparkleCount; i++) {
      const seed = i * 37.7;
      const sx = Math.round(
        x + 12 + (((seed * 7.3 + elapsedSec * (26 + (i % 4) * 11)) % (bannerW - 24)))
      );
      const wave = Math.sin(elapsedSec * 4.2 + seed);
      const sy = Math.round(
        (i % 2 === 0 ? y - 3 - (i % 3) * 2 : y + bannerH + 2 + (i % 3) * 2) + wave * 2.5
      );
      const twinkle = 0.5 + 0.5 * Math.sin(elapsedSec * 14 + seed * 1.9);
      const color = i % 3 === 0 ? '#38f2ff' : i % 3 === 1 ? '#ffd84d' : '#fff6c7';

      ctx.globalAlpha = alphaEnv * (0.4 + twinkle * 0.6);
      ctx.fillStyle = color;
      if (twinkle > 0.72) {
        // Crisp 3x3 pixel cross-star
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillRect(sx - 1, sy, 3, 1);
      } else {
        ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
    }

    // Headline + synergy name
    ctx.globalAlpha = alphaEnv;
    const textCenterX = x + bannerW / 2;
    drawOutlinedText(
      ctx,
      '⚡ OVERCLOCK SYNERGY! ⚡',
      textCenterX,
      y + 8,
      isCyanPhase ? '#ffd84d' : '#fff4a8',
      'center',
      'bold 7px monospace'
    );
    drawOutlinedText(
      ctx,
      this.synergyBannerName,
      textCenterX,
      y + 21,
      beatPulse > 0.65 ? '#ffffff' : trimPulse > 0.5 ? '#9ff9ff' : genre.palette.highlight || '#ffffff',
      'center',
      'bold 9px monospace'
    );

    ctx.restore();
  }

  private drawComboMilestoneCallout(
    ctx: CanvasRenderingContext2D,
    elapsedSec: number,
    beatPulse: number
  ): void {
    const t = Math.max(0, Math.min(1, 1 - this.comboCalloutTimer / COMBO_CALLOUT_DURATION));

    // Crisp arcade stamp scale-pop easing
    let scale = 1;
    let alphaEnv = 1;
    let liftY = 0;
    if (t < 0.14) {
      const p = t / 0.14;
      const easeOut = 1 - Math.pow(1 - p, 3);
      scale = 1.85 - easeOut * 0.91; // 1.85 -> 0.94 slam
      alphaEnv = Math.min(1, p * 2.2);
    } else if (t < 0.24) {
      const p = (t - 0.14) / 0.1;
      scale = 0.94 + Math.sin(p * Math.PI * 0.5) * 0.06; // 0.94 -> 1.0 settle
    } else if (t < 0.8) {
      scale = 1 + beatPulse * 0.035;
    } else {
      const p = (t - 0.8) / 0.2;
      const easeIn = p * p;
      scale = 1 - easeIn * 0.08;
      liftY = -easeIn * 6;
      alphaEnv = Math.max(0, 1 - p * 1.15);
    }

    const font = 'bold 8px monospace';
    ctx.save();
    ctx.font = font;
    const textW = ctx.measureText(this.comboCalloutText).width;
    const badgeW = Math.ceil(textW) + 22;
    const badgeH = 18;
    const halfW = badgeW / 2;
    const halfH = badgeH / 2;

    const centerX = Math.round(INTERNAL_WIDTH / 2);
    const centerY = Math.round(58 + liftY);
    const accent = this.comboCalloutColor;
    const isStampFlash = t < 0.09;
    const pulseOn = Math.floor(elapsedSec * 16) % 2 === 0;

    // Radiating pixel spark dots around the stamp
    const sparkProgress = Math.min(1, t / 0.55);
    if (sparkProgress < 1) {
      const sparkAlpha = alphaEnv * (1 - sparkProgress * sparkProgress);
      const sparkCount = 10;
      const easeBurst = 1 - Math.pow(1 - sparkProgress, 3);
      for (let i = 0; i < sparkCount; i++) {
        const ang = (i / sparkCount) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.1);
        const rx = halfW + 4 + easeBurst * (12 + (i % 3) * 6);
        const ry = halfH + 3 + easeBurst * (8 + (i % 2) * 5);
        const sx = Math.round(centerX + Math.cos(ang) * rx);
        const sy = Math.round(centerY + Math.sin(ang) * ry);
        ctx.globalAlpha = sparkAlpha;
        ctx.fillStyle = i % 2 === 0 ? accent : '#fff6c7';
        if (i % 3 === 0 && sparkProgress < 0.6) {
          ctx.fillRect(sx, sy - 1, 1, 3);
          ctx.fillRect(sx - 1, sy, 3, 1);
        } else {
          ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
        }
      }
    }

    // Badge transform centered at (centerX, centerY)
    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alphaEnv;

    const x = -Math.round(halfW);
    const y = -Math.round(halfH);

    // Helper for crisp 2px-chamfered PS1 pixel badge silhouette
    const fillBeveledRect = (bx: number, by: number, bw: number, bh: number): void => {
      ctx.fillRect(bx + 2, by, bw - 4, bh);
      ctx.fillRect(bx, by + 2, bw, bh - 4);
      ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
    };

    // Drop shadow
    ctx.fillStyle = 'rgba(5, 8, 18, 0.78)';
    fillBeveledRect(x + 2, y + 2, badgeW, badgeH);

    // Outer dark pixel frame
    ctx.fillStyle = '#090d1a';
    fillBeveledRect(x - 1, y - 1, badgeW + 2, badgeH + 2);

    // Colored beveled border trim
    ctx.fillStyle = isStampFlash ? '#ffffff' : accent;
    fillBeveledRect(x, y, badgeW, badgeH);

    // Dark recessed interior body
    const bodyGrad = ctx.createLinearGradient(0, y + 1, 0, y + badgeH - 1);
    bodyGrad.addColorStop(0, '#1f1833');
    bodyGrad.addColorStop(0.5, '#130e22');
    bodyGrad.addColorStop(1, '#0b0814');
    ctx.fillStyle = bodyGrad;
    fillBeveledRect(x + 1, y + 1, badgeW - 2, badgeH - 2);

    // Crisp top specular highlight & bottom bevel shadow
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(x + 3, y + 2, badgeW - 6, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fillRect(x + 3, y + badgeH - 4, badgeW - 6, 2);

    // Corner pixel rivets
    ctx.fillStyle = isStampFlash || pulseOn ? '#fff6c7' : accent;
    ctx.fillRect(x + 3, y + 3, 2, 2);
    ctx.fillRect(x + badgeW - 5, y + 3, 2, 2);
    ctx.fillRect(x + 3, y + badgeH - 5, 2, 2);
    ctx.fillRect(x + badgeW - 5, y + badgeH - 5, 2, 2);

    // Milestone text
    const textFill = isStampFlash ? '#ffffff' : accent;
    drawOutlinedText(ctx, this.comboCalloutText, 0, 0.5, textFill, 'center', font);

    ctx.restore();
  }

  private drawAimReticle(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    highlightColor: string,
    beatPulse: number
  ): void {
    const p = state.player;
    const perfectAge = state.elapsedSec - state.lastJudgmentTime;
    const isPerfectFlash =
      state.lastJudgment === 'PERFECT' && perfectAge >= 0 && perfectAge <= 0.25;
    const flash = isPerfectFlash ? 1 - Math.max(0, Math.min(1, perfectAge / 0.25)) : 0;

    const dist = 24 + beatPulse * 1.5 + flash * 1.5;
    const rx = Math.round(p.x + Math.cos(p.aimAngle) * dist);
    const ry = Math.round(p.y + Math.sin(p.aimAngle) * dist);
    const color = isPerfectFlash ? '#ffe066' : highlightColor;
    const r = isPerfectFlash || beatPulse > 0.5 ? 3 : 2;

    ctx.save();
    ctx.globalAlpha = isPerfectFlash ? 0.95 : 0.72 + beatPulse * 0.23;

    // Dark pixel backing silhouette for contrast on bright floors
    ctx.fillStyle = '#0d0a12';
    ctx.fillRect(rx - 1, ry - r - 1, 3, 1);
    ctx.fillRect(rx - 1, ry + r + 1, 3, 1);
    ctx.fillRect(rx - r - 1, ry - 1, 1, 3);
    ctx.fillRect(rx + r + 1, ry - 1, 1, 3);
    for (let i = 1; i < r; i++) {
      ctx.fillRect(rx + i, ry - r + i - 1, 1, 1);
      ctx.fillRect(rx + i, ry + r - i + 1, 1, 1);
      ctx.fillRect(rx - i, ry - r + i - 1, 1, 1);
      ctx.fillRect(rx - i, ry + r - i + 1, 1, 1);
    }

    // Crisp pixel diamond outline
    ctx.fillStyle = color;
    ctx.fillRect(rx, ry - r, 1, 1);
    ctx.fillRect(rx, ry + r, 1, 1);
    ctx.fillRect(rx - r, ry, 1, 1);
    ctx.fillRect(rx + r, ry, 1, 1);
    for (let i = 1; i < r; i++) {
      ctx.fillRect(rx + i, ry - r + i, 1, 1);
      ctx.fillRect(rx + i, ry + r - i, 1, 1);
      ctx.fillRect(rx - i, ry - r + i, 1, 1);
      ctx.fillRect(rx - i, ry + r - i, 1, 1);
    }

    // Center pip dot
    ctx.fillStyle = isPerfectFlash ? '#fffbe0' : '#ffffff';
    ctx.fillRect(rx, ry, 1, 1);

    // Mini cross ticks during PERFECT judgment flash
    if (isPerfectFlash) {
      const gap = r + 2 + Math.round((1 - flash) * 1.5);
      const len = 2;
      ctx.globalAlpha = 0.4 + flash * 0.6;
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(rx, ry - gap - len + 1, 1, len);
      ctx.fillRect(rx, ry + gap, 1, len);
      ctx.fillRect(rx - gap - len + 1, ry, len, 1);
      ctx.fillRect(rx + gap, ry, len, 1);
    }

    ctx.restore();
  }

  private drawLowHpVignette(
    ctx: CanvasRenderingContext2D,
    beatProgress: number,
    hpRatio: number
  ): void {
    const bp = Math.max(0, Math.min(1, beatProgress));
    // Sharp heartbeat double-pulse synced to beatProgress (lub-dub)
    const primary = Math.pow(Math.max(0, 1 - bp * 3.8), 2.2);
    const secondary = Math.pow(Math.max(0, 1 - Math.abs(bp - 0.24) * 5.2), 2.0) * 0.55;
    const pulse = Math.min(1, primary + secondary);

    const severity = 1 - Math.max(0, Math.min(1, hpRatio / 0.25));
    const edgeAlpha = Math.min(0.28, 0.08 + severity * 0.06 + pulse * 0.14);

    ctx.save();
    const grad = ctx.createRadialGradient(
      INTERNAL_WIDTH / 2,
      INTERNAL_HEIGHT / 2,
      INTERNAL_HEIGHT * 0.34,
      INTERNAL_WIDTH / 2,
      INTERNAL_HEIGHT / 2,
      INTERNAL_WIDTH * 0.62
    );
    grad.addColorStop(0, 'rgba(210, 16, 48, 0)');
    grad.addColorStop(0.55, `rgba(210, 16, 48, ${(edgeAlpha * 0.22).toFixed(3)})`);
    grad.addColorStop(1, `rgba(185, 10, 38, ${edgeAlpha.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);
    ctx.restore();
  }

  private drawFeverVignettePulse(
    ctx: CanvasRenderingContext2D,
    beatProgress: number,
    elapsedSec: number
  ): void {
    const bp = Math.max(0, Math.min(1, beatProgress));
    const beatEnv = Math.pow(1 - bp, 1.8);
    const breathe = 0.5 + 0.5 * Math.sin(elapsedSec * 4.5);
    const alpha = 0.06 + beatEnv * 0.11 + breathe * 0.025;
    const radius = 155 + beatEnv * 32;

    const corners: Array<{ x: number; y: number; r: number; g: number; b: number }> = [
      { x: 0, y: 0, r: 255, g: 204, b: 64 }, // top-left gold
      { x: INTERNAL_WIDTH, y: 0, r: 255, g: 58, b: 162 }, // top-right magenta
      { x: 0, y: INTERNAL_HEIGHT, r: 255, g: 58, b: 162 }, // bottom-left magenta
      { x: INTERNAL_WIDTH, y: INTERNAL_HEIGHT, r: 255, g: 204, b: 64 }, // bottom-right gold
    ];

    ctx.save();
    for (const c of corners) {
      const grad = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, radius);
      grad.addColorStop(0, `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(${c.r}, ${c.g}, ${c.b}, ${(alpha * 0.35).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${c.r}, ${c.g}, ${c.b}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);
    }
    ctx.restore();
  }

  // ===================================================================================
  // Phase E — arena objects & stage eye candy
  // ===================================================================================

  private drawShrineRing(ctx: CanvasRenderingContext2D, s: BeatShrine, time: number, beatPulse: number, highlight: string): void {
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    const r = s.radius;
    let fade = s.completed ? 1 : Math.min(1, s.life / 1.5);
    if (!s.completed && s.life < 5 && Math.floor(time * 8) % 2 === 0) fade *= 0.5;
    const flare = Math.min(1, s.pulseTimer / 0.35);

    ctx.save();
    ctx.globalAlpha = fade * (0.08 + beatPulse * 0.07 + flare * 0.08);
    ctx.fillStyle = SHRINE_GOLD;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = fade * (0.55 + beatPulse * 0.35);
    ctx.strokeStyle = SHRINE_GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = fade * 0.5;
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.lineDashOffset = -time * 20;
    ctx.beginPath();
    ctx.arc(x, y, r - 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Charge pips around the ring.
    ctx.globalAlpha = fade;
    for (let i = 0; i < s.required; i++) {
      const a = -Math.PI / 2 + (i / s.required) * Math.PI * 2;
      const px = Math.round(x + Math.cos(a) * r);
      const py = Math.round(y + Math.sin(a) * r);
      const lit = i < s.charge;
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(px - 3, py - 3, 7, 7);
      ctx.fillStyle = lit ? SHRINE_GOLD : '#3a3448';
      ctx.fillRect(px - 2, py - 2, 5, 5);
      if (lit) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }

    // Completion eruption: a massive expanding golden ring.
    if (s.completed) {
      const t = 1 - Math.max(0, s.life) / 1.2;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = SHRINE_GOLD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r + t * 260, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff6a8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, r + t * 180, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    this.drawGlow(ctx, x, y, r * 0.9, SHRINE_GOLD, fade * (0.12 + beatPulse * 0.12 + flare * 0.2));
  }

  private drawShrineObelisk(
    ctx: CanvasRenderingContext2D,
    s: BeatShrine,
    palette: GenreDefinition['palette'],
    time: number,
    beatPulse: number
  ): void {
    const glow = beatPulse > 0.6 || s.pulseTimer > 0 || s.completed;
    const spr = getBeatShrineSprite(palette, glow);
    const bob = Math.round(Math.sin(time * 2) * 1);
    const fade = s.completed ? Math.max(0, s.life / 1.2) : Math.min(1, s.life / 1.5);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(Math.round(s.x - 10), Math.round(s.y + 3), 20, 3);
    ctx.drawImage(spr, Math.round(s.x - spr.width / 2), Math.round(s.y - spr.height + 6 + bob));
    ctx.restore();
    this.drawGlow(ctx, s.x, s.y - 18, 16, palette.highlight, fade * (0.2 + beatPulse * 0.25));
  }

  private drawCrate(
    ctx: CanvasRenderingContext2D,
    c: ArenaCrate,
    palette: GenreDefinition['palette'],
    beatPulse: number
  ): void {
    const spr = getArenaCrateSprite(c.variant, palette);
    const bob = beatPulse > 0.55 ? -1 : 0;
    const jitter = c.hitFlashTimer > 0 ? (Math.floor(c.hitFlashTimer * 100) % 2 === 0 ? 1 : -1) : 0;
    const dx = Math.round(c.x - spr.width / 2) + jitter;
    const dy = Math.round(c.y - spr.height + 5 + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(Math.round(c.x - spr.width / 2) + 2, Math.round(c.y) + 4, spr.width - 4, 3);
    ctx.drawImage(c.hitFlashTimer > 0 ? getWhiteFlashSprite(spr) : spr, dx, dy);
    if (c.hp < c.maxHp) {
      const w = spr.width - 4;
      const fill = Math.max(0, Math.round((c.hp / c.maxHp) * (w - 2)));
      ctx.fillStyle = '#0d0a12';
      ctx.fillRect(dx + 2, dy - 4, w, 3);
      ctx.fillStyle = SHRINE_GOLD;
      ctx.fillRect(dx + 3, dy - 3, fill, 1);
    }
  }

  private drawChest(ctx: CanvasRenderingContext2D, ch: BossChest, time: number): void {
    const spr = getMemoryCardChestSprite();
    const spin = Math.cos(ch.age * 3.2);
    const sx = Math.max(0.15, Math.abs(spin));
    const hover = Math.round(Math.sin(ch.age * 3) * 2) - 8;
    const x = Math.round(ch.x);
    const y = Math.round(ch.y);
    this.drawGlow(ctx, x, y + hover, 24, SHRINE_GOLD, 0.35 + Math.sin(time * 6) * 0.1);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    const sw = Math.max(4, Math.round(14 * sx));
    ctx.fillRect(x - Math.round(sw / 2), y + 4, sw, 3);
    ctx.save();
    ctx.translate(x, y + hover - Math.round(spr.height / 2) + 6);
    ctx.scale(spin >= 0 ? sx : -sx, 1);
    // Back face flashes white mid-spin for a glittering "card flip".
    ctx.drawImage(spin >= 0 ? spr : getWhiteFlashSprite(spr), -spr.width / 2, -spr.height / 2);
    ctx.restore();
    // Rotating glints.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      const a = time * 2.4 + (i / 3) * Math.PI * 2;
      const gx = Math.round(x + Math.cos(a) * 14);
      const gy = Math.round(y + hover - 4 + Math.sin(a) * 8);
      if (Math.sin(time * 9 + i * 2) > 0.2) {
        ctx.fillRect(gx, gy - 1, 1, 3);
        ctx.fillRect(gx - 1, gy, 3, 1);
      }
    }
  }

  private drawStageProp(ctx: CanvasRenderingContext2D, prop: StageProp, time: number, beatPulse: number): void {
    const spr = getStagePropSprite(prop.kind, prop.color, prop.accent, prop.seed);
    const pump = prop.kind === 'speaker_stack' || prop.kind === 'amp_wall' ? 1 + beatPulse * 0.05 : 1;
    const w = Math.round(spr.width * prop.scale * pump);
    const h = Math.round(spr.height * prop.scale * pump);
    const x = Math.round(prop.x);
    const y = Math.round(prop.y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - Math.round(w / 2) + 1, y - 1, w - 2, 3);
    ctx.save();
    ctx.translate(x, y);
    if (prop.flip) ctx.scale(-1, 1);
    ctx.drawImage(spr, -Math.round(w / 2), -h, w, h);
    ctx.restore();
    if (prop.kind === 'lantern') {
      const flicker = 0.25 + beatPulse * 0.2 + Math.sin(time * 7 + prop.seed) * 0.04;
      this.drawGlow(ctx, x, y - h * 0.72, 18 * prop.scale, prop.color, flicker);
    } else if (prop.kind === 'obelisk') {
      this.drawGlow(ctx, x, y - h * 0.5, 14 * prop.scale, prop.accent, 0.12 + beatPulse * 0.18);
    } else if (beatPulse > 0.3) {
      this.drawGlow(ctx, x, y - h * 0.4, 16 * prop.scale, prop.accent, beatPulse * 0.16);
    }
  }

  /** 2–4 additive light cones from the top corners; subtle so combat stays readable. */
  private drawStageSpotlights(
    ctx: CanvasRenderingContext2D,
    state: GameStateSnapshot,
    palette: GenreDefinition['palette'],
    beatPulse: number
  ): void {
    if (state.status === 'MENU') return;
    const fever = state.feverActive === true;
    const combo = Math.max(0, state.combo);
    const count = 2 + (combo >= 15 ? 1 : 0) + (fever ? 1 : 0);
    const intensity = Math.min(0.2, 0.045 + beatPulse * 0.04 + (Math.min(combo, 60) / 60) * 0.04 + (fever ? 0.05 : 0));
    const time = state.elapsedSec;
    const W = INTERNAL_WIDTH;
    const rigs: Array<{ x: number; y: number; base: number }> = [
      { x: -6, y: -6, base: Math.PI * 0.27 },
      { x: W + 6, y: -6, base: Math.PI * 0.73 },
      { x: W * 0.3, y: -8, base: Math.PI * 0.58 },
      { x: W * 0.7, y: -8, base: Math.PI * 0.42 },
    ];
    const len = 330;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const rig = rigs[i];
      const a = rig.base + Math.sin(time * (0.5 + i * 0.13) + i * 1.7) * 0.3;
      const half = 0.12 + beatPulse * 0.02;
      const ex = rig.x + Math.cos(a) * len;
      const ey = rig.y + Math.sin(a) * len;
      const color = fever ? (i % 2 === 0 ? '#ffd23f' : '#fff6a8') : i % 2 === 0 ? palette.accent : palette.highlight;
      const grad = ctx.createLinearGradient(rig.x, rig.y, ex, ey);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = intensity;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rig.x, rig.y);
      ctx.lineTo(rig.x + Math.cos(a - half) * len, rig.y + Math.sin(a - half) * len);
      ctx.lineTo(rig.x + Math.cos(a + half) * len, rig.y + Math.sin(a + half) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Small blinking gold arrows at the screen edge pointing to off-screen shrines/chests. */
  private drawOffscreenMarkers(
    ctx: CanvasRenderingContext2D,
    shrines: ReadonlyArray<BeatShrine>,
    chests: ReadonlyArray<BossChest>,
    camX: number,
    camY: number,
    time: number
  ): void {
    if (Math.floor(time * 4) % 2 === 1) return;
    const targets: Array<{ x: number; y: number }> = [];
    for (const s of shrines) if (!s.completed) targets.push(s);
    for (const ch of chests) if (!ch.collected) targets.push(ch);
    const cx = INTERNAL_WIDTH / 2;
    const cy = INTERNAL_HEIGHT / 2;
    for (const t of targets) {
      const sx = t.x - camX;
      const sy = t.y - camY;
      if (sx >= 0 && sx <= INTERNAL_WIDTH && sy >= 0 && sy <= INTERNAL_HEIGHT) continue;
      const a = Math.atan2(sy - cy, sx - cx);
      const k = Math.min(
        (cx - 10) / Math.max(1e-3, Math.abs(Math.cos(a))),
        (cy - 10) / Math.max(1e-3, Math.abs(Math.sin(a)))
      );
      ctx.save();
      ctx.translate(Math.round(cx + Math.cos(a) * k), Math.round(cy + Math.sin(a) * k));
      ctx.rotate(a);
      ctx.fillStyle = '#0d0a12';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = SHRINE_GOLD;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(-3, -3);
      ctx.lineTo(-3, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}
