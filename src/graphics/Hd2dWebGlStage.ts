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
}

const FLOOR_VERT = `
attribute vec3 a_pos;
uniform mat4 u_vp;
varying vec2 v_uv;
varying vec2 v_world;
varying float v_viewZ;
void main() {
  gl_Position = u_vp * vec4(a_pos, 1.0);
  v_uv = a_pos.xy / 32.0;
  v_world = a_pos.xy;
  v_viewZ = gl_Position.w;
}
`;

const FLOOR_FRAG = `
precision mediump float;
uniform sampler2D u_tile;
uniform vec2 u_arenaSize;
uniform vec2 u_playerPos;
uniform float u_beatPulse;
uniform vec3 u_fogColor;
varying vec2 v_uv;
varying vec2 v_world;
varying float v_viewZ;
void main() {
  vec4 tex = texture2D(u_tile, v_uv);
  vec3 col = tex.rgb;

  // Subtle edge AO near arena walls
  float edgeX = min(v_world.x, u_arenaSize.x - v_world.x);
  float edgeY = min(v_world.y, u_arenaSize.y - v_world.y);
  float edgeDist = min(edgeX, edgeY);
  float ao = smoothstep(0.0, 14.0, edgeDist);
  col *= mix(0.45, 1.0, ao);

  // Subtle warm stage spotlight around player
  float dPlayer = distance(v_world, u_playerPos);
  float spot = exp(-dPlayer * dPlayer / (240.0 * 240.0));
  col += col * spot * (0.14 + u_beatPulse * 0.08);

  // 3D view-space distance fog toward far horizon
  float fog = clamp((v_viewZ - 420.0) / 760.0, 0.0, 0.62);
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
uniform vec3 u_fogColor;
uniform float u_trimAlpha;
varying vec2 v_uv;
varying vec3 v_color;
varying float v_viewZ;
void main() {
  vec3 col = v_color;
  // Base shadow near ground (v_uv.y = 0) and top bevel highlight (v_uv.y = 1)
  float baseShade = mix(0.55, 1.0, smoothstep(0.0, 0.25, v_uv.y));
  col *= baseShade;
  if (v_uv.y > 0.88) {
    col += vec3(0.09, 0.1, 0.13);
  }
  // Beat-reactive neon rail stripe along mid-wall
  float stripe = 1.0 - smoothstep(0.04, 0.1, abs(v_uv.y - 0.5));
  col = mix(col, u_trimColor, stripe * u_trimAlpha);

  float fog = clamp((v_viewZ - 420.0) / 760.0, 0.0, 0.62);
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
 * Hardware-accelerated WebGL 3D floor & extruded arena walls renderer for HD-2D mode.
 * Falls back gracefully (returns null) when WebGL is unavailable (e.g. headless tests).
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

  private ensureGeometry(w: number, h: number): void {
    const gl = this.gl;
    if (!gl || (this.lastW === w && this.lastH === h)) return;
    this.lastW = w;
    this.lastH = h;

    // Single flat 3D ground quad at z = 0
    const floorVerts = new Float32Array([
      0, 0, 0,
      w, 0, 0,
      w, h, 0,
      0, 0, 0,
      w, h, 0,
      0, h, 0,
    ]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floorBuf);
    gl.bufferData(gl.ARRAY_BUFFER, floorVerts, gl.STATIC_DRAW);

    // 4 extruded arena walls (stride 8 floats: x, y, z, u, v, r, g, b)
    const wallH = 34;
    const southH = 8;
    const verts: number[] = [];
    const pushQuad = (
      x0: number, y0: number, x1: number, y1: number, height: number,
      r: number, g: number, b: number,
    ) => {
      verts.push(
        x0, y0, 0, 0, 0, r, g, b,
        x1, y1, 0, 1, 0, r, g, b,
        x1, y1, height, 1, 1, r, g, b,
        x0, y0, 0, 0, 0, r, g, b,
        x1, y1, height, 1, 1, r, g, b,
        x0, y0, height, 0, 1, r, g, b,
      );
    };
    // North back wall
    pushQuad(0, 0, w, 0, wallH, 0.16, 0.17, 0.22);
    // West side wall
    pushQuad(0, 0, 0, h, wallH, 0.12, 0.13, 0.17);
    // East side wall
    pushQuad(w, 0, w, h, wallH, 0.12, 0.13, 0.17);
    // Low south rail
    pushQuad(0, h, w, h, southH, 0.08, 0.09, 0.12);

    this.wallVertCount = verts.length / 8;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wallBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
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

    this.ensureGeometry(p.width, p.height);
    this.ensureTileTexture(p.tileCanvas);

    const vp = buildHd2dViewProjMatrix(p.camCX, p.camCY, this.viewW, this.viewH);
    const fog = hexToRgb(p.bgHex);
    const trim = hexToRgb(p.beatProgress < 0.2 ? p.highlightHex : p.accentHex);

    gl.viewport(0, 0, this.viewW, this.viewH);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(fog[0] * 0.45, fog[1] * 0.45, fog[2] * 0.55, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Flat 3D floor plane
    gl.useProgram(this.floorProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floorBuf);
    const fPos = gl.getAttribLocation(this.floorProg, 'a_pos');
    gl.enableVertexAttribArray(fPos);
    gl.vertexAttribPointer(fPos, 3, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    gl.uniform1i(gl.getUniformLocation(this.floorProg, 'u_tile'), 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.floorProg, 'u_vp'), false, vp);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_arenaSize'), p.width, p.height);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_playerPos'), p.playerX, p.playerY);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_beatPulse'), p.beatPulse);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_fogColor'), fog[0] * 0.5, fog[1] * 0.5, fog[2] * 0.6);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Extruded 3D arena walls
    gl.useProgram(this.wallProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wallBuf);
    const stride = 8 * 4;
    const wPos = gl.getAttribLocation(this.wallProg, 'a_pos');
    const wUv = gl.getAttribLocation(this.wallProg, 'a_uv');
    const wCol = gl.getAttribLocation(this.wallProg, 'a_color');
    gl.enableVertexAttribArray(wPos);
    gl.vertexAttribPointer(wPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(wUv);
    gl.vertexAttribPointer(wUv, 2, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(wCol);
    gl.vertexAttribPointer(wCol, 3, gl.FLOAT, false, stride, 5 * 4);

    gl.uniformMatrix4fv(gl.getUniformLocation(this.wallProg, 'u_vp'), false, vp);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_trimColor'), trim[0], trim[1], trim[2]);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_fogColor'), fog[0] * 0.5, fog[1] * 0.5, fog[2] * 0.6);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_trimAlpha'), 0.55 + p.beatPulse * 0.45);
    gl.drawArrays(gl.TRIANGLES, 0, this.wallVertCount);

    return this.canvas;
  }
}
