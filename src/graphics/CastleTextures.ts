/**
 * Cohesive procedural 16-bit pixel-art textures for the Cindervault Obsidian Citadel
 * (dark obsidian flagstones, staggered gothic basalt masonry, beveled stairs, molten lava).
 */

let floorCache: HTMLCanvasElement | null = null;
let wallCache: HTMLCanvasElement | null = null;
let stairCache: HTMLCanvasElement | null = null;
let lavaCache: HTMLCanvasElement | null = null;

function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

export function getCastleFloorTexture(): HTMLCanvasElement {
  if (floorCache) return floorCache;
  const [c, ctx] = mkCanvas(64, 64);
  // Dark mortar base
  ctx.fillStyle = '#0e0c14';
  ctx.fillRect(0, 0, 64, 64);

  // 4x4 staggered obsidian flagstones with subtle tonal variation
  const tones = ['#211f29', '#1c1a24', '#262330', '#1f1d27'];
  for (let row = 0; row < 4; row++) {
    const offset = (row % 2) * 8;
    for (let col = -1; col < 4; col++) {
      const x = col * 16 + offset;
      const y = row * 16;
      const idx = ((row * 3 + col + 4) % tones.length);
      ctx.fillStyle = tones[idx];
      ctx.fillRect(x + 1, y + 1, 14, 14);
      // Subtle top-left stone bevel highlight & bottom shadow
      ctx.fillStyle = '#2d2a38';
      ctx.fillRect(x + 1, y + 1, 13, 1);
      ctx.fillRect(x + 1, y + 1, 1, 13);
      ctx.fillStyle = '#15131c';
      ctx.fillRect(x + 2, y + 14, 13, 1);
      // Ash/pebble speck
      if ((row + col) % 2 === 0) {
        ctx.fillStyle = '#292634';
        ctx.fillRect(x + 5, y + 6, 2, 1);
        ctx.fillRect(x + 10, y + 10, 1, 1);
      }
    }
  }
  floorCache = c;
  return c;
}

export function getCastleWallTexture(): HTMLCanvasElement {
  if (wallCache) return wallCache;
  const [c, ctx] = mkCanvas(64, 64);
  ctx.fillStyle = '#0b0910';
  ctx.fillRect(0, 0, 64, 64);

  const brickTones = ['#2d2836', '#25212d', '#332d3d'];
  for (let row = 0; row < 4; row++) {
    const off = (row % 2) * 16;
    for (let col = -1; col < 2; col++) {
      const x = col * 32 + off;
      const y = row * 16;
      ctx.fillStyle = brickTones[(row + col + 2) % brickTones.length];
      ctx.fillRect(x + 1, y + 1, 30, 14);
      ctx.fillStyle = '#3f384c';
      ctx.fillRect(x + 1, y + 1, 29, 1);
      ctx.fillStyle = '#17141d';
      ctx.fillRect(x + 1, y + 13, 30, 2);
    }
  }
  wallCache = c;
  return c;
}

export function getCastleStairTexture(): HTMLCanvasElement {
  if (stairCache) return stairCache;
  const [c, ctx] = mkCanvas(64, 64);
  ctx.fillStyle = '#121018';
  ctx.fillRect(0, 0, 64, 64);

  // 4 horizontal stone steps per tile
  for (let s = 0; s < 4; s++) {
    const y = s * 16;
    ctx.fillStyle = '#393345';
    ctx.fillRect(1, y + 1, 62, 10);
    ctx.fillStyle = '#524961';
    ctx.fillRect(1, y + 1, 62, 2);
    ctx.fillStyle = '#1a1622';
    ctx.fillRect(1, y + 11, 62, 4);
  }
  stairCache = c;
  return c;
}

export function getCastleLavaTexture(): HTMLCanvasElement {
  if (lavaCache) return lavaCache;
  const [c, ctx] = mkCanvas(64, 64);
  ctx.fillStyle = '#c82d00';
  ctx.fillRect(0, 0, 64, 64);

  // Glowing magma pools + cooled obsidian crust islands
  ctx.fillStyle = '#ff6e14';
  ctx.fillRect(4, 4, 24, 18);
  ctx.fillRect(36, 26, 22, 24);
  ctx.fillRect(8, 42, 20, 16);

  ctx.fillStyle = '#ffd147';
  ctx.fillRect(10, 9, 10, 7);
  ctx.fillRect(42, 34, 9, 8);
  ctx.fillRect(14, 47, 8, 5);

  ctx.fillStyle = '#36120c';
  ctx.fillRect(32, 4, 22, 14);
  ctx.fillRect(2, 26, 24, 11);
  ctx.fillRect(34, 52, 24, 10);
  lavaCache = c;
  return c;
}
