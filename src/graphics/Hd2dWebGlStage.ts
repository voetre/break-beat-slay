import { CASTLE_TIER_H, CASTLE_TILE, type CastleTerrain } from '../game/CastleTerrain';
import {
  getCastleFloorTexture,
  getCastleLavaTexture,
  getCastleStairTexture,
  getCastleWallTexture,
} from './CastleTextures';
import { buildHd2dViewProjMatrix } from './Hd2dProjection';

export interface Hd2dStageRenderParams {
  width: number;
  height: number;
  tileCanvas: HTMLCanvasElement;
  camCX: number;
  camCY: number;
  playerX: number;
  playerY: number;
  beatPulse: number;
  beatProgress: number;
  accentHex: string;
  highlightHex: string;
  bgHex: string;
  castleTerrain?: CastleTerrain | null;
  elapsedSec?: number;
}

const FLOOR_VERT = `
attribute vec3 a_pos;
attribute float a_mat;
uniform mat4 u_vp;
varying vec2 v_uv;
varying vec2 v_world;
varying float v_viewZ;
varying float v_mat;
varying float v_wz;
void main() {
  gl_Position = u_vp * vec4(a_pos, 1.0);
  v_uv = a_pos.xy / 64.0;
  v_world = a_pos.xy;
  v_viewZ = gl_Position.w;
  v_mat = a_mat;
  v_wz = a_pos.z;
}
`;

const FLOOR_FRAG = `
precision mediump float;
uniform sampler2D u_tile;
uniform sampler2D u_stairTex;
uniform sampler2D u_lavaTex;
uniform float u_isCastle;
uniform vec2 u_arenaSize;
uniform vec2 u_playerPos;
uniform float u_beatPulse;
uniform float u_time;
uniform vec3 u_fogColor;
uniform vec3 u_lights[8];
uniform float u_lightCount;
varying vec2 v_uv;
varying vec2 v_world;
varying float v_viewZ;
varying float v_mat;
varying float v_wz;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.07 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 col;
  if (u_isCastle > 0.5 && v_mat > 3.5) {
    // East/West stone staircase treads (rotated 90deg so treads run perpendicular to E/W travel)
    col = texture2D(u_stairTex, v_world.yx / 32.0).rgb;
  } else if (u_isCastle > 0.5 && v_mat > 2.5) {
    // Procedural pixel-art molten magma (seamless world-space domain-warped FBM)
    vec2 qp = floor(v_world / 2.5) * 2.5;
    vec2 lp = qp * 0.022;
    float t = u_time * 0.28;
    vec2 warp = vec2(fbm(lp + vec2(t, -t * 0.6)), fbm(lp + vec2(-t * 0.5, t * 0.8)));
    float n = fbm(lp + warp * 1.65 + vec2(0.0, t * 0.35));
    float crack = smoothstep(0.42, 0.68, n);
    float core = smoothstep(0.65, 0.86, n);
    vec3 crust = vec3(0.11, 0.05, 0.07);
    vec3 magma = vec3(0.82, 0.16, 0.04);
    vec3 hot = vec3(0.99, 0.62, 0.12);
    vec3 whiteHot = vec3(1.0, 0.92, 0.52);
    col = mix(crust, magma, crack);
    col = mix(col, hot, core);
    col = mix(col, whiteHot, smoothstep(0.84, 0.96, n) * (0.75 + u_beatPulse * 0.35));
    col *= 0.92 + u_beatPulse * 0.18;
  } else if (u_isCastle > 0.5 && v_mat > 0.5 && v_mat < 1.5) {
    // Beveled stone staircase treads
    col = texture2D(u_stairTex, v_world / 32.0).rgb;
  } else if (u_isCastle > 0.5 && v_mat > 1.5 && v_mat < 2.5) {
    // Solid bridge stone deck
    col = texture2D(u_tile, v_uv).rgb * 1.15;
  } else {
    vec2 uv = u_isCastle > 0.5 ? v_uv : (v_world / 32.0);
    col = texture2D(u_tile, uv).rgb;
  }

  if (u_isCastle > 0.5 && (v_mat < 2.5 || v_mat > 3.5)) {
    // Octopath warm/cool contrast: cool ambient base + flickering warm firelight from 8 braziers
    vec3 lightAccum = vec3(0.46, 0.44, 0.58);
    float flicker = 0.92 + 0.08 * sin(u_time * 11.0);
    for (int i = 0; i < 8; i++) {
      if (float(i) >= u_lightCount) break;
      float d = distance(vec3(v_world, v_wz), u_lights[i]);
      float att = exp(-(d * d) / (175.0 * 175.0));
      lightAccum += vec3(1.15, 0.58, 0.18) * att * (1.0 + u_beatPulse * 0.2) * flicker;
    }
    // Warm ambient ember glow
    lightAccum += vec3(0.12, 0.04, 0.01);

    // Player subtle lantern halo
    float dPlayer = distance(v_world, u_playerPos);
    lightAccum += vec3(0.28, 0.24, 0.34) * exp(-(dPlayer * dPlayer) / (190.0 * 190.0));

    col *= lightAccum;
  } else if (u_isCastle < 0.5) {
    float edgeX = min(v_world.x, u_arenaSize.x - v_world.x);
    float edgeY = min(v_world.y, u_arenaSize.y - v_world.y);
    float ao = smoothstep(0.0, 14.0, min(edgeX, edgeY));
    col *= mix(0.45, 1.0, ao);

    float dPlayer = distance(v_world, u_playerPos);
    float spot = exp(-dPlayer * dPlayer / (240.0 * 240.0));
    col += col * spot * (0.14 + u_beatPulse * 0.08);
  }

  float fog = clamp((v_viewZ - 470.0) / 860.0, 0.0, 0.52);
  col = mix(col, u_fogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}
`;

const WALL_VERT = `
attribute vec3 a_pos;
attribute vec2 a_uv;
attribute vec3 a_color;
uniform mat4 u_vp;
varying vec2 v_uv;
varying vec3 v_world;
varying vec3 v_color;
varying float v_viewZ;
void main() {
  gl_Position = u_vp * vec4(a_pos, 1.0);
  v_uv = a_uv;
  v_world = a_pos;
  v_color = a_color;
  v_viewZ = gl_Position.w;
}
`;

