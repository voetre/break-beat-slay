import { FloorPattern, GenrePalette, SpriteShape } from '../types/game';

const OUTLINE_COLOR = '#0d0a12';

// 4x4 Bayer matrix normalized to 0..15 for PS1-era ordered dithering
const BAYER_4X4: readonly number[][] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

interface RGB {
  r: number;
  g: number;
  b: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHex(hex: string): RGB {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  if (clean.length >= 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0,
    };
  }
  return { r: 128, g: 128, b: 128 };
}

function toHex({ r, g, b }: RGB): string {
  return (
    '#' +
    clampByte(r).toString(16).padStart(2, '0') +
    clampByte(g).toString(16).padStart(2, '0') +
    clampByte(b).toString(16).padStart(2, '0')
  );
}

function mixColor(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  return toHex({
    r: ca.r + (cb.r - ca.r) * k,
    g: ca.g + (cb.g - ca.g) * k,
    b: ca.b + (cb.b - ca.b) * k,
  });
}

function shadeColor(hex: string, factor: number): string {
  const c = parseHex(hex);
  return toHex({ r: c.r * factor, g: c.g * factor, b: c.b * factor });
}

/** Deterministic PRNG (Mulberry32) */
function createRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Grid-based pixel buffer helper.
 * Stores palette index / hex string per cell, then supports:
 * - symmetric mirroring
 * - 3-tone shading & Bayer dithering
 * - automatic 1px dark outline pass (#0d0a12)
 */
class PixelGrid {
  readonly width: number;
  readonly height: number;
  readonly pixels: (string | null)[];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Array(width * height).fill(null);
  }

  get(x: number, y: number): string | null {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return null;
    return this.pixels[iy * this.width + ix];
  }

  set(x: number, y: number, color: string | null): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    this.pixels[iy * this.width + ix] = color;
  }

  setSym(x: number, y: number, color: string | null): void {
    this.set(x, y, color);
    this.set(this.width - 1 - x, y, color);
  }

  fillRect(x: number, y: number, w: number, h: number, color: string): void {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.set(x + dx, y + dy, color);
      }
    }
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: string): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / Math.max(0.5, rx);
        const dy = (y - cy) / Math.max(0.5, ry);
        if (dx * dx + dy * dy <= 1.0) {
          this.set(x, y, color);
        }
      }
    }
  }

  applyOutline(outlineColor: string = OUTLINE_COLOR): void {
    const copy = this.pixels.slice();
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (copy[y * this.width + x] !== null) continue;
        let touches = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
            if (copy[ny * this.width + nx] !== null) {
              touches = true;
              break;
            }
          }
        }
        if (touches) {
          this.pixels[y * this.width + x] = outlineColor;
        }
      }
    }
  }

  applyShading(
    baseColor: string,
    shadowColor: string,
    highlightColor: string,
    ditherColor: string
  ): void {
    const cx = (this.width - 1) / 2;
    const cy = (this.height - 1) / 2;
    const lightX = this.width * 0.32;
    const lightY = this.height * 0.28;

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const cur = this.pixels[y * this.width + x];
        if (cur !== baseColor) continue;

        const dLight = Math.hypot(x - lightX, y - lightY) / (this.width * 0.72);
        const bottomFactor = (y / this.height) * 0.45;
        const edgeDist = Math.abs(x - cx) / Math.max(1, cx);
        const tone = dLight * 0.65 + bottomFactor + edgeDist * 0.2;
        const bayer = BAYER_4X4[y & 3][x & 3] / 16;

        if (tone < 0.48) {
          this.pixels[y * this.width + x] =
            tone < 0.32 || bayer > (tone - 0.32) / 0.16 ? highlightColor : baseColor;
        } else if (tone > 0.88) {
          this.pixels[y * this.width + x] =
            tone > 1.04 || bayer < (tone - 0.88) / 0.16 ? shadowColor : ditherColor;
        } else if (tone > 0.72 && bayer < 0.32) {
          this.pixels[y * this.width + x] = ditherColor;
        }
      }
    }
    void cy;
  }

  toCanvas(): HTMLCanvasElement {
    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const c = this.pixels[y * this.width + x];
        if (c) {
          ctx.fillStyle = c;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return canvas;
  }
}

const spriteCache = new Map<string, HTMLCanvasElement>();
const whiteFlashCache = new Map<string, HTMLCanvasElement>();
const playerCache = new Map<string, HTMLCanvasElement>();
const floorCache = new Map<string, HTMLCanvasElement>();
const dataUrlCache = new Map<string, string>();

const MAX_CACHE_ENTRIES = 512;

