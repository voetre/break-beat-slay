import type { WorldBiome } from '../data/worldBiomes';
import { TERRAIN_TIER_H, TERRAIN_TILE, type TerrainHeightmap } from '../game/TerrainHeightmap';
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
  terrain?: TerrainHeightmap | null;
  biome?: WorldBiome | null;
  elapsedSec?: number;
}

const FLOOR_VERT = `
attribute vec3 a_pos;
attribute float a_elev;
uniform mat4 u_vp;
varying vec2 v_uv;
varying vec2 v_world;
varying float v_viewZ;
varying float v_elev;
void main() {
  gl_Position = u_vp * vec4(a_pos, 1.0);
  v_uv = a_pos.xy / 32.0;
  v_world = a_pos.xy;
  v_viewZ = gl_Position.w;
  v_elev = a_elev;
}
`;

const FLOOR_FRAG = `
precision mediump float;
uniform sampler2D u_tile;
uniform vec2 u_arenaSize;
uniform vec2 u_playerPos;
uniform float u_beatPulse;
uniform float u_time;
uniform vec3 u_fogColor;
uniform vec3 u_peakTint;
uniform vec3 u_pitA;
uniform vec3 u_pitB;
uniform vec3 u_bridgeCol;
uniform vec3 u_trimCol;
varying vec2 v_uv;
varying vec2 v_world;
varying float v_viewZ;
varying float v_elev;
void main() {
  vec3 col;
  if (v_elev < -1.5) {
    // Animated scenic chasm floor (lava / data-trench / water / crypt glow)
    float w = 0.5 + 0.5 * sin(u_time * 2.8 + v_world.x * 0.04 + sin(v_world.y * 0.03 + u_time));
    col = mix(u_pitA, u_pitB, w * (0.7 + u_beatPulse * 0.3));
  } else if (v_elev > 9.0) {
    // Suspended bridge deck with glowing trim edges
    float edge = abs(fract(v_world.y / 32.0) - 0.5);
    col = u_bridgeCol * (0.85 + 0.15 * sin(v_world.x * 0.25));
    if (edge > 0.36) col = mix(col, u_trimCol, 0.72 + u_beatPulse * 0.28);
  } else {
    vec4 tex = texture2D(u_tile, v_uv);
    col = tex.rgb;
    // Slight subtle tint by elevation tier (peaks brighter/warmer, valleys mistier)
    if (v_elev > 0.5) {
      col = mix(col, u_peakTint, clamp(v_elev * 0.065, 0.0, 0.20));
    } else if (v_elev < -0.5) {
      col = mix(col, u_fogColor, 0.24);
    }
    // Edge ambient occlusion near arena perimeter
    float edgeX = min(v_world.x, u_arenaSize.x - v_world.x);
    float edgeY = min(v_world.y, u_arenaSize.y - v_world.y);
    float ao = smoothstep(0.0, 14.0, min(edgeX, edgeY));
    col *= mix(0.45, 1.0, ao);

    // Subtle warm stage spotlight around player
    float dPlayer = distance(v_world, u_playerPos);
    float spot = exp(-dPlayer * dPlayer / (250.0 * 250.0));
    col += col * spot * (0.14 + u_beatPulse * 0.08);
  }

  // 3D view-space distance fog toward far horizon
  float fog = clamp((v_viewZ - 460.0) / 860.0, 0.0, 0.58);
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
varying vec3 v_color;
varying float v_viewZ;
void main() {
  gl_Position = u_vp * vec4(a_pos, 1.0);
  v_uv = a_uv;
  v_color = a_color;
  v_viewZ = gl_Position.w;
}
`;

const WALL_FRAG = `
precision mediump float;
uniform vec3 u_trimColor;
uniform vec3 u_strataColor;
uniform vec3 u_fogColor;
uniform float u_trimAlpha;
varying vec2 v_uv;
varying vec3 v_color;
varying float v_viewZ;
void main() {
  vec3 col = v_color;
  // Base shadow near bottom of cliff (v_uv.y = 0)
  float baseShade = mix(0.52, 1.0, smoothstep(0.0, 0.30, v_uv.y));
  col *= baseShade;

  // Stratified horizontal rock/masonry bands
  float band = step(0.84, fract(v_uv.y * 3.0));
  col = mix(col, u_strataColor, band * 0.55);

  // Top bevel lip highlight
  if (v_uv.y > 0.90) {
    col += vec3(0.11, 0.11, 0.14);
  }

  // Beat-reactive neon/lava rim stripe near upper wall edge
  float stripe = 1.0 - smoothstep(0.03, 0.09, abs(v_uv.y - 0.72));
  col = mix(col, u_trimColor, stripe * u_trimAlpha);

  float fog = clamp((v_viewZ - 460.0) / 860.0, 0.0, 0.58);
  col = mix(col, u_fogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}
`;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (Number.isNaN(n)) return [0.08, 0.08, 0.12];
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
 * Hardware-accelerated WebGL 3D terraced heightmap & extruded cliff/bridge renderer
 * for Octopath-style HD-2D mode. Falls back to null when WebGL is unavailable.
 */
