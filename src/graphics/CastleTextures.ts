import type { CastleStageTheme, WorldBiomeId } from '../game/WorldBiomes';
import battlefieldFloorUrl from '../assets/tilesets/metal_castle/battlefield_floor.png';
import battlefieldWallUrl from '../assets/tilesets/metal_castle/battlefield_wall.png';
import castleHallFloorUrl from '../assets/tilesets/metal_castle/castle_hall_floor.png';
import castleHallWallUrl from '../assets/tilesets/metal_castle/castle_hall_wall.png';
import dungeonFloorUrl from '../assets/tilesets/metal_castle/dungeon_floor.png';
import dungeonWallUrl from '../assets/tilesets/metal_castle/dungeon_wall.png';

/**
 * Cohesive 16-bit pixel-art textures for the three Cindervault stages:
 * - 'battlefield': LPC Classic (Sharm) dirt & stone gatehouse masonry
 * - 'castle_hall': LPC Revised diamond marble floor & LPC Classic hall masonry
 * - 'castle_dungeon': DCSS 32x32 (CC0) crypt flagstones & dark dungeon bricks
 * Procedural fallbacks render synchronously on frame 0 and are replaced as soon as
 * the bundled PNG assets finish decoding.
 *
 * All other world biomes use crisp, dark/muted 64x64 procedural pixel-art textures
 * (floor luma kept ~30-75 so actors, projectiles and pickups pop). `cyber_grid` and
 * `neon_tokyo` use 128x128 textures with an alpha material mask (a >= 0.5: lit gloss,
 * a < 0.5: emissive).
 * Caches are keyed by `${biome}:${stage}`.
 */

const floorCache = new Map<string, HTMLCanvasElement>();
const wallCache = new Map<string, HTMLCanvasElement>();
const stairCache = new Map<string, HTMLCanvasElement>();
let lavaCache: HTMLCanvasElement | null = null;
let castleTexturesVersion = 0;

export function getCastleTexturesVersion(): number {
  return castleTexturesVersion;
}

const FLOOR_ASSET_URLS: Record<CastleStageTheme, string> = {
  battlefield: battlefieldFloorUrl,
  castle_hall: castleHallFloorUrl,
  castle_dungeon: dungeonFloorUrl,
};

const WALL_ASSET_URLS: Record<CastleStageTheme, string> = {
  battlefield: battlefieldWallUrl,
  castle_hall: castleHallWallUrl,
  castle_dungeon: dungeonWallUrl,
};

function loadPngOntoCanvas(url: string, target: HTMLCanvasElement): void {
  if (typeof Image === 'undefined' || !url) return;
  const img = new Image();
  img.onload = () => {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w <= 0 || h <= 0) return;
    target.width = w;
    target.height = h;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    castleTexturesVersion++;
  };
  img.src = url;
}

function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

// ---------------------------------------------------------------------------
// Procedural biome textures (all non-metal_castle world biomes)
// ---------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;
type Painter = (ctx: Ctx) => void;
type StagePainters = Record<CastleStageTheme, Painter>;
interface BiomePainters {
  floor: StagePainters;
  wall: StagePainters;
  stair: StagePainters;
}
type ProceduralBiomeId = Exclude<WorldBiomeId, 'metal_castle'>;

const S = 64;

function paintProcedural(
  cache: Map<string, HTMLCanvasElement>,
  key: string,
  painter: Painter,
  w = S,
  h = w,
): HTMLCanvasElement {
  const [c, ctx] = mkCanvas(w, h);
  painter(ctx);
  cache.set(key, c);
  return c;
}

function px(ctx: Ctx, color: string, x: number, y: number, w = 1, h = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** Per-pixel wrapped plot so scattered details tile seamlessly. */
function dot(ctx: Ctx, color: string, x: number, y: number, w = 1, h = 1): void {
  ctx.fillStyle = color;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      ctx.fillRect((((x + i) % S) + S) % S, (((y + j) % S) + S) % S, 1, 1);
    }
  }
}

/** Rect drawn with toroidal wrap (for patches near tile edges). */
function wrapRect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.fillRect(x - S, y, w, h);
  ctx.fillRect(x, y - S, w, h);
  ctx.fillRect(x - S, y - S, w, h);
}

function h2(a: number, b: number, seed = 0): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fill(ctx: Ctx, color: string): void {
  px(ctx, color, 0, 0, S, S);
}

function speckle(ctx: Ctx, colors: readonly string[], n: number, seed: number, bigChance = 0): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    const c = colors[Math.floor(r() * colors.length)];
    dot(ctx, c, x, y, r() < bigChance ? 2 : 1, 1);
  }
}

function patches(
  ctx: Ctx,
  colors: readonly string[],
  n: number,
  seed: number,
  min: number,
  max: number,
): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    const w = min + Math.floor(r() * (max - min));
    const h = Math.max(2, Math.floor((min + r() * (max - min)) * 0.6));
    wrapRect(ctx, colors[i % colors.length], x, y, w, h);
  }
}

function cracks(ctx: Ctx, color: string, n: number, seed: number, len: number): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    let x = Math.floor(r() * S);
    let y = Math.floor(r() * S);
    const dx = r() < 0.5 ? 1 : -1;
    for (let k = 0; k < len; k++) {
      dot(ctx, color, x, y);
      if (r() < 0.55) x += dx;
      else y += 1;
    }
  }
}

interface TileOpts {
  grout: string;
  tones: readonly string[];
  w: number;
  h: number;
  stagger?: number;
  hi?: string;
  lo?: string;
  round?: boolean;
  seed?: number;
  pick?: (col: number, row: number) => number;
}

/** Seamless grid / staggered tiles, flagstones, bricks and cobbles. Returns nothing; tiles 64x64. */
function tiles(ctx: Ctx, o: TileOpts): void {
  fill(ctx, o.grout);
  const cols = S / o.w;
  for (let row = 0; row < S / o.h; row++) {
    const off = o.stagger ? (row % 2) * o.stagger : 0;
    for (let col = -1; col < cols; col++) {
      const x = col * o.w + off;
      const y = row * o.h;
      const ci = (col + cols) % cols;
      const idx = o.pick ? o.pick(ci, row) : h2(ci, row, o.seed ?? 0);
      const iw = o.w - 1;
      const ih = o.h - 1;
      px(ctx, o.tones[idx % o.tones.length], x, y, iw, ih);
      if (o.hi) {
        px(ctx, o.hi, x, y, iw, 1);
        px(ctx, o.hi, x, y, 1, ih);
      }
      if (o.lo) {
        px(ctx, o.lo, x, y + ih - 1, iw, 1);
        px(ctx, o.lo, x + iw - 1, y, 1, ih);
      }
      if (o.round) {
        px(ctx, o.grout, x, y);
        px(ctx, o.grout, x + iw - 1, y);
        px(ctx, o.grout, x, y + ih - 1);
        px(ctx, o.grout, x + iw - 1, y + ih - 1);
      }
    }
  }
}

interface PlankOpts {
  gap: string;
  tones: readonly string[];
  h: number;
  hi?: string;
  lo?: string;
  nail?: string;
  grain?: string;
  seed: number;
}

/** Horizontal boards with staggered butt joints (32px boards). */
function planks(ctx: Ctx, o: PlankOpts): void {
  fill(ctx, o.gap);
  const len = 32;
  const n = S / len;
  for (let row = 0; row < S / o.h; row++) {
    const y = row * o.h;
    const off = h2(row, 7, o.seed) % len;
    for (let k = -1; k < n; k++) {
      const x = k * len + off;
      const ki = (k + n) % n;
      const hv = h2(ki, row, o.seed);
      px(ctx, o.tones[hv % o.tones.length], x, y, len - 1, o.h - 1);
      if (o.hi) px(ctx, o.hi, x, y, len - 1, 1);
      if (o.lo) px(ctx, o.lo, x, y + o.h - 2, len - 1, 1);
      if (o.grain) {
        px(ctx, o.grain, x + 3 + (hv % 14), y + 2 + ((hv >>> 5) % Math.max(1, o.h - 5)), 9, 1);
        px(ctx, o.grain, x + 18 + ((hv >>> 9) % 8), y + 2 + ((hv >>> 13) % Math.max(1, o.h - 5)), 6, 1);
      }
      if (o.nail) {
        px(ctx, o.nail, x + 2, y + 2);
        px(ctx, o.nail, x + len - 4, y + 2);
      }
    }
  }
}

/** 16x16 alternating slat blocks (parquet / basket weave). */
function parquet(ctx: Ctx, gap: string, tones: readonly string[], hi: string, lo: string): void {
  fill(ctx, gap);
  for (let by = 0; by < 4; by++) {
    for (let bx = 0; bx < 4; bx++) {
      const vertical = (bx + by) % 2 === 0;
      for (let s = 0; s < 4; s++) {
        const tone = tones[h2(bx * 4 + s, by, 31) % tones.length];
        if (vertical) {
          const x = bx * 16 + s * 4;
          px(ctx, tone, x, by * 16, 3, 15);
          px(ctx, hi, x, by * 16, 1, 15);
          px(ctx, lo, x + 2, by * 16 + 1, 1, 14);
        } else {
          const y = by * 16 + s * 4;
          px(ctx, tone, bx * 16, y, 15, 3);
          px(ctx, hi, bx * 16, y, 15, 1);
          px(ctx, lo, bx * 16 + 1, y + 2, 14, 1);
        }
      }
    }
  }
}

function mosaic(
  ctx: Ctx,
  grout: string,
  cell: number,
  pick: (cx: number, cy: number) => string,
  y0 = 0,
  y1 = S,
): void {
  px(ctx, grout, 0, y0, S, y1 - y0);
  for (let cy = Math.floor(y0 / cell); cy < y1 / cell; cy++) {
    for (let cx = 0; cx < S / cell; cx++) {
      px(ctx, pick(cx, cy), cx * cell, cy * cell, cell - 1, cell - 1);
    }
  }
}

function grate(ctx: Ctx, bg: string, bar: string, hi: string, lo: string): void {
  fill(ctx, bg);
  for (let y = 0; y < S; y += 4) {
    px(ctx, bar, 0, y, S, 2);
    px(ctx, hi, 0, y, S, 1);
  }
  for (let x = 0; x < S; x += 8) {
    px(ctx, bar, x, 0, 2, S);
    px(ctx, lo, x + 1, 0, 1, S);
  }
}

/** Pointed gothic arch silhouette (w even). */
function archShape(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  const half = w / 2;
  for (let j = 0; j < h; j++) {
    const inset = Math.max(0, half - 1 - j);
    px(ctx, color, x + inset, y + j, w - inset * 2, 1);
  }
}

function lancet(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  frame: string,
  lead: string,
  panes: readonly string[],
  seed: number,
): void {
  archShape(ctx, frame, x - 1, y - 1, w + 2, h + 2);
  const half = w / 2;
  for (let j = 0; j < h; j++) {
    const inset = Math.max(0, half - 1 - j);
    for (let i = inset; i < w - inset; i++) {
      px(ctx, panes[h2(i >> 1, j >> 1, seed) % panes.length], x + i, y + j);
    }
  }
  px(ctx, lead, x + half - 1, y + half, 1, h - half);
  for (let j = half + 3; j < h; j += 6) px(ctx, lead, x, y + j, w, 1);
}

function band(ctx: Ctx, y: number, h: number, color: string, hi?: string, lo?: string): void {
  px(ctx, color, 0, y, S, h);
  if (hi) px(ctx, hi, 0, y, S, 1);
  if (lo) px(ctx, lo, 0, y + h - 1, S, 1);
}

function rivetGrid(ctx: Ctx, w: number, h: number, stagger: number, rivet: string, shadow: string): void {
  for (let row = 0; row < S / h; row++) {
    const off = (row % 2) * stagger;
    for (let col = -1; col < S / w; col++) {
      const x = col * w + off;
      const y = row * h;
      for (const [rx, ry] of [
        [3, 3],
        [w - 5, 3],
        [3, h - 5],
        [w - 5, h - 5],
      ] as const) {
        px(ctx, shadow, x + rx + 1, y + ry + 1);
        px(ctx, rivet, x + rx, y + ry);
      }
    }
  }
}

interface WainscotOpts {
  velvet: string;
  velvetHi: string;
  velvetLo: string;
  damask: string;
  rail: string;
  railHi: string;
  wood: string;
  woodHi: string;
  woodLo: string;
}

function wainscot(ctx: Ctx, o: WainscotOpts): void {
  px(ctx, o.velvet, 0, 0, S, 40);
  for (let x = 0; x < S; x += 8) {
    px(ctx, o.velvetLo, x, 0, 2, 40);
    px(ctx, o.velvetHi, x + 5, 0, 1, 40);
  }
  for (let cy = 8; cy < 40; cy += 16) {
    for (let cx = 8; cx < S; cx += 16) {
      const ox = (cy / 8) % 2 === 1 ? 0 : 8;
      px(ctx, o.damask, cx + ox - 1, cy - 3, 2, 6);
      px(ctx, o.damask, cx + ox - 3, cy - 1, 6, 2);
    }
  }
  band(ctx, 38, 3, o.rail, o.railHi, o.woodLo);
  px(ctx, o.woodLo, 0, 41, S, 23);
  for (let x = 0; x < S; x += 16) {
    px(ctx, o.wood, x + 2, 43, 12, 18);
    px(ctx, o.woodHi, x + 2, 43, 12, 1);
    px(ctx, o.woodHi, x + 2, 43, 1, 18);
    px(ctx, o.woodLo, x + 4, 46, 8, 1);
  }
  band(ctx, 62, 2, o.rail, o.railHi);
}

interface LogOpts {
  chink: string;
  tones: readonly string[];
  hi: string;
  lo: string;
  grain: string;
  seed: number;
}

function logs(ctx: Ctx, o: LogOpts): void {
  fill(ctx, o.chink);
  for (let row = 0; row < 4; row++) {
    const y = row * 16;
    px(ctx, o.tones[h2(row, 3, o.seed) % o.tones.length], 0, y + 1, S, 14);
    px(ctx, o.hi, 0, y + 3, S, 2);
    px(ctx, o.lo, 0, y + 11, S, 3);
    const hv = h2(row, 9, o.seed);
    px(ctx, o.grain, hv % 40, y + 7, 14, 1);
    px(ctx, o.grain, (hv >>> 8) % 40 + 10, y + 9, 10, 1);
    // butt joint with end-grain ring
    const jx = (row % 2) * 32 + 12;
    px(ctx, o.chink, jx, y + 1, 1, 14);
    px(ctx, o.lo, jx + 1, y + 6, 1, 4);
  }
}

interface StepOpts {
  bg: string;
  tread: string;
  lip: string;
  riser: string;
  shadow?: string;
  nosing?: string;
  nosingHi?: string;
  detail?: (ctx: Ctx, y: number, s: number) => void;
}

/** 4 steps per tile, matching the metal_castle stair layout (tread y+1..10, riser y+11..14). */
function steps(o: StepOpts): Painter {
  return (ctx) => {
    fill(ctx, o.bg);
    for (let s = 0; s < 4; s++) {
      const y = s * 16;
      px(ctx, o.tread, 1, y + 1, 62, 10);
      px(ctx, o.lip, 1, y + 1, 62, 2);
      if (o.nosing) {
        px(ctx, o.nosing, 1, y + 9, 62, 2);
        if (o.nosingHi) px(ctx, o.nosingHi, 1, y + 9, 62, 1);
      }
      px(ctx, o.riser, 1, y + 11, 62, 4);
      if (o.shadow) px(ctx, o.shadow, 1, y + 14, 62, 1);
      o.detail?.(ctx, y, s);
    }
  };
}

// --- cyber_grid (128x128 with alpha material mask) ----------------------------
// Alpha channel encodes WebGL material properties:
//   a >= 128 (0.5): lit surface, gloss = (a - 128) / 127
//     - matte recesses: 128..145
//     - glossy panels:  160..255
//   64 <= a < 128: emissive surface (not dimmed by lighting), typically 90..115.
// All fills use pxA/fillA (clearRect + fillRect) so exact alpha values are written.

const CS = 128;

// Material palette (pre-light sRGB)
const CG_SILVER_LO = '#46505f';
const CG_SILVER = '#6b778a';
const CG_SILVER_HI = '#9eabbd';

const CG_GUN_LO = '#10141b';
const CG_GUN = '#1b212c';
const CG_GUN_HI = '#2a3240';

const CG_IVORY_LO = '#8c949e';
const CG_IVORY = '#c4ccd5';
const CG_IVORY_HI = '#eef3f7';

// Energy accents
const CG_CYAN = '#1ee8ff';
const CG_CYAN_HOT = '#5ff3ff';
const CG_CYAN_DIM = '#0f6f80';
const CG_CYAN_GLOW = '#0d3f4d';
const CG_AMBER = '#ffb347';
const CG_MAGENTA = '#ff4fd8';
const CG_WHITE_HOT = '#f4fdff';

// Alpha constants
const A_MATTE = 132;
const A_RECESS = 138;
const A_SATIN = 172;
const A_GLOSS = 215;
const A_GLASS = 240;
const A_EMIS = 96;
const A_EMIS_SOFT = 112;
const A_EMIS_AMBER = 102;
const A_EMIS_WHITE = 94;

const _rgbCache = new Map<string, [number, number, number]>();
function hexToRgb(hex: string): [number, number, number] {
  const cached = _rgbCache.get(hex);
  if (cached) return cached;
  const v = parseInt(hex.slice(1), 16);
  const rgb: [number, number, number] = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  _rgbCache.set(hex, rgb);
  return rgb;
}

function rgbaStr(r: number, g: number, b: number, a255: number): string {
  return `rgba(${r},${g},${b},${(a255 / 255).toFixed(4)})`;
}

/** Write exact RGBA pixels by clearing the target rect first so alpha encodes the material mask. */
function pxA(ctx: Ctx, hex: string, a255: number, x: number, y: number, w = 1, h = 1): void {
  const [r, g, b] = hexToRgb(hex);
  ctx.clearRect(x, y, w, h);
  ctx.fillStyle = rgbaStr(r, g, b, a255);
  ctx.fillRect(x, y, w, h);
}

