import { WeaponStyle } from '../data/characters';
import { ArenaCrateVariant, FloorPattern, GenrePalette, SpriteShape, StagePropKind } from '../types/game';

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

    case 'mech': {
      // Chunky armored cockpit torso
      const cw = Math.ceil(8.4 * s);
      const ch = Math.ceil(6.4 * s);
      grid.fillRect(Math.floor(cx - cw / 2), Math.floor(cy - 3.2 * s + bob), cw, ch, base);
      // Shoulder pods + twin cannons
      grid.fillRect(Math.floor(cx - 6.4 * s), Math.floor(cy - 4.4 * s + bob), Math.ceil(2.6 * s), Math.ceil(3.4 * s), base);
      grid.fillRect(Math.ceil(cx + 3.8 * s), Math.floor(cy - 4.4 * s + bob), Math.ceil(2.6 * s), Math.ceil(3.4 * s), base);
      // Cannon barrels extending up with subtle beat recoil
      const recoil = f === 1 ? 1 : 0;
      grid.fillRect(Math.floor(cx - 5.6 * s), Math.floor(cy - 6.2 * s + bob + recoil), Math.max(1, Math.round(1.2 * s)), Math.ceil(2.2 * s), trim);
      grid.fillRect(Math.ceil(cx + 4.4 * s), Math.floor(cy - 6.2 * s + bob + (1 - recoil)), Math.max(1, Math.round(1.2 * s)), Math.ceil(2.2 * s), trim);
      // Piston legs
      const legL = f === 1 ? -0.6 * s : 0;
      const legR = f === 1 ? 0 : -0.6 * s;
      grid.fillRect(Math.floor(cx - 3.6 * s), Math.floor(cy + 3.2 * s + legL), Math.ceil(2.4 * s), Math.ceil(3.2 * s), base);
      grid.fillRect(Math.ceil(cx + 1.2 * s), Math.floor(cy + 3.2 * s + legR), Math.ceil(2.4 * s), Math.ceil(3.2 * s), base);
      // Heavy feet
      grid.fillRect(Math.floor(cx - 4.2 * s), Math.floor(cy + 5.6 * s + legL), Math.ceil(3.2 * s), Math.max(1, Math.round(1.2 * s)), shadow);
      grid.fillRect(Math.ceil(cx + 1 * s), Math.floor(cy + 5.6 * s + legR), Math.ceil(3.2 * s), Math.max(1, Math.round(1.2 * s)), shadow);
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing cockpit canopy visor
      const vw = Math.ceil(5.2 * s);
      grid.fillRect(Math.floor(cx - vw / 2), Math.floor(cy - 2.1 * s + bob), vw, Math.ceil(2.4 * s), OUTLINE_COLOR);
      grid.fillRect(Math.floor(cx - vw / 2 + 1), Math.floor(cy - 1.5 * s + bob), Math.max(1, vw - 2), Math.max(1, Math.round(1.3 * s)), eyeColor);
      grid.set(Math.floor(cx - 1.5 * s), Math.floor(cy - 1.5 * s + bob), '#ffffff');
      // Chest hazard vents
      grid.fillRect(Math.floor(cx - 2 * s), Math.floor(cy + 1.4 * s + bob), Math.ceil(4 * s), Math.max(1, Math.round(0.9 * s)), OUTLINE_COLOR);
      break;
    }

    case 'angel': {
      const wingSpread = f === 1 ? -1.4 * s : 0.6 * s;
      // Glowing feathered symmetric wings
      for (let dx = 2; dx <= Math.floor(6.8 * s); dx++) {
        const t = dx / (6.8 * s);
        const topY = Math.floor(cy - 3.6 * s + wingSpread * t + Math.pow(t - 0.3, 2) * 3 * s);
        const botY = Math.floor(cy + 1.8 * s - t * 2.2 * s + wingSpread * t * 0.4);
        for (let y = topY; y <= botY; y++) {
          if (y === botY && dx % 2 === 1) continue; // feathered tips
          grid.setSym(Math.floor(cx - dx), y + bob, dx > 4.2 * s ? '#eef4ff' : mixColor(base, '#ffffff', 0.45));
        }
      }
      // Halo above head
      const haloY = Math.floor(cy - 6.0 * s + bob);
      for (let hx = Math.floor(cx - 2.6 * s); hx <= Math.ceil(cx + 2.6 * s); hx++) {
        if (Math.abs(hx - cx) > 0.6 * s || f === 0) {
          grid.set(hx, haloY, '#ffe066');
        }
      }
      grid.setSym(Math.floor(cx - 2.8 * s), haloY + 1, '#ffbb33');
      // Robe body
      grid.fillEllipse(cx, cy - 2.2 * s + bob, 2.8 * s, 2.8 * s, base);
      for (let y = Math.floor(cy); y <= Math.floor(cy + 5.8 * s); y++) {
        const t = (y - cy) / (5.8 * s);
        const halfW = Math.max(2, Math.round((2.2 + t * 2.2) * s));
        for (let x = -halfW; x <= halfW; x++) {
          grid.set(Math.round(cx + x), y + bob, base);
        }
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Center glowing sash
      for (let y = Math.floor(cy + 0.5 * s); y <= Math.floor(cy + 5.2 * s); y++) {
        grid.set(Math.round(cx), y + bob, trim);
      }
      // Serene glowing eyes
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy - 2.2 * s + bob), eyeColor);
      break;
    }

    case 'spider': {
      // Segmented abdomen behind/above
      grid.fillEllipse(cx, cy - 1.4 * s + bob, 3.8 * s, 3.4 * s, base);
      // Head / cephalothorax
      grid.fillEllipse(cx, cy + 1.8 * s + bob, 2.8 * s, 2.2 * s, base);
      // 8 splayed jointed legs (4 symmetric pairs)
      const legOffsets = [-3.2, -1.2, 0.8, 2.8];
      for (let i = 0; i < legOffsets.length; i++) {
        const ly = cy + legOffsets[i] * s * 0.8;
        const lift = ((i + f) & 1) === 0 ? -0.9 * s : 0.7 * s;
        // Upper segment going out-up
        const kx = Math.floor(cx - (4.6 + (i === 1 || i === 2 ? 1.1 : 0)) * s);
        const ky = Math.floor(ly - 1.5 * s + lift);
        for (let step = 0; step <= 3; step++) {
          const t = step / 3;
          const sx = Math.floor(cx - 2.2 * s + (kx - (cx - 2.2 * s)) * t);
          const sy = Math.floor(ly + (ky - ly) * t);
          grid.setSym(sx, sy, base);
        }
        // Lower segment going down-out to tip
        const tx = Math.floor(cx - (6.0 + (i === 1 || i === 2 ? 0.8 : 0)) * s);
        const ty = Math.floor(ly + 2.4 * s + lift);
        for (let step = 0; step <= 3; step++) {
          const t = step / 3;
          const sx = Math.floor(kx + (tx - kx) * t);
          const sy = Math.floor(ky + (ty - ky) * t);
          grid.setSym(sx, sy, shadow);
        }
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing abdomen hourglass/mark
      grid.set(Math.round(cx), Math.floor(cy - 2.4 * s + bob), trim);
      grid.set(Math.round(cx), Math.floor(cy - 1.4 * s + bob), trim);
      // Glowing eye cluster
      const ey = Math.floor(cy + 1.5 * s + bob);
      grid.setSym(Math.floor(cx - 1.0 * s), ey, eyeColor);
      grid.setSym(Math.floor(cx - 2.0 * s), ey + Math.max(0, Math.round(0.4 * s)), '#ff3b6b');
      grid.set(Math.round(cx), ey - 1, eyeColor);
      break;
    }

    case 'samurai': {
      // Diagonal katana behind/across shoulder
      for (let i = 0; i <= Math.ceil(11 * s); i++) {
        const kx = Math.floor(cx - 5.2 * s + i * 0.95);
        const ky = Math.floor(cy + 3.5 * s - i * 0.85 + bob);
        const bladeCol = i > Math.ceil(3 * s) ? '#e8f5ff' : '#ffd84d';
        grid.set(kx, ky, bladeCol);
        if (size >= 20 && i > Math.ceil(3 * s)) {
          grid.set(kx, ky - 1, '#9cc4e4');
        }
      }
      // Kabuto helmet dome
      grid.fillEllipse(cx, cy - 2.0 * s + bob, 4.0 * s, 3.4 * s, base);
      // Wide shoulder plates (sode)
      grid.fillRect(Math.floor(cx - 5.8 * s), Math.floor(cy + 0.8 * s + bob), Math.ceil(2.6 * s), Math.ceil(3.6 * s), base);
      grid.fillRect(Math.ceil(cx + 3.2 * s), Math.floor(cy + 0.8 * s + bob), Math.ceil(2.6 * s), Math.ceil(3.6 * s), base);
      // Armored torso
      grid.fillRect(Math.floor(cx - 3.6 * s), Math.floor(cy + 0.8 * s + bob), Math.ceil(7.2 * s), Math.ceil(4.8 * s), base);
      // Golden kabuto crescent horns (kuwagata)
      for (let i = 0; i <= Math.ceil(3.4 * s); i++) {
        const hx = Math.floor(cx - 0.8 * s - i * 0.9);
        const hy = Math.floor(cy - 4.0 * s - i * 0.65 + bob);
        grid.setSym(hx, hy, '#ffd84d');
      }
      grid.set(Math.round(cx), Math.floor(cy - 4.2 * s + bob), '#fff6a1');
      grid.applyShading(base, shadow, highlight, dither);
      // Menpo face mask & glowing eyes
      const my = Math.floor(cy - 1.5 * s + bob);
      grid.fillRect(Math.floor(cx - 2.4 * s), my, Math.ceil(4.8 * s), Math.ceil(2.4 * s), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.3 * s), my + Math.max(0, Math.round(0.4 * s)), eyeColor);
      // Waist belt trim
      grid.fillRect(Math.floor(cx - 3.6 * s), Math.floor(cy + 3.8 * s + bob), Math.ceil(7.2 * s), Math.max(1, Math.round(0.8 * s)), trim);
      break;
    }

    case 'dj': {
      // Glowing jacket shoulders & torso
      grid.fillRect(Math.floor(cx - 4.8 * s), Math.floor(cy + 1.0 * s + bob), Math.ceil(9.6 * s), Math.ceil(4.4 * s), base);
      // Head
      grid.fillEllipse(cx, cy - 2.0 * s + bob, 3.6 * s, 3.4 * s, mixColor(base, '#221c30', 0.45));
      // Oversized headphones band + giant earcups
      for (let hx = Math.floor(cx - 4.6 * s); hx <= Math.ceil(cx + 4.6 * s); hx++) {
        const t = Math.abs(hx - cx) / (4.6 * s);
        const hy = Math.floor(cy - 5.2 * s + t * t * 1.8 * s + bob);
        grid.set(hx, hy, trim);
      }
      const cupW = Math.max(2, Math.round(1.9 * s));
      const cupH = Math.ceil(3.6 * s);
      grid.fillRect(Math.floor(cx - 5.6 * s), Math.floor(cy - 3.6 * s + bob), cupW, cupH, '#ff4d9a');
      grid.fillRect(Math.ceil(cx + 3.7 * s), Math.floor(cy - 3.6 * s + bob), cupW, cupH, '#ff4d9a');
      // Turntable deck bar in front
      const deckY = Math.floor(cy + 3.2 * s + bob);
      grid.fillRect(Math.floor(cx - 6.0 * s), deckY, Math.ceil(12.0 * s), Math.ceil(2.6 * s), '#1f1b2e');
      grid.fillEllipse(cx - 3.0 * s, deckY + 1.2 * s, 1.5 * s, 1.1 * s, '#3b3352');
      grid.fillEllipse(cx + 3.0 * s, deckY + 1.2 * s, 1.5 * s, 1.1 * s, '#3b3352');
      grid.set(Math.floor(cx - 3.0 * s + (f ? 1 : -1)), Math.floor(deckY + 1.2 * s), '#42f5e6');
      grid.set(Math.floor(cx + 3.0 * s + (f ? -1 : 1)), Math.floor(deckY + 1.2 * s), '#ff4d9a');
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing EQ visor
      const visorY = Math.floor(cy - 2.3 * s + bob);
      grid.fillRect(Math.floor(cx - 2.8 * s), visorY, Math.ceil(5.6 * s), Math.max(2, Math.round(1.8 * s)), OUTLINE_COLOR);
      for (let bx = -2; bx <= 2; bx++) {
        const lit = (Math.abs(bx) + f) % 2 === 0;
        grid.set(Math.round(cx + bx * s), visorY + Math.max(0, Math.round(0.4 * s)), lit ? '#42f5e6' : eyeColor);
      }
      // Jacket collar glow
      grid.setSym(Math.floor(cx - 2.2 * s), Math.floor(cy + 1.6 * s + bob), trim);
      break;
    }

    case 'dragon': {
      const wingLift = f === 1 ? -1.8 * s : 1.0 * s;
      // Swept bat wings behind
      for (let dx = 2; dx <= Math.floor(6.8 * s); dx++) {
        const t = dx / (6.8 * s);
        const topY = Math.floor(cy - 3.4 * s + wingLift * t);
        const botY = Math.floor(cy + 1.6 * s + wingLift * t * 0.4 - (dx % 2 === 0 ? 1 : 0));
        for (let y = topY; y <= botY; y++) {
          grid.setSym(Math.floor(cx - dx), y, shadow);
        }
      }
      // Curled tail at bottom
      for (let i = 0; i <= Math.ceil(6 * s); i++) {
        const t = i / (6 * s);
        const tx = Math.floor(cx + 1.5 * s + Math.sin(t * Math.PI * 1.4) * 3.2 * s);
        const ty = Math.floor(cy + 3.2 * s + Math.cos(t * Math.PI) * 1.6 * s);
        grid.set(tx, ty, base);
        grid.set(tx, ty + 1, base);
      }
      // Armored chest / torso
      grid.fillEllipse(cx, cy + 1.0 * s + bob, 3.6 * s, 3.6 * s, base);
      // Horned dragon snout/head
      grid.fillEllipse(cx, cy - 2.8 * s + bob, 3.0 * s, 2.5 * s, base);
      // Twin horns
      grid.setSym(Math.floor(cx - 2.0 * s), Math.floor(cy - 5.2 * s + bob), '#ffd84d');
      grid.setSym(Math.floor(cx - 2.8 * s), Math.floor(cy - 6.0 * s + bob), '#fff3b0');
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing ember chest core
      grid.fillEllipse(cx, cy + 1.2 * s + bob, 1.6 * s, 1.8 * s, '#ff7b29');
      grid.set(Math.round(cx), Math.floor(cy + 1.1 * s + bob), '#fff380');
      // Fierce eyes & nostrils
      grid.setSym(Math.floor(cx - 1.4 * s), Math.floor(cy - 3.0 * s + bob), eyeColor);
      grid.setSym(Math.floor(cx - 0.8 * s), Math.floor(cy - 1.6 * s + bob), OUTLINE_COLOR);
      break;
    }

    case 'cactus': {
      // Main ribbed trunk
      const tw = Math.ceil(4.6 * s);
      grid.fillRect(Math.floor(cx - tw / 2), Math.floor(cy - 4.0 * s + bob), tw, Math.ceil(10.0 * s), base);
      grid.fillEllipse(cx, cy - 4.0 * s + bob, tw / 2, 1.8 * s, base);
      // Left arm (lower)
      const armL = f === 1 ? -1 : 0;
      grid.fillRect(Math.floor(cx - 5.4 * s), Math.floor(cy - 0.2 * s + armL), Math.ceil(3.4 * s), Math.ceil(1.8 * s), base);
      grid.fillRect(Math.floor(cx - 5.4 * s), Math.floor(cy - 3.2 * s + armL), Math.ceil(1.9 * s), Math.ceil(3.8 * s), base);
      // Right arm (higher)
      const armR = f === 1 ? 0 : -1;
      grid.fillRect(Math.ceil(cx + 2.0 * s), Math.floor(cy - 1.6 * s + armR), Math.ceil(3.4 * s), Math.ceil(1.8 * s), base);
      grid.fillRect(Math.ceil(cx + 3.5 * s), Math.floor(cy - 4.6 * s + armR), Math.ceil(1.9 * s), Math.ceil(3.8 * s), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Vertical rib highlights
      for (let y = Math.floor(cy - 3.6 * s); y <= Math.floor(cy + 5.2 * s); y++) {
        grid.set(Math.floor(cx - 1.0 * s), y + bob, shadow);
        grid.set(Math.ceil(cx + 1.0 * s), y + bob, shadow);
      }
      // Desert flower or cowboy hat based on seed
      if (seed % 2 === 0) {
        // Cowboy hat
        grid.fillRect(Math.floor(cx - 4.2 * s), Math.floor(cy - 5.0 * s + bob), Math.ceil(8.4 * s), Math.max(1, Math.round(1.1 * s)), '#7a4b2a');
        grid.fillRect(Math.floor(cx - 2.4 * s), Math.floor(cy - 6.8 * s + bob), Math.ceil(4.8 * s), Math.ceil(2.0 * s), '#945b33');
        grid.fillRect(Math.floor(cx - 2.4 * s), Math.floor(cy - 5.4 * s + bob), Math.ceil(4.8 * s), Math.max(1, Math.round(0.7 * s)), '#ffd84d');
      } else {
        // Bright desert flower
        grid.fillEllipse(cx + 0.5 * s, cy - 5.8 * s + bob, 1.8 * s, 1.2 * s, '#ff4d9a');
        grid.set(Math.round(cx + 0.5 * s), Math.floor(cy - 5.8 * s + bob), '#fff380');
      }
      // Spines along edges
      for (let sy = Math.floor(cy - 3 * s); sy <= Math.floor(cy + 4 * s); sy += Math.max(2, Math.round(2 * s))) {
        grid.set(Math.floor(cx - 2.8 * s), sy + bob, '#f5f2dc');
        grid.set(Math.ceil(cx + 2.8 * s), sy + bob, '#f5f2dc');
      }
      // Cute fierce eyes
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy - 1.8 * s + bob), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy - 2.1 * s + bob), eyeColor);
      break;
    }

    case 'jester': {
      // Head / mask
      grid.fillEllipse(cx, cy - 1.4 * s + bob, 3.4 * s, 3.2 * s, '#f2edf7');
      // Twin curved fool's cap horns
      for (let i = 0; i <= Math.ceil(4.2 * s); i++) {
        const t = i / (4.2 * s);
        const hx = Math.floor(cx - 1.2 * s - t * 4.4 * s);
        const hy = Math.floor(cy - 4.0 * s - Math.sin(t * Math.PI * 0.85) * 2.4 * s + t * 2.0 * s + bob);
        grid.set(hx, hy, base);
        grid.set(hx, hy + 1, base);
        // Mirror right side with accent color
        const rx = size - 1 - hx;
        grid.set(rx, hy, trim);
        grid.set(rx, hy + 1, trim);
      }
      // Jingle bells on cap tips
      grid.fillEllipse(cx - 5.6 * s, cy - 2.4 * s + bob + (f ? -1 : 1), 1.1 * s, 1.1 * s, '#ffd84d');
      grid.fillEllipse(cx + 5.6 * s, cy - 2.4 * s + bob + (f ? 1 : -1), 1.1 * s, 1.1 * s, '#ffd84d');
      // Ruffled collar
      for (let rx = Math.floor(cx - 4.6 * s); rx <= Math.ceil(cx + 4.6 * s); rx++) {
        const ruff = Math.abs(rx) % 2 === 0 ? 1 : 0;
        grid.set(rx, Math.floor(cy + 1.8 * s + ruff + bob), ruff ? '#ffd84d' : trim);
      }
      // Torso diamond tunic
      grid.fillRect(Math.floor(cx - 3.8 * s), Math.floor(cy + 2.6 * s + bob), Math.ceil(7.6 * s), Math.ceil(3.4 * s), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Grinning mask eyes & wide smile
      grid.setSym(Math.floor(cx - 1.4 * s), Math.floor(cy - 2.0 * s + bob), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.4 * s), Math.floor(cy - 2.0 * s + bob - 0.5), eyeColor);
      for (let gx = -2; gx <= 2; gx++) {
        const smileY = Math.floor(cy - 0.2 * s - Math.abs(gx) * 0.35 + bob);
        grid.set(Math.round(cx + gx * s), smileY, '#ff2e63');
      }
      break;
    }

    case 'oni': {
      // Wild mane hair framing head
      grid.fillEllipse(cx, cy - 2.2 * s + bob, 4.8 * s, 4.2 * s, shadow);
      // Face / broad demon torso
      grid.fillEllipse(cx, cy - 1.2 * s + bob, 3.8 * s, 3.4 * s, base);
      grid.fillRect(Math.floor(cx - 4.4 * s), Math.floor(cy + 1.4 * s + bob), Math.ceil(8.8 * s), Math.ceil(4.2 * s), base);
      // Iron kanabo club held vertically on right side
      const clubY = Math.floor(cy - 4.0 * s + (f === 1 ? -1 : 1));
      grid.fillRect(Math.ceil(cx + 4.8 * s), clubY, Math.ceil(2.0 * s), Math.ceil(8.5 * s), '#3a3447');
      // Club studs
      for (let sy = 1; sy <= 6; sy += 2) {
        grid.set(Math.ceil(cx + 4.6 * s), clubY + Math.round(sy * s), '#cbd5e1');
        grid.set(Math.ceil(cx + 6.6 * s), clubY + Math.round(sy * s), '#cbd5e1');
      }
      // Curling demon horns
      for (let i = 0; i <= Math.ceil(3.0 * s); i++) {
        grid.setSym(Math.floor(cx - 2.2 * s - i * 0.4), Math.floor(cy - 4.6 * s - i * 0.7 + bob), '#fff3b0');
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing eyes & fierce brow
      const ey = Math.floor(cy - 1.8 * s + bob);
      grid.fillRect(Math.floor(cx - 2.4 * s), ey, Math.max(1, Math.round(1.5 * s)), Math.max(1, Math.round(1.1 * s)), eyeColor);
      grid.fillRect(Math.ceil(cx + 0.9 * s), ey, Math.max(1, Math.round(1.5 * s)), Math.max(1, Math.round(1.1 * s)), eyeColor);
      // Mouth & tusks/fangs
      grid.fillRect(Math.floor(cx - 2.2 * s), Math.floor(cy + 0.2 * s + bob), Math.ceil(4.4 * s), Math.max(1, Math.round(1.0 * s)), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.6 * s), Math.floor(cy - 0.1 * s + bob), '#ffffff');
      // Tiger-stripe loin belt
      grid.fillRect(Math.floor(cx - 4.4 * s), Math.floor(cy + 4.0 * s + bob), Math.ceil(8.8 * s), Math.max(1, Math.round(1.2 * s)), '#ffd84d');
      break;
    }

    case 'phoenix': {
      const flap = f === 1 ? -1.8 * s : 0.8 * s;
      // Swept fiery wings
      for (let dx = 2; dx <= Math.floor(7.0 * s); dx++) {
        const t = dx / (7.0 * s);
        const topY = Math.floor(cy - 2.6 * s + flap * t - t * 2.2 * s);
        const botY = Math.floor(cy + 1.8 * s + flap * t * 0.3 - t * 1.4 * s);
        for (let y = topY; y <= botY; y++) {
          const flameCol = t > 0.72 ? '#fff380' : t > 0.42 ? '#ff7b29' : base;
          grid.setSym(Math.floor(cx - dx), y, flameCol);
        }
      }
      // Ember tail feathers streaming down
      for (let i = 0; i <= Math.ceil(4.8 * s); i++) {
        const sway = (i + f) % 2 === 0 ? 0 : 1;
        grid.set(Math.round(cx), Math.floor(cy + 2.0 * s + i), i > 3 * s ? '#fff380' : '#ff5a1f');
        grid.set(Math.floor(cx - 1.6 * s - sway * 0.5), Math.floor(cy + 2.2 * s + i * 0.85), '#ff7b29');
        grid.set(Math.ceil(cx + 1.6 * s + sway * 0.5), Math.floor(cy + 2.2 * s + i * 0.85), '#ff7b29');
      }
      // Central bird body & head
      grid.fillEllipse(cx, cy + 0.4 * s + bob, 2.6 * s, 3.0 * s, base);
      grid.fillEllipse(cx, cy - 2.8 * s + bob, 2.2 * s, 2.1 * s, base);
      // Flaming crest
      grid.set(Math.round(cx), Math.floor(cy - 5.6 * s + bob), '#fff380');
      grid.set(Math.round(cx - 1), Math.floor(cy - 4.8 * s + bob), '#ff7b29');
      grid.set(Math.round(cx + 1), Math.floor(cy - 4.8 * s + bob), '#ff7b29');
      grid.applyShading(base, shadow, highlight, dither);
      // Bright eyes & golden beak
      grid.setSym(Math.floor(cx - 1.0 * s), Math.floor(cy - 2.9 * s + bob), eyeColor);
      grid.set(Math.round(cx), Math.floor(cy - 1.8 * s + bob), '#ffd84d');
      break;
    }

    case 'kraken': {
      // Bulbous mantle dome
      grid.fillEllipse(cx, cy - 1.8 * s + bob, 4.6 * s, 4.4 * s, base);
      // Side fins on mantle
      grid.fillEllipse(cx - 4.8 * s, cy - 3.6 * s + bob, 1.4 * s, 1.8 * s, base);
      grid.fillEllipse(cx + 4.8 * s, cy - 3.6 * s + bob, 1.4 * s, 1.8 * s, base);
      // Curling tentacles radiating downward
      const tentCount = 6;
      for (let t = 0; t < tentCount; t++) {
        const baseX = cx + ((t - (tentCount - 1) / 2) * 1.9 * s);
        for (let step = 0; step <= Math.ceil(5.2 * s); step++) {
          const u = step / (5.2 * s);
          const wave = Math.sin(u * Math.PI * 1.8 + t * 0.9 + f * 1.5) * 1.1 * s;
          const tx = Math.round(baseX + wave);
          const ty = Math.floor(cy + 1.5 * s + step);
          grid.set(tx, ty, step > 3.5 * s ? shadow : base);
          if (size >= 20 && step < 3 * s) {
            grid.set(tx + 1, ty, base);
          }
        }
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing mantle spots
      grid.setSym(Math.floor(cx - 2.4 * s), Math.floor(cy - 3.8 * s + bob), highlight);
      // Large hypnotic eyes
      const eyeY = Math.floor(cy - 0.5 * s + bob);
      grid.fillEllipse(cx - 1.8 * s, eyeY, 1.3 * s, 1.3 * s, '#fff380');
      grid.fillEllipse(cx + 1.8 * s, eyeY, 1.3 * s, 1.3 * s, '#fff380');
      grid.set(Math.floor(cx - 1.8 * s), eyeY, OUTLINE_COLOR);
      grid.set(Math.ceil(cx + 1.8 * s), eyeY, OUTLINE_COLOR);
      break;
    }

    case 'clockwork': {
      // Brass outer gear teeth
      const gearR = 4.6 * s;
      const toothStep = Math.PI / 4;
      for (let i = 0; i < 8; i++) {
        const ang = i * toothStep + (f === 1 ? Math.PI / 8 : 0);
        const tx = Math.round(cx + Math.cos(ang) * (gearR + 1.1 * s));
        const ty = Math.round(cy + Math.sin(ang) * (gearR + 1.1 * s));
        grid.fillRect(tx - 1, ty - 1, Math.max(2, Math.round(1.6 * s)), Math.max(2, Math.round(1.6 * s)), '#d4a64a');
      }
      // Winding key at top
      const kw = Math.ceil(3.6 * s);
      grid.fillRect(Math.floor(cx - 0.5 * s), Math.floor(cy - 6.6 * s + bob), Math.max(1, Math.round(1.0 * s)), Math.ceil(2.2 * s), '#ffd84d');
      grid.fillRect(Math.floor(cx - kw / 2), Math.floor(cy - 7.0 * s + bob), kw, Math.max(1, Math.round(1.2 * s)), '#ffd84d');
      // Brass clock face body
      grid.fillEllipse(cx, cy, gearR, gearR, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Inner dark dial
      grid.fillEllipse(cx, cy, 3.0 * s, 3.0 * s, OUTLINE_COLOR);
      // Clock hands
      grid.set(Math.round(cx), Math.floor(cy - 1.5 * s), '#ffd84d');
      grid.set(Math.round(cx), Math.floor(cy - 0.8 * s), '#ffd84d');
      grid.set(Math.round(cx + (f ? 1.5 : -1.5) * s), Math.floor(cy + 0.5 * s), '#42f5e6');
      // Pendulum glowing eyes
      grid.setSym(Math.floor(cx - 1.4 * s), Math.floor(cy - 0.6 * s), eyeColor);
      grid.set(Math.round(cx), Math.round(cy), '#ffffff');
      break;
    }

    case 'sphinx': {
      // Outstretched lion paws on base
      const pawShift = f === 1 ? 0 : 0.4 * s;
      grid.fillRect(Math.floor(cx - 5.6 * s), Math.floor(cy + 3.6 * s), Math.ceil(3.4 * s), Math.ceil(2.0 * s), base);
      grid.fillRect(Math.ceil(cx + 2.2 * s), Math.floor(cy + 3.6 * s), Math.ceil(3.4 * s), Math.ceil(2.0 * s), base);
      // Seated lion haunches & torso
      grid.fillRect(Math.floor(cx - 4.4 * s), Math.floor(cy + 1.0 * s + bob * 0.5), Math.ceil(8.8 * s), Math.ceil(4.4 * s), base);
      // Wide striped nemes headdress wings flanking head
      grid.fillRect(Math.floor(cx - 5.0 * s), Math.floor(cy - 3.6 * s + bob), Math.ceil(10.0 * s), Math.ceil(4.6 * s), '#d4a64a');
      for (let sy = Math.floor(cy - 3.0 * s); sy <= Math.floor(cy + 0.6 * s); sy += Math.max(2, Math.round(1.6 * s))) {
        grid.fillRect(Math.floor(cx - 5.0 * s), sy + bob, Math.ceil(10.0 * s), 1, '#2a4d8f');
      }
      // Crown of headdress
      grid.fillEllipse(cx, cy - 3.4 * s + bob, 3.6 * s, 2.2 * s, '#ffd84d');
      // Sculpted face inside headdress
      grid.fillEllipse(cx, cy - 1.2 * s + bob, 2.6 * s, 2.8 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Golden uraeus cobra crest on brow
      grid.set(Math.round(cx), Math.floor(cy - 4.6 * s + bob), '#fff380');
      grid.set(Math.round(cx), Math.floor(cy - 3.6 * s + bob), '#ffd84d');
      // Claw lines on paws
      grid.set(Math.floor(cx - 4.8 * s), Math.floor(cy + 5.0 * s), shadow);
      grid.set(Math.floor(cx - 3.6 * s), Math.floor(cy + 5.0 * s), shadow);
      grid.set(Math.ceil(cx + 3.4 * s), Math.floor(cy + 5.0 * s), shadow);
      grid.set(Math.ceil(cx + 4.6 * s), Math.floor(cy + 5.0 * s), shadow);
      // Glowing desert eyes & goatee beard
      const ey = Math.floor(cy - 1.6 * s + bob);
      grid.setSym(Math.floor(cx - 1.1 * s), ey, eyeColor);
      grid.fillRect(Math.floor(cx - 0.6 * s), Math.floor(cy + 0.6 * s + bob + pawShift * 0.2), Math.max(1, Math.round(1.2 * s)), Math.ceil(2.0 * s), '#2a4d8f');
      grid.set(Math.round(cx), Math.floor(cy + 2.2 * s + bob), '#ffd84d');
      break;
    }

    case 'hydra': {
      // Scaled coiled lower body
      grid.fillEllipse(cx, cy + 3.2 * s, 5.2 * s, 2.6 * s, base);
      grid.fillEllipse(cx, cy + 2.2 * s, 3.8 * s, 2.0 * s, base);
      // Three arching serpentine necks
      const neckDefs = [
        { ox: -4.4, sway: f === 1 ? -0.6 : 0.4, h: 4.8 },
        { ox: 0.0, sway: f === 1 ? 0.4 : -0.4, h: 5.8 },
        { ox: 4.4, sway: f === 1 ? 0.6 : -0.4, h: 4.6 },
      ];
      for (const nd of neckDefs) {
        const steps = Math.ceil(6 * s);
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const nx = cx + (nd.ox * t + Math.sin(t * Math.PI) * nd.sway) * s;
          const ny = cy + 1.8 * s - t * nd.h * s;
          const nr = (1.1 + (1 - t) * 0.35) * s;
          grid.fillEllipse(nx, ny, nr, nr * 0.9, base);
        }
        // Head at tip
        const hx = cx + nd.ox * s;
        const hy = cy + 1.8 * s - nd.h * s;
        grid.fillEllipse(hx, hy, 1.8 * s, 1.4 * s, base);
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Scale belly stripes on coil
      for (let sx = -3; sx <= 3; sx += 2) {
        grid.set(Math.round(cx + sx * s), Math.floor(cy + 3.6 * s), highlight);
      }
      // Glowing eyes & twin fangs on each head
      for (const nd of neckDefs) {
        const hx = cx + nd.ox * s;
        const hy = cy + 1.8 * s - nd.h * s;
        grid.set(Math.round(hx - 0.6 * s), Math.round(hy - 0.3 * s), eyeColor);
        grid.set(Math.round(hx + 0.6 * s), Math.round(hy - 0.3 * s), eyeColor);
        grid.set(Math.round(hx - 0.6 * s), Math.round(hy + 1.1 * s), '#ffffff');
        grid.set(Math.round(hx + 0.6 * s), Math.round(hy + 1.1 * s), '#ffffff');
      }
      break;
    }

    case 'vampire': {
      // High popped bat-wing cape collar flaring out behind head
      const capeFlare = f === 1 ? 0.5 * s : 0;
      for (let y = Math.floor(cy - 4.8 * s); y <= Math.floor(cy + 5.6 * s); y++) {
        const t = (y - (cy - 4.8 * s)) / (10.4 * s);
        const halfW = t < 0.35
          ? (3.2 + (0.35 - t) * 7.5) * s + capeFlare
          : (2.8 + (t - 0.35) * 5.0) * s;
        for (let x = -Math.round(halfW); x <= Math.round(halfW); x++) {
          if (y > cy + 4.4 * s && (Math.abs(x) + f) % 2 === 1) continue;
          const isLining = Math.abs(x) < Math.round(halfW) - 1 && t < 0.42;
          grid.set(Math.round(cx + x), y + bob, isLining ? '#7a1632' : shadow);
        }
      }
      // Pale aristocratic head
      grid.fillEllipse(cx, cy - 2.0 * s + bob, 2.7 * s, 2.9 * s, '#ede6f2');
      // Slicked dark widow's peak crest
      grid.fillEllipse(cx, cy - 3.8 * s + bob, 2.9 * s, 1.5 * s, OUTLINE_COLOR);
      grid.set(Math.round(cx), Math.floor(cy - 2.8 * s + bob), OUTLINE_COLOR);
      // Formal chest tunic
      grid.fillRect(Math.floor(cx - 2.4 * s), Math.floor(cy + 0.8 * s + bob), Math.ceil(4.8 * s), Math.ceil(4.2 * s), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Crimson medallion / cravat
      grid.set(Math.round(cx), Math.floor(cy + 1.4 * s + bob), '#ff2e63');
      grid.set(Math.round(cx), Math.floor(cy + 2.4 * s + bob), trim);
      // Glowing crimson eyes & white fangs
      const ey = Math.floor(cy - 1.8 * s + bob);
      grid.setSym(Math.floor(cx - 1.1 * s), ey, '#ff2e63');
      grid.setSym(Math.floor(cx - 0.8 * s), Math.floor(cy - 0.2 * s + bob), '#ffffff');
      break;
    }

    case 'reaper': {
      // Curved crescent scythe behind/right
      const scytheTilt = f === 1 ? -1 : 0;
      for (let i = 0; i <= Math.ceil(11 * s); i++) {
        grid.set(Math.ceil(cx + 4.4 * s), Math.floor(cy - 5.2 * s + i + scytheTilt), '#6b5b73');
      }
      // Crescent blade arcing left from top of pole
      for (let dx = 0; dx <= Math.ceil(6.4 * s); dx++) {
        const t = dx / (6.4 * s);
        const by = Math.floor(cy - 5.6 * s - Math.sin(t * Math.PI) * 1.4 * s + t * 2.4 * s + scytheTilt);
        grid.set(Math.ceil(cx + 4.4 * s - dx), by, '#dce9f5');
        if (t < 0.72) {
          grid.set(Math.ceil(cx + 4.4 * s - dx), by + 1, '#9ab3cc');
        }
      }
      // Deep hooded cloak
      grid.fillEllipse(cx - 0.4 * s, cy - 2.2 * s + bob, 3.8 * s, 3.8 * s, base);
      // Tattered floating shroud
      for (let y = Math.floor(cy - 0.4 * s); y <= Math.floor(cy + 5.8 * s); y++) {
        const t = (y - (cy - 0.4 * s)) / (6.2 * s);
        const halfW = Math.round((3.4 + t * 2.0) * s);
        for (let x = -halfW; x <= halfW; x++) {
          if (y > cy + 4.2 * s && (Math.abs(x) + f) % 2 === 1) continue;
          grid.set(Math.round(cx - 0.4 * s + x), y + bob, base);
        }
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Shadowed hood void & glowing skull face
      grid.fillEllipse(cx - 0.4 * s, cy - 2.0 * s + bob, 2.5 * s, 2.6 * s, OUTLINE_COLOR);
      grid.fillEllipse(cx - 0.4 * s, cy - 1.8 * s + bob, 1.8 * s, 2.0 * s, '#ebe6f0');
      // Hollow sockets + piercing soul eyes
      grid.set(Math.floor(cx - 1.3 * s), Math.floor(cy - 2.0 * s + bob), OUTLINE_COLOR);
      grid.set(Math.ceil(cx + 0.5 * s), Math.floor(cy - 2.0 * s + bob), OUTLINE_COLOR);
      grid.set(Math.floor(cx - 1.3 * s), Math.floor(cy - 2.0 * s + bob), eyeColor);
      grid.set(Math.ceil(cx + 0.5 * s), Math.floor(cy - 2.0 * s + bob), eyeColor);
      grid.set(Math.round(cx - 0.4 * s), Math.floor(cy - 0.7 * s + bob), OUTLINE_COLOR);
      break;
    }

    case 'gargoyle': {
      // Stone pedestal base
      grid.fillRect(Math.floor(cx - 4.8 * s), Math.floor(cy + 3.8 * s), Math.ceil(9.6 * s), Math.ceil(2.2 * s), shadow);
      grid.fillRect(Math.floor(cx - 4.0 * s), Math.floor(cy + 3.4 * s), Math.ceil(8.0 * s), Math.max(1, Math.round(0.9 * s)), highlight);
      // Crouched stone bat wings rising symmetrically
      const wingLift = f === 1 ? -1.0 * s : 0.4 * s;
      for (let dx = 2; dx <= Math.floor(6.4 * s); dx++) {
        const t = dx / (6.4 * s);
        const topY = Math.floor(cy - 5.2 * s + wingLift * t + (t - 0.4) * (t - 0.4) * 5 * s);
        const botY = Math.floor(cy + 1.2 * s - t * 2.2 * s);
        for (let y = topY; y <= botY; y++) {
          if (y === botY && dx % 2 === 1) continue;
          grid.setSym(Math.floor(cx - dx), y + bob * 0.5, base);
        }
      }
      // Crouched gargoyle body & knees
      grid.fillEllipse(cx, cy + 0.6 * s + bob * 0.5, 3.2 * s, 3.0 * s, base);
      // Horned brow head
      grid.fillEllipse(cx, cy - 2.4 * s + bob * 0.5, 2.4 * s, 2.2 * s, base);
      grid.setSym(Math.floor(cx - 2.0 * s), Math.floor(cy - 4.6 * s + bob * 0.5), highlight);
      grid.setSym(Math.floor(cx - 2.6 * s), Math.floor(cy - 5.4 * s + bob * 0.5), highlight);
      grid.applyShading(base, shadow, highlight, dither);
      // Perched claws gripping pedestal edge
      grid.setSym(Math.floor(cx - 2.6 * s), Math.floor(cy + 3.4 * s), highlight);
      grid.setSym(Math.floor(cx - 1.6 * s), Math.floor(cy + 3.8 * s), highlight);
      // Glowing stone eyes
      grid.setSym(Math.floor(cx - 1.0 * s), Math.floor(cy - 2.5 * s + bob * 0.5), eyeColor);
      break;
    }

    case 'scarecrow': {
      // Wooden crossbeam pole & outstretched arms
      grid.fillRect(Math.floor(cx - 0.7 * s), Math.floor(cy - 4.0 * s), Math.max(1, Math.round(1.4 * s)), Math.ceil(10.0 * s), '#6e4726');
      const armY = Math.floor(cy + 0.2 * s + bob * 0.5);
      grid.fillRect(Math.floor(cx - 6.4 * s), armY, Math.ceil(12.8 * s), Math.max(1, Math.round(1.2 * s)), '#6e4726');
      // Draped ragged coat sleeves
      grid.fillRect(Math.floor(cx - 5.0 * s), armY, Math.ceil(10.0 * s), Math.ceil(2.6 * s), base);
      // Tattered torso coat
      grid.fillRect(Math.floor(cx - 2.8 * s), armY, Math.ceil(5.6 * s), Math.ceil(4.4 * s), base);
      // Straw cuffs poking out of sleeves
      grid.setSym(Math.floor(cx - 5.8 * s), armY + Math.max(1, Math.round(1.2 * s + f * 0.5)), '#e8c958');
      grid.setSym(Math.floor(cx - 5.4 * s), armY + Math.max(1, Math.round(2.0 * s)), '#e8c958');
      // Burlap sack head
      grid.fillEllipse(cx, cy - 2.2 * s + bob, 2.8 * s, 2.8 * s, '#c4a168');
      // Wide pointy straw hat
      grid.fillRect(Math.floor(cx - 5.4 * s), Math.floor(cy - 4.4 * s + bob), Math.ceil(10.8 * s), Math.max(1, Math.round(1.2 * s)), '#d9a841');
      grid.fillEllipse(cx, cy - 5.2 * s + bob, 2.6 * s, 2.0 * s, '#b8862b');
      grid.fillRect(Math.floor(cx - 2.6 * s), Math.floor(cy - 4.6 * s + bob), Math.ceil(5.2 * s), Math.max(1, Math.round(0.8 * s)), trim);
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing stitched eyes & stitched grin
      const ey = Math.floor(cy - 2.4 * s + bob);
      grid.setSym(Math.floor(cx - 1.1 * s), ey, eyeColor);
      for (let gx = -1; gx <= 1; gx++) {
        grid.set(Math.round(cx + gx * s), Math.floor(cy - 0.8 * s + bob), OUTLINE_COLOR);
      }
      grid.set(Math.round(cx - 1.6 * s), Math.floor(cy - 1.1 * s + bob), OUTLINE_COLOR);
      grid.set(Math.round(cx + 1.6 * s), Math.floor(cy - 1.1 * s + bob), OUTLINE_COLOR);
      break;
    }

    case 'valkyrie': {
      // Golden spear/lance held upright on right side
      const lanceShift = f === 1 ? -1 : 0;
      for (let y = Math.floor(cy - 6.6 * s); y <= Math.floor(cy + 5.8 * s); y++) {
        grid.set(Math.ceil(cx + 4.8 * s), y + lanceShift, '#ffd84d');
      }
      grid.fillRect(Math.ceil(cx + 4.4 * s), Math.floor(cy - 6.8 * s + lanceShift), Math.max(2, Math.round(1.5 * s)), Math.ceil(2.4 * s), '#e8f5ff');
      // Swept battle wings behind shoulders
      const wingLift = f === 1 ? -1.4 * s : 0.6 * s;
      for (let dx = 2; dx <= Math.floor(6.2 * s); dx++) {
        const t = dx / (6.2 * s);
        const topY = Math.floor(cy - 3.6 * s + wingLift * t);
        const botY = Math.floor(cy + 1.6 * s - t * 2.2 * s);
        for (let y = topY; y <= botY; y++) {
          if (y === botY && dx % 2 === 1) continue;
          grid.setSym(Math.floor(cx - dx), y + bob, dx > 3.6 * s ? '#eef4ff' : highlight);
        }
      }
      // Armored Valkyrie cuirass & skirt
      grid.fillRect(Math.floor(cx - 3.0 * s), Math.floor(cy + 0.4 * s + bob), Math.ceil(6.0 * s), Math.ceil(4.8 * s), base);
      // Helmet dome + winged helm crests
      grid.fillEllipse(cx, cy - 2.4 * s + bob, 2.8 * s, 2.6 * s, base);
      for (let i = 0; i <= Math.ceil(2.8 * s); i++) {
        grid.setSym(Math.floor(cx - 2.4 * s - i * 0.7), Math.floor(cy - 3.4 * s - i * 0.6 + bob), '#fff6cc');
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Golden chest trim & visor eyes
      grid.fillRect(Math.floor(cx - 2.4 * s), Math.floor(cy + 1.2 * s + bob), Math.ceil(4.8 * s), Math.max(1, Math.round(0.9 * s)), '#ffd84d');
      grid.fillRect(Math.floor(cx - 2.0 * s), Math.floor(cy - 2.4 * s + bob), Math.ceil(4.0 * s), Math.max(1, Math.round(1.2 * s)), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy - 2.2 * s + bob), eyeColor);
      break;
    }

    case 'ufo': {
      // Glowing tractor-beam cone under saucer
      const beamTop = Math.floor(cy + 2.2 * s + bob);
      const beamBot = size - 1;
      for (let y = beamTop; y <= beamBot; y++) {
        const t = (y - beamTop) / Math.max(1, beamBot - beamTop);
        const halfW = Math.round((1.6 + t * 2.8) * s);
        for (let x = -halfW; x <= halfW; x++) {
          if ((x + y + f) % 2 === 0 || t < 0.35) {
            grid.set(Math.round(cx + x), y, t < 0.45 ? '#aefaff' : eyeColor);
          }
        }
      }
      // Glass dome cockpit
      grid.fillEllipse(cx, cy - 1.8 * s + bob, 3.4 * s, 3.0 * s, '#9ef0ff');
      // Classic metallic saucer disc
      grid.fillEllipse(cx, cy + 0.6 * s + bob, 6.4 * s, 2.4 * s, base);
      grid.fillEllipse(cx, cy + 1.2 * s + bob, 4.4 * s, 1.4 * s, shadow);
      grid.applyShading(base, shadow, highlight, dither);
      // Specular gleam on glass dome
      grid.set(Math.floor(cx - 1.6 * s), Math.floor(cy - 3.0 * s + bob), '#ffffff');
      grid.set(Math.floor(cx - 0.8 * s), Math.floor(cy - 3.6 * s + bob), '#ffffff');
      // Alien silhouette eyes inside dome
      grid.setSym(Math.floor(cx - 1.2 * s), Math.floor(cy - 1.6 * s + bob), OUTLINE_COLOR);
      // Spinning rim lights alternating per frame
      for (let lx = -4; lx <= 4; lx += 2) {
        const isLit = ((lx / 2 + f) & 1) === 0;
        grid.set(Math.round(cx + lx * s), Math.floor(cy + 0.8 * s + bob), isLit ? '#ffd84d' : '#ff4d9a');
      }
      break;
    }

    case 'minotaur': {
      // Battle axe held on the right side
      const axeShift = f === 1 ? -1 : 0;
      const axeX = Math.min(size - 2, Math.ceil(cx + 5.2 * s));
      for (let y = Math.floor(cy - 5.2 * s); y <= Math.floor(cy + 5.8 * s); y++) {
        grid.set(axeX, y + axeShift, '#6e4726');
      }
      // Crescent axe blade
      for (let dy = -2.2 * s; dy <= 1.6 * s; dy++) {
        const bladeY = Math.floor(cy - 3.6 * s + dy + axeShift);
        const reach = Math.round((1.8 - Math.abs(dy + 0.3 * s) / (2.2 * s)) * 1.4 * s);
        for (let dx = -1; dx >= -Math.max(1, reach); dx--) {
          grid.set(axeX + dx, bladeY, dx === -Math.max(1, reach) ? '#f0f7ff' : '#a8b8cc');
        }
      }
      // Heavy legs & hooves
      const stomp = f === 1 ? 0.5 * s : 0;
      grid.fillRect(Math.floor(cx - 3.2 * s), Math.floor(cy + 2.6 * s), Math.max(2, Math.round(2.0 * s)), Math.ceil(2.8 * s + stomp), base);
      grid.fillRect(Math.floor(cx + 1.2 * s), Math.floor(cy + 2.6 * s), Math.max(2, Math.round(2.0 * s)), Math.ceil(3.2 * s - stomp * 0.5), base);
      grid.fillRect(Math.floor(cx - 3.2 * s), Math.floor(cy + 5.0 * s), Math.max(2, Math.round(2.0 * s)), Math.max(1, Math.round(1.0 * s)), '#2e2226');
      grid.fillRect(Math.floor(cx + 1.2 * s), Math.floor(cy + 5.0 * s), Math.max(2, Math.round(2.0 * s)), Math.max(1, Math.round(1.0 * s)), '#2e2226');
      // Broad muscular chest & shoulders
      grid.fillEllipse(cx - 0.3 * s, cy + 0.6 * s + bob * 0.5, 4.8 * s, 3.2 * s, base);
      grid.fillEllipse(cx - 0.3 * s, cy - 0.4 * s + bob * 0.5, 5.2 * s, 2.2 * s, base);
      // Massive curved bull horns
      for (let i = 0; i <= Math.ceil(4.2 * s); i++) {
        const t = i / (4.2 * s);
        const hx = Math.floor(cx - 2.0 * s - i * 0.95);
        const hy = Math.floor(cy - 3.2 * s - Math.pow(t, 1.8) * 3.0 * s + bob);
        const hornColor = t > 0.72 ? '#fff6e0' : '#d6c39c';
        grid.setSym(hx, hy, hornColor);
        if (t < 0.65) {
          grid.setSym(hx, hy + 1, '#b8a278');
        }
      }
      // Bull head & brow
      grid.fillEllipse(cx, cy - 2.4 * s + bob, 3.0 * s, 2.8 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Snorting snout & brass nose ring
      grid.fillEllipse(cx, cy - 1.2 * s + bob, 2.1 * s, 1.4 * s, mixColor(base, '#d9b99b', 0.45));
      grid.setSym(Math.floor(cx - 0.8 * s), Math.floor(cy - 1.3 * s + bob), OUTLINE_COLOR);
      grid.set(Math.round(cx), Math.floor(cy - 0.3 * s + bob), '#ffd84d');
      grid.set(Math.round(cx - 0.6 * s), Math.floor(cy - 0.6 * s + bob), '#ffd84d');
      grid.set(Math.round(cx + 0.6 * s), Math.floor(cy - 0.6 * s + bob), '#ffd84d');
      // Animated snort steam puff
      if (f === 1) {
        grid.setSym(Math.floor(cx - 2.2 * s), Math.floor(cy - 0.8 * s + bob), '#f2f7ff');
        grid.setSym(Math.floor(cx - 2.8 * s), Math.floor(cy - 1.4 * s + bob), '#c9d8e8');
      }
      // Glowing fierce eyes
      grid.setSym(Math.floor(cx - 1.3 * s), Math.floor(cy - 2.8 * s + bob), eyeColor);
      break;
    }

    case 'cerberus': {
      // Ember mane flickering behind the three heads
      for (let i = -5; i <= 5; i++) {
        const ang = i * 0.28;
        const flare = ((i + f) & 1) === 0 ? 1.1 * s : 0.2 * s;
        const mx = Math.round(cx + Math.sin(ang) * (5.2 * s + flare * 0.5));
        const my = Math.round(cy - 1.0 * s - Math.cos(ang) * (3.6 * s + flare) + bob * 0.5);
        grid.set(mx, my, (i + f) % 2 === 0 ? '#ff6a26' : '#ffd84d');
      }
      // Muscular beast body & legs
      grid.fillEllipse(cx, cy + 2.2 * s + bob * 0.4, 4.8 * s, 3.0 * s, base);
      grid.fillRect(Math.floor(cx - 3.6 * s), Math.floor(cy + 3.4 * s), Math.max(2, Math.round(1.8 * s)), Math.ceil(2.6 * s - f * 0.5), base);
      grid.fillRect(Math.floor(cx + 1.8 * s), Math.floor(cy + 3.4 * s), Math.max(2, Math.round(1.8 * s)), Math.ceil(2.6 * s + f * 0.5), base);
      // Spiked iron collar across chest
      const collarY = Math.floor(cy + 0.6 * s + bob * 0.5);
      grid.fillRect(Math.floor(cx - 4.4 * s), collarY, Math.ceil(8.8 * s), Math.max(1, Math.round(1.2 * s)), '#2e2538');
      for (let sx = -3; sx <= 3; sx += 2) {
        grid.set(Math.round(cx + sx * s), collarY + Math.max(1, Math.round(0.8 * s)), '#e8f0f8');
      }
      // Side hound heads (left & right, symmetrical)
      const sideX = cx - 4.2 * s;
      const sideY = cy - 1.4 * s + (f === 1 ? -0.4 * s : 0.4 * s);
      grid.fillEllipse(sideX, sideY, 2.2 * s, 1.9 * s, base);
      grid.fillEllipse(size - 1 - sideX, sideY, 2.2 * s, 1.9 * s, base);
      // Pointed ears on side heads
      grid.setSym(Math.floor(sideX - 0.8 * s), Math.floor(sideY - 2.3 * s), base);
      grid.setSym(Math.floor(sideX + 0.8 * s), Math.floor(sideY - 2.0 * s), base);
      // Center hound head (larger & raised)
      const headY = cy - 3.0 * s + bob;
      grid.fillEllipse(cx, headY, 2.6 * s, 2.3 * s, base);
      grid.setSym(Math.floor(cx - 1.6 * s), Math.floor(headY - 2.6 * s), base);
      grid.setSym(Math.floor(cx - 1.4 * s), Math.floor(headY - 2.0 * s), base);
      grid.applyShading(base, shadow, highlight, dither);
      // Snarling fangs on all three heads
      grid.setSym(Math.floor(cx - 0.9 * s), Math.floor(headY + 1.3 * s), '#fff5e6');
      grid.set(Math.round(sideX), Math.floor(sideY + 1.1 * s), '#fff5e6');
      grid.set(Math.round(size - 1 - sideX), Math.floor(sideY + 1.1 * s), '#fff5e6');
      // Glowing eyes on all three heads
      grid.setSym(Math.floor(cx - 1.0 * s), Math.floor(headY - 0.3 * s), eyeColor);
      grid.setSym(Math.floor(sideX - 0.6 * s), Math.floor(sideY - 0.4 * s), eyeColor);
      break;
    }

    case 'djinn': {
      // Swirling smoke tail tapering down from waist
      const tailColor = mixColor(base, palette.highlight, 0.32);
      for (let y = Math.floor(cy + 1.6 * s); y <= size - 1; y++) {
        const t = (y - (cy + 1.6 * s)) / Math.max(1, size - 1 - (cy + 1.6 * s));
        const sway = Math.sin(t * 4.5 + f * Math.PI) * 1.6 * s;
        const halfW = Math.max(0.6, (1 - t * 0.85) * 3.0 * s);
        for (let dx = -Math.floor(halfW); dx <= Math.floor(halfW); dx++) {
          if (t > 0.6 && ((dx + y + f) & 1) === 1) continue;
          grid.set(Math.round(cx + sway + dx), y, t > 0.5 ? '#c6b8e8' : tailColor);
        }
      }
      // Spectral torso & glowing golden sash
      grid.fillEllipse(cx, cy - 0.2 * s + bob, 3.8 * s, 2.8 * s, base);
      grid.fillRect(Math.floor(cx - 2.4 * s), Math.floor(cy + 1.4 * s + bob), Math.ceil(4.8 * s), Math.max(1, Math.round(1.1 * s)), '#ffd84d');
      // Floating ornate golden bracers flanking body (counter-bobbing)
      const bracerY = cy + 0.2 * s - bob * 0.9;
      const bracerX = cx - 5.4 * s;
      grid.fillEllipse(bracerX, bracerY, 1.3 * s, 1.8 * s, '#ffd84d');
      grid.fillEllipse(size - 1 - bracerX, bracerY, 1.3 * s, 1.8 * s, '#ffd84d');
      grid.setSym(Math.floor(bracerX), Math.floor(bracerY), trim);
      // Head & ornate turban
      grid.fillEllipse(cx, cy - 3.2 * s + bob, 2.5 * s, 2.3 * s, base);
      grid.fillEllipse(cx, cy - 4.6 * s + bob, 3.0 * s, 1.7 * s, mixColor(trim, '#ffffff', 0.2));
      grid.applyShading(base, shadow, highlight, dither);
      // Blazing crown gem pulsing between frames
      const gemColor = f === 1 ? '#fff6a1' : '#ff4d9a';
      grid.set(Math.round(cx), Math.floor(cy - 5.2 * s + bob), gemColor);
      grid.set(Math.round(cx), Math.floor(cy - 4.4 * s + bob), gemColor);
      if (f === 1) {
        grid.setSym(Math.floor(cx - 0.9 * s), Math.floor(cy - 5.2 * s + bob), '#ff8cc2');
      }
      // Intense glowing eyes
      grid.setSym(Math.floor(cx - 1.0 * s), Math.floor(cy - 3.0 * s + bob), eyeColor);
      break;
    }

    case 'anubis': {
      // Ankh staff held vertically on right side
      const staffShift = f === 1 ? -1 : 0;
      const staffX = Math.min(size - 2, Math.ceil(cx + 4.8 * s));
      for (let y = Math.floor(cy - 3.6 * s); y <= Math.floor(cy + 6.0 * s); y++) {
        grid.set(staffX, y + staffShift, '#ffd84d');
      }
      // Ankh crossbar & loop at top
      grid.fillRect(Math.floor(staffX - 1.4 * s), Math.floor(cy - 3.6 * s + staffShift), Math.ceil(2.8 * s), Math.max(1, Math.round(0.9 * s)), '#ffd84d');
      grid.fillEllipse(staffX, cy - 5.2 * s + staffShift, 1.1 * s, 1.4 * s, '#fff6a1');
      grid.set(Math.round(staffX), Math.floor(cy - 5.2 * s + staffShift), null);
      // Slender legs & pleated kilt (shendyt)
      grid.fillRect(Math.floor(cx - 2.4 * s), Math.floor(cy + 3.0 * s), Math.max(1, Math.round(1.6 * s)), Math.ceil(3.0 * s), base);
      grid.fillRect(Math.floor(cx + 0.8 * s), Math.floor(cy + 3.0 * s), Math.max(1, Math.round(1.6 * s)), Math.ceil(3.0 * s), base);
      grid.fillRect(Math.floor(cx - 2.8 * s), Math.floor(cy + 1.4 * s + bob * 0.5), Math.ceil(5.6 * s), Math.ceil(2.4 * s), '#e8d6a8');
      grid.fillRect(Math.floor(cx - 0.5 * s), Math.floor(cy + 1.6 * s + bob * 0.5), Math.max(1, Math.round(1.0 * s)), Math.ceil(2.6 * s), '#ffd84d');
      // Torso & wide golden collar (usekh)
      grid.fillRect(Math.floor(cx - 2.8 * s), Math.floor(cy - 1.2 * s + bob * 0.5), Math.ceil(5.6 * s), Math.ceil(3.0 * s), base);
      grid.fillEllipse(cx, cy - 0.8 * s + bob * 0.5, 3.8 * s, 1.5 * s, '#ffd84d');
      grid.fillRect(Math.floor(cx - 2.8 * s), Math.floor(cy - 0.8 * s + bob * 0.5), Math.ceil(5.6 * s), Math.max(1, Math.round(0.7 * s)), '#3ad8ff');
      // Jackal head & elongated snout
      grid.fillEllipse(cx, cy - 2.8 * s + bob, 2.2 * s, 2.1 * s, base);
      grid.fillRect(Math.floor(cx - 1.0 * s), Math.floor(cy - 2.6 * s + bob), Math.ceil(2.0 * s), Math.ceil(2.0 * s), base);
      // Tall pointed jackal ears rising high
      for (let i = 0; i <= Math.ceil(3.6 * s); i++) {
        const earY = Math.floor(cy - 4.0 * s - i * 0.85 + bob);
        const earW = i < 1.8 * s ? 1 : 0;
        grid.setSym(Math.floor(cx - 1.6 * s), earY, base);
        if (earW > 0) {
          grid.setSym(Math.floor(cx - 2.2 * s), earY, base);
          grid.setSym(Math.floor(cx - 1.6 * s), earY, '#d9b85b');
        }
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing jackal eyes
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy - 2.9 * s + bob), eyeColor);
      break;
    }

    case 'cyclops': {
      // Heavy club held on the right side
      const clubShift = f === 1 ? -1.1 * s : 0;
      const clubX = Math.min(size - 2, Math.ceil(cx + 5.0 * s));
      grid.fillRect(Math.floor(clubX - 0.7 * s), Math.floor(cy - 0.6 * s + clubShift), Math.max(1, Math.round(1.3 * s)), Math.ceil(5.8 * s), '#5c3f28');
      grid.fillEllipse(clubX, cy - 2.2 * s + clubShift, 1.9 * s, 3.0 * s, '#7a5436');
      grid.set(Math.round(clubX - 1.0 * s), Math.floor(cy - 3.0 * s + clubShift), '#cfd8e3');
      grid.set(Math.round(clubX + 0.8 * s), Math.floor(cy - 1.4 * s + clubShift), '#cfd8e3');
      // Towering thick pillar legs
      grid.fillRect(Math.floor(cx - 3.6 * s), Math.floor(cy + 2.6 * s), Math.max(2, Math.round(2.4 * s)), Math.ceil(3.4 * s), base);
      grid.fillRect(Math.floor(cx + 0.6 * s), Math.floor(cy + 2.6 * s), Math.max(2, Math.round(2.4 * s)), Math.ceil(3.4 * s), base);
      // Towering hunched massive torso & asymmetrical shoulder
      grid.fillEllipse(cx - 0.6 * s, cy + 0.2 * s + bob * 0.5, 4.8 * s, 3.6 * s, base);
      grid.fillEllipse(cx - 2.2 * s, cy - 2.2 * s + bob * 0.5, 3.4 * s, 2.8 * s, base);
      // Heavy domed head tucked under hunch
      grid.fillEllipse(cx - 0.2 * s, cy - 2.8 * s + bob, 3.1 * s, 2.9 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Giant single blazing eye centered on brow
      const eyeX = cx - 0.2 * s;
      const eyeY = cy - 3.0 * s + bob;
      grid.fillEllipse(eyeX, eyeY, 2.0 * s, 1.6 * s, '#fff8d6');
      grid.fillEllipse(eyeX, eyeY, 1.1 * s, 1.1 * s, f === 1 ? '#ff5a26' : eyeColor);
      grid.set(Math.round(eyeX), Math.floor(eyeY), '#ffffff');
      // Heavy scowling brow & tusked grimace
      grid.fillRect(Math.floor(eyeX - 2.2 * s), Math.floor(eyeY - 1.8 * s), Math.ceil(4.4 * s), Math.max(1, Math.round(0.9 * s)), shadow);
      grid.fillRect(Math.floor(eyeX - 1.8 * s), Math.floor(cy - 0.6 * s + bob), Math.ceil(3.6 * s), Math.max(1, Math.round(0.9 * s)), OUTLINE_COLOR);
      grid.setSym(Math.floor(eyeX - 1.3 * s), Math.floor(cy - 0.8 * s + bob), '#fff5e6');
      break;
    }

    case 'chimera': {
      // Curled serpent tail arcing up on the right side
      const snakeBob = f === 1 ? -1 : 0;
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        const tx = Math.round(cx + 3.0 * s + Math.sin(t * Math.PI) * 2.8 * s);
        const ty = Math.round(cy + 3.0 * s - t * 6.4 * s + snakeBob * t);
        grid.fillEllipse(tx, ty, 0.9 * s, 0.9 * s, i % 2 === 0 ? '#58b86a' : '#337a45');
      }
      // Serpent head at tip of tail
      const shx = Math.round(cx + 4.4 * s);
      const shy = Math.round(cy - 3.6 * s + snakeBob);
      grid.fillEllipse(shx, shy, 1.3 * s, 1.0 * s, '#63cf77');
      grid.set(shx + 1, shy, '#ff4d4d');
      // Quadruped/rearing lion body & legs
      grid.fillEllipse(cx - 0.4 * s, cy + 1.8 * s + bob * 0.4, 4.2 * s, 2.8 * s, base);
      grid.fillRect(Math.floor(cx - 3.6 * s), Math.floor(cy + 3.2 * s), Math.max(1, Math.round(1.6 * s)), Math.ceil(2.8 * s), base);
      grid.fillRect(Math.floor(cx + 0.8 * s), Math.floor(cy + 3.2 * s), Math.max(1, Math.round(1.6 * s)), Math.ceil(2.8 * s), base);
      // Thick tufted lion mane
      const maneColor = '#d9822b';
      grid.fillEllipse(cx - 1.0 * s, cy - 1.6 * s + bob, 4.0 * s, 3.4 * s, maneColor);
      for (let a = 0; a < 8; a++) {
        const ang = (a * Math.PI) / 4 + f * 0.15;
        grid.set(
          Math.round(cx - 1.0 * s + Math.cos(ang) * 4.2 * s),
          Math.round(cy - 1.6 * s + Math.sin(ang) * 3.6 * s + bob),
          '#ffd066'
        );
      }
      // Swept curved goat horns rising from crown
      for (let i = 0; i <= Math.ceil(3.2 * s); i++) {
        const t = i / (3.2 * s);
        const hx = Math.floor(cx - 2.2 * s - i * 0.55);
        const hy = Math.floor(cy - 3.8 * s - Math.sin(t * Math.PI * 0.8) * 2.2 * s + bob);
        grid.set(hx, hy, '#e8dcc2');
        grid.set(Math.floor(cx + 0.6 * s + i * 0.55), hy, '#e8dcc2');
      }
      // Lion face inside mane
      grid.fillEllipse(cx - 1.0 * s, cy - 1.8 * s + bob, 2.3 * s, 2.2 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing eyes & nose
      grid.set(Math.floor(cx - 2.0 * s), Math.floor(cy - 2.0 * s + bob), eyeColor);
      grid.set(Math.floor(cx + 0.0 * s), Math.floor(cy - 2.0 * s + bob), eyeColor);
      grid.set(Math.floor(cx - 1.0 * s), Math.floor(cy - 1.0 * s + bob), OUTLINE_COLOR);
      break;
    }

    case 'mantis': {
      // Narrow segmented abdomen extending down behind thorax
      for (let i = 0; i < 4; i++) {
        const segY = cy + (1.6 + i * 1.2) * s + bob * 0.4;
        const segW = (1.8 - i * 0.25) * s;
        grid.fillEllipse(cx, segY, segW, 1.0 * s, base);
      }
      // Slender upright thorax
      grid.fillRect(Math.floor(cx - 1.1 * s), Math.floor(cy - 2.0 * s + bob), Math.ceil(2.2 * s), Math.ceil(3.8 * s), base);
      // Iconic serrated scythe forelegs flanking body
      const flex = f === 1 ? -0.9 * s : 0.4 * s;
      // Upper arm reaching outward
      for (let i = 0; i <= Math.ceil(3.0 * s); i++) {
        grid.setSym(Math.floor(cx - 1.4 * s - i * 0.85), Math.floor(cy - 1.0 * s - i * 0.35 + bob + flex * 0.4), base);
        grid.setSym(Math.floor(cx - 1.4 * s - i * 0.85), Math.floor(cy - 0.2 * s - i * 0.35 + bob + flex * 0.4), base);
      }
      // Sharp serrated scythe blade angling inward/downward
      for (let i = 0; i <= Math.ceil(4.2 * s); i++) {
        const bx = Math.floor(cx - 4.0 * s - (i < 2 * s ? i * 0.4 : (4.2 * s - i) * 0.3));
        const by = Math.floor(cy - 2.0 * s + i * 1.15 + bob + flex);
        grid.setSym(bx, by, i % 2 === 0 ? '#e8ffd6' : highlight);
        if (i % 2 === 0) {
          grid.setSym(bx + 1, by, '#ffffff');
        }
      }
      // Sweeping delicate antennae
      for (let i = 0; i <= Math.ceil(2.8 * s); i++) {
        grid.setSym(Math.floor(cx - 1.2 * s - i * 0.65), Math.floor(cy - 4.4 * s - i * 0.75 + bob), highlight);
      }
      // Crisp triangular mantis head (wide top, narrow chin)
      for (let dy = 0; dy <= Math.ceil(3.0 * s); dy++) {
        const t = dy / Math.max(1, 3.0 * s);
        const halfW = Math.round((2.6 - t * 2.0) * s);
        grid.fillRect(Math.floor(cx - halfW), Math.floor(cy - 4.4 * s + dy + bob), Math.max(1, halfW * 2 + 1), 1, base);
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Oversized glowing compound eyes on triangle corners
      grid.fillEllipse(cx - 2.2 * s, cy - 3.8 * s + bob, 1.0 * s, 1.0 * s, eyeColor);
      grid.fillEllipse(cx + 2.2 * s, cy - 3.8 * s + bob, 1.0 * s, 1.0 * s, eyeColor);
      break;
    }

    case 'beetle': {
      // Six jointed chitin legs radiating left & right (alternating lift on frame f)
      const legAnchors = [-0.6, 1.4, 3.4];
      for (let i = 0; i < 3; i++) {
        const ay = cy + legAnchors[i] * s;
        const lift = ((i + f) & 1) === 0 ? -0.8 * s : 0.6 * s;
        for (let step = 0; step <= Math.ceil(2.8 * s); step++) {
          const lx = Math.floor(cx - 3.6 * s - step * 0.8);
          const ly = Math.floor(ay + (step > 1.2 * s ? lift : -0.3 * s));
          grid.setSym(lx, ly, shadow);
        }
      }
      // Oversized curving rhino horn rising boldly above head
      for (let i = 0; i <= Math.ceil(4.4 * s); i++) {
        const t = i / (4.4 * s);
        const hy = Math.floor(cy - 2.8 * s - i * 0.95 + bob);
        const hw = Math.max(0.5, (1 - t * 0.72) * 1.4 * s);
        grid.fillEllipse(cx, hy, hw, 0.9 * s, t > 0.7 ? '#fff6e0' : '#d6c39c');
      }
      // Wide rounded iridescent curved carapace
      grid.fillEllipse(cx, cy + 1.4 * s + bob * 0.4, 4.4 * s, 4.2 * s, base);
      // Heavy armored pronotum / head
      grid.fillEllipse(cx, cy - 1.8 * s + bob * 0.5, 3.2 * s, 2.0 * s, shadow);
      grid.applyShading(base, shadow, highlight, dither);
      // Iridescent shimmer highlight band shifting per frame
      const sheenX = cx - (f === 1 ? 1.6 : 0.8) * s;
      grid.fillEllipse(sheenX, cy + 0.6 * s + bob * 0.4, 1.2 * s, 2.2 * s, '#66ffe0');
      // Center wing-case seam line down carapace
      for (let y = Math.floor(cy - 0.6 * s); y <= Math.floor(cy + 5.2 * s); y++) {
        grid.set(Math.round(cx), y, OUTLINE_COLOR);
      }
      // Small glowing eyes tucked under horn base
      grid.setSym(Math.floor(cx - 2.0 * s), Math.floor(cy - 2.0 * s + bob * 0.5), eyeColor);
      break;
    }

    case 'leviathan': {
      // Armored abyssal sea-wyrm curving in a bold S-coil with dorsal fins & glowing jaw
      const finWave = f === 1 ? -1 : 0;
      const segs = isBoss ? 15 : 11;
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const sx = cx + Math.sin(t * Math.PI * 1.9 + f * 0.25) * (4.1 * s);
        const sy = cy + 4.4 * s - t * (8.2 * s);
        const r = (1.55 + Math.sin(t * Math.PI) * 1.25) * s;
        grid.fillEllipse(sx, sy, r, r * 0.85, base);
        // Jagged dorsal fin spines along the coil
        if (i % 2 === 1 && i < segs - 1) {
          const finDir = Math.cos(t * Math.PI * 1.9) >= 0 ? 1 : -1;
          const fx = Math.round(sx + finDir * (r + 0.9 * s));
          const fy = Math.round(sy - 1.1 * s + finWave * 0.5);
          grid.set(fx, fy, '#38e8ff');
          grid.set(fx, fy + 1, highlight);
          if (isBoss) {
            grid.set(fx + finDir, fy - 1, '#aefaff');
          }
        }
      }
      // Armored sea-wyrm head & horned brow at top of coil
      const hx = cx + Math.sin(Math.PI * 1.9 + f * 0.25) * (4.1 * s) - 0.6 * s;
      const hy = cy - 3.6 * s + bob;
      grid.fillEllipse(hx, hy, 3.0 * s, 2.2 * s, base);
      grid.fillRect(Math.floor(hx - 4.2 * s), Math.floor(hy - 1.2 * s), Math.ceil(3.0 * s), Math.ceil(1.6 * s), base);
      // Lower hinged abyssal jaw
      const jawDrop = f === 1 ? 0.9 * s : 0.2 * s;
      grid.fillRect(Math.floor(hx - 3.9 * s), Math.floor(hy + 1.0 * s + jawDrop), Math.ceil(3.6 * s), Math.max(1, Math.round(1.3 * s)), shadow);
      // Swept abyssal head crest fin
      for (let i = 0; i <= Math.ceil(2.6 * s); i++) {
        grid.set(Math.round(hx + 1.8 * s + i * 0.7), Math.round(hy - 1.8 * s - i * 0.55), '#42f5e6');
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Bioluminescent throat glow & jagged fangs
      grid.fillRect(Math.floor(hx - 3.4 * s), Math.floor(hy + 0.2 * s), Math.ceil(2.8 * s), Math.max(1, Math.round(1.0 * s + jawDrop * 0.5)), '#42f5e6');
      grid.set(Math.floor(hx - 3.2 * s), Math.floor(hy + 0.1 * s), '#ffffff');
      grid.set(Math.floor(hx - 1.9 * s), Math.floor(hy + 0.1 * s), '#ffffff');
      grid.set(Math.floor(hx - 2.6 * s), Math.floor(hy + 1.0 * s + jawDrop), '#e8fbff');
      // Armored scale stripes along mid-body
      for (let i = 2; i < segs - 2; i += 2) {
        const t = i / (segs - 1);
        const sx = Math.round(cx + Math.sin(t * Math.PI * 1.9 + f * 0.25) * (4.1 * s));
        const sy = Math.round(cy + 4.4 * s - t * (8.2 * s));
        grid.set(sx, sy, '#38e8ff');
      }
      // Piercing bioluminescent eye
      grid.set(Math.round(hx - 1.0 * s), Math.round(hy - 0.8 * s), '#fff8d6');
      grid.set(Math.round(hx - 0.2 * s), Math.round(hy - 0.8 * s), '#42f5e6');
      break;
    }

    case 'behemoth': {
      // Colossal quadruped titan with massive curving tusks & plated spine
      const stompL = f === 1 ? -0.6 * s : 0;
      const stompR = f === 1 ? 0 : -0.6 * s;
      // Four heavy pillar legs & hooves
      grid.fillRect(Math.floor(cx - 5.4 * s), Math.floor(cy + 2.0 * s + stompL), Math.ceil(2.6 * s), Math.ceil(4.2 * s), base);
      grid.fillRect(Math.floor(cx - 2.0 * s), Math.floor(cy + 2.6 * s + stompR), Math.ceil(2.2 * s), Math.ceil(3.6 * s), shadow);
      grid.fillRect(Math.ceil(cx + 0.8 * s), Math.floor(cy + 2.6 * s + stompL), Math.ceil(2.2 * s), Math.ceil(3.6 * s), shadow);
      grid.fillRect(Math.ceil(cx + 3.0 * s), Math.floor(cy + 2.0 * s + stompR), Math.ceil(2.6 * s), Math.ceil(4.2 * s), base);
      // Massive hunched torso barrel
      grid.fillEllipse(cx, cy + 0.2 * s + bob * 0.5, 5.8 * s, 3.8 * s, base);
      // Plated spine ridge spikes across the back
      for (let rx = -3; rx <= 3; rx += 2) {
        const px = Math.round(cx + rx * 1.4 * s);
        const py = Math.floor(cy - 3.6 * s - (rx === 0 || Math.abs(rx) === 1 ? 1.4 * s : 0.4 * s) + bob * 0.5);
        grid.fillRect(px - 1, py, Math.max(2, Math.round(1.6 * s)), Math.ceil(2.4 * s), shadow);
        grid.set(px, py - 1, highlight);
      }
      // Broad lowered titan head
      grid.fillEllipse(cx, cy - 0.6 * s + bob, 3.4 * s, 2.8 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Darkened hooves
      grid.fillRect(Math.floor(cx - 5.4 * s), Math.floor(cy + 5.2 * s + stompL), Math.ceil(2.6 * s), Math.max(1, Math.round(1.0 * s)), OUTLINE_COLOR);
      grid.fillRect(Math.ceil(cx + 3.0 * s), Math.floor(cy + 5.2 * s + stompR), Math.ceil(2.6 * s), Math.max(1, Math.round(1.0 * s)), OUTLINE_COLOR);
      // Massive curving ivory tusks sweeping symmetrically outward & upward
      for (let i = 0; i <= Math.ceil(4.2 * s); i++) {
        const t = i / (4.2 * s);
        const tx = Math.floor(cx - 1.8 * s - t * 4.4 * s);
        const ty = Math.floor(cy + 1.4 * s - Math.pow(t, 1.5) * 3.6 * s + bob);
        const col = t > 0.68 ? '#fff8e6' : '#d8c5a0';
        grid.setSym(tx, ty, col);
        if (t < 0.7) {
          grid.setSym(tx, ty + 1, '#b8a278');
        }
      }
      // Glowing fissure eyes & heavy brow
      const ey = Math.floor(cy - 1.4 * s + bob);
      grid.fillRect(Math.floor(cx - 2.6 * s), ey - 1, Math.ceil(5.2 * s), Math.max(1, Math.round(0.9 * s)), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.5 * s), ey, eyeColor);
      grid.set(Math.round(cx), Math.floor(cy - 2.8 * s + bob), trim);
      break;
    }

    case 'seraph': {
      // Six radiating wing pairs (upper, middle, lower), blazing golden eye core, halo
      const flap = f === 1 ? -0.9 * s : 0.6 * s;
      // Upper wing pair angling sharply up-out
      for (let dx = 2; dx <= Math.floor(5.8 * s); dx++) {
        const t = dx / (5.8 * s);
        const wy = Math.floor(cy - 2.2 * s - t * 4.2 * s + flap * t);
        grid.setSym(Math.floor(cx - dx), wy, t > 0.65 ? '#fff8dc' : '#ffd84d');
        grid.setSym(Math.floor(cx - dx), wy + 1, t > 0.5 ? '#ffe899' : base);
      }
      // Middle wide wing pair sweeping horizontally
      for (let dx = 2; dx <= Math.floor(7.0 * s); dx++) {
        const t = dx / (7.0 * s);
        const topY = Math.floor(cy - 1.2 * s - Math.sin(t * Math.PI) * 1.4 * s - flap * t * 0.4);
        const botY = Math.floor(cy + 1.2 * s - t * 0.9 * s - flap * t * 0.3);
        for (let y = topY; y <= botY; y++) {
          if (y === botY && dx % 2 === 1) continue;
          grid.setSym(Math.floor(cx - dx), y, t > 0.65 ? '#ffffff' : mixColor(base, '#ffe899', 0.55));
        }
      }
      // Lower wing pair curving down-out
      for (let dx = 2; dx <= Math.floor(5.4 * s); dx++) {
        const t = dx / (5.4 * s);
        const wy = Math.floor(cy + 2.0 * s + t * 3.8 * s - flap * t * 0.6);
        grid.setSym(Math.floor(cx - dx), wy, t > 0.65 ? '#fff8dc' : '#ffd84d');
        grid.setSym(Math.floor(cx - dx), wy - 1, base);
      }
      // Outer golden halo ring
      const haloR = (4.8 + (f === 1 ? 0.3 : 0)) * s;
      for (let a = 0; a < 12; a++) {
        const ang = (a * Math.PI * 2) / 12 + f * 0.12;
        const hx = Math.round(cx + Math.cos(ang) * haloR);
        const hy = Math.round(cy + Math.sin(ang) * haloR);
        grid.set(hx, hy, a % 2 === 0 ? '#ffd84d' : '#fff6b0');
      }
      // Central radiant core disc
      grid.fillEllipse(cx, cy, 3.0 * s, 2.8 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Blazing golden eye core
      grid.fillEllipse(cx, cy, 2.4 * s, 1.9 * s, '#fff8d6');
      grid.fillEllipse(cx, cy, 1.3 * s, 1.4 * s, '#ffb830');
      grid.fillRect(Math.floor(cx - 0.3 * s), Math.floor(cy - 1.1 * s), Math.max(1, Math.round(0.7 * s)), Math.ceil(2.2 * s), OUTLINE_COLOR);
      grid.set(Math.floor(cx - 0.6 * s), Math.floor(cy - 0.6 * s), '#ffffff');
      // Subtle cardinal rays on frame 1
      if (f === 1) {
        grid.set(Math.round(cx), Math.floor(cy - 5.8 * s), '#ffffff');
        grid.set(Math.round(cx), Math.ceil(cy + 5.8 * s), '#ffffff');
      }
      break;
    }

    case 'lichen': {
      // Gnarled moss-draped fungal horror with glowing spores & root claws
      // Splayed gnarled root claws at bottom
      const rootShift = f === 1 ? 0.5 * s : 0;
      for (let i = 0; i <= Math.ceil(3.4 * s); i++) {
        const t = i / (3.4 * s);
        grid.setSym(Math.floor(cx - 1.8 * s - t * 3.8 * s), Math.floor(cy + 3.2 * s + t * 2.6 * s), '#4a3525');
        grid.setSym(Math.floor(cx - 1.2 * s - t * 1.8 * s), Math.floor(cy + 3.8 * s + t * 2.0 * s + rootShift), shadow);
      }
      // Twisted bark stalk torso
      grid.fillRect(Math.floor(cx - 2.6 * s), Math.floor(cy - 0.2 * s + bob * 0.5), Math.ceil(5.2 * s), Math.ceil(5.2 * s), '#594132');
      // Wide gnarled fungal cap
      grid.fillEllipse(cx, cy - 2.4 * s + bob, 5.8 * s, 3.4 * s, base);
      // Bumpy cap silhouette ridges
      grid.setSym(Math.floor(cx - 4.6 * s), Math.floor(cy - 2.8 * s + bob), base);
      grid.setSym(Math.floor(cx - 2.2 * s), Math.floor(cy - 5.6 * s + bob), base);
      grid.set(Math.round(cx), Math.floor(cy - 5.8 * s + bob), base);
      // Hanging moss tendrils draped from cap rim
      const mossX = [-4.4, -2.6, 2.6, 4.4];
      for (let i = 0; i < mossX.length; i++) {
        const mx = Math.round(cx + mossX[i] * s);
        const len = Math.ceil((2.4 + ((i + f) & 1) * 1.1) * s);
        for (let dy = 0; dy < len; dy++) {
          grid.set(mx, Math.floor(cy - 0.2 * s + dy + bob), dy % 2 === 0 ? '#5ec26e' : '#327842');
        }
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Glowing cap spots & floating spores above cap
      grid.setSym(Math.floor(cx - 3.0 * s), Math.floor(cy - 3.6 * s + bob), '#8bff9a');
      grid.set(Math.round(cx), Math.floor(cy - 4.4 * s + bob), '#c2ff9e');
      grid.setSym(Math.floor(cx - 4.8 * s), Math.floor(cy - 5.2 * s - (f ? 1 : 0)), '#8bff9a');
      grid.setSym(Math.floor(cx - 1.8 * s), Math.floor(cy - 6.8 * s + (f ? 0 : 1)), '#e4ff9e');
      // Hollow bark face with eerie glowing eyes
      grid.fillRect(Math.floor(cx - 2.0 * s), Math.floor(cy + 0.6 * s + bob * 0.5), Math.ceil(4.0 * s), Math.ceil(2.4 * s), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy + 1.4 * s + bob * 0.5), eyeColor);
      break;
    }

    case 'mimic': {
      // Hinged treasure chest / speaker-box with jagged teeth & wild tongue
      const snap = f === 1 ? -1.1 * s : 0;
      // Lower wooden/armored chest box
      grid.fillRect(Math.floor(cx - 5.2 * s), Math.floor(cy + 0.8 * s), Math.ceil(10.4 * s), Math.ceil(5.2 * s), base);
      // Brass/iron reinforcement straps on lower box
      grid.fillRect(Math.floor(cx - 5.2 * s), Math.floor(cy + 0.8 * s), Math.max(1, Math.round(1.1 * s)), Math.ceil(5.2 * s), '#d9a73a');
      grid.fillRect(Math.ceil(cx + 4.1 * s), Math.floor(cy + 0.8 * s), Math.max(1, Math.round(1.1 * s)), Math.ceil(5.2 * s), '#d9a73a');
      grid.fillRect(Math.floor(cx - 5.2 * s), Math.floor(cy + 5.0 * s), Math.ceil(10.4 * s), Math.max(1, Math.round(1.0 * s)), '#d9a73a');
      // Hinged domed upper lid swung open
      grid.fillEllipse(cx, cy - 3.6 * s + snap, 5.4 * s, 2.4 * s, base);
      grid.fillRect(Math.floor(cx - 5.2 * s), Math.floor(cy - 3.8 * s + snap), Math.ceil(10.4 * s), Math.ceil(2.0 * s), base);
      grid.fillRect(Math.floor(cx - 5.2 * s), Math.floor(cy - 4.0 * s + snap), Math.max(1, Math.round(1.1 * s)), Math.ceil(2.4 * s), '#d9a73a');
      grid.fillRect(Math.ceil(cx + 4.1 * s), Math.floor(cy - 4.0 * s + snap), Math.max(1, Math.round(1.1 * s)), Math.ceil(2.4 * s), '#d9a73a');
      grid.applyShading(base, shadow, highlight, dither);
      // Deep gaping maw void
      const mawTop = Math.floor(cy - 2.0 * s + snap);
      const mawH = Math.ceil(3.4 * s - snap);
      grid.fillRect(Math.floor(cx - 4.6 * s), mawTop, Math.ceil(9.2 * s), mawH, OUTLINE_COLOR);
      // Jagged white teeth along upper & lower jaws
      for (let tx = -3; tx <= 3; tx += 2) {
        grid.set(Math.round(cx + tx * 1.1 * s), mawTop, '#ffffff');
        grid.set(Math.round(cx + (tx + 0.5) * 1.1 * s), Math.floor(cy + 0.8 * s), '#f2f0e6');
      }
      // Subtle speaker-box lock/woofer circle on front base
      grid.fillEllipse(cx, cy + 3.4 * s, 1.5 * s, 1.3 * s, OUTLINE_COLOR);
      grid.set(Math.round(cx), Math.floor(cy + 3.4 * s), '#ffd84d');
      // Wild lolling crimson tongue curling out to right
      for (let i = 0; i <= Math.ceil(4.6 * s); i++) {
        const t = i / (4.6 * s);
        const tx = Math.round(cx + t * 2.8 * s + Math.sin(t * 4.5 + f) * 0.7 * s);
        const ty = Math.round(cy + 0.6 * s + t * 3.8 * s);
        grid.fillEllipse(tx, ty, 0.95 * s, 0.8 * s, i % 2 === 0 ? '#ff3b6b' : '#ff7aa2');
      }
      // Glowing menacing eyes inside upper maw shadow
      grid.setSym(Math.floor(cx - 2.4 * s), Math.floor(cy - 1.2 * s + snap), eyeColor);
      break;
    }

    case 'scorp': {
      // Curved venomous stinger tail & massive segmented pincers
      const clawSnap = f === 1 ? 0.5 * s : 0;
      // Small walking legs splayed at sides
      for (let i = 0; i < 3; i++) {
        const ly = cy + (0.8 + i * 1.4) * s;
        const lift = ((i + f) & 1) === 0 ? -0.6 * s : 0.4 * s;
        grid.setSym(Math.floor(cx - 3.6 * s), Math.floor(ly + lift), shadow);
        grid.setSym(Math.floor(cx - 4.8 * s), Math.floor(ly + 0.8 * s + lift), shadow);
      }
      // Segmented scorpion carapace body
      grid.fillEllipse(cx, cy + 1.8 * s + bob * 0.3, 3.0 * s, 2.8 * s, base);
      grid.fillEllipse(cx, cy - 0.6 * s + bob * 0.3, 2.4 * s, 1.8 * s, base);
      // Curved segmented tail arching high over the back
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        const tx = cx + Math.sin(t * Math.PI * 1.15) * (3.6 * s);
        const ty = cy + 2.6 * s - t * (8.4 * s) + (f === 1 ? -0.4 * s : 0.3 * s);
        const r = (1.15 - t * 0.25) * s;
        grid.fillEllipse(tx, ty, r, r * 0.9, i % 2 === 0 ? base : shadow);
      }
      // Massive symmetrical segmented pincer claws reaching forward
      for (let i = 0; i <= 3; i++) {
        const t = i / 3;
        grid.fillEllipse(cx - (2.8 + t * 2.8) * s, cy - (0.4 + t * 2.2) * s, 1.0 * s, 1.0 * s, base);
        grid.fillEllipse(cx + (2.8 + t * 2.8) * s, cy - (0.4 + t * 2.2) * s, 1.0 * s, 1.0 * s, base);
      }
      // Big pincer heads with animated snap gap
      grid.fillEllipse(cx - 5.4 * s, cy - 3.2 * s - clawSnap, 1.7 * s, 1.9 * s, base);
      grid.fillEllipse(cx + 5.4 * s, cy - 3.2 * s - clawSnap, 1.7 * s, 1.9 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Inner dark pincer notches
      grid.setSym(Math.floor(cx - 5.2 * s), Math.floor(cy - 4.4 * s - clawSnap), OUTLINE_COLOR);
      grid.setSym(Math.floor(cx - 4.4 * s), Math.floor(cy - 3.8 * s - clawSnap), highlight);
      // Glowing venomous stinger bulb at tail tip
      const sx = Math.round(cx + Math.sin(Math.PI * 1.15) * (3.6 * s));
      const sy = Math.round(cy - 5.8 * s + (f === 1 ? -0.4 * s : 0.3 * s));
      grid.fillEllipse(sx - 1.1 * s, sy + 0.5 * s, 1.1 * s, 0.9 * s, '#9eff38');
      grid.set(sx - 2, sy + 1, f === 1 ? '#ffffff' : '#ff3b6b');
      // Glowing predator eye cluster
      grid.setSym(Math.floor(cx - 1.1 * s), Math.floor(cy - 1.0 * s + bob * 0.3), eyeColor);
      break;
    }

    case 'owl': {
      // Swept horned-owl ear tufts, wide glowing round eyes, spread wingtips
      const wingLift = f === 1 ? -1.4 * s : 0.6 * s;
      // Spread rounded feathered wings flanking body
      for (let dx = 2; dx <= Math.floor(6.8 * s); dx++) {
        const t = dx / (6.8 * s);
        const topY = Math.floor(cy - 1.6 * s + wingLift * t - Math.sin(t * Math.PI) * 1.6 * s);
        const botY = Math.floor(cy + 2.8 * s - t * 2.2 * s + wingLift * t * 0.3);
        for (let y = topY; y <= botY; y++) {
          if (y === botY && dx % 2 === 1) continue;
          grid.setSym(Math.floor(cx - dx), y + bob * 0.5, t > 0.68 ? shadow : base);
        }
      }
      // Plump owl chest & head
      grid.fillEllipse(cx, cy + 1.6 * s + bob * 0.5, 3.6 * s, 3.8 * s, base);
      grid.fillEllipse(cx, cy - 2.2 * s + bob, 3.4 * s, 2.8 * s, base);
      // Swept horned-owl ear tufts angling sharply up-outward
      for (let i = 0; i <= Math.ceil(2.8 * s); i++) {
        grid.setSym(Math.floor(cx - 2.4 * s - i * 0.75), Math.floor(cy - 4.0 * s - i * 0.75 + bob), base);
        grid.setSym(Math.floor(cx - 2.0 * s - i * 0.65), Math.floor(cy - 3.6 * s - i * 0.6 + bob), shadow);
      }
      grid.applyShading(base, shadow, highlight, dither);
      // Chevron belly plumage speckles
      for (let ry = 1; ry <= 3; ry++) {
        for (let rx = -1; rx <= 1; rx++) {
          if ((rx + ry) % 2 === 0) {
            grid.set(Math.round(cx + rx * 1.5 * s), Math.floor(cy + (0.6 + ry * 1.2) * s + bob * 0.5), highlight);
          }
        }
      }
      // Dark facial discs & wide glowing round eyes
      const eyeY = Math.floor(cy - 2.1 * s + bob);
      grid.fillEllipse(cx - 1.5 * s, eyeY, 1.45 * s, 1.45 * s, OUTLINE_COLOR);
      grid.fillEllipse(cx + 1.5 * s, eyeY, 1.45 * s, 1.45 * s, OUTLINE_COLOR);
      grid.fillEllipse(cx - 1.5 * s, eyeY, 0.95 * s, 0.95 * s, eyeColor);
      grid.fillEllipse(cx + 1.5 * s, eyeY, 0.95 * s, 0.95 * s, eyeColor);
      grid.setSym(Math.floor(cx - 1.5 * s), eyeY, '#ffffff');
      // Small golden triangular beak
      grid.set(Math.round(cx), Math.floor(cy - 1.0 * s + bob), '#ffd84d');
      grid.set(Math.round(cx), Math.floor(cy - 0.3 * s + bob), '#d99e26');
      // Talons gripping below
      grid.setSym(Math.floor(cx - 1.6 * s), Math.floor(cy + 5.6 * s), '#ffd84d');
      grid.setSym(Math.floor(cx - 2.4 * s), Math.floor(cy + 5.6 * s), '#d99e26');
      break;
    }

    case 'manticore': {
      // Crowned lion head, bat wings, spiked scorpion tail
      const wingLift = f === 1 ? -1.4 * s : 0.6 * s;
      // Swept bat wings flaring behind shoulders
      for (let dx = 2; dx <= Math.floor(6.6 * s); dx++) {
        const t = dx / (6.6 * s);
        const topY = Math.floor(cy - 3.6 * s + wingLift * t);
        const botY = Math.floor(cy + 1.4 * s - t * 1.8 * s);
        for (let y = topY; y <= botY; y++) {
          if (y === botY && dx % 2 === 1) continue;
          grid.setSym(Math.floor(cx - dx), y, shadow);
        }
      }
      // Spiked scorpion tail arcing up on the right side
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        const tx = cx + 2.8 * s + Math.sin(t * Math.PI) * 3.0 * s;
        const ty = cy + 3.2 * s - t * 7.8 * s + (f === 1 ? -0.5 * s : 0.2 * s);
        grid.fillEllipse(tx, ty, 0.9 * s, 0.85 * s, i % 2 === 0 ? '#5c2638' : '#8a354a');
      }
      const tailTipX = Math.round(cx + 3.4 * s);
      const tailTipY = Math.round(cy - 4.8 * s + (f === 1 ? -0.5 * s : 0.2 * s));
      grid.set(tailTipX, tailTipY, '#fff380');
      grid.set(tailTipX - 1, tailTipY + 1, '#ff3b6b');
      // Muscular lion body & grounded paws
      grid.fillEllipse(cx - 0.3 * s, cy + 2.0 * s + bob * 0.4, 3.8 * s, 2.8 * s, base);
      grid.fillRect(Math.floor(cx - 3.4 * s), Math.floor(cy + 3.8 * s), Math.max(2, Math.round(1.7 * s)), Math.ceil(2.2 * s), base);
      grid.fillRect(Math.floor(cx + 1.0 * s), Math.floor(cy + 3.8 * s), Math.max(2, Math.round(1.7 * s)), Math.ceil(2.2 * s), base);
      // Thick tufted lion mane
      grid.fillEllipse(cx - 0.4 * s, cy - 1.6 * s + bob, 3.8 * s, 3.2 * s, '#c96f28');
      // Golden jagged crown atop the lion head
      grid.fillRect(Math.floor(cx - 2.6 * s), Math.floor(cy - 5.2 * s + bob), Math.ceil(4.4 * s), Math.max(1, Math.round(1.1 * s)), '#ffd84d');
      grid.set(Math.floor(cx - 2.4 * s), Math.floor(cy - 6.0 * s + bob), '#fff6a1');
      grid.set(Math.floor(cx - 0.4 * s), Math.floor(cy - 6.3 * s + bob), '#fff6a1');
      grid.set(Math.floor(cx + 1.4 * s), Math.floor(cy - 6.0 * s + bob), '#fff6a1');
      // Lion face inside mane
      grid.fillEllipse(cx - 0.4 * s, cy - 1.6 * s + bob, 2.3 * s, 2.2 * s, base);
      grid.applyShading(base, shadow, highlight, dither);
      // Fierce glowing eyes, nose & fangs
      grid.set(Math.floor(cx - 1.4 * s), Math.floor(cy - 2.0 * s + bob), eyeColor);
      grid.set(Math.floor(cx + 0.6 * s), Math.floor(cy - 2.0 * s + bob), eyeColor);
      grid.set(Math.floor(cx - 0.4 * s), Math.floor(cy - 0.9 * s + bob), OUTLINE_COLOR);
      grid.set(Math.floor(cx - 1.0 * s), Math.floor(cy - 0.2 * s + bob), '#ffffff');
      grid.set(Math.floor(cx + 0.2 * s), Math.floor(cy - 0.2 * s + bob), '#ffffff');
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

function buildPlayerSprite(
  frame: number,
  attacking: boolean,
  primaryColor?: string,
  accentColor?: string,
  visorColor?: string,
  weaponStyle: WeaponStyle = 'blade'
): HTMLCanvasElement {
  const size = 20;
  const grid = new PixelGrid(size, size);
  const f = frame & 3;
  const bob = f === 1 || f === 3 ? -1 : 0;
  const stepL = f === 1 ? -1 : f === 3 ? 1 : 0;
  const stepR = -stepL;

  const isDefault = !primaryColor && !accentColor && !visorColor;
  const armor = primaryColor ? mixColor(primaryColor, '#f4f7fb', 0.45) : '#e8ecf5';
  const armorShade = primaryColor ? mixColor(shadeColor(primaryColor, 0.72), '#4a5570', 0.25) : '#8fa0bd';
  const armorDark = primaryColor ? mixColor(shadeColor(primaryColor, 0.38), '#1c1e30', 0.45) : '#4a5570';
  const jacket = primaryColor ? mixColor(shadeColor(primaryColor, 0.32), '#1a1528', 0.48) : '#2a2240';
  const cyan = primaryColor ?? '#42f5e6';
  const magenta = accentColor ?? '#ff4d9a';
  const visor = visorColor ?? cyan;
  const blade = isDefault ? '#9cfaff' : mixColor(magenta, '#ffffff', 0.48);
  const scarfLight = isDefault ? '#ff8cc2' : mixColor(magenta, '#ffffff', 0.35);
  const scarfDark = isDefault ? '#b8256a' : shadeColor(magenta, 0.65);
  const cupHi = isDefault ? '#ffb3d6' : mixColor(magenta, '#ffffff', 0.52);

  // Cape / scarf fluttering behind (left side)
  grid.fillRect(3, 8 + bob, 4, 5, magenta);
  grid.set(2, 10 + bob + (f & 1), scarfLight);
  grid.set(3, 13 + bob, scarfDark);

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
  grid.fillRect(10, 5 + bob, 3, 1, visor);
  grid.set(12, 5 + bob, '#ffffff');

  // DJ Headphones (accent earcups + primary band)
  grid.fillRect(6, 3 + bob, 8, 1, cyan);
  grid.fillRect(6, 4 + bob, 1, 4, magenta);
  grid.fillRect(13, 4 + bob, 1, 4, magenta);
  grid.set(6, 5 + bob, cupHi);

  // Weapon silhouette per DJ class WeaponStyle
  switch (weaponStyle) {
    case 'hammer': {
      if (attacking) {
        // Heavy subwoofer mallet swung forward horizontally
        grid.fillRect(12, 10 + bob, 2, 2, armorDark);
        grid.fillRect(14, 6 + bob, 4, 7, jacket);
        grid.fillRect(14, 6 + bob, 4, 1, magenta);
        grid.fillRect(14, 12 + bob, 4, 1, magenta);
        // Subwoofer speaker cone on head face
        grid.fillRect(15, 8 + bob, 2, 3, OUTLINE_COLOR);
        grid.set(16, 9 + bob, visor);
        grid.set(17, 9 + bob, '#ffffff');
      } else {
        // Massive blocky subwoofer mallet resting over right shoulder
        grid.fillRect(13, 7 + bob, 1, 6, armorDark);
        grid.set(13, 12 + bob, magenta);
        grid.fillRect(12, 2 + bob, 5, 5, jacket);
        grid.fillRect(12, 2 + bob, 5, 1, magenta);
        grid.fillRect(12, 6 + bob, 5, 1, armorShade);
        // Dark speaker cone + glowing bass dome
        grid.fillRect(13, 3 + bob, 3, 3, OUTLINE_COLOR);
        grid.set(14, 4 + bob, cyan);
        grid.set(15, 3 + bob, visor);
      }
      break;
    }

    case 'daggers': {
      if (attacking) {
        // Twin horizontal neon break-daggers thrust forward
        grid.set(12, 8 + bob, magenta);
        grid.fillRect(13, 8 + bob, 4, 1, blade);
        grid.set(17, 8 + bob, '#ffffff');
        grid.set(18, 8 + bob, visor);
        // Lower off-hand slash dagger
        grid.set(12, 12 + bob, cyan);
        grid.fillRect(13, 12 + bob, 3, 1, magenta);
        grid.set(16, 12 + bob, '#ffffff');
      } else {
        // Front dagger angled up-right
        grid.set(13, 11 + bob, magenta);
        grid.set(14, 10 + bob, blade);
        grid.set(15, 9 + bob, blade);
        grid.set(16, 8 + bob, '#ffffff');
        // Off-hand reverse-grip dagger angled down-left
        grid.set(6, 12 + bob, cyan);
        grid.set(5, 13 + bob, blade);
        grid.set(4, 14 + bob, blade);
        grid.set(3, 14 + bob, '#ffffff');
      }
      break;
    }

    case 'laser': {
      if (attacking) {
        // Futuristic keytar blaster firing forward
        grid.fillRect(11, 9 + bob, 5, 3, jacket);
        grid.fillRect(11, 9 + bob, 4, 1, cyan);
        // Piano-key strip
        grid.set(12, 10 + bob, '#ffffff');
        grid.set(14, 10 + bob, '#ffffff');
        // Glowing barrel tip + laser spark
        grid.fillRect(16, 9 + bob, 2, 2, magenta);
        grid.set(17, 10 + bob, visor);
        grid.set(18, 9 + bob, '#ffffff');
        grid.set(18, 10 + bob, '#ffffff');
      } else {
        // Slung keytar blaster angled across right side
        grid.fillRect(11, 10 + bob, 4, 3, jacket);
        grid.fillRect(11, 10 + bob, 3, 1, cyan);
        grid.set(12, 11 + bob, '#ffffff');
        grid.set(13, 11 + bob, '#ffffff');
        // Angled barrel neck pointing up-right
        grid.set(15, 9 + bob, magenta);
        grid.set(16, 8 + bob, visor);
        grid.set(17, 7 + bob, '#ffffff');
      }
      break;
    }

    case 'orbital': {
      const spin = f & 1;
      if (attacking) {
        // Projected spinning vinyl halo disc out in front
        grid.fillRect(14, 7 + bob, 3, 1, magenta);
        grid.fillRect(13, 8 + bob, 1, 3, '#1e192b');
        grid.fillRect(17, 8 + bob, 1, 3, '#1e192b');
        grid.fillRect(14, 11 + bob, 3, 1, cyan);
        grid.fillRect(14, 8 + bob, 3, 3, '#1e192b');
        grid.set(15, 9 + bob, visor);
        grid.set(14 + spin * 2, 8 + bob, '#ffffff');
        grid.set(16 - spin * 2, 10 + bob, blade);
      } else {
        // Floating glowing vinyl halo hovering above right shoulder
        const hy = 2 + bob + spin;
        grid.fillRect(14, hy, 3, 1, cyan);
        grid.set(13, hy + 1, magenta);
        grid.set(17, hy + 1, magenta);
        grid.fillRect(14, hy + 1, 3, 1, '#1e192b');
        grid.fillRect(14, hy + 2, 3, 1, cyan);
        grid.set(15, hy + 1, visor);
        grid.set(spin ? 16 : 14, hy, '#ffffff');
        // Subtle hand focus emitter
        grid.set(13, 10 + bob, visor);
        grid.set(14, 10 + bob, blade);
      }
      break;
    }

    case 'bomb': {
      if (attacking) {
        // Chunky 808 drum-launcher cannon recoiling with muzzle flash
        grid.fillRect(12, 8 + bob, 5, 4, jacket);
        grid.fillRect(13, 8 + bob, 1, 4, magenta);
        grid.fillRect(15, 8 + bob, 1, 4, cyan);
        grid.set(14, 9 + bob, visor);
        // Dark cannon bore + bright ignition flash
        grid.fillRect(17, 8 + bob, 1, 4, OUTLINE_COLOR);
        grid.set(18, 9 + bob, '#ff9f1c');
        grid.set(18, 10 + bob, '#ffffff');
        grid.set(17, 7 + bob, visor);
      } else {
        // Chunky 808 drum-launcher cannon held forward-up
        grid.fillRect(12, 7 + bob, 4, 5, jacket);
        grid.fillRect(12, 7 + bob, 4, 1, magenta);
        grid.fillRect(12, 11 + bob, 4, 1, cyan);
        // LED sequencer dots on side
        grid.set(13, 9 + bob, '#ff4d6d');
        grid.set(14, 9 + bob, visor);
        // Heavy muzzle cap
        grid.fillRect(16, 8 + bob, 1, 3, armorDark);
        grid.set(16, 9 + bob, '#ffd84d');
      }
      break;
    }

    case 'blade':
    default: {
      // Glowing curved beat-blade
      if (attacking) {
        if (isDefault) {
          // Exact classic Vinyl Knight horizontal energy slash
          grid.fillRect(13, 9 + bob, 5, 2, blade);
          grid.fillRect(14, 9 + bob, 4, 1, '#ffffff');
          grid.set(12, 8 + bob, magenta);
          grid.set(12, 11 + bob, magenta);
        } else {
          // Curved sweeping slash blade
          grid.set(12, 8 + bob, magenta);
          grid.set(12, 11 + bob, magenta);
          grid.fillRect(13, 9 + bob, 4, 2, blade);
          grid.set(17, 8 + bob, blade);
          grid.set(17, 9 + bob, '#ffffff');
          grid.set(18, 8 + bob, '#ffffff');
          grid.set(14, 9 + bob, '#ffffff');
        }
      } else {
        // Held angled up-right at ready (with curved tip)
        grid.set(13, 10 + bob, magenta);
        grid.set(14, 9 + bob, blade);
        grid.set(15, 8 + bob, blade);
        grid.set(16, 7 + bob, '#ffffff');
        grid.set(15, 7 + bob, cyan);
        if (!isDefault) {
          grid.set(17, 6 + bob, blade);
          grid.set(16, 6 + bob, visor);
        }
      }
      break;
    }
  }

  grid.applyOutline(OUTLINE_COLOR);
  return grid.toCanvas();
}

export function getPlayerSprite(
  frame: number,
  facing: number,
  attacking: boolean,
  primaryColor?: string,
  accentColor?: string,
  visorColor?: string,
  weaponStyle?: WeaponStyle
): HTMLCanvasElement {
  const f = frame & 3;
  const dir = facing < 0 ? -1 : 1;
  const atk = attacking ? 1 : 0;
  const ws = weaponStyle ?? 'blade';
  const key = `player|${f}|${dir}|${atk}|${primaryColor ?? ''}|${accentColor ?? ''}|${visorColor ?? ''}|${ws}`;
  const cached = playerCache.get(key);
  if (cached) return cached;

  const base = buildPlayerSprite(f, attacking, primaryColor, accentColor, visorColor, ws);
  if (dir === 1) {
    playerCache.set(key, base);
    pruneCache(playerCache);
    return base;
  }

  const flipped = createCanvas(base.width, base.height);
  const ctx = flipped.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(base.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(base, 0, 0);
  playerCache.set(key, flipped);
  pruneCache(playerCache);
  return flipped;
}

export function getPlayerHitFlashSprite(
  frame: number,
  facing: number,
  attacking: boolean,
  primaryColor?: string,
  accentColor?: string,
  visorColor?: string,
  weaponStyle?: WeaponStyle
): HTMLCanvasElement {
  const f = frame & 3;
  const dir = facing < 0 ? -1 : 1;
  const atk = attacking ? 1 : 0;
  const ws = weaponStyle ?? 'blade';
  const key = `player-flash|${f}|${dir}|${atk}|${primaryColor ?? ''}|${accentColor ?? ''}|${visorColor ?? ''}|${ws}`;
  const cached = playerCache.get(key);
  if (cached) return cached;

  const white = makeWhiteSilhouette(
    getPlayerSprite(f, dir, attacking, primaryColor, accentColor, visorColor, ws)
  );
  playerCache.set(key, white);
  pruneCache(playerCache);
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

    case 'tatami': {
      // Woven straw mat diagonal texture
      const strawLight = mixColor(palette.floorA, palette.highlight, 0.14);
      const strawDark = mixColor(palette.floorA, palette.floorB, 0.55);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const weave = (x + y * 2) & 3;
          ctx.fillStyle = weave === 0 ? strawLight : weave === 2 ? strawDark : palette.floorA;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Tatami cloth borders (heri) splitting 32x32 into 2 halves
      ctx.fillStyle = palette.floorB;
      ctx.fillRect(0, 0, size, 2);
      ctx.fillRect(0, 15, size, 2);
      ctx.fillRect(0, 0, 2, 16);
      ctx.fillRect(16, 16, 2, 16);
      // Subtle gold/accent trim on borders with beat pulse
      ctx.fillStyle = accentLine;
      ctx.fillRect(0, 1, size, 1);
      ctx.fillRect(0, 16, size, 1);
      if (pulseStep >= 2) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(1, 1, 1, 1);
        ctx.fillRect(17, 16, 1, 1);
      }
      break;
    }

    case 'mosaic': {
      // Intricate Mediterranean / club diamond tile mosaic
      ctx.fillStyle = palette.floorB;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const lx = (x % 16) - 7.5;
          const ly = (y % 16) - 7.5;
          const manh = Math.abs(lx) + Math.abs(ly);
          if (manh < 2.2) {
            ctx.fillStyle = pulseStep >= 2 ? glowDot : accentLine;
            ctx.fillRect(x, y, 1, 1);
          } else if (manh < 5.5) {
            ctx.fillStyle = palette.floorA;
            ctx.fillRect(x, y, 1, 1);
          } else if (manh >= 6.8 && manh <= 7.8) {
            ctx.fillStyle = accentLine;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      // Corner rosette dots
      ctx.fillStyle = mixColor(palette.floorA, palette.highlight, 0.25);
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillRect(15, 0, 1, 1);
      ctx.fillRect(0, 15, 1, 1);
      ctx.fillRect(15, 15, 1, 1);
      break;
    }

    case 'lava': {
      // Dark cracked basalt base
      ctx.fillStyle = mixColor(palette.floorA, '#140c10', 0.55);
      ctx.fillRect(0, 0, size, size);
      // Basalt crust grain
      ctx.fillStyle = palette.floorB;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (BAYER_4X4[y & 3][x & 3] < 4) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      // Pulsing molten cracks/veins
      const magma = mixColor('#ff4a1c', palette.accent, 0.35 + pulseAmt * 0.4);
      const magmaCore = mixColor('#ffd84d', palette.highlight, 0.3 + pulseAmt * 0.5);
      const drawVein = (x: number, y: number, hot: boolean) => {
        ctx.fillStyle = hot ? magmaCore : magma;
        ctx.fillRect(((x % size) + size) % size, ((y % size) + size) % size, 1, 1);
      };
      for (let i = 0; i < size; i++) {
        const y1 = Math.round(8 + Math.sin(i * 0.35) * 3.5);
        const x2 = Math.round(20 + Math.cos(i * 0.28) * 3.0);
        drawVein(i, y1, pulseStep >= 2 && (i & 3) === 0);
        drawVein(i, y1 + 1, false);
        drawVein(x2, i, pulseStep >= 1 && (i & 3) === 2);
      }
      if (pulseStep >= 2) {
        drawVein(20, 8, true);
        drawVein(21, 8, true);
        drawVein(19, 9, true);
      }
      break;
    }

    case 'neon_tile': {
      // Retro synthwave beveled neon-trimmed tiles (16x16 sub-tiles)
      ctx.fillStyle = palette.floorA;
      ctx.fillRect(0, 0, size, size);
      const bevelDark = mixColor(palette.floorA, '#090612', 0.45);
      const bevelLight = mixColor(palette.floorB, palette.accent, 0.28 + pulseAmt * 0.35);
      for (let oy = 0; oy < size; oy += 16) {
        for (let ox = 0; ox < size; ox += 16) {
          // Recessed inner center
          ctx.fillStyle = palette.floorB;
          ctx.fillRect(ox + 2, oy + 2, 12, 12);
          ctx.fillStyle = palette.floorA;
          ctx.fillRect(ox + 3, oy + 3, 10, 10);
          // Bevel highlight top/left
          ctx.fillStyle = bevelLight;
          ctx.fillRect(ox + 1, oy + 1, 14, 1);
          ctx.fillRect(ox + 1, oy + 1, 1, 14);
          // Bevel shadow bottom/right
          ctx.fillStyle = bevelDark;
          ctx.fillRect(ox + 1, oy + 14, 14, 1);
          ctx.fillRect(ox + 14, oy + 1, 1, 14);
          // Outer neon grid seam
          ctx.fillStyle = accentLine;
          ctx.fillRect(ox, oy, 16, 1);
          ctx.fillRect(ox, oy, 1, 16);
          // Corner glow node
          ctx.fillStyle = glowDot;
          ctx.fillRect(ox, oy, 2, 2);
          // Subtle inner scanline sheen on beat
          if (pulseStep >= 2) {
            ctx.fillStyle = mixColor(palette.accent, palette.highlight, 0.25);
            ctx.fillRect(ox + 4, oy + 7, 8, 1);
          }
        }
      }
      break;
    }

    case 'prism': {
      // Crystalline faceted diagonal diamonds with beat-reactive highlight sheen
      const facetLight = mixColor(palette.floorA, palette.highlight, 0.22 + pulseAmt * 0.25);
      const facetMid = mixColor(palette.floorA, palette.floorB, 0.52);
      const facetDark = mixColor(palette.floorB, palette.outline, 0.28);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const lx = (x % 16) - 8;
          const ly = (y % 16) - 8;
          const d = Math.abs(lx) + Math.abs(ly);
          if (d === 8 || d === 7 && (lx === 0 || ly === 0)) {
            ctx.fillStyle = accentLine;
          } else if (d < 8) {
            // Split inner diamond into 4 specular facets
            if (lx <= 0 && ly < 0) ctx.fillStyle = facetLight;
            else if (lx > 0 && ly <= 0) ctx.fillStyle = facetMid;
            else if (lx < 0 && ly >= 0) ctx.fillStyle = palette.floorA;
            else ctx.fillStyle = facetDark;
          } else {
            ctx.fillStyle = (lx < 0) === (ly < 0) ? facetDark : palette.floorB;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      if (pulseStep >= 1) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(8, 8, 1, 1);
        ctx.fillRect(24, 24, 1, 1);
        ctx.fillRect(24, 8, 1, 1);
        ctx.fillRect(8, 24, 1, 1);
      }
      if (pulseStep >= 2) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(6, 5, 1, 1);
        ctx.fillRect(22, 21, 1, 1);
      }
      break;
    }

    case 'cyber_hex': {
      // Interlocking beveled synth-hex tiles with glowing trace seams
      const bevelHi = mixColor(palette.floorA, palette.highlight, 0.16 + pulseAmt * 0.2);
      const bevelLo = mixColor(palette.floorB, '#0a0814', 0.42);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const row = y >> 4;
          const hx = (x + (row & 1 ? 8 : 0)) % 16;
          const hy = y % 16;
          const dx = Math.abs(hx - 7.5);
          const dy = Math.abs(hy - 7.5);
          const hexDist = Math.max(dx, dx * 0.5 + dy * 0.86);
          if (hexDist > 6.6) {
            ctx.fillStyle = accentLine;
          } else if (hexDist > 5.4) {
            ctx.fillStyle = hy < 8 ? bevelHi : bevelLo;
          } else {
            ctx.fillStyle = BAYER_4X4[y & 3][x & 3] < 3 ? palette.floorB : palette.floorA;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Subtle glowing trace dots at hex intersections
      ctx.fillStyle = pulseStep >= 2 ? glowDot : accentLine;
      ctx.fillRect(0, 7, 1, 2);
      ctx.fillRect(16, 7, 1, 2);
      ctx.fillRect(8, 23, 1, 2);
      ctx.fillRect(24, 23, 1, 2);
      break;
    }

    case 'bamboo': {
      // Horizontal segmented bamboo stalks with subtle leaf-shadow dither
      const stalkHi = mixColor(palette.floorA, palette.highlight, 0.22);
      const stalkMid = palette.floorA;
      const stalkLo = mixColor(palette.floorA, palette.floorB, 0.65);
      const nodeCol = mixColor(palette.floorB, palette.outline, 0.35);
      for (let y = 0; y < size; y++) {
        const band = y & 7;
        const row = y >> 3;
        const nodeOffset = (row * 11 + 5) & 31;
        for (let x = 0; x < size; x++) {
          if (band === 7) {
            ctx.fillStyle = nodeCol;
          } else if (x === nodeOffset || x === ((nodeOffset + 16) & 31)) {
            ctx.fillStyle = band === 1 ? accentLine : nodeCol;
          } else if (x === ((nodeOffset + 1) & 31) || x === ((nodeOffset + 17) & 31)) {
            ctx.fillStyle = stalkHi;
          } else {
            const shadowWave = Math.sin((x + y * 1.4) * 0.22) > 0.55;
            const ditherDark = shadowWave && BAYER_4X4[y & 3][x & 3] < 7;
            if (ditherDark) {
              ctx.fillStyle = stalkLo;
            } else if (band === 1 || band === 2) {
              ctx.fillStyle = stalkHi;
            } else if (band === 5 || band === 6) {
              ctx.fillStyle = stalkLo;
            } else {
              ctx.fillStyle = stalkMid;
            }
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      if (pulseStep >= 2) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(5, 1, 1, 1);
        ctx.fillRect(21, 17, 1, 1);
      }
      break;
    }

    case 'vinyl_ring': {
      // Concentric pressed vinyl record grooves with specular arc gleam
      const cxT = 15.5;
      const cyT = 15.5;
      const grooveDark = mixColor(palette.floorA, '#0a0812', 0.45);
      const grooveMid = palette.floorA;
      const sheenCol = mixColor(palette.floorB, palette.highlight, 0.28 + pulseAmt * 0.35);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x - cxT;
          const dy = y - cyT;
          const d = Math.hypot(dx, dy);
          if (d < 3.2) {
            ctx.fillStyle = d < 1.3 ? palette.outline : accentLine;
          } else {
            const ring = Math.round(d) % 2 === 0;
            const ang = Math.atan2(dy, dx);
            const sheen = Math.abs(Math.sin(ang * 2 + pulseAmt * 0.45)) > 0.88 && d < 15.2;
            if (sheen) {
              ctx.fillStyle = sheenCol;
            } else {
              ctx.fillStyle = ring ? grooveDark : grooveMid;
            }
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      if (pulseStep >= 2) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(15, 15, 2, 2);
      }
      break;
    }

    case 'stained_glass': {
      // Cathedral leaded diamond panes with glowing jewel-tone refraction
      const lead = mixColor(palette.outline, '#0c0814', 0.65);
      const jewelPalette = [
        mixColor('#d93870', palette.accent, 0.35),
        mixColor('#2d86e6', palette.floorB, 0.35),
        mixColor('#32b87c', palette.highlight, 0.32),
        mixColor('#9a4ee6', palette.accent, 0.4),
      ];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const lx = (x % 16) - 7.5;
          const ly = (y % 16) - 7.5;
          const manh = Math.abs(lx) + Math.abs(ly);
          if (manh >= 7.1 && manh <= 8.2) {
            ctx.fillStyle = lead;
          } else {
            const paneId = ((x >> 4) + (y >> 4) * 2 + (manh < 7.1 ? 0 : 1)) & 3;
            const paneCol = jewelPalette[paneId];
            if (manh < 3.0) {
              ctx.fillStyle = mixColor(paneCol, '#ffffff', 0.22 + pulseAmt * 0.28);
            } else if (lx < 0 && ly < 0 && BAYER_4X4[y & 3][x & 3] < 6) {
              ctx.fillStyle = mixColor(paneCol, palette.highlight, 0.25);
            } else {
              ctx.fillStyle = mixColor(paneCol, lead, manh > 5.8 ? 0.32 : 0.12);
            }
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      if (pulseStep >= 1) {
        ctx.fillStyle = glowDot;
        ctx.fillRect(8, 8, 1, 1);
        ctx.fillRect(24, 24, 1, 1);
        ctx.fillRect(24, 8, 1, 1);
        ctx.fillRect(8, 24, 1, 1);
      }
      if (pulseStep >= 3) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(7, 6, 1, 1);
        ctx.fillRect(23, 22, 1, 1);
      }
      break;
    }

    case 'circuit_gold': {
      // Royal gold motherboard traces on deep obsidian with beat-lit vias
      const obsidian = mixColor(palette.floorA, '#08060e', 0.68);
      const obsidianGrain = mixColor(palette.floorB, '#120e1c', 0.55);
      const goldDim = mixColor('#b88728', palette.accent, 0.2);
      const goldBright = mixColor('#ffd84d', palette.highlight, 0.22 + pulseAmt * 0.35);
      ctx.fillStyle = obsidian;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = obsidianGrain;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (BAYER_4X4[y & 3][x & 3] < 2) ctx.fillRect(x, y, 1, 1);
        }
      }
      // Orthogonal & chamfered gold traces (tileable across 32x32 edges)
      ctx.fillStyle = pulseStep >= 2 ? goldBright : goldDim;
      ctx.fillRect(0, 6, 10, 1);
      ctx.fillRect(10, 6, 1, 6);
      ctx.fillRect(10, 12, 12, 1);
      ctx.fillRect(22, 12, 1, 10);
      ctx.fillRect(22, 22, 10, 1);
      ctx.fillRect(0, 22, 8, 1);
      ctx.fillRect(16, 0, 1, 8);
      ctx.fillRect(16, 26, 1, 6);
      ctx.fillRect(6, 16, 1, 16);
      ctx.fillRect(26, 0, 1, 14);
      // 45° chamfer accents
      ctx.fillRect(11, 11, 1, 1);
      ctx.fillRect(21, 13, 1, 1);
      ctx.fillRect(23, 21, 1, 1);
      // Square IC pad in center-left
      ctx.fillStyle = goldDim;
      ctx.fillRect(12, 18, 5, 5);
      ctx.fillStyle = obsidian;
      ctx.fillRect(13, 19, 3, 3);
      // Beat-lit circular/square vias
      const viaCol = pulseStep >= 2 ? '#fff6a8' : goldBright;
      ctx.fillStyle = viaCol;
      ctx.fillRect(10, 6, 2, 2);
      ctx.fillRect(22, 22, 2, 2);
      ctx.fillRect(26, 13, 2, 2);
      ctx.fillRect(14, 20, 1, 1);
      if (pulseStep >= 3) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(10, 6, 1, 1);
        ctx.fillRect(22, 22, 1, 1);
      }
      break;
    }

    case 'volcanic': {
      // Jagged obsidian magma plates with glowing ember fissures (tileable Voronoi)
      const plates: ReadonlyArray<[number, number]> = [
        [6, 6],
        [22, 5],
        [14, 17],
        [3, 26],
        [25, 24],
      ];
      const obsDark = mixColor(palette.floorA, '#0d0910', 0.65);
      const obsMid = mixColor(palette.floorB, '#1a121c', 0.55);
      const obsSpec = mixColor(palette.floorB, palette.highlight, 0.2);
      const fissureHot = mixColor('#ff5e1a', palette.accent, 0.35 + pulseAmt * 0.4);
      const fissureCore = mixColor('#ffe066', palette.highlight, 0.25 + pulseAmt * 0.5);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let d1 = 999;
          let d2 = 999;
          let bestIdx = 0;
          for (let i = 0; i < plates.length; i++) {
            const dxRaw = Math.abs(x - plates[i][0]);
            const dyRaw = Math.abs(y - plates[i][1]);
            const dx = Math.min(dxRaw, size - dxRaw);
            const dy = Math.min(dyRaw, size - dyRaw);
            const d = Math.hypot(dx, dy);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              bestIdx = i;
            } else if (d < d2) {
              d2 = d;
            }
          }
          const edge = d2 - d1;
          if (edge < 1.15) {
            ctx.fillStyle = pulseStep >= 2 && edge < 0.55 ? fissureCore : fissureHot;
          } else if (edge < 2.2) {
            ctx.fillStyle = mixColor(obsDark, fissureHot, 0.22 + pulseAmt * 0.16);
          } else {
            const grain = BAYER_4X4[y & 3][x & 3];
            if ((bestIdx & 1) === 0 && grain < 3) ctx.fillStyle = obsSpec;
            else ctx.fillStyle = grain < 6 ? obsMid : obsDark;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      break;
    }

    case 'starfield': {
      // Deep cosmos floor with twinkling multi-color pixel stars & nebula dither
      const voidCol = mixColor(palette.floorA, '#06040e', 0.72);
      const nebA = mixColor(palette.floorB, palette.accent, 0.28);
      const nebB = mixColor(palette.floorB, palette.highlight, 0.22);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const wave = Math.sin((x + y * 0.8) * 0.2) + Math.cos((x * 0.6 - y) * 0.24);
          const bayer = BAYER_4X4[y & 3][x & 3] / 16;
          if (wave > 0.75 && bayer < 0.45) {
            ctx.fillStyle = nebB;
          } else if (wave > 0.15 && bayer < 0.35) {
            ctx.fillStyle = nebA;
          } else {
            ctx.fillStyle = voidCol;
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Deterministic twinkling multi-color pixel stars
      const stars: ReadonlyArray<[number, number, string]> = [
        [3, 4, '#ffffff'],
        [11, 2, '#9cfaff'],
        [20, 6, '#ffd84d'],
        [29, 3, '#ff8cc2'],
        [7, 13, '#ffd84d'],
        [16, 15, '#ffffff'],
        [25, 11, '#9cfaff'],
        [2, 22, '#ff8cc2'],
        [13, 25, '#ffffff'],
        [22, 21, '#c2ff9e'],
        [30, 27, '#ffd84d'],
        [9, 30, '#9cfaff'],
      ];
      for (let i = 0; i < stars.length; i++) {
        const [sx, sy, col] = stars[i];
        const twinkle = ((i + pulseStep) & 3) === 0;
        ctx.fillStyle = twinkle ? '#ffffff' : col;
        ctx.fillRect(sx, sy, 1, 1);
        if (twinkle && pulseStep >= 2) {
          ctx.fillStyle = col;
          ctx.fillRect((sx + 1) & 31, sy, 1, 1);
          ctx.fillRect((sx + 31) & 31, sy, 1, 1);
          ctx.fillRect(sx, (sy + 1) & 31, 1, 1);
          ctx.fillRect(sx, (sy + 31) & 31, 1, 1);
        }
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

// =====================================================================================
// Phase E — Arena objects & stage props
// =====================================================================================

const arenaCache = new Map<string, HTMLCanvasElement>();
const flashCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

function cachedArenaSprite(key: string, build: () => PixelGrid): HTMLCanvasElement {
  const hit = arenaCache.get(key);
  if (hit) return hit;
  const grid = build();
  grid.applyOutline(OUTLINE_COLOR);
  const canvas = grid.toCanvas();
  arenaCache.set(key, canvas);
  pruneCache(arenaCache);
  return canvas;
}

/** White hit-flash silhouette for any arena sprite (cached per source canvas). */
export function getWhiteFlashSprite(source: HTMLCanvasElement): HTMLCanvasElement {
  const hit = flashCache.get(source);
  if (hit) return hit;
  const white = makeWhiteSilhouette(source);
  flashCache.set(source, white);
  return white;
}

function buildVinylCrate(palette: GenrePalette): PixelGrid {
  const g = new PixelGrid(18, 16);
  const wood = mixColor('#8a5a2b', palette.accent, 0.12);
  const woodDark = shadeColor(wood, 0.62);
  const woodLight = mixColor(wood, '#ffe6b8', 0.35);
  // Vinyl records peeking out of the top.
  const discs: Array<[number, string]> = [
    [5, palette.accent],
    [9, palette.highlight],
    [13, palette.accent],
  ];
  for (const [cx, label] of discs) {
    g.fillEllipse(cx, 4, 2.6, 3.6, '#15121c');
    g.set(cx, 2, label);
    g.set(cx - 1, 1, '#3a3448');
  }
  // Crate body + planks + corner posts.
  g.fillRect(1, 5, 16, 11, wood);
  g.fillRect(1, 5, 16, 1, woodLight);
  g.fillRect(1, 9, 16, 1, woodDark);
  g.fillRect(1, 13, 16, 1, woodDark);
  g.fillRect(1, 5, 2, 11, woodDark);
  g.fillRect(15, 5, 2, 11, woodDark);
  for (let y = 6; y < 15; y += 4) {
    g.set(2, y, woodLight);
    g.set(15, y, woodLight);
  }
  // Genre sticker on the front.
  g.fillRect(7, 10, 4, 2, palette.highlight);
  g.set(7, 10, '#ffffff');
  return g;
}

function buildBoombox(palette: GenrePalette): PixelGrid {
  const g = new PixelGrid(22, 16);
  const body = '#3a3a4a';
  // Handle.
  g.fillRect(6, 0, 10, 1, '#5a5a70');
  g.fillRect(6, 1, 1, 2, '#5a5a70');
  g.fillRect(15, 1, 1, 2, '#5a5a70');
  // Body.
  g.fillRect(1, 3, 20, 13, body);
  g.fillRect(1, 3, 20, 1, '#5a5a70');
  g.fillRect(1, 15, 20, 1, '#24242e');
  // Twin speakers.
  for (const cx of [5.5, 15.5]) {
    g.fillEllipse(cx, 10, 4, 4, shadeColor(palette.accent, 0.7));
    g.fillEllipse(cx, 10, 3, 3, '#16141e');
    g.fillEllipse(cx, 10, 1.2, 1.2, '#6a6a80');
    g.set(Math.floor(cx) - 1, 8, '#8a8aa0');
  }
  // Cassette deck + buttons.
  g.fillRect(9, 5, 4, 4, shadeColor(palette.highlight, 0.55));
  g.fillRect(10, 6, 2, 2, '#0d0a12');
  g.set(3, 4, palette.accent);
  g.set(5, 4, palette.highlight);
  g.set(17, 4, '#ff4060');
  g.set(19, 4, '#5dff8a');
  return g;
}

/** Destructible vinyl crate / boombox (18×16 / 22×16). */
export function getArenaCrateSprite(variant: ArenaCrateVariant, palette: GenrePalette): HTMLCanvasElement {
  const key = `crate|${variant}|${palette.accent}|${palette.highlight}`;
  return cachedArenaSprite(key, () => (variant === 'boombox' ? buildBoombox(palette) : buildVinylCrate(palette)));
}

/** Glowing turntable-altar obelisk for Beat Shrines (22×36). `glow` brightens the runes. */
export function getBeatShrineSprite(palette: GenrePalette, glow: boolean): HTMLCanvasElement {
  const key = `shrine|${palette.floorB}|${palette.accent}|${palette.highlight}|${glow ? 1 : 0}`;
  return cachedArenaSprite(key, () => {
    const g = new PixelGrid(22, 36);
    const stone = mixColor(palette.floorB, '#c8c0d8', 0.45);
    const stoneDark = shadeColor(stone, 0.68);
    const stoneLight = mixColor(stone, '#ffffff', 0.3);
    const rune = glow ? '#fff6a8' : palette.highlight;
    // Obelisk column (tapered).
    for (let y = 9; y <= 30; y++) {
      const half = 5 + Math.floor((y - 9) / 11);
      g.fillRect(11 - half, y, half * 2, 1, stone);
      g.set(11 - half, y, stoneLight);
      g.set(10 + half, y, stoneDark);
    }
    // Glowing rune bands + central rune line.
    for (let y = 12; y <= 28; y += 5) g.fillRect(8, y, 6, 1, rune);
    for (let y = 10; y <= 29; y += 2) g.set(10, y, rune);
    for (let y = 11; y <= 29; y += 2) g.set(11, y, glow ? '#ffffff' : palette.accent);
    // Plinth.
    g.fillRect(1, 31, 20, 5, stoneDark);
    g.fillRect(1, 31, 20, 1, stoneLight);
    g.fillRect(3, 33, 16, 1, palette.accent);
    // Turntable platter on top.
    g.fillEllipse(11, 6, 9.4, 3.6, '#1c1a26');
    g.fillEllipse(11, 6, 7, 2.5, '#2c2838');
    g.fillEllipse(11, 6, 2, 1, palette.accent);
    g.set(11, 6, '#ffffff');
    // Tone arm.
    g.set(19, 2, '#c0c0d0');
    g.set(18, 3, '#c0c0d0');
    g.set(17, 4, '#c0c0d0');
    g.set(16, 5, '#ffffff');
    return g;
  });
}

/** Golden PS1-style memory-card chest (16×20). */
export function getMemoryCardChestSprite(): HTMLCanvasElement {
  return cachedArenaSprite('memcard', () => {
    const g = new PixelGrid(16, 20);
    const grey = '#8e8ea0';
    const gold = '#ffd23f';
    g.fillRect(1, 1, 14, 18, grey);
    // Clipped corner.
    g.set(14, 1, null);
    g.set(13, 1, null);
    g.set(14, 2, null);
    // Gold trim.
    g.fillRect(1, 1, 12, 1, gold);
    g.fillRect(1, 18, 14, 1, gold);
    g.fillRect(1, 1, 1, 18, gold);
    g.fillRect(14, 3, 1, 16, gold);
    g.set(13, 2, gold);
    g.fillRect(2, 2, 1, 15, '#b8b8c8');
    // Label with rainbow stripes.
    g.fillRect(3, 4, 10, 8, '#e8e8f0');
    g.fillRect(4, 5, 8, 1, '#ff3fa4');
    g.fillRect(4, 6, 8, 1, '#ffe14d');
    g.fillRect(4, 7, 8, 1, '#5cf2ff');
    g.fillRect(4, 8, 8, 1, '#5dff8a');
    g.fillRect(4, 10, 5, 1, '#4a4a5a');
    // Connector pins.
    for (let x = 3; x <= 12; x++) g.fillRect(x, 14, 1, 3, x % 2 === 0 ? '#2a2a36' : gold);
    return g;
  });
}

function buildSpeakerStack(color: string, accent: string): PixelGrid {
  const g = new PixelGrid(20, 32);
  const cab = '#1c1a24';
  const ring = shadeColor(color, 0.8);
  for (const top of [0, 16]) {
    g.fillRect(1, top, 18, 15, cab);
    g.fillRect(1, top, 18, 1, '#2e2c38');
    g.fillRect(1, top, 1, 15, '#2e2c38');
  }
  // Upper cab: tweeter + woofer.
  g.fillEllipse(10, 3.5, 1.6, 1.6, ring);
  g.set(10, 3, accent);
  g.fillEllipse(10, 10, 4.2, 4.2, ring);
  g.fillEllipse(10, 10, 3.2, 3.2, '#26242e');
  g.fillEllipse(10, 10, 1.2, 1.2, shadeColor(accent, 0.7));
  // Lower cab: big woofer + port.
  g.fillEllipse(10, 22, 5.2, 5.2, ring);
  g.fillEllipse(10, 22, 4.2, 4.2, '#26242e');
  g.fillEllipse(10, 22, 1.6, 1.6, shadeColor(accent, 0.7));
  g.fillRect(6, 29, 8, 1, '#0d0a12');
  g.set(3, 18, accent);
  return g;
}

function buildLantern(color: string, accent: string): PixelGrid {
  const g = new PixelGrid(12, 26);
  g.fillRect(5, 12, 2, 14, '#3a2a20');
  g.fillRect(3, 24, 6, 2, '#2a1a14');
  g.fillRect(5, 0, 2, 1, '#2a1a14');
  g.fillEllipse(5.5, 6.5, 5, 5.2, color);
  g.fillEllipse(4, 5, 1.6, 2, mixColor(color, '#ffffff', 0.55));
  for (const x of [2, 5, 9]) for (let y = 3; y <= 10; y += 2) g.set(x, y, shadeColor(color, 0.72));
  g.fillRect(3, 1, 6, 1, '#2a1a14');
  g.fillRect(3, 12, 6, 1, '#2a1a14');
  g.set(6, 13, accent);
  g.set(6, 14, accent);
  return g;
}

function buildPropObelisk(color: string, accent: string): PixelGrid {
  const g = new PixelGrid(14, 36);
  const stone = mixColor('#5a5468', color, 0.2);
  const dark = shadeColor(stone, 0.65);
  const light = mixColor(stone, '#ffffff', 0.25);
  for (let y = 0; y < 32; y++) {
    const half = y < 4 ? 1 + y : 4 + Math.floor((y - 4) / 14);
    g.fillRect(7 - half, y, half * 2, 1, stone);
    g.set(7 - half, y, light);
    g.set(6 + half, y, dark);
  }
  for (const y of [8, 14, 20, 26]) {
    g.fillRect(5, y, 4, 1, accent);
    g.set(6, y - 1, accent);
  }
  g.fillRect(1, 32, 12, 4, dark);
  g.fillRect(1, 32, 12, 1, light);
  return g;
}

function buildAmpWall(color: string, accent: string, seed: number): PixelGrid {
  const g = new PixelGrid(32, 24);
  // Amp head.
  g.fillRect(3, 0, 26, 7, '#1a1820');
  g.fillRect(4, 2, 24, 3, '#c8b890');
  for (let x = 6; x <= 26; x += 3) g.set(x, 3, '#0d0a12');
  g.fillRect(14, 1, 4, 1, accent);
  // Two cabinets with dithered grille cloth.
  const rng = createRng(seed);
  const knobTint = rng() < 0.5 ? color : accent;
  for (const left of [0, 16]) {
    g.fillRect(left, 8, 16, 16, '#2a2630');
    for (let y = 10; y < 22; y++) {
      for (let x = left + 2; x < left + 14; x++) {
        if (BAYER_4X4[y & 3][x & 3] < 6) g.set(x, y, '#3a3540');
      }
    }
    for (const [cx, cy] of [
      [left, 8],
      [left + 15, 8],
      [left, 23],
      [left + 15, 23],
    ]) {
      g.set(cx, cy, '#9a9aa8');
    }
    g.fillRect(left + 6, 22, 4, 1, knobTint);
  }
  return g;
}

/** Decorative concert stage prop sprite (bottom-anchored). */
export function getStagePropSprite(kind: StagePropKind, color: string, accent: string, seed: number): HTMLCanvasElement {
  const key = `prop|${kind}|${color}|${accent}|${kind === 'amp_wall' ? seed % 7 : 0}`;
  return cachedArenaSprite(key, () => {
    switch (kind) {
      case 'speaker_stack':
        return buildSpeakerStack(color, accent);
      case 'lantern':
        return buildLantern(color, accent);
      case 'obelisk':
        return buildPropObelisk(color, accent);
      case 'amp_wall':
      default:
        return buildAmpWall(color, accent, seed % 7);
    }
  });
}
