import type { WorldBiome } from '../data/worldBiomes';
import type { WorldLandmark } from '../game/TerrainHeightmap';

/**
 * Draws crisp 16-bit dark-outlined pixel-art buildings, towers, arches, neon signs,
 * vending machines, braziers, and natural landmarks standing upright in HD-2D space
 * with warm/neon localized point-light glow.
 */
export function drawWorldLandmark(
  ctx: CanvasRenderingContext2D,
  lm: WorldLandmark,
  biome: WorldBiome,
  beatPulse: number,
  elapsedSec: number,
): void {
  const x = Math.round(lm.x);
  const y = Math.round(lm.y);
  const s = lm.scale;
  const glow = 0.22 + beatPulse * 0.16;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  const px = (rx: number, ry: number, rw: number, rh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(rx), Math.round(ry), Math.round(rw), Math.round(rh));
  };

  const halo = (cy: number, r: number, color: string, alpha: number) => {
    const g = ctx.createRadialGradient(0, cy, 1, 0, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  switch (lm.kind) {
    case 'castle_tower':
      px(-16, -62, 32, 62, '#0a0b10');
      px(-14, -56, 28, 56, '#2b2533');
      px(-14, -56, 8, 56, '#3a3245'); // lit edge
      px(-18, -66, 36, 12, '#0a0b10');
      px(-16, -64, 6, 8, '#3a3245');
      px(-6, -64, 6, 8, '#3a3245');
      px(4, -64, 6, 8, '#3a3245');
      px(12, -64, 4, 8, '#3a3245');
      // Glowing slit window
      px(-3, -44, 6, 14, biome.trim);
      halo(-37, 26, biome.lightColor, glow * 0.9);
      break;

    case 'brazier':
      px(-8, -14, 16, 14, '#0a0b10');
      px(-6, -12, 12, 8, '#3f3a45');
      px(-4, -4, 8, 4, '#27242b');
      // Flickering flame
      const fH = 6 + Math.round(Math.sin(elapsedSec * 9 + lm.seed) * 2 + beatPulse * 3);
      px(-5, -12 - fH, 10, fH, '#ff5e1f');
      px(-3, -12 - Math.max(3, fH - 3), 6, Math.max(3, fH - 3), '#fde047');
      halo(-16, 28, '#ff7b29', glow * 1.15);
      break;

    case 'server_monolith':
      px(-14, -60, 28, 60, '#040812');
      px(-12, -58, 24, 58, '#0c182e');
      px(-10, -58, 2, 58, '#1e3a5f');
      for (let row = 0; row < 6; row++) {
        const blink = ((Math.floor(elapsedSec * 4) + row + lm.seed) % 3) === 0;
        px(-7, -50 + row * 8, 14, 3, blink ? biome.trim : '#16385c');
      }
      halo(-32, 24, biome.lightColor, glow * 0.7);
      break;

    case 'data_pylon':
      px(-6, -42, 12, 42, '#040812');
      px(-4, -40, 8, 40, '#102442');
      px(-1, -38, 2, 34, biome.trim);
      const bob = Math.sin(elapsedSec * 3.5 + lm.seed) * 3;
      px(-6, -54 + bob, 12, 10, '#040812');
      px(-4, -52 + bob, 8, 6, biome.trim);
      halo(-48 + bob, 24, biome.lightColor, glow);
      break;

    case 'neon_sign':
      px(-3, -24, 6, 24, '#090b12');
      px(-13, -54, 26, 32, '#090b12');
      px(-11, -52, 22, 28, '#1a1530');
      ctx.strokeStyle = biome.trim;
      ctx.lineWidth = 2;
      ctx.strokeRect(-10, -51, 20, 26);
      px(-6, -44, 12, 3, '#fff');
      px(-5, -36, 10, 3, biome.trim);
      px(-7, -29, 14, 3, '#7dd3fc');
      halo(-38, 32, biome.lightColor, glow * 1.1);
      break;

    case 'vending_machine':
      px(-12, -32, 24, 32, '#090b12');
      px(-10, -30, 20, 28, lm.seed % 2 === 0 ? '#dc2626' : '#2563eb');
      px(-8, -26, 16, 14, '#e0f2fe');
      px(-6, -24, 4, 4, '#f43f5e');
      px(1, -24, 4, 4, '#22c55e');
      px(-6, -18, 4, 4, '#eab308');
      px(1, -18, 4, 4, '#38bdf8');
      px(-7, -9, 14, 5, '#0f172a');
      halo(-18, 28, '#bae6fd', glow * 0.9);
      break;

    case 'torii_gate':
      px(-20, -44, 6, 44, '#0b080a');
      px(-18, -42, 4, 42, '#b91c1c');
      px(14, -44, 6, 44, '#0b080a');
      px(16, -42, 4, 42, '#b91c1c');
      px(-26, -50, 52, 7, '#0b080a');
      px(-24, -48, 48, 4, '#dc2626');
      px(-22, -37, 44, 5, '#0b080a');
      px(-20, -36, 40, 3, '#991b1b');
      px(-4, -45, 8, 9, '#1e1b4b');
      halo(-34, 24, '#fb923c', glow * 0.65);
      break;

    case 'art_deco_pillar':
      px(-10, -56, 20, 56, '#0d0908');
      px(-8, -54, 16, 54, '#3b2820');
      px(-6, -52, 4, 50, '#593d30');
      px(-12, -58, 24, 6, '#d4a348');
      px(-12, -4, 24, 4, '#855827');
      px(-3, -38, 6, 10, '#fde047');
      halo(-33, 24, '#f2b84b', glow);
      break;

    case 'lamp_table':
      px(-10, -10, 20, 10, '#0d0908');
      px(-9, -9, 18, 6, '#7f1d1d');
      px(-2, -18, 4, 9, '#d4a348');
      px(-5, -23, 10, 6, '#fef08a');
      halo(-20, 24, '#f2b84b', glow * 1.1);
      break;

    case 'cathedral_arch':
      px(-18, -58, 8, 58, '#0a0b10');
      px(10, -58, 8, 58, '#0a0b10');
      px(-16, -56, 6, 56, '#3b3f57');
      px(11, -56, 6, 56, '#3b3f57');
      px(-18, -64, 36, 10, '#0a0b10');
      px(-16, -62, 32, 7, '#4c516e');
      px(-8, -50, 16, 14, biome.trim);
      halo(-44, 28, '#fde047', glow * 0.85);
      break;

    case 'pipe_organ':
      px(-16, -54, 32, 54, '#0a0b10');
      px(-14, -18, 28, 18, '#3b241d');
      for (let i = 0; i < 7; i++) {
        const ph = 24 + Math.abs(3 - i) * -5 + 14;
        px(-12 + i * 4, -18 - ph, 3, ph, i % 2 === 0 ? '#fde047' : '#d4a348');
      }
      halo(-34, 26, '#fbbf24', glow * 0.7);
      break;

    case 'boombox_tower':
      px(-18, -28, 36, 28, '#090a10');
      px(-16, -26, 32, 24, '#334155');
      const cone = 5 + beatPulse * 1.5;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-8, -14, cone + 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(8, -14, cone + 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = biome.trim;
      ctx.beginPath(); ctx.arc(-8, -14, cone * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(8, -14, cone * 0.5, 0, Math.PI * 2); ctx.fill();
      break;

    case 'streetlamp':
      px(-2, -48, 4, 48, '#0b0c12');
      px(-1, -46, 2, 46, '#64748b');
      px(-1, -48, 12, 3, '#64748b');
      px(7, -45, 6, 4, '#fef08a');
      halo(-42, 30, biome.lightColor, glow * 1.15);
      break;

    case 'palm_tree':
      px(-3, -44, 6, 44, '#0c0814');
      px(-2, -42, 4, 42, '#5c3a47');
      px(-18, -48, 18, 6, biome.trim);
      px(2, -48, 18, 6, biome.trim);
      px(-14, -56, 14, 5, '#2dd4bf');
      px(0, -56, 14, 5, '#2dd4bf');
      halo(-46, 22, biome.lightColor, glow * 0.55);
      break;

    case 'standing_stone':
      px(-9, -38, 18, 38, '#0c1210');
      px(-7, -36, 14, 36, '#475550');
      px(-5, -34, 5, 32, '#647870');
      px(-2, -26, 4, 14, biome.trim);
      halo(-20, 22, biome.lightColor, glow * 0.75);
      break;

    case 'lantern_post':
      px(-2, -40, 4, 40, '#100c0a');
      px(-1, -38, 10, 2, '#5c3c27');
      px(4, -36, 8, 10, '#0f0a08');
      px(5, -35, 6, 8, '#fb923c');
      px(6, -33, 4, 4, '#fef08a');
      halo(-30, 28, '#fb923c', glow * 1.2);
      break;

    case 'crystal_spire':
      px(-8, -46, 16, 46, '#070814');
      px(-6, -42, 12, 42, biome.trim);
      px(-4, -38, 4, 34, '#e0f2fe');
      px(-14, -22, 6, 22, '#6366f1');
      px(8, -18, 6, 18, '#a855f7');
      halo(-28, 30, biome.lightColor, glow * 1.1);
      break;

    case 'amp_stack':
      px(-16, -46, 32, 46, '#0a0b10');
      px(-14, -44, 28, 20, '#1e2028');
      px(-14, -22, 28, 20, '#1e2028');
      px(-12, -42, 24, 2, '#fde047');
      px(-12, -20, 24, 2, '#fde047');
      halo(-30, 22, biome.lightColor, glow * 0.6);
      break;
  }

  ctx.restore();
}