function fillA(ctx: Ctx, hex: string, a255: number): void {
  pxA(ctx, hex, a255, 0, 0, CS, CS);
}

/** Shift RGB brightness by pct (e.g. +0.03 / -0.03) clamped to 0..255. */
function shiftRgbStr(rgb: [number, number, number], delta: number, a255: number): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] + delta)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] + delta)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] + delta)));
  return rgbaStr(r, g, b, a255);
}

/**
 * 3-step beveled panel with deterministic 1px dither-noise pass (±3% luma).
 * Preserves exact alpha mask across the panel and bevel edges.
 */
function cyberPanel(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fillHex: string,
  hiHex: string,
  loHex: string,
  alpha: number,
  seed: number,
): void {
  if (w <= 0 || h <= 0) return;
  pxA(ctx, fillHex, alpha, x, y, w, h);

  // Deterministic 1px dither-noise (±3% luma)
  const baseRgb = hexToRgb(fillHex);
  const dPos = shiftRgbStr(baseRgb, 8, alpha);
  const dNeg = shiftRgbStr(baseRgb, -8, alpha);
  for (let py = y + 1; py < y + h - 1; py++) {
    for (let px = x + 1; px < x + w - 1; px++) {
      const hv = h2(px, py, seed) & 15;
      if (hv === 0) {
        ctx.clearRect(px, py, 1, 1);
        ctx.fillStyle = dPos;
        ctx.fillRect(px, py, 1, 1);
      } else if (hv === 1) {
        ctx.clearRect(px, py, 1, 1);
        ctx.fillStyle = dNeg;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  // Step 1: outer bevel (1px hi top-left, 1px lo bottom-right)
  pxA(ctx, hiHex, alpha, x, y, w - 1, 1);
  pxA(ctx, hiHex, alpha, x, y, 1, h - 1);
  pxA(ctx, loHex, alpha, x + 1, y + h - 1, w - 1, 1);
  pxA(ctx, loHex, alpha, x + w - 1, y + 1, 1, h - 1);
  // Step 2: subtle corner chamfer pixels
  pxA(ctx, loHex, A_MATTE, x, y);
  pxA(ctx, loHex, A_MATTE, x + w - 1, y);
  pxA(ctx, loHex, A_MATTE, x, y + h - 1);
  pxA(ctx, loHex, A_MATTE, x + w - 1, y + h - 1);
  // Step 3: inner micro-highlight for crisp metallic read on larger panels
  if (w >= 12 && h >= 12) {
    pxA(ctx, hiHex, Math.min(255, alpha + 12), x + 1, y + 1, w - 4, 1);
    pxA(ctx, hiHex, Math.min(255, alpha + 12), x + 1, y + 1, 1, h - 4);
  }
}

/** Corner rivets with 1px drop shadow. */
function cyberRivets(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  hiHex: string,
  loHex: string,
  inset = 3,
  alpha = A_GLOSS,
): void {
  const pts: [number, number][] = [
    [x + inset, y + inset],
    [x + w - inset - 1, y + inset],
    [x + inset, y + h - inset - 1],
    [x + w - inset - 1, y + h - inset - 1],
  ];
  for (const [rx, ry] of pts) {
    pxA(ctx, loHex, A_MATTE, rx + 1, ry + 1, 1, 1);
    pxA(ctx, hiHex, alpha, rx, ry, 1, 1);
  }
}

/** Horizontal louvered vent slats. */
function cyberVent(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  slotHex: string,
  barHex: string,
  hiHex: string,
  frameHex: string,
  alpha = A_GLOSS,
): void {
  pxA(ctx, frameHex, A_MATTE, x, y, w, h);
  for (let sy = y + 1; sy < y + h - 1; sy += 3) {
    pxA(ctx, slotHex, A_MATTE, x + 1, sy, w - 2, 1);
    if (sy + 1 < y + h - 1) pxA(ctx, barHex, alpha, x + 1, sy + 1, w - 2, 1);
    if (sy + 2 < y + h - 1) pxA(ctx, hiHex, alpha, x + 1, sy + 2, w - 2, 1);
  }
}

/** Perforated dot-grid or hexagonal drain grille. */
function cyberGrille(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  mode: 'hex' | 'perf',
  bgHex: string,
  holeHex: string,
  hiHex: string,
  frameHex: string,
  bgAlpha = A_GLOSS,
): void {
  pxA(ctx, frameHex, A_MATTE, x, y, w, h);
  pxA(ctx, bgHex, bgAlpha, x + 1, y + 1, w - 2, h - 2);
  if (mode === 'perf') {
    for (let py = y + 4; py < y + h - 3; py += 4) {
      for (let px = x + 4; px < x + w - 3; px += 4) {
        pxA(ctx, holeHex, A_MATTE, px, py, 2, 2);
        pxA(ctx, hiHex, bgAlpha, px, py - 1, 1, 1);
      }
    }
  } else {
    // Honeycomb hex drain cells
    let row = 0;
    for (let py = y + 3; py < y + h - 3; py += 4) {
      const off = (row & 1) * 3;
      for (let px = x + 3 + off; px < x + w - 4; px += 6) {
        pxA(ctx, holeHex, A_MATTE, px, py, 3, 2);
        pxA(ctx, holeHex, A_MATTE, px + 1, py - 1, 1, 4);
        pxA(ctx, hiHex, bgAlpha, px, py - 1, 1, 1);
      }
      row++;
    }
  }
}

/** 45-degree PCB trace with optional 2px via rings at endpoints. */
function cyberTrace45(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  alpha: number,
  viaColor?: string,
  viaAlpha?: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const diag = Math.min(adx, ady);
  const sx = dx >= 0 ? 1 : -1;
  const sy = dy >= 0 ? 1 : -1;

  // Draw diagonal 45-degree segment first, then straight remainder
  let cx = x0;
  let cy = y0;
  for (let i = 0; i < diag; i++) {
    pxA(ctx, color, alpha, cx, cy, 1, 1);
    cx += sx;
    cy += sy;
  }
  if (cx === x1) {
    const minY = Math.min(cy, y1);
    pxA(ctx, color, alpha, cx, minY, 1, Math.abs(y1 - cy) + 1);
  } else {
    const minX = Math.min(cx, x1);
    pxA(ctx, color, alpha, minX, cy, Math.abs(x1 - cx) + 1, 1);
  }

  if (viaColor) {
    const va = viaAlpha ?? alpha;
    for (const [vx, vy] of [
      [x0, y0],
      [x1, y1],
    ] as const) {
      pxA(ctx, viaColor, va, vx - 1, vy - 1, 3, 3);
      pxA(ctx, CG_GUN_LO, A_MATTE, vx, vy, 1, 1);
    }
  }
}

const GLYPHS_3X5: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  X: ['101', '101', '010', '101', '101'],
  '>': ['100', '010', '001', '010', '100'],
  '<': ['001', '010', '100', '010', '001'],
};

/** 3x5 bitmap decal glyphs for silkscreen labels and lane markers. */
function cyberGlyph3x5(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  color: string,
  alpha: number,
): void {
  let ox = x;
  for (let i = 0; i < text.length; i++) {
    const g = GLYPHS_3X5[text[i]];
    if (g) {
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 3; c++) {
          if (g[r][c] === '1') pxA(ctx, color, alpha, ox + c, y + r, 1, 1);
        }
      }
    }
    ox += 4;
  }
}

/** Diagonal hazard stripes (e.g. amber/black caution trim). */
function cyberHazard(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  stripeA: string,
  stripeB: string,
  alphaA: number,
  alphaB: number,
  pitch = 4,
): void {
  const [rA, gA, bA] = hexToRgb(stripeA);
  const [rB, gB, bB] = hexToRgb(stripeB);
  const colA = rgbaStr(rA, gA, bA, alphaA);
  const colB = rgbaStr(rB, gB, bB, alphaB);
  ctx.clearRect(x, y, w, h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      ctx.fillStyle = ((px + py) % (pitch * 2)) < pitch ? colA : colB;
      ctx.fillRect(x + px, y + py, 1, 1);
    }
  }
}

/** Emissive light strip (alpha < 128 so lighting never dims it). */
function cyberLightStrip(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  coreHex: string,
  glowHex: string,
  coreAlpha = A_EMIS,
  glowAlpha = A_EMIS_SOFT,
): void {
  if (w >= h) {
    pxA(ctx, glowHex, glowAlpha, x, y - 1, w, h + 2);
    pxA(ctx, coreHex, coreAlpha, x, y, w, h);
  } else {
    pxA(ctx, glowHex, glowAlpha, x - 1, y, w + 2, h);
    pxA(ctx, coreHex, coreAlpha, x, y, w, h);
  }
}

/** Symmetric 1px gunmetal channel border so mirror/transpose anti-tiling is seamless. */
function cyberBorderSeam(ctx: Ctx): void {
  pxA(ctx, CG_GUN_LO, A_MATTE, 0, 0, CS, 1);
  pxA(ctx, CG_GUN_LO, A_MATTE, 0, CS - 1, CS, 1);
  pxA(ctx, CG_GUN_LO, A_MATTE, 0, 0, 1, CS);
  pxA(ctx, CG_GUN_LO, A_MATTE, CS - 1, 0, 1, CS);
}

/** 128x128 lit megastructure skyscraper facade wall texture. */
function cyberMegastructureWall(
  ctx: Ctx,
  spandrelHex: string,
  wallHex: string,
  ribHi: string,
  ribLo: string,
  winWeights: readonly [string, number][],
  seed: number,
  capHex = CG_SILVER,
  capHi = CG_SILVER_HI,
  capLo = CG_SILVER_LO,
): void {
  // Base wall slab
  fillA(ctx, wallHex, A_RECESS);

  // Subtle horizontal structural floor-slab lines
  for (let y = 16; y < 96; y += 8) {
    pxA(ctx, CG_GUN_LO, A_MATTE, 0, y, CS, 1);
  }

  // 4px anodized silver cap row at top (y = 0..3)
  pxA(ctx, capHi, A_GLOSS + 20, 0, 0, CS, 1);
  pxA(ctx, capHex, A_GLOSS + 10, 0, 1, CS, 2);
  pxA(ctx, capLo, A_SATIN, 0, 3, CS, 1);

  // Gunmetal spandrel band (y = 4..13)
  pxA(ctx, spandrelHex, A_SATIN, 0, 4, CS, 10);
  pxA(ctx, CG_GUN_HI, A_SATIN, 0, 4, CS, 1);
  pxA(ctx, CG_GUN_LO, A_MATTE, 0, 13, CS, 1);

  // Subtle recessed dark base (y = 92..127)
  pxA(ctx, CG_GUN_LO, A_MATTE, 0, 92, CS, 36);
  pxA(ctx, CG_GUN, A_RECESS, 0, 93, CS, 2);
  for (let bx = 4; bx < CS; bx += 16) {
    cyberVent(ctx, bx, 100, 10, 12, '#080b10', CG_GUN, CG_GUN_HI, CG_GUN_LO, A_RECESS);
  }
  pxA(ctx, CG_GUN_HI, A_SATIN, 0, 124, CS, 1);
  pxA(ctx, CG_GUN_LO, A_MATTE, 0, 127, CS, 1);

  // 3 rows of 2x3px skyscraper windows (~35% lit, emissive cyan/amber/white)
  const totalWeight = winWeights.reduce((acc, [, w]) => acc + w, 0);
  const windowBandYs = [20, 42, 64];
  for (let band = 0; band < windowBandYs.length; band++) {
    const bandY = windowBandYs[band];
    // Thin spandrel ledge above each window tier
    pxA(ctx, CG_GUN_HI, A_SATIN, 0, bandY - 4, CS, 1);
    pxA(ctx, CG_GUN_LO, A_MATTE, 0, bandY - 3, CS, 1);
    for (let bay = 0; bay < 8; bay++) {
      const bayX = bay * 16 + 2;
      for (let sub = 0; sub < 3; sub++) {
        const wy = bandY + sub * 5;
        for (let col = 0; col < 3; col++) {
          const wx = bayX + 1 + col * 4;
          const hv = h2(bay * 3 + col, band * 3 + sub, seed);
          const lit = (hv % 100) < 35;
          if (lit) {
            let pick = (hv >>> 8) % totalWeight;
            let color = winWeights[0][0];
            for (const [c, w] of winWeights) {
              if (pick < w) {
                color = c;
                break;
              }
              pick -= w;
            }
            const ea = color === CG_WHITE_HOT ? A_EMIS_WHITE : color === CG_AMBER ? A_EMIS_AMBER : A_EMIS;
            pxA(ctx, color, ea, wx, wy, 2, 3);
          } else {
            // Unlit dark reflective window pane
            pxA(ctx, '#090d14', A_GLASS, wx, wy, 2, 3);
          }
        }
      }
    }
  }

  // Vertical structural ribs every 16px (full height below cap)
  for (let x = 0; x < CS; x += 16) {
    pxA(ctx, ribLo, A_MATTE, x, 4, 1, 124);
    pxA(ctx, ribHi, A_GLOSS, x + 1, 4, 1, 124);
  }
}

/** 128x128 cyber stairs: anodized silver treads, amber caution nosing, cyan riser glow. */
function cyberStairs(
  ctx: Ctx,
  riserAccent?: (ctx: Ctx, y: number, s: number) => void,
): void {
  fillA(ctx, CG_GUN_LO, A_MATTE);
  // 4 steps per 128px texture (each step = 32px tall)
  for (let s = 0; s < 4; s++) {
    const y = s * 32;
    // Anodized silver tread (y+1 .. y+19)
    cyberPanel(ctx, 2, y + 1, CS - 4, 19, CG_SILVER, CG_SILVER_HI, CG_SILVER_LO, A_GLOSS, 300 + s);
    // Subtle anti-slip grip ribs across tread
    for (let gx = 10; gx < CS - 10; gx += 12) {
      pxA(ctx, CG_SILVER_LO, A_SATIN, gx, y + 6, 8, 1);
      pxA(ctx, CG_SILVER_HI, A_GLOSS, gx, y + 7, 8, 1);
    }
    // Amber caution nosing (interactive stairs!) y+20..y+22
    pxA(ctx, CG_AMBER, A_EMIS_AMBER, 2, y + 20, CS - 4, 2);
    pxA(ctx, CG_WHITE_HOT, A_EMIS_WHITE, 2, y + 20, CS - 4, 1);
    // Caution corner ticks
    cyberHazard(ctx, 2, y + 20, 12, 3, CG_AMBER, CG_GUN_LO, A_EMIS_AMBER, A_MATTE, 2);
    cyberHazard(ctx, CS - 14, y + 20, 12, 3, CG_AMBER, CG_GUN_LO, A_EMIS_AMBER, A_MATTE, 2);
    // Recessed gunmetal riser (y+23..y+30)
    pxA(ctx, CG_GUN_LO, A_MATTE, 2, y + 23, CS - 4, 8);
    // Emissive cyan under-nosing glow
    cyberLightStrip(ctx, 4, y + 24, CS - 8, 1, CG_CYAN_HOT, CG_CYAN_GLOW, A_EMIS, A_EMIS_SOFT);
    riserAccent?.(ctx, y, s);
    // Side rail brackets
    pxA(ctx, CG_GUN_HI, A_GLOSS, 0, y, 2, 32);
    pxA(ctx, CG_GUN_HI, A_GLOSS, CS - 2, y, 2, 32);
  }
  cyberBorderSeam(ctx);
}