function pruneCache<T>(cache: Map<string, T>): void {
  if (cache.size <= MAX_CACHE_ENTRIES) return;
  const keys = Array.from(cache.keys());
  for (let i = 0; i < Math.floor(MAX_CACHE_ENTRIES / 4); i++) {
    cache.delete(keys[i]);
  }
}

function makeWhiteSilhouette(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = createCanvas(source.width, source.height);
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.globalCompositeOperation = 'source-over';
  return out;
}

function buildEntityGrid(
  shape: SpriteShape,
  seed: number,
  palette: GenrePalette,
  tintColor: string | undefined,
  isBoss: boolean,
  frame: number
): PixelGrid {
  const size = isBoss ? 32 : seed % 3 === 0 ? 20 : 16;
  const grid = new PixelGrid(size, size);
  const rng = createRng(seed * 2654435761 + (isBoss ? 997 : 13));
  const f = frame & 1;

  const baseRaw = tintColor ? mixColor(palette.accent, tintColor, 0.55) : palette.accent;
  const base = mixColor(baseRaw, palette.floorB, 0.14);
  const shadow = mixColor(shadeColor(base, 0.45), palette.outline, 0.35);
  const highlight = mixColor(base, palette.highlight, 0.65);
  const dither = mixColor(base, shadow, 0.5);
  const eyeColor = tintColor
    ? mixColor('#fff8d6', tintColor, 0.25)
    : mixColor('#ffffff', palette.highlight, 0.5);
  const trim = tintColor ? mixColor(tintColor, '#ffffff', 0.25) : palette.highlight;

  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const s = size / 16; // scale factor: 1.0, 1.25, or 2.0
  const bob = f === 1 ? -1 : 0;

  switch (shape) {
    case 'slime': {
      const rx = 5.5 * s;
      const ry = (f === 1 ? 4.4 : 4.9) * s;
      grid.fillEllipse(cx, cy + 1.5 * s + bob * 0.5, rx, ry, base);
      // Flat gooey base
      grid.fillRect(
        Math.floor(cx - rx + s),
        Math.floor(cy + 4 * s),
        Math.ceil(rx * 2 - 2 * s),
        Math.max(1, Math.round(1.5 * s)),
        base
      );
      // Bubbles / organic bumps
      const bumps = isBoss ? 4 : 2;
      for (let i = 0; i < bumps; i++) {
        const bx = Math.floor(cx - (1 + rng() * 3.5) * s);
        const by = Math.floor(cy - (1.5 + rng() * 2.5) * s) + bob;
        grid.setSym(bx, by, base);
        grid.setSym(bx, by - 1, base);
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Glossy highlight dot
      grid.set(Math.floor(cx - 2.5 * s), Math.floor(cy - 1.5 * s) + bob, '#ffffff');
      // Glowing eyes
      const eyeY = Math.floor(cy + 0.5 * s) + bob;
      grid.fillRect(Math.floor(cx - 2.8 * s), eyeY, Math.max(1, Math.round(1.2 * s)), Math.max(1, Math.round(1.5 * s)), eyeColor);
      grid.fillRect(Math.ceil(cx + 1.6 * s), eyeY, Math.max(1, Math.round(1.2 * s)), Math.max(1, Math.round(1.5 * s)), eyeColor);
      break;
    }

    case 'skull': {
      // Cranium
      grid.fillEllipse(cx, cy - 1 * s + bob, 4.8 * s, 4.5 * s, base);
      // Jaw
      grid.fillRect(
        Math.floor(cx - 2.8 * s),
        Math.floor(cy + 2.2 * s) + bob,
        Math.ceil(5.6 * s),
        Math.ceil(3.2 * s),
        base
      );
      // Cheek spikes / horns
      const hornLen = isBoss ? 3.5 : 1.5 + Math.floor(rng() * 1.5);
      for (let i = 0; i < Math.ceil(hornLen * s); i++) {
        grid.setSym(Math.floor(cx - 4 * s - i * 0.4), Math.floor(cy - 3.5 * s - i * 0.7) + bob, base);
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Dark eye sockets
      const eyeSize = Math.max(2, Math.round(2 * s));
      const ey = Math.floor(cy - 1 * s) + bob;
      grid.fillRect(Math.floor(cx - 3.3 * s), ey, eyeSize, eyeSize, OUTLINE_COLOR);
      grid.fillRect(Math.ceil(cx + 1.3 * s), ey, eyeSize, eyeSize, OUTLINE_COLOR);
      // Glowing pupils
      grid.set(Math.floor(cx - 2.3 * s), ey + Math.floor(eyeSize / 2), eyeColor);
      grid.set(Math.ceil(cx + 2.3 * s), ey + Math.floor(eyeSize / 2), eyeColor);
      // Nose & teeth
      grid.set(Math.floor(cx), ey + eyeSize, OUTLINE_COLOR);
      const teethY = Math.floor(cy + 3.4 * s) + bob;
      for (let tx = -2; tx <= 2; tx += 2) {
        grid.set(Math.round(cx + tx * s), teethY, OUTLINE_COLOR);
      }
      break;
    }

    case 'bot': {
      // Chassis
      const w = Math.ceil(8.5 * s);
      const h = Math.ceil(7.5 * s);
      grid.fillRect(Math.floor(cx - w / 2), Math.floor(cy - h / 2 + bob), w, h, base);
      // Antenna
      const antH = Math.ceil((2 + (rng() > 0.5 ? 1 : 0)) * s);
      for (let i = 0; i < antH; i++) {
        grid.set(Math.round(cx), Math.floor(cy - h / 2 - 1 - i + bob), trim);
      }
      grid.set(Math.round(cx), Math.floor(cy - h / 2 - antH + bob), eyeColor);
      // Side vents / arms
      const armY = Math.floor(cy + (f === 1 ? -1 : 0) + bob);
      grid.fillRect(Math.floor(cx - w / 2 - 1.5 * s), armY, Math.max(1, Math.round(1.5 * s)), Math.ceil(3 * s), base);
      grid.fillRect(Math.ceil(cx + w / 2), armY, Math.max(1, Math.round(1.5 * s)), Math.ceil(3 * s), base);
      // Legs / treads
      grid.fillRect(Math.floor(cx - 3 * s), Math.floor(cy + h / 2 + bob), Math.ceil(2 * s), Math.max(1, Math.round(1.8 * s)), base);
      grid.fillRect(Math.ceil(cx + 1 * s), Math.floor(cy + h / 2 + bob), Math.ceil(2 * s), Math.max(1, Math.round(1.8 * s)), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Visor strip
      const visorW = Math.ceil(6.5 * s);
      grid.fillRect(Math.floor(cx - visorW / 2), Math.floor(cy - 1.5 * s + bob), visorW, Math.max(2, Math.round(2 * s)), OUTLINE_COLOR);
      const scanOff = f === 1 ? 1 : -1;
      grid.fillRect(
        Math.floor(cx + scanOff * s - 0.8 * s),
        Math.floor(cy - 1.2 * s + bob),
        Math.max(2, Math.round(1.6 * s)),
        Math.max(1, Math.round(1.4 * s)),
        eyeColor
      );
      break;
    }

    case 'knight': {
      // Helmet dome
      grid.fillEllipse(cx, cy - 2 * s + bob, 4.2 * s, 4 * s, base);
      // Shoulders / torso
      grid.fillRect(Math.floor(cx - 5 * s), Math.floor(cy + 0.8 * s + bob), Math.ceil(10 * s), Math.ceil(4.2 * s), base);
      // Plume crest
      for (let i = 0; i < Math.ceil(2.5 * s); i++) {
        grid.set(Math.round(cx), Math.floor(cy - 5.8 * s - i * 0.6 + bob), trim);
        if (isBoss) grid.set(Math.round(cx - 1), Math.floor(cy - 5.5 * s - i * 0.5 + bob), trim);
      }
      // Side blade / pauldrons
      grid.fillRect(Math.floor(cx + 4.8 * s), Math.floor(cy - 3 * s + f + bob), Math.max(1, Math.round(1.3 * s)), Math.ceil(6 * s), trim);
      grid.applyShading(base, shadow, highlight, dither);
      // T-visor
      const vy = Math.floor(cy - 2 * s + bob);
      grid.fillRect(Math.floor(cx - 2.8 * s), vy, Math.ceil(5.6 * s), Math.max(1, Math.round(1.4 * s)), OUTLINE_COLOR);
      grid.fillRect(Math.floor(cx - 0.5 * s), vy, Math.max(1, Math.round(1.2 * s)), Math.ceil(3 * s), OUTLINE_COLOR);
      // Glowing eye slits
      grid.set(Math.floor(cx - 1.8 * s), vy, eyeColor);
      grid.set(Math.ceil(cx + 1.8 * s), vy, eyeColor);
      break;
    }

    case 'bat': {
      const wingLift = f === 1 ? -2.2 * s : 1.5 * s;
      // Central body
      grid.fillEllipse(cx, cy + 0.5 * s, 2.8 * s, 3.2 * s, base);
      // Wings (symmetric)
      for (let dx = 2; dx <= Math.floor(6.5 * s); dx++) {
        const t = dx / (6.5 * s);
        const wyTop = Math.floor(cy - 1.5 * s + wingLift * t);
        const wyBot = Math.floor(cy + 2.2 * s + wingLift * t * 0.5 - (dx % 2 === 0 ? 1 : 0));
        for (let y = wyTop; y <= wyBot; y++) {
          grid.setSym(Math.floor(cx - dx), y, base);
        }
      }
      // Ears
      grid.setSym(Math.floor(cx - 2 * s), Math.floor(cy - 3.2 * s), base);
      grid.setSym(Math.floor(cx - 2 * s), Math.floor(cy - 4.0 * s), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing eyes & fangs
      const ey = Math.floor(cy - 0.5 * s);
      grid.setSym(Math.floor(cx - 1.2 * s), ey, eyeColor);
      grid.setSym(Math.floor(cx - 1 * s), ey + Math.max(2, Math.round(1.6 * s)), '#ffffff');
      break;
    }

    case 'turret': {
      // Base pedestal
      grid.fillRect(Math.floor(cx - 4.5 * s), Math.floor(cy + 2 * s), Math.ceil(9 * s), Math.ceil(3.2 * s), base);
      // Main dome
      grid.fillEllipse(cx, cy - 0.5 * s, 4.2 * s, 3.8 * s, base);
      // Side barrel
      const recoil = f === 1 ? -1 : 0;
      grid.fillRect(Math.floor(cx + 3 * s + recoil), Math.floor(cy - 1.5 * s), Math.ceil(3.8 * s), Math.max(2, Math.round(2.4 * s)), trim);
      grid.fillRect(Math.floor(cx - 6.2 * s - recoil), Math.floor(cy - 1.5 * s), Math.ceil(3.2 * s), Math.max(2, Math.round(2.4 * s)), trim);
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing central lens
      grid.fillEllipse(cx, cy - 0.8 * s, 1.8 * s, 1.8 * s, OUTLINE_COLOR);
      grid.fillEllipse(cx, cy - 0.8 * s, 1.1 * s, 1.1 * s, eyeColor);
      grid.set(Math.floor(cx - 0.5 * s), Math.floor(cy - 1.3 * s), '#ffffff');
      break;
    }

    case 'golem': {
      // Heavy blocky shoulders & torso
      grid.fillRect(Math.floor(cx - 5.5 * s), Math.floor(cy - 4 * s + bob), Math.ceil(11 * s), Math.ceil(7 * s), base);
      // Huge fists
      grid.fillRect(Math.floor(cx - 6.8 * s), Math.floor(cy + (f === 1 ? -1 : 1) + bob), Math.ceil(2.5 * s), Math.ceil(4 * s), base);
      grid.fillRect(Math.ceil(cx + 4.3 * s), Math.floor(cy + (f === 1 ? 1 : -1) + bob), Math.ceil(2.5 * s), Math.ceil(4 * s), base);
      // Pillar legs
      grid.fillRect(Math.floor(cx - 4 * s), Math.floor(cy + 2.8 * s), Math.ceil(3 * s), Math.ceil(3.2 * s), base);
      grid.fillRect(Math.ceil(cx + 1 * s), Math.floor(cy + 2.8 * s), Math.ceil(3 * s), Math.ceil(3.2 * s), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Cracks / glowing rune core
      grid.fillRect(Math.floor(cx - 1.3 * s), Math.floor(cy - 0.8 * s + bob), Math.ceil(2.6 * s), Math.ceil(2.4 * s), OUTLINE_COLOR);
      grid.set(Math.floor(cx), Math.floor(cy + 0.3 * s + bob), eyeColor);
      // Eyes
      grid.fillRect(Math.floor(cx - 2.6 * s), Math.floor(cy - 2.8 * s + bob), Math.max(1, Math.round(1.5 * s)), Math.max(1, Math.round(1.1 * s)), eyeColor);
      grid.fillRect(Math.ceil(cx + 1.2 * s), Math.floor(cy - 2.8 * s + bob), Math.max(1, Math.round(1.5 * s)), Math.max(1, Math.round(1.1 * s)), eyeColor);
      break;
    }

    case 'wraith': {
      // Hooded silhouette
      grid.fillEllipse(cx, cy - 2 * s + bob, 4.2 * s, 4.2 * s, base);
      // Tattered floating robe tail
      for (let y = Math.floor(cy); y < size - 2; y++) {
        const wave = ((y + f) % 3 === 0 ? 1 : 0);
        const halfW = Math.max(1, Math.round((4.2 - (y - cy) * 0.25) * s)) + (wave ? 0 : -1);
        for (let x = -halfW; x <= halfW; x++) {
          if (y > size - 4 && (Math.abs(x) + f) % 2 === 1) continue;
          grid.set(Math.round(cx + x), y, base);
        }
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Deep void hood
      grid.fillEllipse(cx, cy - 1.8 * s + bob, 2.7 * s, 2.6 * s, OUTLINE_COLOR);
      // Piercing eyes
      grid.setSym(Math.floor(cx - 1.4 * s), Math.floor(cy - 1.8 * s + bob), eyeColor);
      if (isBoss) {
        grid.setSym(Math.floor(cx - 2.2 * s), Math.floor(cy - 1.8 * s + bob), trim);
      }
      break;
    }

    case 'idol': {
      // Radiant star/halo behind
      const haloR = (5.2 + (f === 1 ? 0.5 : 0)) * s;
      for (let a = 0; a < 8; a++) {
        const ang = (a * Math.PI) / 4 + f * 0.2;
        const hx = Math.round(cx + Math.cos(ang) * haloR);
        const hy = Math.round(cy - 0.8 * s + Math.sin(ang) * haloR);
        grid.set(hx, hy, trim);
      }
      // Body robe / idol figure
      grid.fillEllipse(cx, cy - 2 * s + bob, 3.6 * s, 3.4 * s, base);
      grid.fillRect(Math.floor(cx - 4.2 * s), Math.floor(cy + 1 * s + bob), Math.ceil(8.4 * s), Math.ceil(4 * s), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Visor / ornate mask
      grid.fillRect(Math.floor(cx - 2.5 * s), Math.floor(cy - 2.5 * s + bob), Math.ceil(5 * s), Math.ceil(2.2 * s), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.4 * s), Math.floor(cy - 1.5 * s + bob), eyeColor);
      grid.set(Math.round(cx), Math.floor(cy + 2 * s + bob), eyeColor);
      break;
    }

    case 'serpent': {
      // Coiled S-curve body
      const coils = isBoss ? 14 : 9;
      for (let i = 0; i < coils; i++) {
        const t = i / (coils - 1);
        const sx = cx + Math.sin(t * Math.PI * 2.2 + f * 0.6) * (3.8 * s);
        const sy = cy + 4.5 * s - t * (8.5 * s);
        const r = (1.6 + (1 - t) * 1.4) * s;
        grid.fillEllipse(sx, sy, r, r * 0.85, base);
      }
      // Cobra hood near head
      const hx = cx + Math.sin(Math.PI * 2.2 + f * 0.6) * (2.6 * s);
      const hy = cy - 4 * s;
      grid.fillEllipse(hx, hy + 1 * s, 3.2 * s, 2.6 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Head eyes & tongue
      grid.set(Math.round(hx - 1 * s), Math.round(hy), eyeColor);
      grid.set(Math.round(hx + 1 * s), Math.round(hy), eyeColor);
      grid.set(Math.round(hx), Math.round(hy + 2 * s), '#ff3b6b');
      break;
    }

    case 'monolith': {
      // Tall beveled obelisk
      const w = Math.ceil(6.5 * s);
      const h = Math.ceil(11.5 * s);
      const left = Math.floor(cx - w / 2);
      const top = Math.floor(cy - h / 2 + bob);
      grid.fillRect(left, top + 1, w, h - 1, base);
      // Pointed top
      grid.fillRect(left + 1, top, w - 2, 2, base);
      if (isBoss) {
        // Orbiting side shards
        grid.fillRect(left - 4, Math.floor(cy - 2 + (f ? -1 : 1)), 2, 5, trim);
        grid.fillRect(left + w + 2, Math.floor(cy - 2 + (f ? 1 : -1)), 2, 5, trim);
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing vertical rune slit
      const midX = Math.floor(cx);
      for (let y = top + Math.ceil(2.5 * s); y < top + h - Math.ceil(2 * s); y++) {
        grid.set(midX, y, y % 2 === f ? eyeColor : trim);
      }
      // Horizontal eyes
      grid.setSym(Math.floor(cx - 1.8 * s), Math.floor(cy - 1.8 * s + bob), eyeColor);
      break;
    }

    case 'vinyl': {
      // Spinning LP disc!
      const outerR = 5.8 * s;
      const innerR = 2.1 * s;
      grid.fillEllipse(cx, cy, outerR, outerR, '#1b1724');
      // Subtle groove highlights
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d >= innerR + 0.6 && d <= outerR - 0.5) {
            const ang = Math.atan2(y - cy, x - cx) + (f === 1 ? 0.8 : 0);
            const sheen = Math.abs(Math.sin(ang * 2)) > 0.9;
            if (sheen) {
              grid.set(x, y, mixColor('#2c2638', highlight, 0.35));
            } else if (Math.round(d) % 2 === 0) {
              grid.set(x, y, '#262030');
            }
          }
        }
      }
      // Center colored label
      grid.fillEllipse(cx, cy, innerR, innerR, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Center spindle hole
      grid.set(Math.floor(cx), Math.floor(cy), OUTLINE_COLOR);
      // Glowing eyes on the label
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy - 0.6 * s), eyeColor);
      break;
    }
  }

  // Boss crown accent for immediate silhouette readability
  if (isBoss) {
    const crownY = 3 + bob;
    grid.setSym(Math.floor(cx - 4), crownY, '#ffd84d');
    grid.setSym(Math.floor(cx - 2), crownY + 1, '#ffd84d');
    grid.set(Math.floor(cx), crownY - 1, '#fff6a1');
    grid.set(Math.floor(cx), crownY, '#ffd84d');
  }

  grid.applyOutline(OUTLINE_COLOR);
  return grid;
}

export function getEntitySprite(
  shape: SpriteShape,
  seed: number,
  palette: GenrePalette,
  tintColor?: string,
  isBoss: boolean = false,
  frame: number = 0
): HTMLCanvasElement {
  const f = frame & 1;
  const key = `${shape}|${seed}|${palette.accent}|${palette.highlight}|${palette.floorB}|${tintColor ?? ''}|${isBoss ? 1 : 0}|${f}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const grid = buildEntityGrid(shape, seed, palette, tintColor, isBoss, f);
  const canvas = grid.toCanvas();
  spriteCache.set(key, canvas);
  pruneCache(spriteCache);
  return canvas;
}

export function getEntityHitFlashSprite(
  shape: SpriteShape,
  seed: number,
  palette: GenrePalette,
  tintColor?: string,
  isBoss: boolean = false,
  frame: number = 0
): HTMLCanvasElement {
  const f = frame & 1;
  const key = `${shape}|${seed}|${palette.accent}|${palette.highlight}|${palette.floorB}|${tintColor ?? ''}|${isBoss ? 1 : 0}|${f}`;
  const cached = whiteFlashCache.get(key);
  if (cached) return cached;

  const base = getEntitySprite(shape, seed, palette, tintColor, isBoss, f);
  const white = makeWhiteSilhouette(base);
  whiteFlashCache.set(key, white);
  pruneCache(whiteFlashCache);
  return white;
}

function buildPlayerSprite(frame: number, attacking: boolean): HTMLCanvasElement {
  const size = 20;
  const grid = new PixelGrid(size, size);
  const f = frame & 3;
  const bob = f === 1 || f === 3 ? -1 : 0;
  const stepL = f === 1 ? -1 : f === 3 ? 1 : 0;
  const stepR = -stepL;

  const armor = '#e8ecf5';
  const armorShade = '#8fa0bd';
  const armorDark = '#4a5570';
  const jacket = '#2a2240';
  const cyan = '#42f5e6';
  const magenta = '#ff4d9a';
  const blade = '#9cfaff';

  // Cape / scarf fluttering behind (left side)
  grid.fillRect(3, 8 + bob, 4, 5, magenta);
  grid.set(2, 10 + bob + (f & 1), '#ff8cc2');
  grid.set(3, 13 + bob, '#b8256a');

  // Boots / legs
  grid.fillRect(7, 14 + Math.max(0, stepL), 2, 3, armorDark);
  grid.fillRect(11, 14 + Math.max(0, stepR), 2, 3, armorDark);
  grid.set(7, 16 + Math.max(0, stepL), cyan);
  grid.set(12, 16 + Math.max(0, stepR), cyan);

  // Torso armor
  grid.fillRect(7, 9 + bob, 6, 5, jacket);
  grid.fillRect(8, 9 + bob, 4, 4, armor);
  grid.fillRect(8, 12 + bob, 4, 1, armorShade);
  // Glowing chest equalizer bar
  grid.set(9, 10 + bob, cyan);
  grid.set(10, 10 + bob, magenta);

  // Helmet / head
  grid.fillRect(7, 4 + bob, 6, 5, armor);
  grid.fillRect(7, 8 + bob, 6, 1, armorShade);
  // Visor
  grid.fillRect(9, 5 + bob, 4, 2, OUTLINE_COLOR);
  grid.fillRect(10, 5 + bob, 3, 1, cyan);
  grid.set(12, 5 + bob, '#ffffff');

  // DJ Headphones (bright magenta earcups + cyan band)
  grid.fillRect(6, 3 + bob, 8, 1, cyan);
  grid.fillRect(6, 4 + bob, 1, 4, magenta);
  grid.fillRect(13, 4 + bob, 1, 4, magenta);
  grid.set(6, 5 + bob, '#ffb3d6');

  // Beat-Blade!
  if (attacking) {
    // Extended horizontal energy slash
    grid.fillRect(13, 9 + bob, 5, 2, blade);
    grid.fillRect(14, 9 + bob, 4, 1, '#ffffff');
    grid.set(12, 8 + bob, magenta);
    grid.set(12, 11 + bob, magenta);
  } else {
    // Held angled up-right at ready
    grid.set(13, 10 + bob, magenta);
    grid.set(14, 9 + bob, blade);
    grid.set(15, 8 + bob, blade);
    grid.set(16, 7 + bob, '#ffffff');
    grid.set(15, 7 + bob, cyan);
  }

  grid.applyOutline(OUTLINE_COLOR);
  return grid.toCanvas();
}

export function getPlayerSprite(
  frame: number,
  facing: number,
  attacking: boolean
): HTMLCanvasElement {
  const f = frame & 3;
  const dir = facing < 0 ? -1 : 1;
  const atk = attacking ? 1 : 0;
  const key = `player|${f}|${dir}|${atk}`;
  const cached = playerCache.get(key);
  if (cached) return cached;

  const base = buildPlayerSprite(f, attacking);
  if (dir === 1) {
    playerCache.set(key, base);
    return base;
  }

  const flipped = createCanvas(base.width, base.height);
  const ctx = flipped.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(base.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(base, 0, 0);
  playerCache.set(key, flipped);
  return flipped;
}

export function getPlayerHitFlashSprite(
  frame: number,
  facing: number,
  attacking: boolean
): HTMLCanvasElement {
  const f = frame & 3;
  const dir = facing < 0 ? -1 : 1;
  const atk = attacking ? 1 : 0;
  const key = `player-flash|${f}|${dir}|${atk}`;
  const cached = playerCache.get(key);
  if (cached) return cached;

  const white = makeWhiteSilhouette(getPlayerSprite(f, dir, attacking));
  playerCache.set(key, white);
  return white;
}

export function getFloorTile(
  pattern: FloorPattern,
  palette: GenrePalette,
  beatPulse: number
): HTMLCanvasElement {
  // Quantize pulse into 4 discrete steps for bounded cache & crisp retro feel
  const pulseStep = Math.max(0, Math.min(3, Math.round(beatPulse * 3)));
  const key = `${pattern}|${palette.floorA}|${palette.floorB}|${palette.accent}|${palette.outline}|${pulseStep}`;
  const cached = floorCache.get(key);
  if (cached) return cached;

  const size = 32;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const pulseAmt = pulseStep / 3;
  const accentLine = mixColor(palette.floorB, palette.accent, 0.22 + pulseAmt * 0.42);
  const glowDot = mixColor(palette.accent, palette.highlight, 0.3 + pulseAmt * 0.5);

  ctx.fillStyle = palette.floorA;
  ctx.fillRect(0, 0, size, size);

  switch (pattern) {
    case 'grid': {
      ctx.fillStyle = palette.floorB;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (x === 0 || y === 0 || x === 16 || y === 16) continue;
          if (BAYER_4X4[y & 3][x & 3] < 3) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.fillStyle = accentLine;
      ctx.fillRect(0, 0, size, 1);
      ctx.fillRect(0, 0, 1, size);
      ctx.fillRect(0, 16, size, 1);
      ctx.fillRect(16, 0, 1, size);
      ctx.fillStyle = glowDot;
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillRect(16, 16, 1, 1);
      break;
    }

    case 'checker': {
      ctx.fillStyle = palette.floorB;
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillRect(16, 16, 16, 16);
      ctx.fillStyle = accentLine;
      ctx.fillRect(0, 0, 16, 1);
      ctx.fillRect(16, 16, 16, 1);
      if (pulseStep >= 2) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(7, 7, 2, 2);
        ctx.fillRect(23, 23, 2, 2);
      }
      break;
    }

    case 'hex': {
      ctx.fillStyle = palette.floorB;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = palette.floorA;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const hx = (x + (y & 16 ? 8 : 0)) % 16;
          const hy = y % 16;
          const dist = Math.abs(hx - 8) + Math.abs(hy - 8) * 0.8;
          if (dist < 6.5) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.fillStyle = accentLine;
      for (let x = 0; x < size; x++) {
        if ((x % 16) === 0 || (x % 16) === 15) ctx.fillRect(x, 0, 1, 4);
      }
      ctx.fillRect(0, 15, size, 1);
      if (pulseStep >= 1) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(8, 8, 1, 1);
        ctx.fillRect(24, 24, 1, 1);
      }
      break;
    }

    case 'stripes': {
      ctx.fillStyle = palette.floorB;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (((x + y) & 15) < 6) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.fillStyle = accentLine;
      for (let y = 0; y < size; y++) {
        ctx.fillRect((32 - y) & 31, y, 1, 1);
      }
      if (pulseStep >= 2) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(0, 0, 2, 1);
        ctx.fillRect(16, 16, 2, 1);
      }
      break;
    }

    case 'cobble': {
      ctx.fillStyle = palette.floorB;
      ctx.fillRect(1, 1, 14, 14);
      ctx.fillRect(17, 1, 14, 14);
      ctx.fillRect(9, 17, 14, 14);
      ctx.fillRect(0, 17, 7, 14);
      ctx.fillRect(25, 17, 7, 14);
      ctx.fillStyle = mixColor(palette.floorB, palette.highlight, 0.14);
      ctx.fillRect(2, 2, 12, 1);
      ctx.fillRect(18, 2, 12, 1);
      ctx.fillRect(10, 18, 12, 1);
      if (pulseStep >= 2) {
        ctx.fillStyle = accentLine;
        ctx.fillRect(0, 15, size, 1);
        ctx.fillRect(0, 31, size, 1);
      }
      break;
    }

    case 'circuit': {
      ctx.fillStyle = palette.floorB;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = palette.floorA;
      ctx.fillRect(1, 1, 30, 30);
      ctx.fillStyle = accentLine;
      ctx.fillRect(4, 0, 1, 12);
      ctx.fillRect(4, 12, 12, 1);
      ctx.fillRect(16, 12, 1, 12);
      ctx.fillRect(16, 24, 16, 1);
      ctx.fillRect(24, 0, 1, 8);
      ctx.fillRect(24, 8, 8, 1);
      ctx.fillStyle = glowDot;
      ctx.fillRect(4, 12, 2, 2);
      ctx.fillRect(16, 24, 2, 2);
      ctx.fillRect(24, 8, 2, 2);
      break;
    }

    case 'marble': {
      ctx.fillStyle = palette.floorB;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const wave = Math.sin((x + y * 0.6) * 0.35) + Math.cos((y - x * 0.4) * 0.28);
          if (wave > 0.7) {
            ctx.fillRect(x, y, 1, 1);
          } else if (wave < -1.1 && BAYER_4X4[y & 3][x & 3] < 8) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.fillStyle = accentLine;
      ctx.fillRect(0, 0, size, 1);
      ctx.fillRect(0, 0, 1, size);
      if (pulseStep >= 2) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(15, 15, 2, 1);
      }
      break;
    }

    case 'wood': {
      ctx.fillStyle = palette.floorB;
      ctx.fillRect(0, 7, size, 1);
      ctx.fillRect(0, 15, size, 1);
      ctx.fillRect(0, 23, size, 1);
      ctx.fillRect(0, 31, size, 1);
      ctx.fillRect(10, 0, 1, 7);
      ctx.fillRect(26, 8, 1, 7);
      ctx.fillRect(6, 16, 1, 7);
      ctx.fillRect(20, 24, 1, 7);
      ctx.fillStyle = mixColor(palette.floorA, palette.floorB, 0.45);
      ctx.fillRect(2, 3, 6, 1);
      ctx.fillRect(18, 11, 5, 1);
      ctx.fillRect(12, 19, 6, 1);
      ctx.fillRect(3, 27, 8, 1);
      if (pulseStep >= 2) {
        ctx.fillStyle = accentLine;
        ctx.fillRect(10, 0, 1, 1);
        ctx.fillRect(26, 8, 1, 1);
      }
      break;
    }
  }

  floorCache.set(key, canvas);
  pruneCache(floorCache);
  return canvas;
}

export function renderSpriteToDataUrl(
  shape: SpriteShape,
  seed: number,
  palette: GenrePalette,
  tintColor?: string,
  isBoss: boolean = false
): string {
  const key = `${shape}|${seed}|${palette.accent}|${palette.highlight}|${palette.floorB}|${tintColor ?? ''}|${isBoss ? 1 : 0}`;
  const cached = dataUrlCache.get(key);
  if (cached) return cached;

  const sprite = getEntitySprite(shape, seed, palette, tintColor, isBoss, 0);
  const url = sprite.toDataURL('image/png');
  dataUrlCache.set(key, url);
  pruneCache(dataUrlCache);
  return url;
}
