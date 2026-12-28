import {
  EnemyEntity,
  FloatingText,
  GameStateSnapshot,
  GenreDefinition,
  HazardZone,
  Particle,
  Pickup,
  Projectile,
  SubgenreModifier,
} from '../types/game';
import {
  getEntityHitFlashSprite,
  getEntitySprite,
  getFloorTile,
  getPlayerHitFlashSprite,
  getPlayerSprite,
} from './PixelArtEngine';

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

export class Renderer {
  private scanlineCanvas: HTMLCanvasElement | null = null;
  private vignetteCanvas: HTMLCanvasElement | null = null;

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
    crtScanlines: boolean
  ): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    const palette = genre.palette;
    const beatPulse = Math.max(0, 1 - state.beatProgress * 2.2);
    const subgenreMap = new Map<string, SubgenreModifier>();
    for (const sg of subgenres) subgenreMap.set(sg.id, sg);

    // Clear outer backdrop
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);

    // Screen shake (integer snapped)
    const shakeMag = Math.max(0, world.shake);
    const shakeX = shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;
    const shakeY = shakeMag > 0.1 ? Math.round((Math.random() - 0.5) * 2 * shakeMag) : 0;
    const camX = Math.round(world.cameraX - INTERNAL_WIDTH / 2) + shakeX;
    const camY = Math.round(world.cameraY - INTERNAL_HEIGHT / 2) + shakeY;

    ctx.save();
    ctx.translate(-camX, -camY);

    // 1. Tiled arena floor
    this.drawFloor(ctx, world, genre, beatPulse, camX, camY);

    // 2. Subtle beat-synced pulse ring around player
    this.drawBeatPulseRing(ctx, state, palette.accent, beatPulse);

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

    // 6. Y-sorted entities (player + enemies/bosses)
    const drawList: Array<{ y: number; draw: () => void }> = [];

    const player = state.player;
    drawList.push({
      y: player.y,
      draw: () => this.drawPlayer(ctx, state),
    });

    for (const enemy of world.enemies) {
      drawList.push({
        y: enemy.y,
        draw: () => this.drawEnemy(ctx, enemy, state, palette, subgenreMap, beatPulse),
      });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 7. Slash arc VFX
    if (world.slashArc && world.slashArc.timer > 0) {
      this.drawSlashArc(ctx, world.slashArc);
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

    // 11. Floating text
    for (const ft of world.floatingTexts) {
      const alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife)));
      ctx.save();
      ctx.globalAlpha = alpha;
      drawOutlinedText(ctx, ft.text, ft.x, ft.y, ft.color, 'center', 'bold 7px monospace');
      ctx.restore();
    }

    ctx.restore(); // end camera transform

    // 12. Subtle beat border flash on hitstop or strong beat
    if (world.hitstop > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);
    }

    // 13. Boss HP bar at top
    if (state.activeBoss && state.activeBoss.hp > 0) {
      this.drawBossBar(ctx, state.activeBoss, genre, beatPulse);
    }

    // 14. Optional PS1 CRT scanlines & vignette
    this.ensureOverlays();
    if (crtScanlines && this.scanlineCanvas) {
      ctx.drawImage(this.scanlineCanvas, 0, 0);
    }
    if (this.vignetteCanvas) {
      ctx.drawImage(this.vignetteCanvas, 0, 0);
    }

    ctx.restore();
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

    // Arena boundary frame with beat-accented inner rail
    const p = genre.palette;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 4;
    ctx.strokeRect(-2, -2, world.width + 4, world.height + 4);

    ctx.strokeStyle = beatPulse > 0.5 ? p.highlight : p.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, world.width, world.height);

    // Subtle corner markers
    const m = 10;
    ctx.fillStyle = p.highlight;
    ctx.fillRect(0, 0, m, 2);
    ctx.fillRect(0, 0, 2, m);
    ctx.fillRect(world.width - m, 0, m, 2);
    ctx.fillRect(world.width - 2, 0, 2, m);
    ctx.fillRect(0, world.height - 2, m, 2);
    ctx.fillRect(0, world.height - m, 2, m);
    ctx.fillRect(world.width - m, world.height - 2, m, 2);
    ctx.fillRect(world.width - 2, world.height - m, 2, m);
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
        ctx.globalAlpha = 0.85 * lifeFrac;
        ctx.fillStyle = hz.color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, Math.round(r * 0.45)), 0, Math.PI * 2);
        ctx.fill();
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

  private drawPlayer(ctx: CanvasRenderingContext2D, state: GameStateSnapshot): void {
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

    const speed = Math.hypot(p.vx, p.vy);
    const frame = speed > 8 ? Math.floor(p.walkPhase * 8) : Math.floor(state.beatIndex) & 1;
    const attacking = p.attackAnimTimer > 0;
    const sprite =
      p.hitFlashTimer > 0
        ? getPlayerHitFlashSprite(frame, p.facing, attacking)
        : getPlayerSprite(frame, p.facing, attacking);

    ctx.drawImage(sprite, Math.round(x - sprite.width / 2), Math.round(y - sprite.height / 2 - 2));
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

    // Boss imposing beat aura
    if (enemy.isBoss) {
      ctx.save();
      ctx.strokeStyle = tint ?? palette.highlight;
      ctx.globalAlpha = 0.45 + beatPulse * 0.4;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y + Math.round(enemy.radius * 0.5),
        Math.round(enemy.radius + 5 + beatPulse * 4),
        Math.round((enemy.radius + 5) * 0.48),
        0,
        0,
        Math.PI * 2
      );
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
    ctx.drawImage(sprite, drawX, drawY);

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

  private drawBossBar(
    ctx: CanvasRenderingContext2D,
    boss: EnemyEntity,
    genre: GenreDefinition,
    beatPulse: number
  ): void {
    const barW = 240;
    const barH = 9;
    const bx = Math.round((INTERNAL_WIDTH - barW) / 2);
    const by = 14;
    const pct = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));

    // Nameplate
    drawOutlinedText(
      ctx,
      boss.name.toUpperCase(),
      INTERNAL_WIDTH / 2,
      by - 5,
      beatPulse > 0.6 ? '#fff6a1' : genre.palette.highlight,
      'center',
      'bold 7px monospace'
    );

    // Outer beveled frame
    ctx.fillStyle = '#0d0a12';
    ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
    ctx.fillStyle = '#2d1e3b';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);

    // Background track
    ctx.fillStyle = '#160f1f';
    ctx.fillRect(bx, by, barW, barH);

    // HP fill
    const fillW = Math.ceil(barW * pct);
    ctx.fillStyle = genre.palette.accent;
    ctx.fillRect(bx, by, fillW, barH);

    // Top highlight strip
    ctx.fillStyle = genre.palette.highlight;
    ctx.fillRect(bx, by, fillW, 2);

    // Subtle segment ticks
    ctx.fillStyle = 'rgba(13, 10, 18, 0.45)';
    for (let i = 1; i < 4; i++) {
      ctx.fillRect(bx + Math.round((barW * i) / 4), by, 1, barH);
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
}