const CYBER_GRID: BiomePainters = {
  floor: {
    // Data Highway (battlefield): brushed carbon road deck, 64x64 anodized silver access plates
    // in 2 diagonal corners, 32px hex-grille drains, white 2px lane dashes, amber edge ticks,
    // and an emissive cyan channel strip.
    battlefield: (ctx) => {
      // Brushed gunmetal carbon road deck
      fillA(ctx, '#1b222e', A_SATIN);
      const darkRgb = hexToRgb('#161c26');
      const lightRgb = hexToRgb('#222b3a');
      const darkCol = rgbaStr(darkRgb[0], darkRgb[1], darkRgb[2], A_MATTE);
      const lightCol = rgbaStr(lightRgb[0], lightRgb[1], lightRgb[2], A_SATIN);
      for (let y = 0; y < CS; y += 2) {
        for (let x = 0; x < CS; x += 2) {
          if (((x >> 1) + (y >> 1)) % 4 < 2) {
            ctx.clearRect(x, y, 2, 2);
            ctx.fillStyle = darkCol;
            ctx.fillRect(x, y, 2, 2);
          } else if (h2(x, y, 71) % 5 === 0) {
            ctx.clearRect(x, y, 2, 1);
            ctx.fillStyle = lightCol;
            ctx.fillRect(x, y, 2, 1);
          }
        }
      }

      // Two 64x64 anodized silver access plates in opposite corners (stay inside symmetric border)
      for (const [ax, ay, seed] of [
        [2, 2, 101],
        [66, 66, 102],
      ] as const) {
        cyberPanel(ctx, ax, ay, 60, 60, CG_SILVER, CG_SILVER_HI, CG_SILVER_LO, A_GLOSS, seed);
        // Sub-plate seam lines for dense pixel-art breakup
        pxA(ctx, CG_GUN_LO, A_MATTE, ax + 30, ay + 4, 1, 52);
        pxA(ctx, CG_GUN_LO, A_MATTE, ax + 4, ay + 30, 52, 1);
        cyberRivets(ctx, ax, ay, 60, 60, CG_IVORY_HI, CG_GUN_LO, 4, A_GLOSS);
        // Small inset service latch
        cyberPanel(ctx, ax + 8, ay + 8, 16, 10, CG_GUN, CG_GUN_HI, CG_GUN_LO, A_RECESS, seed + 10);
        pxA(ctx, CG_AMBER, A_EMIS_AMBER, ax + 14, ay + 12, 4, 2);
        // Louver vent on opposite quadrant of access plate
        cyberVent(ctx, ax + 34, ay + 36, 20, 14, CG_GUN_LO, CG_SILVER_LO, CG_SILVER, CG_GUN_LO, A_GLOSS);
      }

      // Two 32px hex-grille drains in the open carbon road quadrants
      cyberGrille(ctx, 80, 14, 32, 32, 'hex', CG_GUN_HI, '#0a0e14', CG_SILVER_LO, CG_GUN_LO, A_SATIN);
      cyberGrille(ctx, 16, 82, 32, 32, 'hex', CG_GUN_HI, '#0a0e14', CG_SILVER_LO, CG_GUN_LO, A_SATIN);

      // White 2px lane dashes across the carbon deck
      for (const lx of [68, 86, 104]) {
        pxA(ctx, CG_IVORY_HI, A_GLOSS, lx, 54, 10, 2);
      }
      for (const lx of [12, 30, 48]) {
        pxA(ctx, CG_IVORY_HI, A_GLOSS, lx, 72, 10, 2);
      }

      // Amber edge ticks along highway shoulders
      for (let tx = 6; tx < CS - 6; tx += 12) {
        if (tx >= 60 && tx <= 68) continue;
        pxA(ctx, CG_AMBER, A_EMIS_AMBER, tx, 2, 4, 2);
        pxA(ctx, CG_AMBER, A_EMIS_AMBER, tx, CS - 4, 4, 2);
      }

      // Recessed emissive cyan channel strip horizontally through the center (y=62..65)
      pxA(ctx, CG_GUN_LO, A_MATTE, 1, 61, CS - 2, 6);
      cyberLightStrip(ctx, 2, 63, CS - 4, 2, CG_CYAN_HOT, CG_CYAN_GLOW, A_EMIS, A_EMIS_SOFT);

      // Road stencil glyphs
      cyberGlyph3x5(ctx, '04', 69, 10, CG_IVORY, A_SATIN);
      cyberGlyph3x5(ctx, '>', 114, 26, CG_AMBER, A_EMIS_AMBER);
      cyberGlyph3x5(ctx, '>', 6, 94, CG_AMBER, A_EMIS_AMBER);

      cyberBorderSeam(ctx);
    },

    // Server Vault (castle_hall): brightest cyber floor! Anodized silver perforated 2x2
    // data-center raised floor (4px dot-grid perforation), cold-aisle blue vent grates,
    // thin gunmetal grid seams, and cable-tray hatches with amber latches.
    castle_hall: (ctx) => {
      fillA(ctx, CG_GUN, A_MATTE);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const x = col * 32 + 1;
          const y = row * 32 + 1;
          const w = 30;
          const h = 30;
          const tileIdx = row * 4 + col;
          const isVent = tileIdx % 4 === 2 && (row === 0 || row === 2);
          const isHatch = (row === 1 && col === 1) || (row === 3 && col === 3);

          if (isVent) {
            // Solid silver frame with cold-aisle blue vent grate
            cyberPanel(ctx, x, y, w, h, CG_SILVER, CG_SILVER_HI, CG_SILVER_LO, A_GLOSS, 200 + tileIdx);
            cyberVent(ctx, x + 3, y + 4, w - 6, h - 8, '#0c2233', '#245d80', '#3d8cb3', CG_GUN_LO, A_SATIN);
            // Small emissive cyan airflow indicator LED
            pxA(ctx, CG_CYAN_HOT, A_EMIS, x + w - 7, y + 2, 3, 1);
          } else if (isHatch) {
            // Cable-tray hatch with amber latches
            cyberPanel(ctx, x, y, w, h, CG_SILVER_LO, CG_SILVER_HI, CG_GUN_LO, A_GLOSS, 220 + tileIdx);
            cyberPanel(ctx, x + 4, y + 4, w - 8, h - 8, CG_GUN, CG_GUN_HI, CG_GUN_LO, A_RECESS, 240 + tileIdx);
            // Twin amber latches
            pxA(ctx, CG_AMBER, A_EMIS_AMBER, x + 7, y + 13, 5, 4);
            pxA(ctx, CG_AMBER, A_EMIS_AMBER, x + w - 12, y + 13, 5, 4);
            pxA(ctx, CG_GUN_LO, A_MATTE, x + 9, y + 14, 1, 2);
            pxA(ctx, CG_GUN_LO, A_MATTE, x + w - 10, y + 14, 1, 2);
            cyberRivets(ctx, x, y, w, h, CG_IVORY_HI, CG_GUN_LO, 2, A_GLOSS);
          } else {
            // Light anodized silver perforated raised-floor tile (4px dot-grid perforation)
            const tone = (row + col) % 2 === 0 ? '#7c889c' : CG_SILVER;
            cyberPanel(ctx, x, y, w, h, tone, CG_IVORY, CG_SILVER_LO, A_GLOSS, 260 + tileIdx);
            // 4px dot-grid perforation holes
            for (let py = y + 4; py < y + h - 3; py += 4) {
              for (let px = x + 4; px < x + w - 3; px += 4) {
                pxA(ctx, CG_GUN, A_MATTE, px, py, 2, 2);
                pxA(ctx, CG_SILVER_HI, A_GLOSS, px, py - 1, 1, 1);
              }
            }
            // Subtle corner rivets on select tiles
            if ((row + col) % 2 === 0) {
              cyberRivets(ctx, x, y, w, h, CG_IVORY_HI, CG_GUN_LO, 2, A_GLOSS);
            }
          }
        }
      }
      // Thin crisp ivory/silver intersection pins
      for (let gy = 32; gy < CS; gy += 32) {
        for (let gx = 32; gx < CS; gx += 32) {
          pxA(ctx, CG_SILVER_HI, A_GLOSS, gx - 1, gy - 1, 2, 2);
        }
      }
      // Data-center silkscreen aisle ID
      cyberGlyph3x5(ctx, 'A2', 6, 4, CG_GUN_LO, A_MATTE);
      cyberGlyph3x5(ctx, 'B4', 70, 68, CG_GUN_LO, A_MATTE);
      cyberBorderSeam(ctx);
    },

    // Laser Mainframe Core (castle_dungeon): black-glass PCB with 45° diagonal emissive
    // cyan traces, magenta via rings, gold/amber chip pads, and silkscreen glyphs.
    castle_dungeon: (ctx) => {
      // Glossy black-glass PCB substrate
      fillA(ctx, '#0b1018', A_GLASS);
      // Subtle internal fiberglass micro-grid
      const subRgb = hexToRgb('#111824');
      const subCol = rgbaStr(subRgb[0], subRgb[1], subRgb[2], A_SATIN);
      for (let y = 0; y < CS; y += 8) {
        ctx.clearRect(0, y, CS, 1);
        ctx.fillStyle = subCol;
        ctx.fillRect(0, y, CS, 1);
      }
      for (let x = 0; x < CS; x += 8) {
        ctx.clearRect(x, 0, 1, CS);
        ctx.fillStyle = subCol;
        ctx.fillRect(x, 0, 1, CS);
      }

      // 45° diagonal emissive cyan traces breaking the orthogonal grid
      cyberTrace45(ctx, 10, 10, 48, 48, CG_CYAN, A_EMIS, CG_CYAN_HOT, A_EMIS);
      cyberTrace45(ctx, 16, 8, 56, 48, CG_CYAN_HOT, A_EMIS, CG_MAGENTA, A_EMIS);
      cyberTrace45(ctx, 116, 12, 74, 54, CG_CYAN, A_EMIS, CG_CYAN_HOT, A_EMIS);
      cyberTrace45(ctx, 110, 10, 68, 52, CG_CYAN_DIM, A_EMIS_SOFT, CG_MAGENTA, A_EMIS);
      cyberTrace45(ctx, 12, 114, 54, 72, CG_CYAN_HOT, A_EMIS, CG_MAGENTA, A_EMIS);
      cyberTrace45(ctx, 20, 118, 60, 78, CG_CYAN, A_EMIS, CG_CYAN_HOT, A_EMIS);
      cyberTrace45(ctx, 116, 114, 76, 74, CG_CYAN, A_EMIS, CG_CYAN_HOT, A_EMIS);
      cyberTrace45(ctx, 48, 64, 80, 64, CG_CYAN_HOT, A_EMIS, CG_MAGENTA, A_EMIS);
      cyberTrace45(ctx, 64, 20, 64, 48, CG_CYAN, A_EMIS_SOFT);
      cyberTrace45(ctx, 64, 80, 64, 108, CG_CYAN, A_EMIS_SOFT);

      // Gold/amber IC chip packages with beveled gunmetal lids
      for (const [cx, cy, cw, ch] of [
        [20, 46, 22, 18],
        [86, 62, 22, 20],
        [52, 8, 24, 14],
      ] as const) {
        // Gold/amber solder pins along top & bottom
        for (let px = cx + 2; px < cx + cw - 2; px += 4) {
          pxA(ctx, CG_AMBER, A_GLOSS, px, cy - 2, 2, 2);
          pxA(ctx, CG_AMBER, A_GLOSS, px, cy + ch, 2, 2);
        }
        cyberPanel(ctx, cx, cy, cw, ch, CG_GUN, CG_GUN_HI, CG_GUN_LO, A_RECESS, cx + cy);
        // Amber orientation dot (emissive)
        pxA(ctx, CG_AMBER, A_EMIS_AMBER, cx + 3, cy + 3, 2, 2);
      }

      // Scattered gold/amber test pads
      for (const [px, py] of [
        [8, 62],
        [118, 62],
        [62, 116],
        [34, 96],
        [94, 30],
      ] as const) {
        pxA(ctx, CG_AMBER, A_GLOSS, px, py, 3, 3);
        pxA(ctx, CG_GUN_LO, A_MATTE, px + 1, py + 1, 1, 1);
      }

      // Standalone magenta hazard via rings
      for (const [vx, vy] of [
        [36, 36],
        [92, 92],
        [64, 64],
      ] as const) {
        pxA(ctx, CG_MAGENTA, A_EMIS, vx - 2, vy - 2, 5, 5);
        pxA(ctx, CG_GUN_LO, A_MATTE, vx - 1, vy - 1, 3, 3);
        pxA(ctx, CG_WHITE_HOT, A_EMIS_WHITE, vx, vy, 1, 1);
      }

      // Silkscreen glyphs
      cyberGlyph3x5(ctx, 'U1', 24, 52, CG_IVORY_LO, A_SATIN);
      cyberGlyph3x5(ctx, 'C4', 90, 69, CG_IVORY_LO, A_SATIN);
      cyberGlyph3x5(ctx, 'X7', 12, 28, CG_IVORY_LO, A_SATIN);
      cyberGlyph3x5(ctx, '02', 96, 102, CG_IVORY_LO, A_SATIN);

      cyberBorderSeam(ctx);
    },
  },
  wall: {
    battlefield: (ctx) =>
      cyberMegastructureWall(
        ctx,
        CG_GUN,
        '#141a24',
        CG_GUN_HI,
        CG_GUN_LO,
        [
          [CG_CYAN_HOT, 5],
          [CG_WHITE_HOT, 3],
          [CG_AMBER, 2],
        ],
        401,
      ),
    castle_hall: (ctx) =>
      cyberMegastructureWall(
        ctx,
        '#202736',
        '#171d29',
        CG_SILVER_LO,
        CG_GUN_LO,
        [
          [CG_AMBER, 4],
          [CG_WHITE_HOT, 3],
          [CG_CYAN_HOT, 3],
        ],
        402,
        CG_IVORY,
        CG_IVORY_HI,
        CG_IVORY_LO,
      ),
    castle_dungeon: (ctx) =>
      cyberMegastructureWall(
        ctx,
        '#121620',
        '#0c1018',
        CG_GUN_HI,
        '#06080c',
        [
          [CG_CYAN_HOT, 5],
          [CG_AMBER, 2],
          [CG_WHITE_HOT, 2],
          [CG_MAGENTA, 1],
        ],
        403,
      ),
  },
  stair: {
    battlefield: (ctx) => cyberStairs(ctx),
    castle_hall: (ctx) =>
      cyberStairs(ctx, (c, y) => {
        for (let x = 14; x < CS - 14; x += 24) {
          pxA(c, '#1c4d6b', A_SATIN, x, y + 27, 10, 2);
        }
      }),
    castle_dungeon: (ctx) =>
      cyberStairs(ctx, (c, y) => {
        for (let x = 12; x < CS - 12; x += 28) {
          pxA(c, CG_MAGENTA, A_EMIS, x, y + 27, 3, 2);
        }
      }),
  },
};

// --- neon_tokyo (128x128 with alpha material mask) ----------------------------

const MASKED_128_BIOMES = new Set<WorldBiomeId>(['cyber_grid', 'neon_tokyo']);

// Tokyo material palette (pre-light sRGB)
const NT_CREAM = '#e8dcc4';
const NT_CREAM_HI = '#f4ecda';
const NT_CREAM_LO = '#c9b99c';

const NT_BRASS = '#c89b4a';
const NT_BRASS_HI = '#e4c174';
const NT_BRASS_LO = '#8a6628';

const NT_VERMILION = '#d8402e';

const NT_TENJI = '#e8c22a';
const NT_TENJI_HI = '#f8dc5c';
const NT_TENJI_LO = '#a88714';

const NT_CONCRETE = '#6e6a68';
const NT_CONCRETE_HI = '#8a8582';
const NT_CONCRETE_LO = '#4e4a49';

const NT_CHARCOAL = '#1c1e26';
const NT_CHARCOAL_LO = '#111218';

// Neon accents
const NT_PINK = '#ff5fa8';
const NT_PINK_GLOW = '#732048';
const NT_CYAN = '#3fe0ff';
const NT_CYAN_GLOW = '#14586a';
const NT_AMBER = '#ffb44a';
const NT_AMBER_GLOW = '#704814';

const A_EMIS_NT = 100;

/** Symmetric 2px border seam so mirrored anti-tiling closes cleanly on all 4 edges. */
function ntBorderSeam(ctx: Ctx, outerHex: string, innerHex: string, alpha = A_MATTE): void {
  pxA(ctx, outerHex, alpha, 0, 0, CS, 1);
  pxA(ctx, outerHex, alpha, 0, CS - 1, CS, 1);
  pxA(ctx, outerHex, alpha, 0, 0, 1, CS);
  pxA(ctx, outerHex, alpha, CS - 1, 0, 1, CS);
  pxA(ctx, innerHex, alpha, 1, 1, CS - 2, 1);
  pxA(ctx, innerHex, alpha, 1, CS - 2, CS - 2, 1);
  pxA(ctx, innerHex, alpha, 1, 1, 1, CS - 2);
  pxA(ctx, innerHex, alpha, CS - 2, 1, 1, CS - 2);
}

/** Deterministic ±3% dithered patch fill with exact alpha mask. */
function ntDitherRect(
  ctx: Ctx,
  baseHex: string,
  alpha: number,
  x: number,
  y: number,
  w: number,
  h: number,
  amp = 7,
  seed = 1,
): void {
  const rgb = hexToRgb(baseHex);
  ctx.clearRect(x, y, w, h);
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const n = h2(px, py, seed) % 7;
      const delta = n === 0 ? -amp : n === 6 ? amp : n === 1 ? -(amp >> 1) : n === 5 ? (amp >> 1) : 0;
      ctx.fillStyle = shiftRgbStr(rgb, delta, alpha);
      ctx.fillRect(px, py, 1, 1);
    }
  }
}

/** Yellow tactile tenji dot-and-bar paving strip. */
function ntTenji(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  horizontal = false,
): void {
  pxA(ctx, NT_TENJI_LO, A_MATTE, x, y, w, h);
  pxA(ctx, NT_TENJI, A_SATIN, x + 1, y + 1, w - 2, h - 2);
  if (!horizontal) {
    // Vertical guide bars with raised blister dots at intervals
    for (let py = y + 3; py < y + h - 3; py += 16) {
      for (let ox = x + 2; ox < x + w - 2; ox += 2) {
        pxA(ctx, NT_TENJI_HI, A_GLOSS, ox, py, 1, 10);
      }
      // Blister tactile row separator
      if (py + 13 < y + h - 2) {
        for (let ox = x + 2; ox < x + w - 2; ox += 2) {
          pxA(ctx, NT_TENJI_HI, A_GLOSS, ox, py + 12, 1, 1);
          pxA(ctx, NT_TENJI_LO, A_MATTE, ox, py + 13, 1, 1);
        }
      }
    }
  } else {
    // Horizontal tread nose tactile dots
    for (let ox = x + 2; ox < x + w - 2; ox += 4) {
      pxA(ctx, NT_TENJI_HI, A_GLOSS, ox, y + 1, 2, Math.max(1, h - 3));
      if (h >= 5) {
        pxA(ctx, NT_TENJI_LO, A_MATTE, ox + 2, y + 2, 1, 1);
      }
    }
  }
}

interface NtStoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Deterministic BSP split of the 128x128 tile into ~14-22 rectangular stones. */
function ntStoneBond(seed: number, minSz: number, maxSz: number): NtStoneRect[] {
  const rects: NtStoneRect[] = [{ x: 0, y: 0, w: CS, h: CS }];
  let iter = 0;
  while (rects.length < 22 && iter < 80) {
    // Pick the largest rect that can still be split into two pieces >= minSz
    let bestIdx = -1;
    let bestArea = 0;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r.w < minSz * 2 && r.h < minSz * 2) continue;
      const area = r.w * r.h;
      if (r.w <= maxSz && r.h <= maxSz && rects.length >= 16) continue;
      if (area > bestArea) {
        bestArea = area;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    const r = rects.splice(bestIdx, 1)[0];
    const canV = r.w >= minSz * 2;
    const canH = r.h >= minSz * 2;
    const splitV = canV && (!canH || (r.w > r.h * 1.15 ? true : r.h > r.w * 1.15 ? false : (h2(iter, bestIdx, seed) & 1) === 0));
    if (splitV) {
      const range = r.w - minSz * 2 + 1;
      const cut = minSz + (h2(iter, r.x + r.y, seed + 17) % range);
      rects.push({ x: r.x, y: r.y, w: cut, h: r.h });
      rects.push({ x: r.x + cut, y: r.y, w: r.w - cut, h: r.h });
    } else {
      const range = r.h - minSz * 2 + 1;
      const cut = minSz + (h2(iter, r.x + r.y, seed + 31) % range);
      rects.push({ x: r.x, y: r.y, w: r.w, h: cut });
      rects.push({ x: r.x, y: r.y + cut, w: r.w, h: r.h - cut });
    }
    iter++;
  }
  return rects;
}