export class Hd2dWebGlStage {
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly gl: WebGLRenderingContext | null = null;
  private readonly floorProg: WebGLProgram | null = null;
  private readonly wallProg: WebGLProgram | null = null;
  private readonly floorBuf: WebGLBuffer | null = null;
  private readonly wallBuf: WebGLBuffer | null = null;
  private readonly tileTex: WebGLTexture | null = null;
  private anisoExt: EXT_texture_filter_anisotropic | null = null;
  private lastTile: HTMLCanvasElement | null = null;
  private lastW = -1;
  private lastH = -1;
  private lastTerrain: TerrainHeightmap | null | undefined = undefined;
  private lastBiomeId = '';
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
    if (!floorProg || !wallProg || !floorBuf || !wallBuf || !tileTex) return;

    this.canvas = canvas;
    this.gl = gl;
    this.floorProg = floorProg;
    this.wallProg = wallProg;
    this.floorBuf = floorBuf;
    this.wallBuf = wallBuf;
    this.tileTex = tileTex;
    this.anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    this.available = true;
  }

  private ensureGeometry(w: number, h: number, terrain?: TerrainHeightmap | null, biome?: WorldBiome | null): void {
    const gl = this.gl;
    const biomeId = biome?.id ?? 'default';
    if (!gl || (this.lastW === w && this.lastH === h && this.lastTerrain === terrain && this.lastBiomeId === biomeId)) {
      return;
    }
    this.lastW = w;
    this.lastH = h;
    this.lastTerrain = terrain;
    this.lastBiomeId = biomeId;

    const floorVerts: number[] = []; // stride 4: x, y, z, elevFlag
    const wallVerts: number[] = [];  // stride 8: x, y, z, u, v, r, g, b

    const southRgb = hexToRgb(biome?.cliffSouth ?? '#25272e');
    const sideRgb = hexToRgb(biome?.cliffSide ?? '#1b1d24');

    const pushFloorQuad = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      x3: number, y3: number, z3: number,
      elev: number,
    ) => {
      floorVerts.push(
        x0, y0, z0, elev,
        x1, y1, z1, elev,
        x2, y2, z2, elev,
        x0, y0, z0, elev,
        x2, y2, z2, elev,
        x3, y3, z3, elev,
      );
    };

    const pushWallQuad = (
      x0: number, y0: number, x1: number, y1: number, zLow: number, zHigh: number,
      rgb: [number, number, number],
    ) => {
      if (zHigh <= zLow) return;
      const [r, g, b] = rgb;
      wallVerts.push(
        x0, y0, zLow, 0, 0, r, g, b,
        x1, y1, zLow, 1, 0, r, g, b,
        x1, y1, zHigh, 1, 1, r, g, b,
        x0, y0, zLow, 0, 0, r, g, b,
        x1, y1, zHigh, 1, 1, r, g, b,
        x0, y0, zHigh, 0, 1, r, g, b,
      );
    };

    if (terrain) {
      const { cols, rows, tiers, bridges, ramps } = terrain;
      const cellZ = (cx: number, cy: number): number => {
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return -2.2 * TERRAIN_TIER_H;
        const t = tiers[cy * cols + cx];
        return t <= -2 ? -2.2 * TERRAIN_TIER_H : t * TERRAIN_TIER_H;
      };

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = y * cols + x;
          const t = tiers[idx];
          const isChasm = t <= -2;
          const wx0 = x * TERRAIN_TILE;
          const wy0 = y * TERRAIN_TILE;
          const wx1 = wx0 + TERRAIN_TILE;
          const wy1 = wy0 + TERRAIN_TILE;
          const ramp = ramps[idx];

          if (ramp) {
            const zTop = ramp.to * TERRAIN_TIER_H;
            const zBot = ramp.from * TERRAIN_TIER_H;
            const elev = (ramp.to + ramp.from) * 0.5;
            pushFloorQuad(wx0, wy0, zTop, wx1, wy0, zTop, wx1, wy1, zBot, wx0, wy1, zBot, elev);
          } else {
            const wz = isChasm ? -2.2 * TERRAIN_TIER_H : t * TERRAIN_TIER_H;
            pushFloorQuad(wx0, wy0, wz, wx1, wy0, wz, wx1, wy1, wz, wx0, wy1, wz, isChasm ? -2 : t);

            // Extrude stratified cliff walls on all 4 edges when neighbor is lower
            const zN = cellZ(x, y - 1);
            const zS = cellZ(x, y + 1);
            const zW = cellZ(x - 1, y);
            const zE = cellZ(x + 1, y);
            if (y < rows - 1 && wz > zS) pushWallQuad(wx0, wy1, wx1, wy1, zS, wz, southRgb);
            if (y > 0 && wz > zN) pushWallQuad(wx1, wy0, wx0, wy0, zN, wz, southRgb);
            if (x > 0 && wz > zW) pushWallQuad(wx0, wy0, wx0, wy1, zW, wz, sideRgb);
            if (x < cols - 1 && wz > zE) pushWallQuad(wx1, wy1, wx1, wy0, zE, wz, sideRgb);
          }

          // Suspended bridge deck over scenic chasms
          if (bridges[idx] === 1) {
            const bz = 0;
            pushFloorQuad(wx0, wy0 + 3, bz, wx1, wy0 + 3, bz, wx1, wy1 - 3, bz, wx0, wy1 - 3, bz, 10);
            pushWallQuad(wx0, wy1 - 3, wx1, wy1 - 3, bz - 5, bz, sideRgb);
          }
        }
      }
    } else {
      pushFloorQuad(0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0, 0);
    }

    // Outer perimeter arena walls anchored around the stage rim
    const wallTop = terrain ? 3 * TERRAIN_TIER_H + 22 : 34;
    const southTop = 10;
    pushWallQuad(0, 0, w, 0, -TERRAIN_TIER_H * 2, wallTop, southRgb);
    pushWallQuad(0, 0, 0, h, -TERRAIN_TIER_H * 2, wallTop, sideRgb);
    pushWallQuad(w, 0, w, h, -TERRAIN_TIER_H * 2, wallTop, sideRgb);
    pushWallQuad(0, h, w, h, -TERRAIN_TIER_H * 2, southTop, sideRgb);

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
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tileCanvas);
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

  render(p: Hd2dStageRenderParams): HTMLCanvasElement | null {
    if (!this.available || !this.gl || !this.canvas || !this.floorProg || !this.wallProg) return null;
    const gl = this.gl;

    this.ensureGeometry(p.width, p.height, p.terrain, p.biome);
    this.ensureTileTexture(p.tileCanvas);

    const vp = buildHd2dViewProjMatrix(p.camCX, p.camCY, this.viewW, this.viewH);
    const fog = hexToRgb(p.biome?.skyTop ?? p.bgHex);
    const trim = hexToRgb(p.biome?.trim ?? (p.beatProgress < 0.2 ? p.highlightHex : p.accentHex));
    const strata = hexToRgb(p.biome?.strata ?? '#3a4154');
    const peakTint = hexToRgb(p.biome?.peakTint ?? '#ffe8cc');
    const pitA = hexToRgb(p.biome?.pitA ?? '#181020');
    const pitB = hexToRgb(p.biome?.pitB ?? '#402030');
    const bridgeCol = hexToRgb(p.biome?.bridge ?? '#4f4640');

    gl.viewport(0, 0, this.viewW, this.viewH);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Terraced 3D floor, ramps, chasms & bridges
    gl.useProgram(this.floorProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floorBuf);
    const fStride = 4 * 4;
    const fPos = gl.getAttribLocation(this.floorProg, 'a_pos');
    const fElev = gl.getAttribLocation(this.floorProg, 'a_elev');
    gl.enableVertexAttribArray(fPos);
    gl.vertexAttribPointer(fPos, 3, gl.FLOAT, false, fStride, 0);
    gl.enableVertexAttribArray(fElev);
    gl.vertexAttribPointer(fElev, 1, gl.FLOAT, false, fStride, 3 * 4);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    gl.uniform1i(gl.getUniformLocation(this.floorProg, 'u_tile'), 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.floorProg, 'u_vp'), false, vp);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_arenaSize'), p.width, p.height);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_playerPos'), p.playerX, p.playerY);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_beatPulse'), p.beatPulse);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_time'), p.elapsedSec ?? 0);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_fogColor'), fog[0] * 1.15, fog[1] * 1.1, fog[2] * 1.2);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_peakTint'), peakTint[0], peakTint[1], peakTint[2]);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_pitA'), pitA[0], pitA[1], pitA[2]);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_pitB'), pitB[0], pitB[1], pitB[2]);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_bridgeCol'), bridgeCol[0], bridgeCol[1], bridgeCol[2]);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_trimCol'), trim[0], trim[1], trim[2]);
    gl.drawArrays(gl.TRIANGLES, 0, this.floorVertCount);

    // 2. Stratified 3D cliff walls & perimeter battlements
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

    gl.uniformMatrix4fv(gl.getUniformLocation(this.wallProg, 'u_vp'), false, vp);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_trimColor'), trim[0], trim[1], trim[2]);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_strataColor'), strata[0], strata[1], strata[2]);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_fogColor'), fog[0] * 1.15, fog[1] * 1.1, fog[2] * 1.2);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_trimAlpha'), 0.45 + p.beatPulse * 0.5);
    gl.drawArrays(gl.TRIANGLES, 0, this.wallVertCount);

    return this.canvas;
  }
}