const WALL_FRAG = `
precision mediump float;
uniform sampler2D u_wallTex;
uniform float u_isCastle;
uniform vec3 u_trimColor;
uniform vec3 u_fogColor;
uniform float u_trimAlpha;
uniform float u_time;
uniform float u_beatPulse;
uniform vec3 u_lights[8];
uniform float u_lightCount;
varying vec2 v_uv;
varying vec3 v_world;
varying vec3 v_color;
varying float v_viewZ;
void main() {
  vec3 col;
  if (u_isCastle > 0.5) {
    if (v_uv.x < -1.5) {
      col = v_color * (1.05 + u_beatPulse * 0.28);
    } else {
      if (v_uv.x < -0.5) {
        vec2 qp = floor(v_world.xy / 2.0 + v_world.z * 0.5);
        float grain = fract(sin(dot(qp, vec2(12.9898, 78.233))) * 43758.5453);
        col = v_color * (0.92 + 0.14 * grain) * mix(0.80, 1.08, clamp(v_uv.y, 0.0, 1.0));
      } else {
        vec3 tex = texture2D(u_wallTex, v_uv).rgb;
        col = tex * v_color;
        // Ambient occlusion near base of wall & subtle top lip highlight
        float vLocal = fract(v_uv.y);
        col *= mix(0.68, 1.05, smoothstep(0.0, 0.3, vLocal));
      }

      vec3 lightAccum = v_uv.x < -0.5 ? vec3(0.62, 0.58, 0.68) : vec3(0.50, 0.48, 0.62);
      float flicker = 0.92 + 0.08 * sin(u_time * 11.0);
      for (int i = 0; i < 8; i++) {
        if (float(i) >= u_lightCount) break;
        float d = distance(v_world, u_lights[i]);
        float att = exp(-(d * d) / (175.0 * 175.0));
        lightAccum += vec3(1.15, 0.58, 0.18) * att * (1.0 + u_beatPulse * 0.2) * flicker;
      }
      col *= lightAccum;
    }
  } else {
    col = v_color;
    float baseShade = mix(0.55, 1.0, smoothstep(0.0, 0.25, v_uv.y));
    col *= baseShade;
    if (v_uv.y > 0.88) col += vec3(0.09, 0.1, 0.13);
    float stripe = 1.0 - smoothstep(0.04, 0.1, abs(v_uv.y - 0.5));
    col = mix(col, u_trimColor, stripe * u_trimAlpha);
  }

  float fog = clamp((v_viewZ - 470.0) / 860.0, 0.0, 0.52);
  col = mix(col, u_fogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}
`;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (Number.isNaN(n)) return [0.05, 0.05, 0.09];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createProgram(gl: WebGLRenderingContext, vertSrc: string, fragSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

/**
 * Hardware-accelerated WebGL 3D floor & extruded arena/castle architecture renderer.
 */
export class Hd2dWebGlStage {
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly gl: WebGLRenderingContext | null = null;
  private readonly floorProg: WebGLProgram | null = null;
  private readonly wallProg: WebGLProgram | null = null;
  private readonly floorBuf: WebGLBuffer | null = null;
  private readonly wallBuf: WebGLBuffer | null = null;
  private readonly tileTex: WebGLTexture | null = null;
  private readonly wallTex: WebGLTexture | null = null;
  private readonly stairTex: WebGLTexture | null = null;
  private readonly lavaTex: WebGLTexture | null = null;
  private anisoExt: EXT_texture_filter_anisotropic | null = null;
  private lastTile: HTMLCanvasElement | null = null;
  private castleTexturesReady = false;
  private lastW = -1;
  private lastH = -1;
  private lastCastle: CastleTerrain | null | undefined = undefined;
  private floorVertCount = 0;
  private wallVertCount = 0;
  private available = false;

  constructor(private readonly viewW = 480, private readonly viewH = 270) {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = viewW;
    canvas.height = viewH;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) return;

    const floorProg = createProgram(gl, FLOOR_VERT, FLOOR_FRAG);
    const wallProg = createProgram(gl, WALL_VERT, WALL_FRAG);
    const floorBuf = gl.createBuffer();
    const wallBuf = gl.createBuffer();
    const tileTex = gl.createTexture();
    const wallTex = gl.createTexture();
    const stairTex = gl.createTexture();
    const lavaTex = gl.createTexture();
    if (!floorProg || !wallProg || !floorBuf || !wallBuf || !tileTex || !wallTex || !stairTex || !lavaTex) return;

    this.canvas = canvas;
    this.gl = gl;
    this.floorProg = floorProg;
    this.wallProg = wallProg;
    this.floorBuf = floorBuf;
    this.wallBuf = wallBuf;
    this.tileTex = tileTex;
    this.wallTex = wallTex;
    this.stairTex = stairTex;
    this.lavaTex = lavaTex;
    this.anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    this.available = true;
  }

  private uploadRepeatTex(tex: WebGLTexture, src: HTMLCanvasElement): void {
    const gl = this.gl!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (this.anisoExt) {
      const maxAniso = Math.min(8, gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4);
      gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    }
  }

  private ensureCastleTextures(): void {
    if (this.castleTexturesReady || !this.gl) return;
    this.castleTexturesReady = true;
    this.uploadRepeatTex(this.wallTex!, getCastleWallTexture());
    this.uploadRepeatTex(this.stairTex!, getCastleStairTexture());
    this.uploadRepeatTex(this.lavaTex!, getCastleLavaTexture());
  }

  private ensureGeometry(w: number, h: number, castle?: CastleTerrain | null): void {
    const gl = this.gl;
    if (!gl || (this.lastW === w && this.lastH === h && this.lastCastle === castle)) return;
    this.lastW = w;
    this.lastH = h;
    this.lastCastle = castle;

    const floorVerts: number[] = []; // x, y, z, mat
    const wallVerts: number[] = [];  // x, y, z, u, v, r, g, b

    const pushFloorQuad = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      x3: number, y3: number, z3: number,
      mat: number,
    ) => {
      floorVerts.push(
        x0, y0, z0, mat,
        x1, y1, z1, mat,
        x2, y2, z2, mat,
        x0, y0, z0, mat,
        x2, y2, z2, mat,
        x3, y3, z3, mat,
      );
    };

    const pushWallQuad = (
      x0: number, y0: number, x1: number, y1: number, zLow: number, zHigh: number,
      r: number, g: number, b: number,
    ) => {
      if (zHigh <= zLow) return;
      const len = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
      const uSpan = len / 64;
      const vSpan = (zHigh - zLow) / 64;
      wallVerts.push(
        x0, y0, zLow, 0, 0, r, g, b,
        x1, y1, zLow, uSpan, 0, r, g, b,
        x1, y1, zHigh, uSpan, vSpan, r, g, b,
        x0, y0, zLow, 0, 0, r, g, b,
        x1, y1, zHigh, uSpan, vSpan, r, g, b,
        x0, y0, zHigh, 0, vSpan, r, g, b,
      );
    };

    const pushWallTri = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      r: number, g: number, b: number,
    ) => {
      const u1 = Math.max(0.01, Math.hypot(x1 - x0, y1 - y0)) / 64;
      const u2 = Math.max(0.01, Math.hypot(x2 - x0, y2 - y0)) / 64;
      const minZ = Math.min(z0, z1, z2);
      wallVerts.push(
        x0, y0, z0, 0, (z0 - minZ) / 64, r, g, b,
        x1, y1, z1, u1, (z1 - minZ) / 64, r, g, b,
        x2, y2, z2, u2, (z2 - minZ) / 64, r, g, b,
      );
    };

    const pushRampSide = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      zAdj: number, r: number, g: number, b: number,
    ) => {
      const zMin = Math.min(z0, z1);
      const zMax = Math.max(z0, z1);
      if (zAdj <= zMin + 0.5) {
        if (z0 > z1) pushWallTri(x0, y0, z1, x1, y1, z1, x0, y0, z0, r, g, b);
        else pushWallTri(x0, y0, z0, x1, y1, z0, x1, y1, z1, r, g, b);
        if (zAdj < zMin) pushWallQuad(x0, y0, x1, y1, zAdj, zMin, r, g, b);
      } else if (zAdj >= zMax - 0.5) {
        if (z0 > z1) pushWallTri(x0, y0, z0, x1, y1, z1, x1, y1, z0, r, g, b);
        else pushWallTri(x0, y0, z0, x1, y1, z1, x0, y0, z1, r, g, b);
        if (zAdj > zMax) pushWallQuad(x0, y0, x1, y1, zMax, zAdj, r, g, b);
      } else {
        if (z0 > z1) pushWallTri(x0, y0, z1, x1, y1, z1, x0, y0, z0, r, g, b);
        else pushWallTri(x0, y0, z0, x1, y1, z0, x1, y1, z1, r, g, b);
        pushWallQuad(x0, y0, x1, y1, zMin, zAdj, r, g, b);
      }
    };

    const pushColoredBox3D = (
      cx: number,
      cy: number,
      zBot: number,
      bw: number,
      bd: number,
      bh: number,
      r: number,
      g: number,
      b: number,
    ) => {
      const x0 = cx - bw * 0.5;
      const x1 = cx + bw * 0.5;
      const y0 = cy - bd * 0.5;
      const y1 = cy + bd * 0.5;
      const zTop = zBot + bh;
      // Front (South) face
      pushWallQuad(x0, y1, x1, y1, zBot, zTop, 1.05 * r, 1.02 * g, 1.05 * b);
      // West & East side faces (cooler/darker for 3D depth)
      pushWallQuad(x0, y0, x0, y1, zBot, zTop, 0.72 * r, 0.72 * g, 0.8 * b);
      pushWallQuad(x1, y1, x1, y0, zBot, zTop, 0.72 * r, 0.72 * g, 0.8 * b);
      // Top cap
      const uS = bw / 64;
      const vS = bd / 64;
      const tr = 1.25 * r;
      const tg = 1.2 * g;
      const tb = 1.25 * b;
      wallVerts.push(
        x0, y0, zTop, 0, 0, tr, tg, tb,
        x1, y0, zTop, uS, 0, tr, tg, tb,
        x1, y1, zTop, uS, vS, tr, tg, tb,
        x0, y0, zTop, 0, 0, tr, tg, tb,
        x1, y1, zTop, uS, vS, tr, tg, tb,
        x0, y1, zTop, 0, vS, tr, tg, tb,
      );
    };

    const pushBox3D = (cx: number, cy: number, zBot: number, bw: number, bd: number, bh: number, tint = 1.0) => {
      pushColoredBox3D(cx, cy, zBot, bw, bd, bh, tint, tint, tint);
    };

    const pushMatQuad = (
      x0: number, y0: number, x1: number, y1: number, zLow: number, zHigh: number,
      r: number, g: number, b: number, uSent: number,
    ) => {
      if (zHigh <= zLow) return;
      wallVerts.push(
        x0, y0, zLow, uSent, 0, r, g, b,
        x1, y1, zLow, uSent, 0, r, g, b,
        x1, y1, zHigh, uSent, 1, r, g, b,
        x0, y0, zLow, uSent, 0, r, g, b,
        x1, y1, zHigh, uSent, 1, r, g, b,
        x0, y0, zHigh, uSent, 1, r, g, b,
      );
    };

    const pushMatBox3D = (
      cx: number, cy: number, zBot: number, bw: number, bd: number, bh: number,
      r: number, g: number, b: number, emissive = false,
    ) => {
      const uSent = emissive ? -2.0 : -1.0;
      const x0 = cx - bw * 0.5;
      const x1 = cx + bw * 0.5;
      const y0 = cy - bd * 0.5;
      const y1 = cy + bd * 0.5;
      const zTop = zBot + bh;
      pushMatQuad(x0, y1, x1, y1, zBot, zTop, r, g, b, uSent);
      pushMatQuad(x0, y0, x0, y1, zBot, zTop, r * 0.72, g * 0.72, b * 0.8, uSent);
      pushMatQuad(x1, y1, x1, y0, zBot, zTop, r * 0.72, g * 0.72, b * 0.8, uSent);
      const tr = r * 1.15;
      const tg = g * 1.12;
      const tb = b * 1.15;
      wallVerts.push(
        x0, y0, zTop, uSent, 1, tr, tg, tb,
        x1, y0, zTop, uSent, 1, tr, tg, tb,
        x1, y1, zTop, uSent, 1, tr, tg, tb,
        x0, y0, zTop, uSent, 1, tr, tg, tb,
        x1, y1, zTop, uSent, 1, tr, tg, tb,
        x0, y1, zTop, uSent, 1, tr, tg, tb,
      );
    };

    if (castle) {
      const { cols, rows, tiers, bridges, ramps, pillars, braziers, torches, parapets, props3d } = castle;
      const cellZ = (cx: number, cy: number): number => {
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return -2.2 * CASTLE_TIER_H;
        const t = tiers[cy * cols + cx];
        return t <= -2 ? -2.2 * CASTLE_TIER_H : t * CASTLE_TIER_H;
      };

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = y * cols + x;
          const t = tiers[idx];
          const isChasm = t <= -2;
          const wx0 = x * CASTLE_TILE;
          const wy0 = y * CASTLE_TILE;
          const wx1 = wx0 + CASTLE_TILE;
          const wy1 = wy0 + CASTLE_TILE;
          const ramp = ramps[idx];

          if (ramp) {
            if (ramp.dir === 'N') {
              const hasSouth = y < rows - 1 && ramps[(y + 1) * cols + x]?.dir === 'N';
              const hasNorth = y > 0 && ramps[(y - 1) * cols + x]?.dir === 'N';
              const zMid = (ramp.from + 0.5 * (ramp.to - ramp.from)) * CASTLE_TIER_H;
              const zTop = hasSouth ? ramp.to * CASTLE_TIER_H : hasNorth ? zMid : ramp.to * CASTLE_TIER_H;
              const zBot = hasSouth ? zMid : ramp.from * CASTLE_TIER_H;
              pushFloorQuad(wx0, wy0, zTop, wx1, wy0, zTop, wx1, wy1, zBot, wx0, wy1, zBot, 1);

              if (x > 0 && ramps[y * cols + (x - 1)] === null) {
                pushRampSide(wx0, wy0, zTop, wx0, wy1, zBot, cellZ(x - 1, y), 0.72, 0.72, 0.8);
              }
              if (x < cols - 1 && ramps[y * cols + (x + 1)] === null) {
                pushRampSide(wx1, wy0, zTop, wx1, wy1, zBot, cellZ(x + 1, y), 0.72, 0.72, 0.8);
              }
            } else if (ramp.dir === 'S') {
              const hasSouth = y < rows - 1 && ramps[(y + 1) * cols + x]?.dir === 'S';
              const hasNorth = y > 0 && ramps[(y - 1) * cols + x]?.dir === 'S';
              const zMid = (ramp.from + 0.5 * (ramp.to - ramp.from)) * CASTLE_TIER_H;
              const zN = hasNorth ? zMid : ramp.from * CASTLE_TIER_H;
              const zS = hasSouth ? zMid : ramp.to * CASTLE_TIER_H;
              pushFloorQuad(wx0, wy0, zN, wx1, wy0, zN, wx1, wy1, zS, wx0, wy1, zS, 1);

              if (x > 0 && ramps[y * cols + (x - 1)] === null) {
                pushRampSide(wx0, wy0, zN, wx0, wy1, zS, cellZ(x - 1, y), 0.72, 0.72, 0.8);
              }
              if (x < cols - 1 && ramps[y * cols + (x + 1)] === null) {
                pushRampSide(wx1, wy0, zN, wx1, wy1, zS, cellZ(x + 1, y), 0.72, 0.72, 0.8);
              }
            } else if (ramp.dir === 'W') {
              const zL = ramp.to * CASTLE_TIER_H;
              const zR = ramp.from * CASTLE_TIER_H;
              pushFloorQuad(wx0, wy0, zL, wx1, wy0, zR, wx1, wy1, zR, wx0, wy1, zL, 4);
              if (y > 0 && ramps[(y - 1) * cols + x] === null) {
                pushRampSide(wx0, wy0, zL, wx1, wy0, zR, cellZ(x, y - 1), 0.9, 0.9, 0.95);
              }
              if (y < rows - 1 && ramps[(y + 1) * cols + x] === null) {
                pushRampSide(wx0, wy1, zL, wx1, wy1, zR, cellZ(x, y + 1), 1.0, 0.98, 1.02);
              }
            } else {
              const zL = ramp.from * CASTLE_TIER_H;
              const zR = ramp.to * CASTLE_TIER_H;
              pushFloorQuad(wx0, wy0, zL, wx1, wy0, zR, wx1, wy1, zR, wx0, wy1, zL, 4);
              if (y > 0 && ramps[(y - 1) * cols + x] === null) {
                pushRampSide(wx0, wy0, zL, wx1, wy0, zR, cellZ(x, y - 1), 0.9, 0.9, 0.95);
              }
              if (y < rows - 1 && ramps[(y + 1) * cols + x] === null) {
                pushRampSide(wx0, wy1, zL, wx1, wy1, zR, cellZ(x, y + 1), 1.0, 0.98, 1.02);
              }
            }
          } else {
            const wz = isChasm ? -2.2 * CASTLE_TIER_H : t * CASTLE_TIER_H;
            pushFloorQuad(wx0, wy0, wz, wx1, wy0, wz, wx1, wy1, wz, wx0, wy1, wz, isChasm ? 3 : 0);

            const zS = cellZ(x, y + 1);
            const zN = cellZ(x, y - 1);
            const zW = cellZ(x - 1, y);
            const zE = cellZ(x + 1, y);
            if (y < rows - 1 && ramps[(y + 1) * cols + x] === null && wz > zS) {
              pushWallQuad(wx0, wy1, wx1, wy1, zS, wz, 1.0, 0.98, 1.02);
            }
            if (y > 0 && ramps[(y - 1) * cols + x] === null && wz > zN) {
              pushWallQuad(wx1, wy0, wx0, wy0, zN, wz, 0.9, 0.9, 0.95);
            }
            if (x > 0 && ramps[y * cols + (x - 1)] === null && wz > zW) {
              pushWallQuad(wx0, wy0, wx0, wy1, zW, wz, 0.72, 0.72, 0.8);
            }
            if (x < cols - 1 && ramps[y * cols + (x + 1)] === null && wz > zE) {
              pushWallQuad(wx1, wy1, wx1, wy0, zE, wz, 0.72, 0.72, 0.8);
            }
          }

          // Solid continuous bridge deck + low stone parapet rails
          if (bridges[idx] === 1) {
            pushFloorQuad(wx0, wy0, 0, wx1, wy0, 0, wx1, wy1, 0, wx0, wy1, 0, 2);
            pushWallQuad(wx0, wy1, wx1, wy1, -12, 0, 0.85, 0.82, 0.88);
            if (y > 0 && bridges[(y - 1) * cols + x] === 0) {
              pushBox3D(wx0 + 16, wy0 + 3, 0, CASTLE_TILE, 6, 8, 1.05);
            }
            if (y < rows - 1 && bridges[(y + 1) * cols + x] === 0) {
              pushBox3D(wx0 + 16, wy1 - 3, 0, CASTLE_TILE, 6, 8, 1.05);
            }
          }
        }
      }

      // True 3D WebGL Stone Battlement Towers & Columns
      for (const p of pillars) {
        pushBox3D(p.x, p.y, p.baseZ, p.w, p.d, p.h, 1.0);
        if (p.kind === 'tower') {
          // Crenellation merlons on top of tower
          const cz = p.baseZ + p.h;
          const off = p.w * 0.34;
          pushBox3D(p.x - off, p.y - off, cz, 9, 9, 9, 1.15);
          pushBox3D(p.x + off, p.y - off, cz, 9, 9, 9, 1.15);
          pushBox3D(p.x - off, p.y + off, cz, 9, 9, 9, 1.15);
          pushBox3D(p.x + off, p.y + off, cz, 9, 9, 9, 1.15);
        } else {
          // Column capital trim
          pushBox3D(p.x, p.y, p.baseZ + p.h, p.w + 4, p.d + 4, 5, 1.15);
        }
      }

      // True 3D Iron Brazier Pedestals
      for (const b of braziers) {
        pushBox3D(b.x, b.y, b.z, 14, 14, 14, 0.72);
        pushBox3D(b.x, b.y, b.z + 14, 18, 18, 4, 0.6);
      }

      // True 3D Architectural Props (Sarcophagi, Obelisks, Altar, Anvils, Knight Statues, Cages, Benches, Gothic Arch)
      for (const pr of props3d) {
        if (pr.kind === 'sarcophagus') {
          pushBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 6, 0.85);
          pushBox3D(pr.x, pr.y, pr.baseZ + 6, pr.w - 6, pr.d - 4, 8, 1.02);
          pushBox3D(pr.x, pr.y, pr.baseZ + 14, pr.w - 12, pr.d - 8, 4, 1.18);
          pushBox3D(pr.x, pr.y, pr.baseZ + 18, pr.w - 22, 4, 2, 1.28);
        } else if (pr.kind === 'obelisk') {
          pushBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 8, 0.9);
          pushBox3D(pr.x, pr.y, pr.baseZ + 8, pr.w - 6, pr.d - 6, 26, 1.05);
          pushBox3D(pr.x, pr.y, pr.baseZ + 34, pr.w - 12, pr.d - 12, 10, 1.25);
        } else if (pr.kind === 'altar') {
          pushBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 8, 0.85);
          pushBox3D(pr.x, pr.y, pr.baseZ + 8, pr.w - 12, pr.d - 6, 14, 1.08);
          pushBox3D(pr.x - pr.w * 0.36, pr.y, pr.baseZ + 22, 8, 10, 10, 1.22);
          pushBox3D(pr.x + pr.w * 0.36, pr.y, pr.baseZ + 22, 8, 10, 10, 1.22);
        } else if (pr.kind === 'statue_knight') {
          pushBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 10, 0.88);
          pushBox3D(pr.x, pr.y, pr.baseZ + 10, 14, 12, 12, 1.04);
          pushBox3D(pr.x, pr.y, pr.baseZ + 22, 20, 14, 14, 1.12);
          pushBox3D(pr.x, pr.y, pr.baseZ + 36, 10, 10, 8, 1.2);
          pushBox3D(pr.x, pr.y + 8, pr.baseZ + 10, 4, 4, 28, 1.28);
        } else if (pr.kind === 'iron_cage') {
          pushBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 6, 0.82);
          const off = pr.w * 0.5 - 2;
          pushBox3D(pr.x - off, pr.y - off, pr.baseZ + 6, 3, 3, 26, 0.55);
          pushBox3D(pr.x + off, pr.y - off, pr.baseZ + 6, 3, 3, 26, 0.55);
          pushBox3D(pr.x - off, pr.y + off, pr.baseZ + 6, 3, 3, 26, 0.55);
          pushBox3D(pr.x + off, pr.y + off, pr.baseZ + 6, 3, 3, 26, 0.55);
          pushBox3D(pr.x, pr.y, pr.baseZ + 32, pr.w, pr.d, 4, 0.62);
        } else if (pr.kind === 'stone_bench') {
          pushBox3D(pr.x - pr.w * 0.38, pr.y, pr.baseZ, 7, pr.d, 6, 0.85);
          pushBox3D(pr.x + pr.w * 0.38, pr.y, pr.baseZ, 7, pr.d, 6, 0.85);
          pushBox3D(pr.x, pr.y, pr.baseZ + 6, pr.w, pr.d, 4, 1.06);
          pushBox3D(pr.x, pr.y - pr.d * 0.32, pr.baseZ + 10, pr.w, 4, 5, 1.12);
        } else if (pr.kind === 'gothic_arch') {
          const pierW = 22;
          pushBox3D(pr.x - pr.w * 0.5 + pierW * 0.5, pr.y, pr.baseZ, pierW, pr.d, 44, 0.96);
          pushBox3D(pr.x + pr.w * 0.5 - pierW * 0.5, pr.y, pr.baseZ, pierW, pr.d, 44, 0.96);
          pushBox3D(pr.x, pr.y, pr.baseZ + 44, pr.w, pr.d, 12, 1.08);
          pushBox3D(pr.x, pr.y, pr.baseZ + 44, 18, pr.d + 2, 16, 1.2);
        } else if (pr.kind === 'banner_3d') {
          pushBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 4, 0.88);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 4, 3, 3, 30, 0.24, 0.25, 0.3);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 32, 5, 5, 4, 0.92, 0.72, 0.2);
          pushMatBox3D(pr.x, pr.y + 1, pr.baseZ + 28, 14, 3, 3, 0.3, 0.3, 0.35);
          pushMatBox3D(pr.x, pr.y + 2, pr.baseZ + 10, 10, 4, 18, 0.76, 0.12, 0.14);
          pushMatBox3D(pr.x, pr.y + 2.5, pr.baseZ + 18, 6, 4, 4, 0.92, 0.72, 0.2);
        } else if (pr.kind === 'gravestone') {
          pushBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 5, 0.85);
          pushBox3D(pr.x, pr.y, pr.baseZ + 5, pr.w - 4, pr.d - 4, 12, 1.04);
          pushBox3D(pr.x, pr.y, pr.baseZ + 17, pr.w - 8, pr.d - 4, 3, 1.18);
        } else if (pr.kind === 'carpet_runner') {
          pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, pr.h, 0.62, 0.1, 0.14);
          pushMatBox3D(pr.x - pr.w * 0.5 + 3, pr.y, pr.baseZ + 0.3, 4, pr.d, pr.h, 0.88, 0.68, 0.2);
          pushMatBox3D(pr.x + pr.w * 0.5 - 3, pr.y, pr.baseZ + 0.3, 4, pr.d, pr.h, 0.88, 0.68, 0.2);
        } else if (pr.kind === 'barrel_cluster') {
          // 3 oak barrels with dark iron hoops
          const barrels = [
            { dx: -6, dy: -4, h: 16 },
            { dx: 7, dy: -3, h: 18 },
            { dx: 0, dy: 6, h: 15 },
          ];
          for (const b of barrels) {
            pushMatBox3D(pr.x + b.dx, pr.y + b.dy, pr.baseZ, 12, 12, b.h, 0.52, 0.3, 0.14);
            pushMatBox3D(pr.x + b.dx, pr.y + b.dy, pr.baseZ + 3, 13, 13, 2, 0.2, 0.21, 0.26);
            pushMatBox3D(pr.x + b.dx, pr.y + b.dy, pr.baseZ + b.h - 4, 13, 13, 2, 0.2, 0.21, 0.26);
          }
        } else if (pr.kind === 'weapon_rack_3d') {
          // Oak A-frame + gleaming steel broadswords + gold crossguards + crimson shield
          pushMatBox3D(pr.x - 12, pr.y, pr.baseZ, 4, 10, 22, 0.44, 0.24, 0.12);
          pushMatBox3D(pr.x + 12, pr.y, pr.baseZ, 4, 10, 22, 0.44, 0.24, 0.12);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 18, 28, 4, 3, 0.5, 0.28, 0.14);
          for (const sx of [-7, 0, 7]) {
            pushMatBox3D(pr.x + sx, pr.y - 1, pr.baseZ + 4, 3, 2, 18, 0.78, 0.84, 0.92);
            pushMatBox3D(pr.x + sx, pr.y - 1, pr.baseZ + 19, 6, 3, 2, 0.92, 0.72, 0.2);
          }
          pushMatBox3D(pr.x + 5, pr.y + 4, pr.baseZ + 2, 10, 3, 12, 0.74, 0.14, 0.16);
          pushMatBox3D(pr.x + 5, pr.y + 5, pr.baseZ + 6, 4, 2, 5, 0.92, 0.72, 0.2);
        } else if (pr.kind === 'candelabra') {
          // Burnished gold gothic candelabra + ivory wax candles + glowing emissive flames
          pushMatBox3D(pr.x, pr.y, pr.baseZ, 12, 12, 4, 0.85, 0.65, 0.18);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 4, 4, 4, 22, 0.92, 0.72, 0.2);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 22, 16, 4, 3, 0.92, 0.72, 0.2);
          for (const cx of [-6, 0, 6]) {
            const ch = cx === 0 ? 8 : 6;
            pushMatBox3D(pr.x + cx, pr.y, pr.baseZ + 25, 3, 3, ch, 0.95, 0.92, 0.84);
            pushMatBox3D(pr.x + cx, pr.y, pr.baseZ + 25 + ch, 3, 3, 4, 1.0, 0.82, 0.28, true);
          }
        } else if (pr.kind === 'crystal_pedestal') {
          // Forged-iron claw base + glowing volcanic ruby/amber crystal spire
          pushMatBox3D(pr.x, pr.y, pr.baseZ, 18, 18, 8, 0.22, 0.23, 0.28);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 8, 14, 14, 4, 0.3, 0.32, 0.38);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 12, 10, 10, 14, 1.0, 0.32, 0.12, true);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 26, 6, 6, 8, 1.0, 0.76, 0.24, true);
        } else if (pr.kind === 'war_table') {
          // Oak banquet/war table + crimson runner + parchment scroll + gold goblets
          for (const lx of [-18, 18]) {
            for (const ly of [-7, 7]) {
              pushMatBox3D(pr.x + lx, pr.y + ly, pr.baseZ, 4, 4, 11, 0.38, 0.2, 0.1);
            }
          }
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 11, pr.w, pr.d, 4, 0.52, 0.3, 0.14);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 15, 16, pr.d + 1, 1, 0.72, 0.12, 0.14);
          pushMatBox3D(pr.x - 10, pr.y, pr.baseZ + 15, 12, 9, 1.5, 0.92, 0.86, 0.7);
          pushMatBox3D(pr.x + 12, pr.y - 3, pr.baseZ + 15, 3, 3, 4, 0.92, 0.72, 0.2);
          pushMatBox3D(pr.x + 16, pr.y + 3, pr.baseZ + 15, 3, 3, 4, 0.92, 0.72, 0.2);
        } else if (pr.kind === 'supply_cart') {
          // Timber cart + iron wheels + stacked crates + crimson canvas tarp
          pushMatBox3D(pr.x - 16, pr.y + 10, pr.baseZ, 8, 3, 8, 0.2, 0.21, 0.25);
          pushMatBox3D(pr.x + 16, pr.y + 10, pr.baseZ, 8, 3, 8, 0.2, 0.21, 0.25);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 5, pr.w - 4, pr.d - 4, 5, 0.46, 0.26, 0.12);
          pushMatBox3D(pr.x - 8, pr.y, pr.baseZ + 10, 14, 14, 9, 0.56, 0.34, 0.16);
          pushMatBox3D(pr.x + 8, pr.y, pr.baseZ + 10, 14, 14, 7, 0.68, 0.14, 0.16);
        } else if (pr.kind === 'pipe_organ') {
          // Dark mahogany console + ivory keyboard + 5 staggered burnished-brass pipes
          pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 14, 0.34, 0.16, 0.1);
          pushMatBox3D(pr.x, pr.y + pr.d * 0.36, pr.baseZ + 12, pr.w - 10, 5, 3, 0.94, 0.91, 0.82);
          const pipes = [
            { dx: -14, h: 20 },
            { dx: -7, h: 26 },
            { dx: 0, h: 30 },
            { dx: 7, h: 26 },
            { dx: 14, h: 20 },
          ];
          for (const pp of pipes) {
            pushMatBox3D(pr.x + pp.dx, pr.y - 3, pr.baseZ + 14, 5, 6, pp.h, 0.9, 0.72, 0.22);
          }
        } else if (pr.kind === 'cauldron') {
          // Forged-iron kettle + glowing ember coals + bubbling emerald alchemy brew
          pushMatBox3D(pr.x, pr.y, pr.baseZ, 16, 16, 4, 1.0, 0.35, 0.08, true);
          pushMatBox3D(pr.x - 9, pr.y + 7, pr.baseZ, 4, 4, 8, 0.18, 0.2, 0.25);
          pushMatBox3D(pr.x + 9, pr.y + 7, pr.baseZ, 4, 4, 8, 0.18, 0.2, 0.25);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 5, 24, 22, 13, 0.18, 0.2, 0.25);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 16, 18, 16, 4, 0.25, 0.92, 0.42, true);
        } else if (pr.kind === 'bookshelf_tome') {
          // Tall dark-oak bookcase + 3 rows of crimson, cobalt, emerald & gold-spined tomes
          pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, pr.h, 0.42, 0.24, 0.12);
          const bookColors: [number, number, number][] = [
            [0.74, 0.16, 0.18],
            [0.2, 0.36, 0.74],
            [0.18, 0.54, 0.32],
            [0.9, 0.72, 0.22],
          ];
          for (let row = 0; row < 3; row++) {
            const bz = pr.baseZ + 5 + row * 9;
            for (let b = 0; b < 4; b++) {
              const [br, bg, bb] = bookColors[(row + b) % bookColors.length];
              pushMatBox3D(pr.x - 12 + b * 8, pr.y + 2, bz, 6, pr.d - 2, 7, br, bg, bb);
            }
          }
        } else if (pr.kind === 'war_drum') {
          // Heavy timber cradle + barrel oak drum + brass hoops + ivory drumhead + crossed sticks
          pushMatBox3D(pr.x - 11, pr.y, pr.baseZ, 5, 18, 10, 0.36, 0.2, 0.1);
          pushMatBox3D(pr.x + 11, pr.y, pr.baseZ, 5, 18, 10, 0.36, 0.2, 0.1);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 6, 22, 20, 14, 0.48, 0.28, 0.14);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 18, 24, 22, 2, 0.88, 0.68, 0.2);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 20, 18, 16, 2, 0.92, 0.86, 0.72);
        } else if (pr.kind === 'treasure_hoard') {
          // Oak & iron chest + overflowing mound of glowing gold coins & ruby jewels
          pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 10, 0.44, 0.24, 0.12);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 4, pr.w + 1, pr.d + 1, 2, 0.24, 0.25, 0.3);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 10, pr.w - 8, pr.d - 6, 5, 0.96, 0.78, 0.22, true);
          pushMatBox3D(pr.x - 5, pr.y + 2, pr.baseZ + 14, 5, 4, 3, 0.95, 0.22, 0.24, true);
          pushMatBox3D(pr.x + 6, pr.y - 1, pr.baseZ + 14, 4, 4, 3, 0.25, 0.85, 0.95, true);
        } else {
          // anvil / smithy station
          pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w - 10, pr.d - 6, 9, 0.42, 0.23, 0.11);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 9, pr.w, pr.d - 2, 6, 0.28, 0.3, 0.36);
        }
      }

      // True 3D Iron Wall-Mounted Torch Sconces
      for (const t of torches) {
        pushBox3D(t.x, t.y, t.z - 8, 5, 5, 12, 0.55);
        pushBox3D(t.x, t.y, t.z + 4, 8, 8, 3, 0.65);
      }

      // True 3D Crenellated Battlement Parapets
      for (const pw of parapets) {
        pushBox3D(pw.x, pw.y, pw.baseZ, pw.w, pw.d, pw.h, 0.96);
        const cz = pw.baseZ + pw.h;
        if (pw.merlons === 'x') {
          const count = Math.max(2, Math.floor(pw.w / 28));
          const step = pw.w / count;
          const startX = pw.x - pw.w * 0.5 + step * 0.5;
          for (let i = 0; i < count; i++) {
            pushBox3D(startX + i * step, pw.y, cz, 12, pw.d + 2, 7, 1.1);
          }
        } else {
          const count = Math.max(2, Math.floor(pw.d / 28));
          const step = pw.d / count;
          const startY = pw.y - pw.d * 0.5 + step * 0.5;
          for (let i = 0; i < count; i++) {
            pushBox3D(pw.x, startY + i * step, cz, pw.w + 2, 12, 7, 1.1);
          }
        }
      }

      // Outer Fortress 3D Battlement Perimeter Walls (clearly visible at every map edge)
      const wallTop = CASTLE_TIER_H * 2 + 28;
      pushBox3D(w * 0.5, CASTLE_TILE * 0.5, 0, w, CASTLE_TILE, wallTop, 0.94);
      pushBox3D(CASTLE_TILE * 0.5, h * 0.5, 0, CASTLE_TILE, h, wallTop, 0.88);
      pushBox3D(w - CASTLE_TILE * 0.5, h * 0.5, 0, CASTLE_TILE, h, wallTop, 0.88);
      // Low stone curb along South boundary so front edge stays clearly defined without blocking camera
      pushBox3D(w * 0.5, h - CASTLE_TILE * 0.5, 0, w, CASTLE_TILE, 14, 0.85);
      // Crenellation merlons along West and East perimeter battlements
      for (let my = CASTLE_TILE * 1.5; my < h - CASTLE_TILE; my += 36) {
        pushBox3D(CASTLE_TILE * 0.5, my, wallTop, CASTLE_TILE + 2, 16, 9, 1.08);
        pushBox3D(w - CASTLE_TILE * 0.5, my, wallTop, CASTLE_TILE + 2, 16, 9, 1.08);
      }
    } else {
      pushFloorQuad(0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0, 0);
      const wallH = 34;
      const southH = 8;
      pushWallQuad(0, 0, w, 0, 0, wallH, 0.16, 0.17, 0.22);
      pushWallQuad(0, 0, 0, h, 0, wallH, 0.12, 0.13, 0.17);
      pushWallQuad(w, 0, w, h, 0, wallH, 0.12, 0.13, 0.17);
      pushWallQuad(0, h, w, h, 0, southH, 0.08, 0.09, 0.12);
    }

    this.floorVertCount = floorVerts.length / 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floorBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(floorVerts), gl.STATIC_DRAW);

    this.wallVertCount = wallVerts.length / 8;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wallBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wallVerts), gl.STATIC_DRAW);
  }

  private ensureTileTexture(tileCanvas: HTMLCanvasElement): void {
    const gl = this.gl;
    if (!gl || !this.tileTex || this.lastTile === tileCanvas) return;
    this.lastTile = tileCanvas;
    this.uploadRepeatTex(this.tileTex, tileCanvas);
  }

  render(p: Hd2dStageRenderParams): HTMLCanvasElement | null {
    if (!this.available || !this.gl || !this.canvas || !this.floorProg || !this.wallProg) return null;
    const gl = this.gl;
    const castle = p.castleTerrain ?? null;
    const isCastle = castle ? 1.0 : 0.0;

    this.ensureGeometry(p.width, p.height, castle);
    if (castle) {
      this.ensureCastleTextures();
      this.ensureTileTexture(getCastleFloorTexture());
    } else {
      this.ensureTileTexture(p.tileCanvas);
    }

    const vp = buildHd2dViewProjMatrix(p.camCX, p.camCY, this.viewW, this.viewH);
    const fog = castle ? [0.06, 0.04, 0.09] : hexToRgb(p.bgHex);
    const trim = hexToRgb(p.beatProgress < 0.2 ? p.highlightHex : p.accentHex);

    const lightArr = new Float32Array(24);
    let lightCount = 0;
    if (castle) {
      lightCount = Math.min(8, castle.braziers.length);
      for (let i = 0; i < lightCount; i++) {
        const b = castle.braziers[i];
        lightArr[i * 3] = b.x;
        lightArr[i * 3 + 1] = b.y;
        lightArr[i * 3 + 2] = b.z + 20;
      }
    }

    gl.viewport(0, 0, this.viewW, this.viewH);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Floor / Stairs / Bridges / Lava
    gl.useProgram(this.floorProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floorBuf);
    const fStride = 4 * 4;
    const fPos = gl.getAttribLocation(this.floorProg, 'a_pos');
    const fMat = gl.getAttribLocation(this.floorProg, 'a_mat');
    gl.enableVertexAttribArray(fPos);
    gl.vertexAttribPointer(fPos, 3, gl.FLOAT, false, fStride, 0);
    gl.enableVertexAttribArray(fMat);
    gl.vertexAttribPointer(fMat, 1, gl.FLOAT, false, fStride, 3 * 4);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    gl.uniform1i(gl.getUniformLocation(this.floorProg, 'u_tile'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.stairTex);
    gl.uniform1i(gl.getUniformLocation(this.floorProg, 'u_stairTex'), 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.lavaTex);
    gl.uniform1i(gl.getUniformLocation(this.floorProg, 'u_lavaTex'), 2);

    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_isCastle'), isCastle);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.floorProg, 'u_vp'), false, vp);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_arenaSize'), p.width, p.height);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_playerPos'), p.playerX, p.playerY);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_beatPulse'), p.beatPulse);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_time'), p.elapsedSec ?? 0);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_fogColor'), fog[0], fog[1], fog[2]);
    gl.uniform3fv(gl.getUniformLocation(this.floorProg, 'u_lights'), lightArr);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_lightCount'), lightCount);
    gl.drawArrays(gl.TRIANGLES, 0, this.floorVertCount);

    // 2. Textured 3D Cliff Walls, Battlement Towers, Columns & Braziers
    gl.useProgram(this.wallProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wallBuf);
    const wStride = 8 * 4;
    const wPos = gl.getAttribLocation(this.wallProg, 'a_pos');
    const wUv = gl.getAttribLocation(this.wallProg, 'a_uv');
    const wCol = gl.getAttribLocation(this.wallProg, 'a_color');
    gl.enableVertexAttribArray(wPos);
    gl.vertexAttribPointer(wPos, 3, gl.FLOAT, false, wStride, 0);
    gl.enableVertexAttribArray(wUv);
    gl.vertexAttribPointer(wUv, 2, gl.FLOAT, false, wStride, 3 * 4);
    gl.enableVertexAttribArray(wCol);
    gl.vertexAttribPointer(wCol, 3, gl.FLOAT, false, wStride, 5 * 4);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.wallTex);
    gl.uniform1i(gl.getUniformLocation(this.wallProg, 'u_wallTex'), 3);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_isCastle'), isCastle);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.wallProg, 'u_vp'), false, vp);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_trimColor'), trim[0], trim[1], trim[2]);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_fogColor'), fog[0], fog[1], fog[2]);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_trimAlpha'), 0.55 + p.beatPulse * 0.45);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_time'), p.elapsedSec ?? 0);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_beatPulse'), p.beatPulse);
    gl.uniform3fv(gl.getUniformLocation(this.wallProg, 'u_lights'), lightArr);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_lightCount'), lightCount);
    gl.drawArrays(gl.TRIANGLES, 0, this.wallVertCount);

    return this.canvas;
  }
}