/** Deterministic hairline crack walk clamped inside the given rectangle. */
function ntCrack(
  ctx: Ctx,
  color: string,
  alpha: number,
  x0: number,
  y0: number,
  len: number,
  seed: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): void {
  let x = x0;
  let y = y0;
  const dx = (h2(x0, y0, seed) & 1) === 0 ? 1 : -1;
  for (let k = 0; k < len; k++) {
    if (x < minX || y < minY || x > maxX || y > maxY) break;
    pxA(ctx, color, alpha, x, y, 1, 1);
    const step = h2(k, x + y, seed + 9) % 100;
    if (step < 52) x += dx;
    else if (step < 92) y += 1;
    else x -= dx;
  }
}

/** Deterministic terrazzo mineral chip speckle across a region. */
function ntTerrazzo(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  chips: string[],
  count: number,
  seed: number,
  alpha = A_SATIN,
): void {
  for (let i = 0; i < count; i++) {
    const cx = x + (h2(i, 11, seed) % w);
    const cy = y + (h2(i, 23, seed) % h);
    const col = chips[h2(i, 37, seed) % chips.length];
    const sz = (h2(i, 53, seed) % 5) === 0 ? 2 : 1;
    pxA(ctx, col, alpha, cx, cy, sz, 1);
  }
}

/** Abstract 5x7 kanji-like neon stroke blocks (purely decorative, not real text). */
const NT_GLYPH_STROKES: string[][][] = [
  [
    ['11111'],
    ['00100'],
    ['01110'],
    ['00100'],
    ['11111'],
    ['01010'],
    ['10001'],
  ],
  [
    ['01110'],
    ['10101'],
    ['11111'],
    ['00100'],
    ['01110'],
    ['01010'],
    ['10001'],
  ],
  [
    ['10101'],
    ['11111'],
    ['00100'],
    ['11111'],
    ['10001'],
    ['11111'],
    ['00100'],
  ],
  [
    ['11111'],
    ['10001'],
    ['11111'],
    ['00100'],
    ['01110'],
    ['10101'],
    ['00100'],
  ],
];

const NT_WALL_ATLAS_H = CS * 4;

/** Paint a rect inside a 128x128 band at vertical offset y0 (exact canvas coords for proxy compatibility). */
function bpxA(ctx: Ctx, y0: number, hex: string, a255: number, x: number, y: number, w = 1, h = 1): void {
  pxA(ctx, hex, a255, x, y0 + y, w, h);
}

/** Draw a 5x7 decorative glyph into a band at (gx, gy). */
function ntDrawGlyph(
  ctx: Ctx,
  y0: number,
  gx: number,
  gy: number,
  glyphIdx: number,
  coreHex: string,
  coreAlpha: number,
  glowHex?: string,
  glowAlpha = A_EMIS_SOFT,
): void {
  const g = NT_GLYPH_STROKES[glyphIdx % NT_GLYPH_STROKES.length];
  for (let r = 0; r < 7; r++) {
    const row = g[r][0];
    for (let c = 0; c < 5; c++) {
      if (row[c] === '1') {
        if (glowHex) bpxA(ctx, y0, glowHex, glowAlpha, gx + c - 1, gy + r, 3, 1);
        bpxA(ctx, y0, coreHex, coreAlpha, gx + c, gy + r, 1, 1);
      }
    }
  }
}

/** Band 0 (S1): Canal stone seawall — human-scale retaining wall, zero emissives, zero windows. */
function ntSeawallBand(ctx: Ctx, y0: number): void {
  // Base dark wet stone (rows 0..127; visible below waterline at row 34)
  bpxA(ctx, y0, '#181c21', A_GLASS, 0, 0, CS, CS);
  for (let y = 34; y < 125; y += 12) {
    const off = ((y / 12) | 0) % 2 === 0 ? 0 : 16;
    bpxA(ctx, y0, '#111519', A_MATTE, 0, y, CS, 1);
    for (let x = off; x < CS; x += 32) {
      bpxA(ctx, y0, '#1d2228', A_GLASS, x + 1, y + 1, 30, 10);
      bpxA(ctx, y0, '#111519', A_MATTE, x, y, 1, 12);
    }
  }
  // Bottom gutter rows 125..127 identical
  bpxA(ctx, y0, '#15191e', A_GLASS, 0, 125, CS, 3);

  // Granite coping rows 0..4 (rows 0..2 identical for top gutter)
  bpxA(ctx, y0, '#a2a8b0', A_GLOSS, 0, 0, CS, 3);
  bpxA(ctx, y0, '#787f88', A_GLOSS, 0, 3, CS, 1);
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#5a6068', A_MATTE, x, 0, 1, 4);
  }
  // 1px dark drip shadow under coping
  bpxA(ctx, y0, '#181b20', A_MATTE, 0, 4, CS, 1);

  // Large weathered concrete blocks: 32x10 running bond (rows 5..24)
  const blockTones = ['#5e6064', '#65676b', '#56585c', '#616368'] as const;
  for (let row = 0; row < 2; row++) {
    const by = 5 + row * 10;
    const off = row === 1 ? 16 : 0;
    for (let col = -1; col < 5; col++) {
      const bx = col * 32 + off;
      const sx = Math.max(0, bx);
      const ex = Math.min(CS, bx + 32);
      if (ex <= sx) continue;
      const tone = blockTones[h2(col + 2, row, 71) % blockTones.length];
      bpxA(ctx, y0, tone, A_SATIN, sx, by, ex - sx, 10);
      // Slight bevel top & mortar seam bottom/left
      bpxA(ctx, y0, '#72757a', A_SATIN, sx, by, ex - sx, 1);
      bpxA(ctx, y0, '#303236', A_MATTE, sx, by + 9, ex - sx, 1);
      if (bx >= 0) bpxA(ctx, y0, '#303236', A_MATTE, bx, by, 1, 10);
      // Subtle surface chips & efflorescence streaks
      const chipX = sx + (h2(col + 5, row, 91) % Math.max(1, ex - sx - 2));
      const chipY = by + 2 + (h2(col + 9, row, 92) % 5);
      bpxA(ctx, y0, '#44464b', A_MATTE, chipX, chipY, 2, 1);
      if ((h2(col, row, 103) % 3) === 0) {
        const exX = sx + 4 + (h2(col, row, 105) % Math.max(1, ex - sx - 8));
        bpxA(ctx, y0, '#858a90', A_SATIN, exX, by + 1, 1, 7);
        bpxA(ctx, y0, '#757a80', A_SATIN, exX + 1, by + 2, 1, 5);
      }
    }
  }

  // Dark waterline band with algae stain (rows 24..34, wet A_GLASS)
  const wlColors = ['#212e28', '#1c2a22', '#17251d', '#14211a', '#111c16'] as const;
  for (let wy = 24; wy < 34; wy++) {
    const ci = Math.min(wlColors.length - 1, ((wy - 24) >> 1));
    bpxA(ctx, y0, wlColors[ci], A_GLASS, 0, wy, CS, 1);
    for (let ax = 0; ax < CS; ax += 6) {
      if ((h2(ax, wy, 207) % 3) === 0) {
        bpxA(ctx, y0, '#1e3226', A_GLASS, ax, wy, 3, 1);
      }
    }
  }
  bpxA(ctx, y0, '#0f1614', A_GLASS, 0, 24, CS, 1);

  // Weep-hole drain pipes every 64px at row 16 (3px dark disc + rust drip)
  for (const dx of [16, 80]) {
    bpxA(ctx, y0, '#4a4f56', A_SATIN, dx - 2, 14, 5, 5);
    bpxA(ctx, y0, '#14161a', A_MATTE, dx - 1, 15, 3, 3);
    // Rust drip streaking down toward waterline
    bpxA(ctx, y0, '#5a3a28', A_MATTE, dx - 1, 18, 2, 6);
    bpxA(ctx, y0, '#4a3022', A_GLASS, dx, 24, 1, 6);
  }

  // Steel mooring ring at x = 40 (r = 3px)
  bpxA(ctx, y0, '#2e333c', A_MATTE, 37, 9, 7, 7);
  bpxA(ctx, y0, '#8892a0', A_GLOSS, 38, 10, 5, 1);
  bpxA(ctx, y0, '#8892a0', A_GLOSS, 38, 14, 5, 1);
  bpxA(ctx, y0, '#6e7684', A_GLOSS, 37, 11, 1, 3);
  bpxA(ctx, y0, '#8892a0', A_GLOSS, 43, 11, 1, 3);
  bpxA(ctx, y0, '#22262d', A_MATTE, 39, 11, 3, 3);

  // Iron ladder at x = 92..100 (rails 1px, rungs every 6 rows)
  bpxA(ctx, y0, '#2c323c', A_MATTE, 92, 6, 1, 116);
  bpxA(ctx, y0, '#4d5562', A_SATIN, 93, 6, 1, 116);
  bpxA(ctx, y0, '#2c323c', A_MATTE, 100, 6, 1, 116);
  bpxA(ctx, y0, '#4d5562', A_SATIN, 99, 6, 1, 116);
  for (let ry = 8; ry <= 116; ry += 6) {
    const wet = ry >= 24;
    bpxA(ctx, y0, wet ? '#38404c' : '#58606e', wet ? A_GLASS : A_GLOSS, 93, ry, 7, 1);
    bpxA(ctx, y0, '#1e2228', A_MATTE, 93, ry + 1, 7, 1);
  }
}

/**
 * Band 0 (S2): Arcade mezzanine wainscot.
 * Contains EXACTLY ONE emissive fillRect (the 1px amber cove line at row 4).
 */
function ntWainscotSlice(ctx: Ctx, y0: number, yStart: number, height: number, fillBelow: boolean): void {
  const baseY = y0 + yStart;
  if (fillBelow) {
    // Plain dark panel below wainscot
    pxA(ctx, '#201a16', A_SATIN, 0, baseY, CS, height);
    for (let x = 0; x < CS; x += 32) {
      pxA(ctx, '#16110e', A_MATTE, x, baseY + 26, 1, Math.max(0, height - 26));
    }
    // Bottom gutter duplicate
    if (height >= 3) {
      pxA(ctx, '#201a16', A_SATIN, 0, baseY + height - 3, CS, 3);
    }
  }
  // Rows 0..3: warm brass dado rail (rows 0..2 identical for top gutter)
  pxA(ctx, NT_BRASS_HI, A_GLOSS, 0, baseY, CS, 3);
  pxA(ctx, NT_BRASS_LO, A_GLOSS, 0, baseY + 3, CS, 1);
  // Row 4: the ONLY emissive pixel row in Band 0 (1px amber cove line, alpha 100)
  pxA(ctx, NT_AMBER, A_EMIS_NT, 0, baseY + 4, CS, 1);

  // Rows 5..19: ribbed dark teak / anodized paneling (vertical ribs every 4px, seams every 32px)
  pxA(ctx, '#35251d', A_SATIN, 0, baseY + 5, CS, 15);
  for (let x = 0; x < CS; x += 4) {
    pxA(ctx, '#463329', A_SATIN, x, baseY + 5, 1, 15);
    pxA(ctx, '#241812', A_MATTE, x + 2, baseY + 5, 1, 15);
  }
  for (let x = 0; x < CS; x += 32) {
    pxA(ctx, '#18100c', A_MATTE, x, baseY + 5, 1, 15);
  }

  // Rows 20..25/26: chrome kickplate (A_GLOSS, light)
  const kickH = Math.min(6, Math.max(1, height - 20));
  pxA(ctx, '#c0c8d4', A_GLOSS, 0, baseY + 20, CS, 1);
  if (kickH > 1) pxA(ctx, '#9aa3b2', A_GLOSS, 0, baseY + 21, CS, Math.min(4, kickH - 1));
  if (height > 25) pxA(ctx, '#68707e', A_GLOSS, 0, baseY + 25, CS, 1);
}

/** Band 0 (S3) & Band 1 (S3): Rooftop poured concrete plinth — zero emissives, zero windows. */
function ntRooftopPlinthBand(ctx: Ctx, y0: number): void {
  // Base dark structural concrete below row 26
  bpxA(ctx, y0, '#32343a', A_SATIN, 0, 0, CS, CS);
  for (let x = 0; x < CS; x += 48) {
    bpxA(ctx, y0, '#24262b', A_MATTE, x, 27, 1, 98);
  }
  // Bottom gutter rows 125..127 identical
  bpxA(ctx, y0, '#32343a', A_SATIN, 0, 125, CS, 3);

  // Galvanized coping rows 0..3 (rows 0..2 identical for top gutter)
  bpxA(ctx, y0, '#9fa6ae', A_GLOSS, 0, 0, CS, 3);
  bpxA(ctx, y0, '#6c737c', A_GLOSS, 0, 3, CS, 1);

  // Board-formed concrete panels (rows 4..26)
  bpxA(ctx, y0, '#605e5c', A_SATIN, 0, 4, CS, 23);
  for (let ry = 4; ry < 26; ry += 3) {
    bpxA(ctx, y0, ry % 6 === 4 ? '#676462' : '#585654', A_SATIN, 0, ry, CS, 2);
  }
  // Vertical panel joints every 48px
  for (let x = 0; x < CS; x += 48) {
    bpxA(ctx, y0, '#363434', A_MATTE, x, 4, 1, 23);
    bpxA(ctx, y0, '#726f6c', A_SATIN, x + 1, 4, 1, 23);
  }
  // Form-tie bolt holes on a 16x8 grid
  for (let by = 8; by <= 24; by += 8) {
    for (let bx = 8; bx < CS; bx += 16) {
      bpxA(ctx, y0, '#2d2c2e', A_MATTE, bx, by, 2, 2);
      bpxA(ctx, y0, '#787572', A_SATIN, bx, by + 2, 2, 1);
    }
  }

  // Galvanized louver vent at x = 76..96 (7 slats)
  bpxA(ctx, y0, '#3c424a', A_MATTE, 76, 5, 20, 15);
  for (let s = 0; s < 7; s++) {
    const sy = 6 + s * 2;
    bpxA(ctx, y0, '#7e8690', A_GLOSS, 77, sy, 18, 1);
    bpxA(ctx, y0, '#20242a', A_MATTE, 77, sy + 1, 18, 1);
  }

  // 2px grey conduit pipe at row 21 with clamps every 24px
  bpxA(ctx, y0, '#8d949e', A_GLOSS, 0, 21, CS, 1);
  bpxA(ctx, y0, '#565c66', A_SATIN, 0, 22, CS, 1);
  for (let cx = 12; cx < CS; cx += 24) {
    bpxA(ctx, y0, '#3a3f48', A_MATTE, cx, 20, 3, 4);
    bpxA(ctx, y0, '#9aa2ac', A_GLOSS, cx + 1, 20, 1, 4);
  }
  // Bottom drip seam of plinth at row 26
  bpxA(ctx, y0, '#222429', A_MATTE, 0, 26, CS, 1);
}

/** Band 1 (S1): 1-storey ground-floor shopfront (64u tall) + dark upper floor with AC units. */
function ntShopfrontBand(ctx: Ctx, y0: number): void {
  // Base dark upper floor (rows 64..127, no window grid)
  bpxA(ctx, y0, '#2b2d34', A_SATIN, 0, 0, CS, CS);
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#202228', A_MATTE, x, 64, 1, 61);
  }
  // AC units on upper floor (no window grid)
  for (const ax of [14, 78]) {
    bpxA(ctx, y0, '#52555e', A_SATIN, ax, 76, 18, 11);
    bpxA(ctx, y0, '#6a6e78', A_SATIN, ax, 76, 18, 1);
    bpxA(ctx, y0, '#24262c', A_MATTE, ax + 2, 78, 10, 7);
    bpxA(ctx, y0, '#3e424c', A_SATIN, ax + 13, 79, 3, 5);
  }
  // Bottom gutter rows 125..127 identical
  bpxA(ctx, y0, '#26282e', A_SATIN, 0, 125, CS, 3);

  // Rows 0..12: human-scale horizontal sign band (rows 0..2 identical gutter)
  bpxA(ctx, y0, '#181a22', A_MATTE, 0, 0, CS, 12);
  // Left pink emissive glyph panel (x = 8..56, rows 3..10)
  bpxA(ctx, y0, '#2e1522', A_MATTE, 8, 3, 48, 8);
  bpxA(ctx, y0, NT_PINK_GLOW, A_EMIS_SOFT, 9, 4, 46, 6);
  for (let i = 0; i < 4; i++) {
    ntDrawGlyph(ctx, y0, 13 + i * 10, 4, i, NT_PINK, A_EMIS_NT);
  }
  // Right amber emissive glyph panel (x = 72..120, rows 3..10)
  bpxA(ctx, y0, '#2e2012', A_MATTE, 72, 3, 48, 8);
  bpxA(ctx, y0, NT_AMBER_GLOW, 108, 73, 4, 46, 6);
  for (let i = 0; i < 4; i++) {
    ntDrawGlyph(ctx, y0, 77 + i * 10, 4, i + 1, NT_AMBER, 104);
  }

  // Rows 12..16: eave shadow
  bpxA(ctx, y0, '#4a4d56', A_SATIN, 0, 12, CS, 1);
  bpxA(ctx, y0, '#101218', A_MATTE, 0, 13, CS, 3);

  // Rows 16..58: 4 alternating bays (32px each)
  for (let bi = 0; bi < 4; bi++) {
    const bx = bi * 32;
    bpxA(ctx, y0, '#282a32', A_MATTE, bx, 16, 1, 42);
    bpxA(ctx, y0, '#282a32', A_MATTE, bx + 31, 16, 1, 42);
    if (bi === 0 || bi === 3) {
      // (a) Roll-down steel shutter with 2px slats
      bpxA(ctx, y0, '#2a2e38', A_SATIN, bx + 1, 16, 30, 42);
      for (let sy = 17; sy < 56; sy += 2) {
        bpxA(ctx, y0, (sy & 2) === 0 ? '#424854' : '#262a32', A_SATIN, bx + 2, sy, 28, 1);
      }
      bpxA(ctx, y0, '#5a606c', A_GLOSS, bx + 2, 55, 28, 2);
      bpxA(ctx, y0, '#1c1f26', A_MATTE, bx + 13, 53, 6, 2);
    } else if (bi === 1) {
      // (b) Izakaya sliding glass doors: warm emissive panes, 1px timber lattice, vermilion noren rows 16..28
      bpxA(ctx, y0, '#3a2a1e', A_MATTE, bx + 1, 16, 30, 42);
      bpxA(ctx, y0, NT_AMBER, A_EMIS_NT, bx + 3, 28, 26, 28);
      // 1px timber lattice
      for (let lx = bx + 8; lx < bx + 28; lx += 5) {
        bpxA(ctx, y0, '#3a2a1e', A_MATTE, lx, 28, 1, 28);
      }
      for (let ly = 34; ly < 56; ly += 6) {
        bpxA(ctx, y0, '#3a2a1e', A_MATTE, bx + 3, ly, 26, 1);
      }
      // Vermilion noren curtain at rows 16..28
      bpxA(ctx, y0, '#261a14', A_MATTE, bx + 1, 16, 30, 2);
      for (let nx = bx + 2; nx < bx + 29; nx += 7) {
        bpxA(ctx, y0, NT_VERMILION, A_SATIN, nx, 18, 6, 10);
        bpxA(ctx, y0, '#a82e20', A_MATTE, nx, 27, 6, 1);
      }
    } else {
      // (c) Lit vending alcove: emissive cyan
      bpxA(ctx, y0, '#1a2028', A_MATTE, bx + 1, 16, 30, 42);
      bpxA(ctx, y0, NT_CYAN_GLOW, 110, bx + 4, 20, 24, 34);
      bpxA(ctx, y0, NT_CYAN, A_EMIS_NT, bx + 6, 23, 20, 18);
      // Drink row dividers
      bpxA(ctx, y0, '#2a3440', A_MATTE, bx + 6, 28, 20, 1);
      bpxA(ctx, y0, '#2a3440', A_MATTE, bx + 6, 34, 20, 1);
      // Dispense slot
      bpxA(ctx, y0, '#141a22', A_MATTE, bx + 6, 45, 20, 7);
    }
  }

  // Rows 58..64: concrete sill and kick curb
  bpxA(ctx, y0, '#72706e', A_SATIN, 0, 58, CS, 2);
  bpxA(ctx, y0, '#585654', A_SATIN, 0, 60, CS, 4);
}

/** Band 1 (S2): Modern 1-storey Tokyo tower glass lobby facade (96 rows used, top-anchored). */
function ntLobbyFacadeBand(ctx: Ctx, y0: number): void {
  // Base dark granite below lobby (rows 96..127; bottom gutter rows 125..127 identical)
  bpxA(ctx, y0, '#1c1e24', A_SATIN, 0, 0, CS, CS);
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#14161b', A_MATTE, x, 96, 1, 29);
  }
  bpxA(ctx, y0, '#14161b', A_MATTE, 0, 112, CS, 1);
  bpxA(ctx, y0, '#1c1e24', A_SATIN, 0, 125, CS, 3);

  // Rows 0..14: dark granite fascia with emissive white tower-name glyph strip (rows 0..2 identical gutter)
  bpxA(ctx, y0, '#202228', A_SATIN, 0, 0, CS, 14);
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#15171c', A_MATTE, x, 3, 1, 10);
  }
  // Emissive white tower-name glyph strip (centered, rows 4..10)
  for (let i = 0; i < 6; i++) {
    ntDrawGlyph(ctx, y0, 35 + i * 10, 4, i, '#f0f4fa', 104, '#6e7b8e', A_EMIS_SOFT);
  }
  // Crisp granite fascia lip & shadow under fascia
  bpxA(ctx, y0, '#363a44', A_SATIN, 0, 12, CS, 1);
  bpxA(ctx, y0, '#121419', A_MATTE, 0, 13, CS, 1);

  // Rows 14..90: floor-to-ceiling lobby glass (4 bays x 32px)
  const upperTones = ['#947f60', '#8c785c', '#9c8666', '#857258'] as const;
  const mainTones = ['#b89c72', '#c4a87d', '#a88e66', '#ba9f74'] as const;
  const lowerTones = ['#a48962', '#b0946a', '#967c58', '#a08660'] as const;
  for (let bi = 0; bi < 4; bi++) {
    const bx = bi * 32;
    const gx = bx + 2;
    const gw = 29;
    if (bi === 1) {
      // Revolving-door bay (x = 32..64): warm lobby glass above + curved steel drum door below
      bpxA(ctx, y0, upperTones[bi], 108, gx, 15, gw, 17);
      bpxA(ctx, y0, mainTones[bi], 104, gx, 34, gw, 26);
      // Canopy frame over revolving door
      bpxA(ctx, y0, '#262a33', A_MATTE, gx - 1, 60, gw + 2, 4);
      bpxA(ctx, y0, '#464d5a', A_GLOSS, gx - 1, 60, gw + 2, 1);
      // Curved drum housing & emissive glass interior (rows 64..90)
      bpxA(ctx, y0, '#20242c', A_MATTE, gx, 64, gw, 26);
      bpxA(ctx, y0, '#d2b688', 102, gx + 3, 65, gw - 6, 24);
      // Left/right curved glass shading
      bpxA(ctx, y0, '#6a5c48', 110, gx + 3, 65, 2, 24);
      bpxA(ctx, y0, '#6a5c48', 110, gx + gw - 5, 65, 2, 24);
      // Vertical specular highlight on curved glass
      bpxA(ctx, y0, '#f2e8d4', 100, gx + 7, 66, 1, 22);
      // Central steel pivot shaft & horizontal push bar
      bpxA(ctx, y0, '#2a2f3a', A_SATIN, bx + 15, 64, 2, 26);
      bpxA(ctx, y0, '#5a6270', A_GLOSS, bx + 16, 64, 1, 26);
      bpxA(ctx, y0, '#9aa2b0', A_GLOSS, gx + 4, 78, gw - 8, 1);
      // Door threshold sill
      bpxA(ctx, y0, '#3e434e', A_GLOSS, gx, 88, gw, 2);
    } else {
      // Standard floor-to-ceiling warm emissive lobby glass bay
      const uAlpha = 104 + (bi % 3) * 3; // 104..110
      const mAlpha = 100 + (bi % 3) * 4; // 100..108
      const lAlpha = 106 + (bi % 2) * 4; // 106..110
      bpxA(ctx, y0, upperTones[bi], uAlpha, gx, 15, gw, 17);
      bpxA(ctx, y0, mainTones[bi], mAlpha, gx, 34, gw, 36);
      bpxA(ctx, y0, lowerTones[bi], lAlpha, gx, 72, gw, 18);
      // Subtle vertical interior reflection highlight
      bpxA(ctx, y0, '#e6d6bc', Math.max(100, mAlpha - 2), gx + 4, 36, 1, 24);
    }
  }

  // Horizontal transoms (rows 32..33 and 70..71; skip lower transom inside revolving-door bay)
  bpxA(ctx, y0, '#2c313b', A_SATIN, 0, 32, CS, 2);
  bpxA(ctx, y0, '#2c313b', A_SATIN, 0, 70, 32, 2);
  bpxA(ctx, y0, '#2c313b', A_SATIN, 64, 70, 64, 2);

  // 2px vertical mullions every 32px
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#2c313b', A_SATIN, x, 14, 2, 76);
    bpxA(ctx, y0, '#444b58', A_GLOSS, x + 1, 14, 1, 76);
  }

  // Rows 90..96: granite plinth
  bpxA(ctx, y0, '#3c404a', A_SATIN, 0, 90, CS, 1);
  bpxA(ctx, y0, '#282b32', A_SATIN, 0, 91, CS, 4);
  bpxA(ctx, y0, '#181a20', A_MATTE, 0, 95, CS, 1);
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#181a20', A_MATTE, x, 90, 1, 6);
  }
}

/** Band 2 (S3): Deep structural dark glass & steel curtain wall (~25% lit office panes). */
function ntCurtainWallBand(ctx: Ctx, y0: number): void {
  // Base smoked blue-grey glass (A_GLASS)
  bpxA(ctx, y0, '#1c2533', A_GLASS, 0, 0, CS, CS);
  // Subtle horizontal transom bars inside glass bays
  for (let ty = 24; ty < CS; ty += 20) {
    bpxA(ctx, y0, '#283140', A_SATIN, 0, ty, CS, 1);
  }
  // ~25% of panes lit (6 of 24), in warm and cool variants (alpha 100..112)
  const warmTones = ['#8e724e', '#9e8056', '#7d6446'] as const;
  const coolTones = ['#4d728a', '#5b8098', '#44647a'] as const;
  const litMask = [
    1, 0, 0, 1,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
    0, 1, 0, 0,
    0, 0, 0, 0,
  ];
  let paneIdx = 0;
  for (const rowTop of [6, 25, 45, 70, 85, 105]) {
    const paneH = rowTop === 45 ? 18 : rowTop === 70 ? 14 : 18;
    for (let col = 0; col < 4; col++) {
      if (litMask[paneIdx * 4 + col]) {
        const h = h2(col, paneIdx, 317);
        const warm = (h & 1) === 0;
        const tone = warm ? warmTones[h % warmTones.length] : coolTones[h % coolTones.length];
        const alpha = 100 + (h2(col, paneIdx, 331) % 13); // 100..112
        bpxA(ctx, y0, tone, alpha, col * 32 + 3, rowTop + 1, 27, paneH);
      }
    }
    paneIdx++;
  }
  // 2px steel mullions every 32px
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#323a48', A_SATIN, x, 0, 2, CS);
  }
  // 6px concrete spandrels every 64px (rows 0..5 and 64..69; rows 0..2 identical gutter)
  bpxA(ctx, y0, '#3a3e46', A_SATIN, 0, 0, CS, 6);
  bpxA(ctx, y0, '#3a3e46', A_SATIN, 0, 64, CS, 6);
  // Bottom gutter rows 125..127 identical
  bpxA(ctx, y0, '#1c2533', A_GLASS, 0, 125, CS, 3);
  for (let x = 0; x < CS; x += 32) {
    bpxA(ctx, y0, '#323a48', A_SATIN, x, 125, 2, 3);
  }
}

/** Band 3 (all stages): Distant skyline tower facade — 56px floor pitch, 24x36 panes, 4px mullions, ~40% lit. */
function ntSkylineTowerBand(ctx: Ctx, y0: number, baseHex: string, spandrelHex: string, seed: number): void {
  // Base low-contrast tower facade
  bpxA(ctx, y0, baseHex, A_SATIN, 0, 0, CS, CS);
  // Floor spandrels at 56px pitch (top gutter rows 0..2 solid baseHex)
  bpxA(ctx, y0, spandrelHex, A_SATIN, 0, 52, CS, 6);
  bpxA(ctx, y0, spandrelHex, A_SATIN, 0, 108, CS, 6);
  // 3 panes per 128px bay: 24x36px panes with 4px mullions (x = 24, 52, 80)
  const litTones = ['#9ea8b8', '#b89f78', '#7e9ab0'] as const;
  const floorYs = [12, 68];
  for (let fi = 0; fi < floorYs.length; fi++) {
    const wy = floorYs[fi];
    for (let pi = 0; pi < 3; pi++) {
      const wx = 24 + pi * 28;
      // Soft mullion border
      bpxA(ctx, y0, spandrelHex, A_SATIN, wx - 2, wy - 1, 28, 38);
      const isLit = (h2(pi, fi, seed) % 5) < 2; // 40% lit
      if (isLit) {
        const tone = litTones[h2(pi, fi, seed + 11) % litTones.length];
        const alpha = 104 + (h2(pi, fi, seed + 23) % 11); // 104..114 soft emissive
        bpxA(ctx, y0, tone, alpha, wx, wy, 24, 36);
        // Subtle lower-half interior depth band (low contrast, no dots)
        bpxA(ctx, y0, '#6e7684', Math.min(118, alpha + 4), wx, wy + 24, 24, 12);
      } else {
        bpxA(ctx, y0, '#1e2736', A_GLASS, wx, wy, 24, 36);
        bpxA(ctx, y0, '#263042', A_GLASS, wx, wy, 24, 12);
      }
    }
  }
  // Bottom gutter rows 125..127 identical
  bpxA(ctx, y0, baseHex, A_SATIN, 0, 125, CS, 3);
}

const NEON_TOKYO: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      // Wet ishidatami dark-slate flagstone: pure surface materiality, joints 2px interior / 1px border
      const jointHex = '#0f1016';
      fillA(ctx, jointHex, A_RECESS);
      const slatePalette = ['#262a35', '#2c303c', '#22252f'] as const;
      const stones = ntStoneBond(501, 18, 56);

      for (let i = 0; i < stones.length; i++) {
        const s = stones[i];
        const ix = s.x + 1;
        const iy = s.y + 1;
        const iw = s.w - 2;
        const ih = s.h - 2;
        if (iw <= 0 || ih <= 0) continue;

        // 1 in 6 old warm grey-brown granite stone
        const isGranite = (h2(i, 13, 503) % 6) === 0;
        const baseHex = isGranite ? '#2f2a2a' : slatePalette[h2(i, 7, 505) % slatePalette.length];
        const baseRgb = hexToRgb(baseHex);
        const lumaShift = (h2(i, 19, 509) % 7) - 3; // ±3 luma per stone
        const wetAlpha = 200 + (h2(i, 29, 513) % 33); // A_GLOSS 200..232 varied per stone

        // 1px dithered stone face
        ctx.clearRect(ix, iy, iw, ih);
        for (let py = iy; py < iy + ih; py++) {
          for (let px = ix; px < ix + iw; px++) {
            const n = h2(px, py, 521 + i) % 7;
            const d = n === 0 ? -4 : n === 6 ? 4 : n === 1 ? -2 : n === 5 ? 2 : 0;
            ctx.fillStyle = shiftRgbStr(baseRgb, lumaShift + d, wetAlpha);
            ctx.fillRect(px, py, 1, 1);
          }
        }

        // Low-contrast 1px NW highlight and SE shadow
        const hiStr = shiftRgbStr(baseRgb, lumaShift + 9, wetAlpha);
        const loStr = shiftRgbStr(baseRgb, lumaShift - 9, wetAlpha);
        ctx.clearRect(ix, iy, iw - 1, 1);
        ctx.fillStyle = hiStr;
        ctx.fillRect(ix, iy, iw - 1, 1);
        ctx.clearRect(ix, iy, 1, ih - 1);
        ctx.fillStyle = hiStr;
        ctx.fillRect(ix, iy, 1, ih - 1);
        ctx.clearRect(ix + 1, iy + ih - 1, iw - 1, 1);
        ctx.fillStyle = loStr;
        ctx.fillRect(ix + 1, iy + ih - 1, iw - 1, 1);
        ctx.clearRect(ix + iw - 1, iy + 1, 1, ih - 1);
        ctx.fillStyle = loStr;
        ctx.fillRect(ix + iw - 1, iy + 1, 1, ih - 1);

        // Fine grit speckle (~400 px total across all stones)
        const gritCount = Math.max(8, Math.round((iw * ih) / 36));
        for (let g = 0; g < gritCount; g++) {
          const gx = ix + 1 + (h2(g, i, 541) % Math.max(1, iw - 2));
          const gy = iy + 1 + (h2(g, i, 547) % Math.max(1, ih - 2));
          const gritHex = (g & 1) === 0 ? '#373c4b' : '#1b1d26';
          pxA(ctx, gritHex, wetAlpha, gx, gy, 1, 1);
        }
      }

      // 3-4 hairline cracks confined inside individual stones
      const crackCount = Math.min(4, stones.length);
      for (let c = 0; c < crackCount; c++) {
        const s = stones[(c * 5 + 2) % stones.length];
        const ix = s.x + 2;
        const iy = s.y + 2;
        const maxX = s.x + s.w - 3;
        const maxY = s.y + s.h - 3;
        if (maxX <= ix + 2 || maxY <= iy + 2) continue;
        const cx = ix + (h2(c, 3, 557) % Math.max(1, maxX - ix - 2));
        const cy = iy + (h2(c, 11, 563) % Math.max(1, Math.floor((maxY - iy) / 2)));
        ntCrack(ctx, '#14161e', A_RECESS, cx, cy, 10 + (c % 5), 571 + c, ix, iy, maxX, maxY);
      }

      // 2 chipped corners
      for (let ch = 0; ch < 2 && ch < stones.length; ch++) {
        const s = stones[(ch * 7 + 1) % stones.length];
        const cx = ch === 0 ? s.x + 1 : s.x + s.w - 2;
        const cy = s.y + 1;
        pxA(ctx, jointHex, A_RECESS, cx, cy, 1, 1);
        if (s.w > 8) pxA(ctx, jointHex, A_RECESS, ch === 0 ? cx + 1 : cx - 1, cy, 1, 1);
        if (s.h > 8) pxA(ctx, '#1a1c24', A_RECESS, cx, cy + 1, 1, 1);
      }
    },
    castle_hall: (ctx) => {
      // Dark brushed-granite urban tower-plaza pavers: 64x32 running-bond slabs, zero brass/gold
      const jointHex = '#17181d';
      fillA(ctx, jointHex, A_RECESS);
      const granitePalette = ['#26272d', '#2a2b31', '#23242a'] as const;

      for (let row = 0; row < 4; row++) {
        const sy = row * 32;
        const stagger = (row & 1) === 1 ? 32 : 0;
        const iy = sy + 1;
        const ih = 30;
        for (let sx = -stagger; sx < CS; sx += 64) {
          const x0 = Math.max(0, sx);
          const x1 = Math.min(CS, sx + 64);
          const ix = x0 + 1;
          const iw = x1 - x0 - 2;
          if (iw <= 0) continue;

          // Wrap slab identity horizontally so staggered edge halves share tone/gloss
          const colIdx = ((Math.floor((sx + 64) / 64) % 2) + 2) % 2;
          const slabId = row * 2 + colIdx;
          const baseHex = granitePalette[h2(colIdx, row, 601) % granitePalette.length];
          const baseRgb = hexToRgb(baseHex);
          const lumaShift = (h2(row, colIdx, 605) % 5) - 2; // ±2 luma
          const slabAlpha = 205 + (h2(row, colIdx, 609) % 21); // A_GLOSS 205..225

          ctx.clearRect(ix, iy, iw, ih);
          for (let py = iy; py < iy + ih; py++) {
            // Subtle 1px horizontal brushed-grain streak bias per row
            const rowBias = (h2(py, slabId, 613) % 5) - 2;
            for (let px = ix; px < ix + iw; px++) {
              const n = h2(px >> 1, py, 617 + slabId) % 9;
              const d = n === 0 ? -1 : n === 8 ? 1 : 0;
              ctx.fillStyle = shiftRgbStr(baseRgb, lumaShift + rowBias + d, slabAlpha);
              ctx.fillRect(px, py, 1, 1);
            }
          }

          // Sparse mineral flecks (#3a3b44, rare #4a4c56 and #1a1b20)
          const fleckCount = Math.max(6, Math.round((iw * ih) / 96));
          for (let f = 0; f < fleckCount; f++) {
            const fx = ix + (h2(f, slabId, 631) % iw);
            const fy = iy + (h2(f, slabId, 641) % ih);
            const pick = h2(f, slabId, 647) % 12;
            const fHex = pick === 0 ? '#4a4c56' : pick === 1 ? '#1a1b20' : '#3a3b44';
            pxA(ctx, fHex, slabAlpha, fx, fy, 1, 1);
          }
        }
      }
    },
    castle_dungeon: (ctx) => {
      // Quiet weathered poured architectural concrete: 2x2 64px pours, thin saw-cut joints, fine grit
      const pourPalette = ['#4b4a4d', '#4f4d4f', '#474649'] as const;
      for (let sy = 0; sy < 2; sy++) {
        for (let sx = 0; sx < 2; sx++) {
          const x = sx * 64;
          const y = sy * 64;
          const idx = sy * 2 + sx;
          const baseHex = pourPalette[idx % pourPalette.length];
          const baseRgb = hexToRgb(baseHex);
          const lumaShift = ((sx + sy) & 1) === 0 ? 2 : -2;
          const pourAlpha = (idx & 1) === 0 ? A_MATTE : A_SATIN;
          ctx.clearRect(x, y, 64, 64);
          for (let py = y; py < y + 64; py++) {
            for (let px = x; px < x + 64; px++) {
              const n = h2(px, py, 701 + idx) % 7;
              const d = n === 0 ? -3 : n === 6 ? 3 : n === 1 ? -1 : n === 5 ? 1 : 0;
              ctx.fillStyle = shiftRgbStr(baseRgb, lumaShift + d, pourAlpha);
              ctx.fillRect(px, py, 1, 1);
            }
          }
        }
      }

      // Two low-contrast efflorescence / grime blotches
      ntDitherRect(ctx, '#555356', A_MATTE, 12, 16, 26, 18, 4, 711);
      ntDitherRect(ctx, '#414043', A_MATTE, 82, 78, 28, 20, 4, 717);

      // Fine grit speckle (~700 px)
      for (let i = 0; i < 700; i++) {
        const gx = 1 + (h2(i, 13, 727) % (CS - 2));
        const gy = 1 + (h2(i, 29, 733) % (CS - 2));
        const col = (i % 5 === 0) ? '#363538' : (i & 1) === 0 ? '#5a585a' : '#3e3d40';
        const alpha = (i % 5 === 0) ? A_RECESS : A_MATTE;
        pxA(ctx, col, alpha, gx, gy, 1, 1);
      }

      // Two hairline cracks
      ntCrack(ctx, '#2d2c2f', A_MATTE, 20, 26, 18, 743, 2, 2, 60, 60);
      ntCrack(ctx, '#2d2c2f', A_MATTE, 96, 82, 16, 751, 66, 66, 125, 125);

      // Saw-cut expansion joints (#2a292b): 1px on tile border, 2px inside
      const jointHex = '#2a292b';
      pxA(ctx, jointHex, A_MATTE, 0, 0, CS, 1);
      pxA(ctx, jointHex, A_MATTE, 0, CS - 1, CS, 1);
      pxA(ctx, jointHex, A_MATTE, 0, 0, 1, CS);
      pxA(ctx, jointHex, A_MATTE, CS - 1, 0, 1, CS);
      pxA(ctx, jointHex, A_MATTE, 0, 63, CS, 2);
      pxA(ctx, jointHex, A_MATTE, 63, 0, 2, CS);
    },
  },
  wall: {
    battlefield: (ctx) => {
      // 4-band 128x512 atlas (1px = 1u): seawall / shopfront / dark wet stone / distant tower
      ntSeawallBand(ctx, 0);
      ntShopfrontBand(ctx, CS);
      bpxA(ctx, CS * 2, '#181c20', A_GLASS, 0, 0, CS, CS);
      for (let y = 8; y < 124; y += 16) {
        bpxA(ctx, CS * 2, '#121519', A_MATTE, 0, y, CS, 1);
      }
      ntSkylineTowerBand(ctx, CS * 3, '#20242e', '#2c313d', 811);
    },
    castle_hall: (ctx) => {
      // 4-band 128x512 atlas (1px = 1u): wainscot / tower lobby facade / dark panel / distant tower
      ntWainscotSlice(ctx, 0, 0, CS, true);
      ntLobbyFacadeBand(ctx, CS);
      bpxA(ctx, CS * 2, '#1e1916', A_SATIN, 0, 0, CS, CS);
      for (let x = 0; x < CS; x += 32) {
        bpxA(ctx, CS * 2, '#14100e', A_MATTE, x, 0, 1, CS);
      }
      ntSkylineTowerBand(ctx, CS * 3, '#262124', '#332b2d', 823);
    },
    castle_dungeon: (ctx) => {
      // 4-band 128x512 atlas (1px = 1u): rooftop plinth / plinth dup / curtain wall / distant tower
      ntRooftopPlinthBand(ctx, 0);
      ntRooftopPlinthBand(ctx, CS);
      ntCurtainWallBand(ctx, CS * 2);
      ntSkylineTowerBand(ctx, CS * 3, '#1b2230', '#2a3242', 839);
    },
  },
  stair: {
    battlefield: (ctx) => {
      // Urban concrete/steel subway stairs (4 treads per tile) with yellow tenji nose & warm edge light
      fillA(ctx, NT_CHARCOAL_LO, A_MATTE);
      for (let s = 0; s < 4; s++) {
        const y = s * 32;
        cyberPanel(ctx, 2, y + 1, CS - 4, 18, NT_CONCRETE, NT_CONCRETE_HI, NT_CONCRETE_LO, A_SATIN, 500 + s);
        // Anti-slip grooves
        for (let gx = 8; gx < CS - 10; gx += 12) {
          pxA(ctx, NT_CONCRETE_LO, A_MATTE, gx, y + 7, 8, 1);
          pxA(ctx, NT_CONCRETE_HI, A_SATIN, gx, y + 8, 8, 1);
        }
        // Bright yellow tenji caution nosing
        ntTenji(ctx, 2, y + 18, CS - 4, 5, true);
        // Warm amber emissive edge light under nose (1px core + 1px soft)
        pxA(ctx, NT_AMBER, A_EMIS, 4, y + 23, CS - 8, 1);
        pxA(ctx, NT_AMBER_GLOW, A_EMIS_SOFT, 4, y + 24, CS - 8, 1);
        // Dark recessed riser
        pxA(ctx, NT_CHARCOAL_LO, A_MATTE, 2, y + 25, CS - 4, 6);
        // Side steel stringers
        pxA(ctx, '#4f5464', A_SATIN, 0, y, 2, 32);
        pxA(ctx, '#4f5464', A_SATIN, CS - 2, y, 2, 32);
      }
      ntBorderSeam(ctx, NT_CHARCOAL_LO, NT_CHARCOAL, A_MATTE);
    },
    castle_hall: (ctx) => {
      // Showa cream terrazzo treads with brass nosing & warm amber edge light
      fillA(ctx, '#2b231d', A_MATTE);
      for (let s = 0; s < 4; s++) {
        const y = s * 32;
        cyberPanel(ctx, 2, y + 1, CS - 4, 18, NT_CREAM, NT_CREAM_HI, NT_CREAM_LO, A_SATIN, 520 + s);
        ntTerrazzo(ctx, 4, y + 3, CS - 8, 13, ['#d2c2a6', '#b8a484', '#f8f2e4', '#8fb3ae'], 40, 530 + s, A_SATIN);
        // Brass nosing
        pxA(ctx, NT_BRASS_HI, A_GLOSS, 2, y + 18, CS - 4, 2);
        pxA(ctx, NT_BRASS, A_GLOSS, 2, y + 20, CS - 4, 2);
        pxA(ctx, NT_BRASS_LO, A_SATIN, 2, y + 22, CS - 4, 1);
        // Warm amber emissive edge light under nose (1px core + 1px soft)
        pxA(ctx, NT_AMBER, A_EMIS, 4, y + 23, CS - 8, 1);
        pxA(ctx, NT_AMBER_GLOW, A_EMIS_SOFT, 4, y + 24, CS - 8, 1);
        // Warm dark riser
        pxA(ctx, '#382e26', A_MATTE, 2, y + 25, CS - 4, 6);
        // Brass side stringers
        pxA(ctx, NT_BRASS_LO, A_SATIN, 0, y, 2, 32);
        pxA(ctx, NT_BRASS_LO, A_SATIN, CS - 2, y, 2, 32);
      }
      ntBorderSeam(ctx, '#261f19', NT_BRASS_LO, A_MATTE);
    },
    castle_dungeon: (ctx) => {
      // Rooftop utility stairs: weathered concrete/steel treads, yellow tenji nosing, warm edge light
      fillA(ctx, NT_CHARCOAL_LO, A_MATTE);
      for (let s = 0; s < 4; s++) {
        const y = s * 32;
        cyberPanel(ctx, 2, y + 1, CS - 4, 18, '#5e5a58', NT_CONCRETE_HI, NT_CONCRETE_LO, A_SATIN, 540 + s);
        for (let gx = 6; gx < CS - 8; gx += 10) {
          pxA(ctx, '#474342', A_MATTE, gx, y + 6, 5, 1);
          pxA(ctx, '#7a7573', A_SATIN, gx, y + 12, 5, 1);
        }
        // Yellow tenji nosing + hazard end-caps
        ntTenji(ctx, 14, y + 18, CS - 28, 5, true);
        cyberHazard(ctx, 2, y + 18, 12, 5, NT_TENJI, NT_CHARCOAL, A_GLOSS, A_MATTE, 2);
        cyberHazard(ctx, CS - 14, y + 18, 12, 5, NT_TENJI, NT_CHARCOAL, A_GLOSS, A_MATTE, 2);
        // Warm amber emissive edge light under nose (1px core + 1px soft)
        pxA(ctx, NT_AMBER, A_EMIS, 4, y + 23, CS - 8, 1);
        pxA(ctx, NT_AMBER_GLOW, A_EMIS_SOFT, 4, y + 24, CS - 8, 1);
        // Dark riser
        pxA(ctx, '#181920', A_MATTE, 2, y + 25, CS - 4, 6);
        // Steel side stringers
        pxA(ctx, '#4c505a', A_SATIN, 0, y, 2, 32);
        pxA(ctx, '#4c505a', A_SATIN, CS - 2, y, 2, 32);
      }
      ntBorderSeam(ctx, NT_CHARCOAL_LO, '#2f323a', A_MATTE);
    },
  },
};

// --- rust_foundry -----------------------------------------------------------

const RUST_FOUNDRY: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      fill(ctx, '#151414');
      patches(ctx, ['#3a1c10', '#2a160e'], 6, 21, 6, 14);
      grate(ctx, 'transparent', '#3b3a3d', '#56555a', '#262528');
      speckle(ctx, ['#5a3020', '#6a3a22'], 30, 22);
    },
    castle_hall: (ctx) => {
      tiles(ctx, {
        grout: '#1d1613',
        tones: ['#4a2e24', '#43291f', '#52342a'],
        w: 16,
        h: 8,
        stagger: 8,
        hi: '#5f4033',
        lo: '#2e1d17',
        seed: 10,
      });
      // Riveted steel plate inset
      px(ctx, '#2a2a2e', 23, 23, 18, 18);
      px(ctx, '#3a3a3e', 24, 24, 16, 16);
      px(ctx, '#4a4a50', 24, 24, 16, 1);
      for (const [rx, ry] of [
        [26, 26],
        [37, 26],
        [26, 37],
        [37, 37],
      ] as const) {
        px(ctx, '#6a6a70', rx, ry);
      }
      patches(ctx, ['#2a201c'], 3, 11, 4, 10);
    },
    castle_dungeon: (ctx) => {
      fill(ctx, '#231d1b');
      patches(ctx, ['#2b2321', '#1c1716', '#2e2624'], 16, 5, 4, 14);
      speckle(ctx, ['#3a302c', '#151110'], 120, 6);
      cracks(ctx, '#6a2a0e', 5, 9, 10);
      speckle(ctx, ['#c4561a', '#ff8a2a'], 10, 8);
    },
  },
  wall: {
    battlefield: (ctx) => {
      tiles(ctx, {
        grout: '#1a0f0a',
        tones: ['#5a3424', '#4e2e20', '#63402c'],
        w: 32,
        h: 32,
        hi: '#74503a',
        lo: '#3a2216',
        seed: 12,
      });
      rivetGrid(ctx, 32, 32, 0, '#9a7a5a', '#2a1a10');
      for (const [x, y, l] of [
        [4, 8, 8],
        [27, 8, 5],
        [20, 40, 9],
        [52, 36, 6],
      ] as const) {
        px(ctx, '#7a4220', x, y, 1, l);
      }
    },
    castle_hall: (ctx) => {
      tiles(ctx, {
        grout: '#1a1414',
        tones: ['#4a3a34', '#423430', '#52403a'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#5e4c44',
        lo: '#2e2422',
        seed: 13,
      });
      rivetGrid(ctx, 32, 16, 16, '#8a7a6a', '#1e1614');
      band(ctx, 0, 4, '#2e2e32', '#4a4a50', '#1a1a1c');
      for (let x = 6; x < S; x += 12) px(ctx, '#7a4220', x, 4, 1, 5);
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#120a06',
        tones: ['#3a2418', '#33201a', '#42291c'],
        w: 32,
        h: 32,
        hi: '#4e3222',
        lo: '#24160e',
        seed: 14,
      });
      rivetGrid(ctx, 32, 32, 0, '#6a5240', '#140c08');
      // Furnace slits glowing through the plates
      px(ctx, '#7a2a0a', 8, 44, 16, 4);
      px(ctx, '#ff7a1a', 9, 45, 14, 2);
      px(ctx, '#7a2a0a', 40, 12, 16, 4);
      px(ctx, '#ff7a1a', 41, 13, 14, 2);
    },
  },
  stair: {
    battlefield: steps({
      bg: '#101010',
      tread: '#3a3a3e',
      lip: '#5c5c62',
      riser: '#18181a',
      detail: (ctx, y) => {
        for (let x = 3; x < 61; x += 4) px(ctx, '#18181a', x, y + 4, 2, 5);
        for (let x = 1; x < 62; x += 8) px(ctx, '#a08a1a', x, y + 11, 4, 4);
      },
    }),
    castle_hall: steps({
      bg: '#101010',
      tread: '#3e3a38',
      lip: '#5e5854',
      riser: '#1a1614',
      nosing: '#b09020',
      nosingHi: '#e0c040',
      detail: (ctx, y) => {
        for (let x = 3; x < 61; x += 4) px(ctx, '#1a1614', x, y + 4, 2, 4);
      },
    }),
    castle_dungeon: steps({
      bg: '#0c0806',
      tread: '#332a26',
      lip: '#4a3c34',
      riser: '#140e0a',
      detail: (ctx, y) => {
        for (let x = 3; x < 61; x += 4) px(ctx, '#2a0e04', x, y + 4, 2, 4);
        px(ctx, '#c4561a', 1, y + 13, 62, 1);
      },
    }),
  },
};

// --- velvet_noir ------------------------------------------------------------

const VELVET_NOIR: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      tiles(ctx, {
        grout: '#131419',
        tones: ['#30323b', '#2b2d35', '#353742'],
        w: 8,
        h: 8,
        stagger: 4,
        hi: '#444757',
        lo: '#1d1e24',
        round: true,
        seed: 15,
      });
      speckle(ctx, ['#6a7090'], 18, 3);
      wrapRect(ctx, '#232534', 40, 44, 16, 6);
      px(ctx, '#8a6a3a', 43, 46, 8, 1);
      px(ctx, '#5a4a32', 46, 48, 6, 1);
    },
    castle_hall: (ctx) => parquet(ctx, '#190c09', ['#4a2418', '#42201a', '#522a1c'], '#63341f', '#2e150e'),
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#6a5222',
        tones: ['#1e1b24', '#2c2832'],
        w: 16,
        h: 16,
        hi: '#3a3542',
        lo: '#141218',
        pick: (c, r) => c + r,
      });
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if ((c + r) % 2 === 0) continue;
          const x = c * 16;
          const y = r * 16;
          px(ctx, '#9a7a32', x + 7, y + 5, 1, 5);
          px(ctx, '#9a7a32', x + 5, y + 7, 5, 1);
          px(ctx, '#e0c060', x + 7, y + 7);
        }
      }
    },
  },
  wall: {
    battlefield: (ctx) =>
      wainscot(ctx, {
        velvet: '#3a1830',
        velvetHi: '#4e2442',
        velvetLo: '#2a1022',
        damask: '#4a2040',
        rail: '#6a5232',
        railHi: '#9a7a4a',
        wood: '#2e2026',
        woodHi: '#3e2c34',
        woodLo: '#1a1016',
      }),
    castle_hall: (ctx) =>
      wainscot(ctx, {
        velvet: '#5a1624',
        velvetHi: '#702030',
        velvetLo: '#420e1a',
        damask: '#6e1e2e',
        rail: '#a88434',
        railHi: '#e6c472',
        wood: '#4a2418',
        woodHi: '#63341f',
        woodLo: '#2a120c',
      }),
    castle_dungeon: (ctx) =>
      wainscot(ctx, {
        velvet: '#1e1620',
        velvetHi: '#2c2230',
        velvetLo: '#140e16',
        damask: '#5a4622',
        rail: '#b08a3a',
        railHi: '#f0d07a',
        wood: '#18121a',
        woodHi: '#2a2230',
        woodLo: '#0c080e',
      }),
  },
  stair: {
    battlefield: steps({
      bg: '#101116',
      tread: '#3a3c46',
      lip: '#525566',
      riser: '#1a1b20',
      nosing: '#8a6a2a',
      nosingHi: '#d0aa50',
    }),
    castle_hall: steps({
      bg: '#160a08',
      tread: '#5a1824',
      lip: '#6e2230',
      riser: '#2a140e',
      nosing: '#a8843a',
      nosingHi: '#e6c472',
      detail: (ctx, y) => {
        px(ctx, '#8a6a2a', 4, y + 1, 1, 8);
        px(ctx, '#8a6a2a', 59, y + 1, 1, 8);
      },
    }),
    castle_dungeon: steps({
      bg: '#0c080e',
      tread: '#221a24',
      lip: '#30263a',
      riser: '#120c14',
      nosing: '#b08a3a',
      nosingHi: '#f0d07a',
    }),
  },
};

// --- midnight_metro ---------------------------------------------------------

const MIDNIGHT_METRO: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      fill(ctx, '#2b2c31');
      patches(ctx, ['#303137', '#26272b'], 12, 3, 6, 16);
      speckle(ctx, ['#3c3d43', '#1d1e21', '#45464c'], 160, 4);
      cracks(ctx, '#18191c', 6, 5, 14);
      px(ctx, '#6e6330', 30, 2, 2, 10);
      px(ctx, '#6e6330', 30, 34, 2, 10);
    },
    castle_hall: (ctx) => {
      const tones = ['#34393d', '#30353a', '#383d42', '#2d3236'];
      mosaic(ctx, '#1a1c1f', 4, (cx, cy) => {
        if (cy === 7 || cy === 8) return cx % 4 === 0 ? '#6a5a2a' : '#1f4a4c';
        return tones[h2(cx, cy, 17) % tones.length];
      });
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#15171c',
        tones: ['#2f3440', '#2a2f3a', '#343a47'],
        w: 16,
        h: 8,
        stagger: 8,
        hi: '#3e4554',
        lo: '#20242d',
        seed: 18,
      });
      wrapRect(ctx, '#252a36', 10, 30, 14, 4);
      px(ctx, '#5a6078', 13, 31, 5, 1);
    },
  },
  wall: {
    battlefield: (ctx) => {
      tiles(ctx, {
        grout: '#222428',
        tones: ['#45484e', '#41444a', '#4a4d53'],
        w: 32,
        h: 32,
        hi: '#53565d',
        lo: '#34363b',
        seed: 19,
      });
      for (let y = 8; y < S; y += 16) for (let x = 8; x < S; x += 16) px(ctx, '#2a2c30', x, y, 2, 2);
      for (const x of [5, 22, 44]) px(ctx, '#3a3c40', x, 34, 1, 12);
    },
    castle_hall: (ctx) => {
      tiles(ctx, {
        grout: '#3a3d3c',
        tones: ['#6a6e68', '#666a64', '#6e726c'],
        w: 8,
        h: 4,
        stagger: 4,
        hi: '#7a7e78',
        seed: 20,
      });
      band(ctx, 24, 6, '#1f5a5c', '#2e7a7c', '#163e40');
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#2a2c2a',
        tones: ['#4e524e', '#4a4e4a', '#525652'],
        w: 8,
        h: 4,
        stagger: 4,
        hi: '#5c605c',
        seed: 21,
      });
      band(ctx, 30, 4, '#5a2424', '#7a3434');
      for (const [x, l] of [
        [6, 14],
        [21, 22],
        [47, 10],
      ] as const) {
        px(ctx, '#3e3a30', x, 34, 2, l);
      }
    },
  },
  stair: {
    battlefield: steps({
      bg: '#16171a',
      tread: '#45474d',
      lip: '#5c5f66',
      riser: '#26272b',
      detail: (ctx, y, s) => {
        px(ctx, '#2e2f33', 14 + s * 9, y + 4, 6, 1);
        px(ctx, '#2e2f33', 19 + s * 9, y + 5, 3, 1);
      },
    }),
    castle_hall: steps({
      bg: '#16171a',
      tread: '#4a4c52',
      lip: '#62656c',
      riser: '#26272b',
      nosing: '#a89028',
      nosingHi: '#d8c048',
    }),
    castle_dungeon: steps({
      bg: '#121315',
      tread: '#34363b',
      lip: '#46484e',
      riser: '#1c1d20',
      detail: (ctx, y) => {
        for (let k = 3; k < 9; k += 2) px(ctx, '#26272b', 1, y + k, 62, 1);
      },
    }),
  },
};

// --- sunlit_plaza -----------------------------------------------------------

const SUNLIT_PLAZA: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      planks(ctx, {
        gap: '#1c1510',
        tones: ['#524334', '#4a3d30', '#4e4033'],
        h: 8,
        hi: '#64533f',
        lo: '#3a2e24',
        nail: '#2a221a',
        grain: '#433629',
        seed: 5,
      });
      speckle(ctx, ['#5e5040'], 30, 23);
    },
    castle_hall: (ctx) => {
      tiles(ctx, {
        grout: '#2a1c16',
        tones: ['#62362a', '#5a3124', '#683b2c'],
        w: 16,
        h: 16,
        hi: '#764432',
        lo: '#45251a',
        seed: 24,
      });
      speckle(ctx, ['#4e2a1e', '#74463a'], 40, 25);
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#221d18',
        tones: ['#4a4238', '#433c33', '#504840'],
        w: 16,
        h: 16,
        stagger: 8,
        hi: '#5a5246',
        lo: '#352f28',
        round: true,
        seed: 26,
      });
      const accents = ['#2f5a58', '#7a6224', '#6a2f34'];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const x = c * 16 + (r % 2) * 8 + 7;
          const y = r * 16 + 7;
          const a = accents[h2(c, r, 27) % accents.length];
          px(ctx, a, x, y - 1, 1, 3);
          px(ctx, a, x - 1, y, 3, 1);
        }
      }
    },
  },
  wall: {
    battlefield: (ctx) => {
      fill(ctx, '#7a5e48');
      patches(ctx, ['#806450', '#725842'], 10, 28, 6, 16);
      speckle(ctx, ['#8a6e56', '#6a5040'], 80, 29);
      cracks(ctx, '#5e4636', 2, 30, 10);
      for (let x = 0; x < S; x += 16) {
        px(ctx, '#5e4636', x + 4, 9, 7, 2);
        px(ctx, '#3a2a1c', x + 4, 4, 6, 5);
        px(ctx, '#4e3a28', x + 4, 4, 6, 1);
      }
    },
    castle_hall: (ctx) => {
      fill(ctx, '#8a6a50');
      patches(ctx, ['#906f56', '#7e604a'], 10, 31, 6, 16);
      speckle(ctx, ['#967a60', '#745840'], 60, 32);
      mosaic(
        ctx,
        '#3a2a1c',
        4,
        (cx, cy) => ((cx + cy) % 2 === 0 ? '#2a4a6a' : cy % 2 === 0 ? '#9a7a34' : '#c8b490'),
        40,
        48,
      );
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#5a4434',
        tones: ['#7a5c44', '#725540', '#80624a'],
        w: 16,
        h: 8,
        stagger: 8,
        hi: '#8a6c52',
        lo: '#62483a',
        seed: 33,
      });
      speckle(ctx, ['#9a845a'], 40, 34);
    },
  },
  stair: {
    battlefield: steps({
      bg: '#1c1510',
      tread: '#5a4836',
      lip: '#6e5a44',
      riser: '#2a2018',
      detail: (ctx, y, s) => {
        px(ctx, '#1c1510', 20 + s * 6, y + 1, 1, 10);
        px(ctx, '#1c1510', 46 - s * 4, y + 1, 1, 10);
        px(ctx, '#2a221a', 4, y + 4);
        px(ctx, '#2a221a', 58, y + 4);
      },
    }),
    castle_hall: steps({
      bg: '#2a1c16',
      tread: '#7a6248',
      lip: '#8e7658',
      riser: '#4a281c',
      detail: (ctx, y) => {
        for (let x = 4; x < 62; x += 8) px(ctx, '#2a4a6a', x, y + 12, 2, 2);
      },
    }),
    castle_dungeon: steps({
      bg: '#221d18',
      tread: '#6e5a44',
      lip: '#84705a',
      riser: '#3a2e22',
      shadow: '#2a2118',
    }),
  },
};

// --- golden_bazaar ----------------------------------------------------------

const bazaarStar = (cx: number, cy: number): string => {
  const d = Math.abs((cx % 4) - 1.5) + Math.abs((cy % 4) - 1.5);
  return d < 1.1 ? '#7a5e24' : d < 2.1 ? '#1f4a4a' : '#212a44';
};

const GOLDEN_BAZAAR: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      fill(ctx, '#544230');
      patches(ctx, ['#5a4834', '#4e3c2c', '#584632'], 14, 35, 6, 18);
      const r = rng(36);
      for (let i = 0; i < 10; i++) {
        const x = Math.floor(r() * S);
        const y = Math.floor(r() * S);
        dot(ctx, '#604d38', x, y, 8, 1);
        dot(ctx, '#45362a', x + 1, y + 1, 7, 1);
      }
      speckle(ctx, ['#6a5840', '#3a2e22'], 50, 37);
    },
    castle_hall: (ctx) => mosaic(ctx, '#141210', 4, bazaarStar),
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#2a2418',
        tones: ['#4e4636', '#48402f', '#524a3a'],
        w: 32,
        h: 32,
        hi: '#5e5644',
        lo: '#3a3426',
        seed: 38,
      });
      cracks(ctx, '#62583f', 4, 39, 12);
      for (const [cx, cy] of [
        [15, 15],
        [47, 47],
      ] as const) {
        px(ctx, '#a07e30', cx - 1, cy - 1, 3, 3);
        px(ctx, '#d0aa48', cx, cy);
        for (const [dx, dy] of [
          [0, -4],
          [0, 4],
          [-4, 0],
          [4, 0],
          [-3, -3],
          [3, -3],
          [-3, 3],
          [3, 3],
        ] as const) {
          px(ctx, '#8a6a28', cx + dx, cy + dy);
        }
      }
    },
  },
  wall: {
    battlefield: (ctx) => {
      tiles(ctx, {
        grout: '#4a3a26',
        tones: ['#8a6c46', '#7e623e', '#94754c'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#a2845a',
        lo: '#6a5236',
        seed: 40,
      });
      speckle(ctx, ['#6e5638', '#9a7c52'], 60, 41);
    },
    castle_hall: (ctx) => {
      tiles(ctx, {
        grout: '#4a3a26',
        tones: ['#86683f', '#7c603a', '#8e7046'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#9e8056',
        lo: '#665034',
        seed: 42,
      });
      mosaic(ctx, '#141210', 4, bazaarStar, 24, 40);
      band(ctx, 22, 2, '#b08a34', '#e0c070');
      band(ctx, 40, 2, '#b08a34', '#e0c070');
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#3a2c1c',
        tones: ['#6e5638', '#664f33', '#765c3c'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#82684a',
        lo: '#52402a',
        seed: 43,
      });
      for (let row = 0; row < 4; row++) {
        const x = (row % 2) * 16 + 10;
        const y = row * 16 + 5;
        px(ctx, '#4a3a26', x, y, 1, 6);
        px(ctx, '#4a3a26', x + 3, y + 2, 3, 1);
        px(ctx, '#4a3a26', x + 8, y, 2, 2);
        px(ctx, '#4a3a26', x + 8, y + 4, 2, 2);
      }
      band(ctx, 0, 3, '#b08a34', '#e0c070', '#6a5020');
    },
  },
  stair: {
    battlefield: steps({
      bg: '#3a2c1c',
      tread: '#8a6c46',
      lip: '#a2845a',
      riser: '#4e3c28',
      detail: (ctx, y) => {
        for (let x = 2; x < 60; x += 8) {
          px(ctx, '#6a5236', x, y + 12, 6, 1);
          px(ctx, '#6a5236', x, y + 12, 1, 2);
          px(ctx, '#6a5236', x + 5, y + 12, 1, 2);
        }
      },
    }),
    castle_hall: steps({
      bg: '#3a2c1c',
      tread: '#86683f',
      lip: '#9e8056',
      riser: '#3a2c1c',
      nosing: '#b08a34',
      nosingHi: '#e0c070',
      detail: (ctx, y) => {
        for (let x = 2; x < 62; x += 4) px(ctx, (x >> 2) % 2 ? '#1f4a4a' : '#212a44', x, y + 12, 3, 2);
      },
    }),
    castle_dungeon: steps({
      bg: '#2a2014',
      tread: '#6e5638',
      lip: '#82684a',
      riser: '#3a2c1c',
      shadow: '#241a10',
    }),
  },
};

// --- astral_cathedral -------------------------------------------------------

const ASTRAL_PANES = ['#2a3a7a', '#7a2a3a', '#8a7a2a', '#2a6a4a', '#3a2a6a'] as const;
const ASTRAL_VIOLET = ['#5a3a9a', '#3a2a7a', '#7a4ab0', '#2a4a8a'] as const;

const ASTRAL_CATHEDRAL: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      tiles(ctx, {
        grout: '#141814',
        tones: ['#2e3230', '#2a2e2b', '#333735'],
        w: 16,
        h: 16,
        stagger: 8,
        hi: '#3e4240',
        lo: '#1f2220',
        seed: 44,
      });
      patches(ctx, ['#24381f', '#2e4626'], 6, 45, 3, 8);
      speckle(ctx, ['#2a4224', '#34502c', '#22361e'], 90, 46, 0.3);
    },
    castle_hall: (ctx) => {
      tiles(ctx, {
        grout: '#121218',
        tones: ['#2a2a32', '#26262e', '#2e2e37'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#3a3a45',
        lo: '#1c1c22',
        seed: 47,
      });
      for (const [cx, cy] of [
        [15, 7],
        [47, 39],
      ] as const) {
        px(ctx, '#3e3e4c', cx, cy - 3, 1, 7);
        px(ctx, '#3e3e4c', cx - 3, cy, 7, 1);
      }
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#3a2a5a',
        tones: ['#1f1e30', '#22213a', '#1c1b2c'],
        w: 32,
        h: 32,
        hi: '#2c2a44',
        lo: '#151422',
        seed: 48,
      });
      patches(ctx, ['#2a2142', '#1e2840'], 5, 49, 5, 12);
      speckle(ctx, ['#d8d8ff', '#9a9ae0', '#6a6ab0'], 24, 50);
      for (const [x, y] of [
        [10, 20],
        [44, 50],
      ] as const) {
        px(ctx, '#6a6ab0', x - 1, y, 3, 1);
        px(ctx, '#6a6ab0', x, y - 1, 1, 3);
        px(ctx, '#ffffff', x, y);
      }
    },
  },
  wall: {
    battlefield: (ctx) => {
      tiles(ctx, {
        grout: '#262826',
        tones: ['#4a4c4a', '#444644', '#504f4c'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#5c5e5a',
        lo: '#343634',
        seed: 51,
      });
      lancet(ctx, 12, 8, 8, 22, '#2a2a2a', '#1a1a1a', ASTRAL_PANES, 52);
      lancet(ctx, 44, 8, 8, 22, '#2a2a2a', '#1a1a1a', ASTRAL_PANES, 53);
      speckle(ctx, ['#2e4626', '#3a5a30'], 50, 54, 0.4);
    },
    castle_hall: (ctx) => {
      tiles(ctx, {
        grout: '#2a2a30',
        tones: ['#56545c', '#504e56', '#5c5a62'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#6a6870',
        lo: '#3c3a42',
        seed: 55,
      });
      lancet(ctx, 12, 4, 8, 40, '#2a2830', '#18161c', ASTRAL_PANES, 56);
      lancet(ctx, 44, 4, 8, 40, '#2a2830', '#18161c', ASTRAL_PANES, 57);
      band(ctx, 52, 3, '#7a6a3a', '#a8904a', '#4a3e22');
    },
    castle_dungeon: (ctx) => {
      tiles(ctx, {
        grout: '#141320',
        tones: ['#2a2838', '#262434', '#2e2c3c'],
        w: 32,
        h: 16,
        stagger: 16,
        hi: '#3a3850',
        lo: '#1c1a28',
        seed: 58,
      });
      lancet(ctx, 28, 10, 8, 30, '#16141e', '#0c0a12', ASTRAL_VIOLET, 59);
    },
  },
  stair: {
    battlefield: steps({
      bg: '#1a1c1a',
      tread: '#5e5e62',
      lip: '#7a7a80',
      riser: '#2a2c2a',
      detail: (ctx, y, s) => {
        px(ctx, '#34502c', 6 + s * 11, y + 9, 4, 2);
        px(ctx, '#2a4224', 40 + s * 5, y + 10, 3, 1);
      },
    }),
    castle_hall: steps({
      bg: '#1c1a20',
      tread: '#7a7884',
      lip: '#a09eaa',
      riser: '#3a3842',
      nosing: '#8a7440',
      nosingHi: '#c8a860',
      detail: (ctx, y) => {
        px(ctx, '#8e8c98', 10, y + 5, 14, 1);
        px(ctx, '#8e8c98', 40, y + 7, 12, 1);
      },
    }),
    castle_dungeon: steps({
      bg: '#0e0d16',
      tread: '#2e2c3e',
      lip: '#4a4660',
      riser: '#16141f',
      nosing: '#6a4ab0',
      nosingHi: '#a07ae0',
      detail: (ctx, y, s) => {
        px(ctx, '#c8c8ff', 8 + s * 13, y + 5);
      },
    }),
  },
};

// --- frontier_hollow --------------------------------------------------------

const FRONTIER_HOLLOW: BiomePainters = {
  floor: {
    battlefield: (ctx) => {
      fill(ctx, '#553b29');
      patches(ctx, ['#5c412d', '#4c3424', '#5a3e2a'], 14, 60, 6, 20);
      px(ctx, '#432e20', 12, 0, 3, S);
      px(ctx, '#432e20', 44, 0, 3, S);
      px(ctx, '#644733', 15, 0, 1, S);
      px(ctx, '#644733', 47, 0, 1, S);
      speckle(ctx, ['#6e5440', '#3a281c', '#7a6450'], 60, 61);
      for (const [gx, gy] of [
        [4, 10],
        [28, 40],
        [54, 22],
      ] as const) {
        px(ctx, '#3e4430', gx, gy + 2, 5, 2);
        px(ctx, '#4a5236', gx + 1, gy, 1, 3);
        px(ctx, '#5a6440', gx + 3, gy + 1, 1, 2);
      }
    },
    castle_hall: (ctx) =>
      planks(ctx, {
        gap: '#140c08',
        tones: ['#3a2618', '#34221a', '#402a1c'],
        h: 8,
        hi: '#4a3222',
        lo: '#2a1a10',
        nail: '#6a5a44',
        grain: '#2e1e14',
        seed: 9,
      }),
    castle_dungeon: (ctx) => parquet(ctx, '#24140c', ['#5a3424', '#52301f', '#5e3828'], '#6a4030', '#3e2418'),
  },
  wall: {
    battlefield: (ctx) =>
      logs(ctx, {
        chink: '#7a6a50',
        tones: ['#5a3e2a', '#523826', '#5e422c'],
        hi: '#6e5038',
        lo: '#3e2a1c',
        grain: '#4a3222',
        seed: 62,
      }),
    castle_hall: (ctx) => {
      fill(ctx, '#2a1a10');
      for (let x = 0; x < S; x += 8) {
        px(ctx, ['#4a3220', '#442e1e', '#4e3624'][h2(x, 0, 63) % 3], x, 0, 7, S);
      }
      for (let x = 0; x < S; x += 16) {
        px(ctx, '#3a2618', x + 6, 0, 3, S);
        px(ctx, '#56402c', x + 6, 0, 1, S);
      }
      // Weathered notice tacked to the boards
      px(ctx, '#5a4a34', 35, 13, 12, 15);
      px(ctx, '#8a7a5a', 36, 14, 10, 13);
      for (let y = 17; y < 26; y += 3) px(ctx, '#5a4a34', 38, y, 6, 1);
    },
    castle_dungeon: (ctx) =>
      logs(ctx, {
        chink: '#5a4c38',
        tones: ['#3e2a1c', '#382618', '#42301f'],
        hi: '#4e3828',
        lo: '#281a10',
        grain: '#30201a',
        seed: 64,
      }),
  },
  stair: {
    battlefield: steps({
      bg: '#2a1a10',
      tread: '#5a3e2a',
      lip: '#70503a',
      riser: '#2a1a10',
      detail: (ctx, y, s) => {
        px(ctx, '#3e2a1c', 22 + s * 5, y + 1, 1, 10);
        px(ctx, '#2a1a10', 4, y + 5);
        px(ctx, '#2a1a10', 58, y + 5);
      },
    }),
    castle_hall: steps({
      bg: '#140c08',
      tread: '#402a1c',
      lip: '#56402c',
      riser: '#1e120a',
      detail: (ctx, y) => {
        px(ctx, '#6a5a44', 4, y + 4);
        px(ctx, '#6a5a44', 58, y + 4);
        px(ctx, '#2e1e14', 14, y + 6, 12, 1);
      },
    }),
    castle_dungeon: steps({
      bg: '#24140c',
      tread: '#5e3828',
      lip: '#744634',
      riser: '#2e1a10',
      shadow: '#1e100a',
    }),
  },
};

const BIOME_PAINTERS: Record<ProceduralBiomeId, BiomePainters> = {
  cyber_grid: CYBER_GRID,
  neon_tokyo: NEON_TOKYO,
  rust_foundry: RUST_FOUNDRY,
  velvet_noir: VELVET_NOIR,
  midnight_metro: MIDNIGHT_METRO,
  sunlit_plaza: SUNLIT_PLAZA,
  golden_bazaar: GOLDEN_BAZAAR,
  astral_cathedral: ASTRAL_CATHEDRAL,
  frontier_hollow: FRONTIER_HOLLOW,
};

export function getCastleFloorTexture(
  stage: CastleStageTheme = 'castle_dungeon',
  biome: WorldBiomeId = 'metal_castle',
): HTMLCanvasElement {
  const key = `${biome}:${stage}`;
  const cached = floorCache.get(key);
  if (cached) return cached;
  if (biome !== 'metal_castle') {
    return paintProcedural(floorCache, key, BIOME_PAINTERS[biome].floor[stage], MASKED_128_BIOMES.has(biome) ? CS : S);
  }
  const [c, ctx] = mkCanvas(64, 64);

  if (stage === 'battlefield') {
    // Organic war-torn dirt, churned mud, and trampled dead-grass battlefield ground (no brick seams)
    ctx.fillStyle = '#3a2d21';
    ctx.fillRect(0, 0, 64, 64);

    // Irregular layered soil & mud patches
    const soilPatches = [
      [0, 0, 28, 22, '#453627'],
      [26, 6, 30, 24, '#32261b'],
      [4, 24, 24, 26, '#2e2319'],
      [30, 32, 34, 24, '#4f3f2e'],
      [14, 46, 26, 18, '#413224'],
      [48, 0, 16, 18, '#4a3b2b'],
      [0, 50, 18, 14, '#34271c'],
      [18, 14, 18, 16, '#4c3c2c'],
    ] as const;
    for (const [x, y, w, h, color] of soilPatches) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }

    // Subtle wheel ruts / trampled mud tracks (vertical-ish organic streaks)
    ctx.fillStyle = '#271d14';
    ctx.fillRect(14, 0, 3, 64);
    ctx.fillRect(46, 0, 3, 64);
    ctx.fillStyle = '#574634';
    ctx.fillRect(17, 4, 2, 22);
    ctx.fillRect(17, 36, 2, 24);
    ctx.fillRect(44, 8, 2, 26);
    ctx.fillRect(44, 42, 2, 18);

    // Trampled olive-brown dead grass tufts
    const grassTufts = [
      [5, 8],
      [34, 14],
      [54, 24],
      [8, 38],
      [26, 52],
      [52, 48],
    ] as const;
    for (const [gx, gy] of grassTufts) {
      ctx.fillStyle = '#2e351c';
      ctx.fillRect(gx, gy + 2, 6, 3);
      ctx.fillStyle = '#3c4424';
      ctx.fillRect(gx + 1, gy + 1, 2, 3);
      ctx.fillRect(gx + 4, gy + 1, 2, 3);
      ctx.fillStyle = '#4c552e';
      ctx.fillRect(gx + 1, gy, 1, 2);
      ctx.fillRect(gx + 4, gy, 1, 2);
    }

    // Faint scorched ash streaks & organic dirt dither
    ctx.fillStyle = '#231c18';
    ctx.fillRect(22, 26, 12, 3);
    ctx.fillRect(36, 42, 14, 2);
    ctx.fillStyle = '#322b26';
    ctx.fillRect(24, 27, 6, 1);

    // Scattered 1-2px pebbles & soil grit (no brick shapes)
    for (let i = 0; i < 24; i++) {
      const px = (i * 19 + 7) % 62;
      const py = (i * 29 + 5) % 62;
      ctx.fillStyle = i % 3 === 0 ? '#696158' : i % 2 === 0 ? '#544d46' : '#261d15';
      ctx.fillRect(px, py, i % 4 === 0 ? 2 : 1, 1);
    }
  } else if (stage === 'castle_hall') {
    // Deep slate grout base
    ctx.fillStyle = '#141218';
    ctx.fillRect(0, 0, 64, 64);

    // 4x4 checkerboard of polished dark-slate and warm cream/ivory marble tiles with gold inlay
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 16;
        const y = row * 16;
        const isCream = (row + col) % 2 === 0;
        if (isCream) {
          // Deep muted slate-stone
          ctx.fillStyle = (row + col) % 4 === 0 ? '#3f3d44' : '#38363d';
          ctx.fillRect(x + 1, y + 1, 14, 14);
          ctx.fillStyle = '#4e4c54';
          ctx.fillRect(x + 1, y + 1, 13, 1);
          ctx.fillRect(x + 1, y + 1, 1, 13);
          ctx.fillStyle = '#2b2930';
          ctx.fillRect(x + 2, y + 14, 13, 1);
          ctx.fillRect(x + 14, y + 2, 1, 13);
          ctx.fillStyle = '#333138';
          ctx.fillRect(x + 4, y + 4, 3, 1);
          ctx.fillRect(x + 7, y + 5, 2, 1);
          ctx.fillRect(x + 9, y + 9, 3, 1);
          ctx.fillStyle = '#6b5628';
          ctx.fillRect(x + 7, y + 7, 2, 2);
        } else {
          // Deep obsidian slate
          ctx.fillStyle = (row * 2 + col) % 3 === 0 ? '#181820' : '#14141b';
          ctx.fillRect(x + 1, y + 1, 14, 14);
          ctx.fillStyle = '#242530';
          ctx.fillRect(x + 1, y + 1, 13, 1);
          ctx.fillRect(x + 1, y + 1, 1, 13);
          ctx.fillStyle = '#0e0e14';
          ctx.fillRect(x + 2, y + 14, 13, 1);
          ctx.fillRect(x + 14, y + 2, 1, 13);
          ctx.fillStyle = '#5e4b22';
          ctx.fillRect(x + 2, y + 2, 1, 1);
          ctx.fillRect(x + 13, y + 2, 1, 1);
          ctx.fillRect(x + 2, y + 13, 1, 1);
          ctx.fillRect(x + 13, y + 13, 1, 1);
          ctx.fillStyle = '#1e1f29';
          ctx.fillRect(x + 4, y + 5, 4, 1);
          ctx.fillRect(x + 8, y + 6, 3, 1);
        }
      }
    }

    // Fine gilded brass intersection pins at tile corners
    ctx.fillStyle = '#d4aa48';
    for (let gy = 0; gy <= 48; gy += 16) {
      for (let gx = 0; gx <= 48; gx += 16) {
        ctx.fillRect(gx, gy, 1, 1);
      }
    }
  } else {
    // 'castle_dungeon': Dark mortar base
    ctx.fillStyle = '#0e0c14';
    ctx.fillRect(0, 0, 64, 64);

    // 4x4 staggered obsidian flagstones with subtle tonal variation
    const tones = ['#211f29', '#1c1a24', '#262330', '#1f1d27'];
    for (let row = 0; row < 4; row++) {
      const offset = (row % 2) * 8;
      for (let col = -1; col < 4; col++) {
        const x = col * 16 + offset;
        const y = row * 16;
        const idx = (row * 3 + col + 4) % tones.length;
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
  }

  floorCache.set(key, c);
  loadPngOntoCanvas(FLOOR_ASSET_URLS[stage], c);
  return c;
}

export function getCastleWallTexture(
  stage: CastleStageTheme = 'castle_dungeon',
  biome: WorldBiomeId = 'metal_castle',
): HTMLCanvasElement {
  const key = `${biome}:${stage}`;
  const cached = wallCache.get(key);
  if (cached) return cached;
  if (biome !== 'metal_castle') {
    if (biome === 'neon_tokyo') {
      return paintProcedural(wallCache, key, BIOME_PAINTERS[biome].wall[stage], CS, NT_WALL_ATLAS_H);
    }
    return paintProcedural(wallCache, key, BIOME_PAINTERS[biome].wall[stage], MASKED_128_BIOMES.has(biome) ? CS : S);
  }
  const [c, ctx] = mkCanvas(64, 64);

  if (stage === 'battlefield') {
    // Cool weathered grey medieval fortress stone ashlar (contrasts sharply with brown dirt battlefield)
    ctx.fillStyle = '#23262d';
    ctx.fillRect(0, 0, 64, 64);

    const brickTones = ['#5a5e66', '#676b74', '#4e525a', '#555962'];
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 16;
      for (let col = -1; col < 2; col++) {
        const x = col * 32 + off;
        const y = row * 16;
        ctx.fillStyle = brickTones[(row * 2 + col + 4) % brickTones.length];
        ctx.fillRect(x + 1, y + 1, 30, 14);
        // Cool stone top bevel highlight
        ctx.fillStyle = '#858a94';
        ctx.fillRect(x + 1, y + 1, 29, 2);
        // Deep ashlar shadow edge
        ctx.fillStyle = '#31343d';
        ctx.fillRect(x + 1, y + 13, 30, 2);
        // Weathering cracks & chisel marks
        ctx.fillStyle = '#3c404a';
        ctx.fillRect(x + 10 + (row % 2) * 6, y + 5, 1, 6);
        ctx.fillRect(x + 22, y + 4, 2, 1);
        // Subtle damp moss stain near base
        if ((row + col) % 2 === 0) {
          ctx.fillStyle = '#404a38';
          ctx.fillRect(x + 4, y + 10, 8, 3);
        }
      }
    }
  } else if (stage === 'castle_hall') {
    // Warm carved cathedral limestone/slate masonry wall with gilded trim
    ctx.fillStyle = '#241e1b';
    ctx.fillRect(0, 0, 64, 64);

    const stoneTones = ['#6b6156', '#5e554c', '#74695d'];
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 16;
      for (let col = -1; col < 2; col++) {
        const x = col * 32 + off;
        const y = row * 16;
        ctx.fillStyle = stoneTones[(row + col + 3) % stoneTones.length];
        ctx.fillRect(x + 1, y + 1, 30, 14);
        // Carved highlight
        ctx.fillStyle = '#8d8072';
        ctx.fillRect(x + 1, y + 1, 29, 1);
        ctx.fillStyle = '#403832';
        ctx.fillRect(x + 1, y + 13, 30, 2);
        // Subtle recessed inner panel molding
        ctx.fillStyle = '#534b42';
        ctx.fillRect(x + 4, y + 4, 24, 7);
        ctx.fillStyle = '#7e7366';
        ctx.fillRect(x + 5, y + 5, 22, 1);
      }
    }

    // Horizontal gilded frieze/trim bands across the masonry
    ctx.fillStyle = '#b98f32';
    ctx.fillRect(0, 0, 64, 2);
    ctx.fillRect(0, 31, 64, 3);
    ctx.fillStyle = '#ebd07a';
    ctx.fillRect(0, 0, 64, 1);
    ctx.fillRect(0, 31, 64, 1);
    ctx.fillStyle = '#6f5018';
    ctx.fillRect(0, 33, 64, 1);
    // Ornamental rivets along the gilded band
    ctx.fillStyle = '#f3dc93';
    for (let rx = 4; rx < 64; rx += 8) {
      ctx.fillRect(rx, 32, 2, 1);
    }
  } else {
    // 'castle_dungeon'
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
  }

  wallCache.set(key, c);
  loadPngOntoCanvas(WALL_ASSET_URLS[stage], c);
  return c;
}

export function getCastleStairTexture(
  stage: CastleStageTheme = 'castle_dungeon',
  biome: WorldBiomeId = 'metal_castle',
): HTMLCanvasElement {
  const key = `${biome}:${stage}`;
  const cached = stairCache.get(key);
  if (cached) return cached;
  if (biome !== 'metal_castle') {
    return paintProcedural(stairCache, key, BIOME_PAINTERS[biome].stair[stage], MASKED_128_BIOMES.has(biome) ? CS : S);
  }
  const [c, ctx] = mkCanvas(64, 64);

  if (stage === 'battlefield') {
    // Packed earthen terrace slope steps (no wood planks or stone lining)
    ctx.fillStyle = '#332519';
    ctx.fillRect(0, 0, 64, 64);

    for (let s = 0; s < 4; s++) {
      const y = s * 16;
      // Packed dirt tread
      ctx.fillStyle = s % 2 === 0 ? '#4d3927' : '#463423';
      ctx.fillRect(0, y, 64, 11);
      // Sunlit worn dirt lip
      ctx.fillStyle = '#684f37';
      ctx.fillRect(0, y, 64, 2);
      // Organic mud & pebble grit
      ctx.fillStyle = '#3b2b1d';
      ctx.fillRect((s * 17 + 5) % 52, y + 4, 10, 2);
      ctx.fillRect((s * 29 + 13) % 50, y + 7, 8, 2);
      ctx.fillStyle = '#5c4631';
      ctx.fillRect((s * 23 + 9) % 54, y + 5, 6, 1);
      // Deep earthen terrace riser shadow
      ctx.fillStyle = '#241910';
      ctx.fillRect(0, y + 11, 64, 5);
      ctx.fillStyle = '#1a120c';
      ctx.fillRect(0, y + 14, 64, 2);
    }
  } else if (stage === 'castle_hall') {
    // Grand palace beveled cream marble steps with gold nosing trim
    ctx.fillStyle = '#1e1917';
    ctx.fillRect(0, 0, 64, 64);

    for (let s = 0; s < 4; s++) {
      const y = s * 16;
      // Marble tread
      ctx.fillStyle = '#c8baa0';
      ctx.fillRect(1, y + 1, 62, 10);
      // Polished bright lip
      ctx.fillStyle = '#efe5cf';
      ctx.fillRect(1, y + 1, 62, 2);
      // Subtle veining
      ctx.fillStyle = '#b0a084';
      ctx.fillRect(10, y + 5, 14, 1);
      ctx.fillRect(40, y + 7, 12, 1);
      // Gilded nosing strip along front edge
      ctx.fillStyle = '#c89b38';
      ctx.fillRect(1, y + 9, 62, 2);
      ctx.fillStyle = '#f0d57d';
      ctx.fillRect(1, y + 9, 62, 1);
      // Deep slate riser shadow
      ctx.fillStyle = '#4d443c';
      ctx.fillRect(1, y + 11, 62, 4);
    }
  } else {
    // 'castle_dungeon'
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
  }

  stairCache.set(key, c);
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
