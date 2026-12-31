import { CASTLE_TIER_H, CASTLE_TILE, type CastleStageTheme, type CastleTerrain } from '../game/CastleTerrain';
import { WORLD_BIOMES, type WorldBiomeId } from '../game/WorldBiomes';
import {
  getCastleFloorTexture,
  getCastleLavaTexture,
  getCastleStairTexture,
  getCastleTexturesVersion,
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
uniform float u_floorTileSpan;
varying vec2 v_uv;
varying vec2 v_world;
varying float v_viewZ;
varying float v_mat;
varying float v_wz;
void main() {
  gl_Position = u_vp * vec4(a_pos, 1.0);
  v_uv = a_pos.xy / max(32.0, u_floorTileSpan);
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
uniform float u_chasmMode;
uniform vec2 u_arenaSize;
uniform vec2 u_playerPos;
uniform float u_beatPulse;
uniform float u_time;
uniform vec3 u_fogColor;
uniform vec3 u_ambientColor;
uniform vec3 u_skirtColor;
// u_cyberTex: 0 = legacy biomes, 1 = cyber_grid, 2 = neon_tokyo (shared 128u material-masked
// pipeline; > 1.5 only switches Tokyo extras — mirror-only anti-tiling + warm horizon skirt).
// Point lights: xyz = position, w = palette index (0 cyan/biome, 1 amber, 2 magenta).
// u_lightPal[0] is the biome light colour, so every non-cyber biome (all w = 0) is unchanged.
uniform vec4 u_lights[8];
uniform vec3 u_lightPal[3];
uniform float u_lightCount;
uniform float u_cyberTex;
uniform float u_beatProgress;
uniform float u_heightFog;
uniform float u_southFade;
uniform float u_lightSigma;
// Uniform budget: this shader sits at exactly the WebGL-minimum 16 vec4 rows (64 components),
// so the ambient fill is derived (biome 0.08 / cyber 0.03) instead of costing another uniform.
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

vec3 lightPalColor(float w) {
  return w < 0.5 ? u_lightPal[0] : (w < 1.5 ? u_lightPal[1] : u_lightPal[2]);
}

// Neon Tokyo shrine: weathered hinoki / sugi cedar boards. along runs down the board length,
// across steps board-to-board (pw = board pitch). Staggered butt joints, grain, dark seams.
vec3 shrineCedar(float along, float across, float pw) {
  float row = floor(across / pw);
  float rh = hash21(vec2(row, 1.7));
  float a = along + rh * 97.0;
  float segLen = 48.0 + 24.0 * rh;
  float seg = floor(a / segLen);
  float sh = hash21(vec2(row, seg));
  vec3 c = mix(vec3(0.35, 0.23, 0.14), vec3(0.29, 0.19, 0.11), sh);
  float g = vnoise(vec2(a * 0.35 + sh * 40.0, across * 2.2));
  c *= (0.88 + 0.22 * g) * (0.95 + 0.05 * sin(a * 1.7 + g * 6.0));
  if (mod(across, pw) < 0.8) c *= 0.35;
  if (mod(a, segLen) < 0.8) c *= 0.45;
  return c;
}

void main() {
  vec3 col;
  // Cyber material mask from texture alpha: a < 0.5 = emissive (unlit), a >= 0.5 = gloss (a - 0.5) * 2
  float emis = 0.0;
  float gloss = 0.0;
  vec3 emisCol = vec3(0.0);
  float skyGlow = 0.0;
  // Neon Tokyo rain-puddle mask (world-space, outdoor only); 0 for every other biome
  float wetMask = 0.0;
  if (u_isCastle > 0.5 && v_mat > 5.5) {
    // Cyber void skirt: abyss base + volumetric haze only (no grid lines) — seamless infinite void
    vec2 qp = floor(v_world / 2.0) * 2.0;
    col = vec3(0.010, 0.014, 0.034) + vec3(0.020, 0.016, 0.050) * fbm(qp * 0.004 + vec2(u_time * 0.03, 0.0));
    // Dual-tone horizon glow far north behind the skyline (the pitched camera never sees past the
    // skirt, so this is where the sky gradient actually reads): teal near, magenta at the horizon
    float hz = smoothstep(-110.0, -470.0, v_world.y);
    vec3 horizon;
    if (u_cyberTex > 1.5) {
      // Neon Tokyo: warm sodium-amber city glow near, sakura-magenta band at the horizon
      col = vec3(0.016, 0.013, 0.030) + vec3(0.030, 0.016, 0.034) * fbm(qp * 0.004 + vec2(u_time * 0.02, 0.0));
      horizon = mix(vec3(0.16, 0.08, 0.04), vec3(0.14, 0.04, 0.10), smoothstep(0.35, 1.0, hz));
    } else {
      horizon = mix(vec3(0.02, 0.10, 0.13), vec3(0.10, 0.035, 0.15), smoothstep(0.35, 1.0, hz));
    }
    col = mix(col, horizon, hz * 0.85);
    skyGlow = hz;
  } else if (u_isCastle > 0.5 && v_mat > 4.5) {
    // Out-of-bounds rocky / earthy perimeter terrain (eliminates empty grey void)
    vec2 qp = floor(v_world / 4.0) * 4.0;
    float n = fbm(qp * 0.018);
    vec3 rockDark = u_skirtColor * 0.68;
    vec3 rockMid = u_skirtColor * 1.28;
    col = mix(rockDark, rockMid, smoothstep(0.32, 0.72, n));
  } else if (u_isCastle > 0.5 && v_mat > 3.5) {
    // East/West stone staircase treads (rotated 90deg so treads run perpendicular to E/W travel)
    if (u_cyberTex > 1.5 && v_mat > 4.1) {
      vec2 sq = floor(v_world);
      col = shrineCedar(sq.y, sq.x, 6.5);
      float tn = mod(sq.x, 6.5);
      if (tn > 5.5) col = mix(col, vec3(0.45, 0.3, 0.18), 0.6);
      gloss = 0.25;
    } else {
      col = texture2D(u_stairTex, v_world.yx / 32.0).rgb;
    }
  } else if (u_isCastle > 0.5 && v_mat > 2.9) {
    if (u_chasmMode > 6.5) {
      // Neon Tokyo indoor stage (mode 7) has no chasm cells — never fall into the street branch
      col = vec3(0.02, 0.018, 0.03);
    } else if (u_chasmMode > 5.5) {
      // Neon Tokyo rooftop drop: night street grid far below — dark rooftops with sparse lit
      // windows, E-W avenues carrying red taillight / warm headlight streaks, N-S side streets
      vec2 qp = floor(v_world / 2.0) * 2.0;
      float ry = mod(qp.y + 40.0, 112.0);
      float rx = mod(qp.x + 20.0, 144.0);
      float roadEW = 1.0 - step(18.0, ry);
      float roadNS = 1.0 - step(14.0, rx);
      float road = max(roadEW, roadNS);
      vec2 wc = floor(qp / 6.0);
      float win = step(0.84, hash21(wc)) * (1.0 - road);
      vec3 winCol = mix(vec3(0.30, 0.19, 0.07), vec3(0.08, 0.20, 0.28), step(0.62, hash21(wc + 7.0)));
      col = vec3(0.014, 0.012, 0.026) + vec3(0.018, 0.014, 0.030) * fbm(qp * 0.012);
      col += winCol * win * (0.55 + 0.45 * sin(u_time * 0.7 + hash21(wc + 3.0) * 30.0));
      col = mix(col, vec3(0.028, 0.026, 0.040), road);
      float blockId = floor((qp.y + 40.0) / 112.0);
      float laneA = step(3.0, ry) * (1.0 - step(7.0, ry));
      float laneB = step(11.0, ry) * (1.0 - step(15.0, ry));
      float pa = (qp.x + u_time * 70.0) / 56.0 + hash21(vec2(blockId, 1.0));
      float pb = (qp.x - u_time * 85.0) / 64.0 + hash21(vec2(blockId, 2.0));
      float carA = smoothstep(0.70, 0.98, fract(pa)) * step(0.35, hash21(vec2(floor(pa), blockId + 5.0)));
      float carB = smoothstep(0.70, 0.98, 1.0 - fract(pb)) * step(0.35, hash21(vec2(floor(pb), blockId + 9.0)));
      col += vec3(0.95, 0.12, 0.10) * laneA * carA;
      col += vec3(1.0, 0.82, 0.50) * laneB * carB;
      float colId = floor((qp.x + 20.0) / 144.0);
      float laneC = step(4.0, rx) * (1.0 - step(10.0, rx));
      float pc = (qp.y + u_time * 55.0) / 72.0 + hash21(vec2(colId, 4.0));
      float carC = smoothstep(0.75, 0.98, fract(pc)) * step(0.5, hash21(vec2(floor(pc), colId + 13.0)));
      col += vec3(1.0, 0.66, 0.26) * laneC * carC * (1.0 - roadEW) * 0.8;
      // Neon city haze rising from the street (pink / cyan drift)
      float hz2 = fbm(qp * 0.004 + vec2(u_time * 0.02, -u_time * 0.015));
      col += mix(vec3(0.07, 0.02, 0.06), vec3(0.02, 0.05, 0.07), smoothstep(0.3, 0.7, hz2)) * 0.7;
    } else if (u_chasmMode > 4.5) {
      // Neon Tokyo rain canal: near-black indigo water, rain-ripple rings and broken vertical
      // neon reflection streaks (amber / sakura / cyan) shimmering down the surface
      vec2 qp = floor(v_world / 2.0) * 2.0;
      float t = u_time;
      float n = fbm(qp * 0.02 + vec2(t * 0.05, t * 0.11));
      col = mix(vec3(0.012, 0.016, 0.035), vec3(0.030, 0.040, 0.075), n);
      float lane = floor(qp.x / 24.0);
      float lh = hash21(vec2(lane, 3.7));
      float lx = abs(fract(qp.x / 24.0) - 0.5) * 24.0;
      float wob = 2.5 * sin(qp.y * 0.12 + t * 2.0 + lh * 6.0);
      float halfW = 1.5 + 3.5 * lh;
      float streak = 1.0 - smoothstep(halfW, halfW + 2.0, abs(lx + wob));
      float broken = smoothstep(0.35, 0.75, vnoise(vec2(lane * 3.1, qp.y * 0.09 - t * 0.6)));
      float shimmer = 0.6 + 0.4 * sin(qp.y * 0.35 + t * 2.0 + lh * 12.0);
      float lit = step(0.4, hash21(vec2(lane, 9.1)));
      vec3 neon = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.32, 0.66), step(0.33, lh));
      neon = mix(neon, vec3(0.22, 0.82, 1.0), step(0.66, lh));
      col += neon * streak * broken * shimmer * lit * (0.62 + u_beatPulse * 0.15);
      vec2 rc = floor(qp / 20.0);
      float rh = hash21(rc + 1.3);
      float ph = fract(t * 0.8 + rh);
      vec2 rcen = (rc + 0.25 + 0.5 * vec2(rh, fract(rh * 13.1))) * 20.0;
      float rd = distance(qp, rcen);
      float ring = (1.0 - smoothstep(0.0, 1.4, abs(rd - ph * 9.0))) * (1.0 - ph);
      col += vec3(0.16, 0.18, 0.24) * ring * 0.8;
    } else if (u_chasmMode > 3.5) {
      // Astral Cathedral starfield void (deep cosmic navy #070818 + twinkling stars + soft aurora)
      vec2 qp = floor(v_world / 2.0) * 2.0;
      vec2 starCell = floor(qp / 10.0);
      vec2 starFrac = fract(qp / 10.0) - 0.5;
      float sr = hash21(starCell);
      float twinkle = 0.45 + 0.55 * sin(u_time * (1.8 + sr * 4.2) + sr * 31.4);
      float starDot = step(0.86, sr) * (1.0 - smoothstep(0.0, 0.24, length(starFrac))) * twinkle;
      float auroraWave = fbm(qp * 0.009 + vec2(u_time * 0.06, -u_time * 0.04));
      float auroraBand = smoothstep(0.42, 0.78, auroraWave);
      vec3 voidBase = vec3(0.027, 0.031, 0.094);
      vec3 auroraCol = mix(vec3(0.18, 0.14, 0.42), vec3(0.12, 0.44, 0.56), smoothstep(0.3, 0.8, fbm(qp * 0.006 - vec2(u_time * 0.05, 0.0))));
      col = mix(voidBase, auroraCol, auroraBand * 0.48);
      col += mix(vec3(0.82, 0.88, 1.0), vec3(1.0, 0.90, 0.68), fract(sr * 7.3)) * starDot * (0.9 + u_beatPulse * 0.35);
    } else if (u_chasmMode > 2.5) {
      // Sunlit Plaza / Golden Bazaar turquoise water (#125e6b + sunlit caustic ripples)
      vec2 qp = floor(v_world / 2.5) * 2.5;
      vec2 lp = qp * 0.028;
      float t = u_time * 0.32;
      vec2 warp = vec2(fbm(lp + vec2(t, -t * 0.5)), fbm(lp + vec2(-t * 0.4, t * 0.7)));
      float n = fbm(lp + warp * 1.3 + vec2(t * 0.25, -t * 0.15));
      float caustic = abs(sin((lp.x + n * 2.4) * 5.2 + t * 1.4) * cos((lp.y - n * 2.1) * 5.0 - t * 1.1));
      float ridge = smoothstep(0.55, 0.88, caustic);
      vec3 deepTurq = vec3(0.071, 0.369, 0.420);
      vec3 midAqua = vec3(0.130, 0.520, 0.565);
      vec3 sunCaustic = vec3(0.540, 0.860, 0.840);
      col = mix(deepTurq, midAqua, smoothstep(0.36, 0.72, n));
      col = mix(col, sunCaustic, ridge * (0.58 + u_beatPulse * 0.22));
    } else if (u_chasmMode > 1.5) {
      // Cyber Grid data-abyss: near-black indigo void with a DIM two-scale teal grid (max luma ~0.07,
      // always below the walkable floor), volumetric haze, beat shockwave ring & rare data packets.
      vec2 qp = floor(v_world / 2.0) * 2.0;
      vec2 gp = qp + vec2(0.0, u_time * 6.0);
      vec2 m = abs(fract(gp / 32.0 + 0.5) - 0.5) * 32.0;
      vec2 M = abs(fract(gp / 128.0 + 0.5) - 0.5) * 128.0;
      float minor = 1.0 - smoothstep(0.0, 1.0, min(m.x, m.y));
      float major = 1.0 - smoothstep(0.0, 1.6, min(M.x, M.y));
      vec3 base = vec3(0.010, 0.014, 0.034);
      vec3 haze = vec3(0.020, 0.016, 0.050) * fbm(qp * 0.004 + vec2(u_time * 0.03, 0.0));
      vec3 lineC = vec3(0.10, 0.48, 0.60);
      float rr = distance(v_world, u_playerPos) - u_beatProgress * 420.0;
      float ring = exp(-(rr * rr) / (2.0 * 22.0 * 22.0)) * (1.0 - u_beatProgress);
      float lane = floor(gp.x / 128.0);
      float pkt = step(0.93, hash21(vec2(lane, floor((gp.y + u_time * 90.0) / 320.0)))) * major;
      col = base + haze + lineC * (minor * 0.030 + major * 0.065 + ring * 0.05 * minor + pkt * 0.12);
    } else if (u_chasmMode > 0.5) {
      // Outdoor castle moat water (dark slate-teal with animated ripples & cool sky sheen)
      vec2 qp = floor(v_world / 2.5) * 2.5;
      vec2 lp = qp * 0.024;
      float t = u_time * 0.22;
      vec2 warp = vec2(fbm(lp + vec2(t, -t * 0.5)), fbm(lp + vec2(-t * 0.4, t * 0.7)));
      float n = fbm(lp + warp * 1.4 + vec2(t * 0.2, 0.0));
      float crest = smoothstep(0.50, 0.76, n);
      float glint = smoothstep(0.74, 0.90, n);
      vec3 deepWater = vec3(0.047, 0.106, 0.149);
      vec3 midWater = vec3(0.098, 0.208, 0.271);
      vec3 skySheen = vec3(0.231, 0.404, 0.490);
      col = mix(deepWater, midWater, crest);
      col = mix(col, skySheen, glint * (0.65 + u_beatPulse * 0.25));
    } else {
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
    }
  } else if (u_isCastle > 0.5 && v_mat > 0.5 && v_mat < 1.5) {
    // Beveled stone / timber staircase treads
    if (u_cyberTex > 1.5 && v_mat > 1.1) {
      // Neon Tokyo shrine dais stairs: weathered cedar treads with a pale worn nose edge
      vec2 sq = floor(v_world);
      col = shrineCedar(sq.x, sq.y, 6.5);
      float tn = mod(sq.y, 6.5);
      if (tn < 1.2) col = mix(col, vec3(0.45, 0.3, 0.18), 0.6);
      gloss = 0.25;
    } else {
      col = texture2D(u_stairTex, v_world / 32.0).rgb;
    }
  } else if (u_isCastle > 0.5 && v_mat > 1.5 && v_mat < 2.9) {
    if (u_chasmMode > 4.5) {
      // Neon Tokyo footbridge (canal, mode 5): warm timber planks across the travel axis.
      // Sky-walk (rooftop, mode 6): ribbed steel checker plate. Mat 2.25 = E-W, 2.75 = N-S.
      float ns = step(2.5, v_mat);
      float along = mix(v_world.x, v_world.y, ns);
      float across = mix(v_world.y, v_world.x, ns);
      vec2 bq = floor(v_world / 2.0);
      if (u_chasmMode < 5.5) {
        float pa = mod(along, 6.0);
        float plank = floor(along / 6.0);
        vec3 oakA = vec3(0.42, 0.29, 0.18);
        vec3 oakB = vec3(0.36, 0.24, 0.15);
        col = mix(oakA, oakB, step(0.5, hash21(vec2(plank, 2.0))));
        col *= 0.94 + 0.08 * hash21(bq);
        if (pa < 1.0) col *= 0.35;
      } else {
        float rib = step(1.0, mod(along, 4.0));
        float chk = step(0.5, fract((floor(along / 2.0) + floor(across / 2.0)) * 0.5));
        col = vec3(0.30, 0.31, 0.35) * mix(0.72, 1.0, rib) * (0.93 + 0.07 * chk);
        col *= 0.95 + 0.05 * hash21(bq);
      }
      gloss = 0.35;
    } else if (u_chasmMode > 1.5 && u_chasmMode < 2.5) {
      // Cyber hard-light skybridge: pale glass deck with 8u segment seams + scrolling cyan chevrons
      // along the travel axis (mat 2.25 = E-W, 2.75 = N-S)
      float ns = step(2.5, v_mat);
      float along = mix(v_world.x, v_world.y, ns);
      float across = mix(v_world.y, v_world.x, ns);
      float seam = 1.0 - step(0.9, mod(along, 8.0));
      vec2 bq = floor(v_world / 4.0);
      col = vec3(0.30, 0.38, 0.46) * (1.0 - 0.38 * seam) * (0.95 + 0.05 * hash21(bq));
      float a = abs(mod(across, 32.0) - 16.0);
      float ph = fract(along / 24.0 - u_time * 0.8) * 24.0;
      float chev = (1.0 - step(10.0, a)) * (1.0 - smoothstep(1.0, 2.0, abs(ph - (13.0 - a * 0.7))));
      emis = chev;
      emisCol = vec3(0.32, 0.96, 1.0) * 0.92;
    } else if (u_chasmMode > 0.5 && u_chasmMode < 1.5) {
      // Heavy timber plank drawbridge decking with dark gaps & iron side rails
      float py = mod(v_world.y, 8.0);
      float plankIdx = floor(v_world.y / 8.0);
      float alt = mod(plankIdx, 2.0);
      vec3 oakA = vec3(0.36, 0.24, 0.14);
      vec3 oakB = vec3(0.30, 0.19, 0.11);
      col = mix(oakA, oakB, alt);
      if (py < 1.4) col *= 0.38;
      else if (py > 6.6) col *= 1.15;
    } else {
      // Solid bridge stone deck
      col = texture2D(u_tile, v_uv).rgb * 1.15;
    }
  } else if (u_cyberTex > 1.5 && v_mat > 0.2) {
    vec2 sq = floor(v_world);
    if (v_mat < 0.3) {
      // Shrine cedar timber deck (dais + boardwalk ring): boards run E-W, 7u pitch
      col = shrineCedar(sq.x, sq.y, 7.0);
      gloss = 0.28;
    } else {
      // Raked karesansui gravel + large flat stepping stones down the central sando
      float grain = hash21(sq);
      float rake = 0.5 + 0.5 * sin(sq.y * 1.35 + 0.8 * vnoise(sq * 0.05));
      col = vec3(0.36, 0.35, 0.33) * (0.84 + 0.24 * grain) * (0.9 + 0.12 * rake);
      float cxs = u_arenaSize.x * 0.5;
      float cell = floor(v_world.y / 36.0);
      float sh = hash21(vec2(cell, 5.3));
      vec2 sc = vec2(cxs + (sh - 0.5) * 10.0, cell * 36.0 + 18.0);
      vec2 dv = (v_world - sc) / vec2(14.0 + 3.0 * sh, 10.0);
      float d = length(dv);
      if (d < 1.0) {
        col = vec3(0.3, 0.3, 0.32) * (0.88 + 0.14 * vnoise(sq * 0.3)) * (0.96 + 0.06 * grain);
        if (d > 0.82) col *= 1.12;
        gloss = 0.22;
      } else if (d < 1.15) {
        col *= 0.62;
      } else if (d < 1.9) {
        // raked ripples curving around each stone
        float rip = 0.5 + 0.5 * sin(d * 20.0);
        col = vec3(0.36, 0.35, 0.33) * (0.84 + 0.24 * grain) * (0.9 + 0.12 * rip);
      }
      if (d >= 1.0) gloss = 0.08;
    }
  } else if (u_cyberTex > 0.5) {
    // Cyber 128u tileset: per-cell mirror/transpose anti-tiling, crisp negative LOD bias,
    // alpha material mask and low-frequency macro brightness drift
    // Neon Tokyo raised decks (sidewalks / VIP decks / helipad) read as finer 2x pavers
    float tokyo = step(1.5, u_cyberTex);
    vec2 tuv = (tokyo > 0.5 && v_wz > 13.0) ? v_uv * 2.0 + 0.37 : v_uv;
    vec2 cell = floor(tuv);
    vec2 luv = fract(tuv);
    float hc = hash21(cell + 0.37);
    if (hc > 0.5) luv.x = 1.0 - luv.x;
    // Per-cell mirror + transpose (= 90deg rotations) for every masked biome: Tokyo floors are
    // pure material (no linear features) so they rotate freely too
    if (fract(hc * 7.0) > 0.5) luv = luv.yx;
    vec4 t4 = texture2D(u_tile, luv, -0.6);
#ifdef HAS_DERIV
    // Quads straddling a cell edge see a 1-texture jump in fract(): re-sample there with the
    // continuous UV so mip selection stays correct (edges are mirror-safe channels anyway)
    vec2 fw = fwidth(fract(tuv));
    if (max(fw.x, fw.y) > 0.5) t4 = texture2D(u_tile, tuv, -0.6);
#endif
    if (tokyo > 0.5) {
      // World-space macro brightness + warm/cool drift breaks the 128u period entirely
      float macro = 0.80 + 0.32 * fbm(v_world * 0.006);
      float drift = fbm(v_world * 0.0045 + 19.7) - 0.5;
      col = t4.rgb * macro * (vec3(1.0) + vec3(0.08, 0.0, -0.08) * drift);
      if (v_wz > 13.0) col *= vec3(1.06, 1.04, 1.0);
    } else {
      col = t4.rgb * (0.92 + 0.16 * vnoise(v_world * 0.012));
    }
    emis = 1.0 - step(0.5, t4.a);
    gloss = clamp((t4.a - 0.5) * 2.0, 0.0, 1.0);
    emisCol = t4.rgb * 1.15;
    if (tokyo > 0.5) {
      float outdoor = 1.0 - step(6.5, u_chasmMode);
      // Organic rain puddles: darker, mirror-glossy, with faint expanding rain rings
      wetMask = smoothstep(0.50, 0.60, fbm(v_world * 0.011 + 7.3)) * outdoor;
      col *= 1.0 - 0.45 * wetMask;
      gloss = mix(gloss, 1.0, wetMask);
      vec2 rq = floor(v_world / 2.0) * 2.0;
      vec2 rc = floor(rq / 18.0);
      float rh = hash21(rc + 4.1);
      float ph = fract(u_time * 0.7 + rh);
      vec2 rcen = (rc + 0.25 + 0.5 * vec2(rh, fract(rh * 17.3))) * 18.0;
      float ring = (1.0 - smoothstep(0.0, 1.2, abs(distance(rq, rcen) - ph * 7.0))) * (1.0 - ph);
      col += vec3(0.05, 0.055, 0.07) * ring * wetMask;
      // Indoor arcade: polished smoked terrazzo
      gloss = max(gloss, 0.85 * (1.0 - outdoor));
    }
  } else {
    vec2 uv = u_isCastle > 0.5 ? v_uv : (v_world / 32.0);
    col = texture2D(u_tile, uv).rgb;
  }

  if (u_isCastle > 0.5 && (v_mat < 2.9 || (v_mat > 3.5 && v_mat < 5.5))) {
    // Octopath warm/cool contrast: stage ambient base + flickering palette-tinted point lights
    vec3 lightAccum = u_ambientColor;
    vec3 specAcc = vec3(0.0);
    float flicker = 0.92 + 0.08 * sin(u_time * 11.0);
    float sig2 = u_lightSigma * u_lightSigma;
    for (int i = 0; i < 8; i++) {
      if (float(i) >= u_lightCount) break;
      float d = distance(vec3(v_world, v_wz), u_lights[i].xyz);
      float att = exp(-(d * d) / sig2);
      vec3 lc = lightPalColor(u_lights[i].w);
      lightAccum += lc * att * (1.0 + u_beatPulse * 0.2) * flicker;
      specAcc += lc * pow(att, 3.0);
    }
    // Subtle ambient fill matching biome light color
    // step(): u_cyberTex is 0 legacy / 1 cyber / 2 tokyo — never extrapolate past the masked value
    lightAccum += u_lightPal[0] * mix(0.08, 0.03, step(0.5, u_cyberTex));

    // Player subtle lantern halo
    float dPlayer = distance(v_world, u_playerPos);
    lightAccum += vec3(0.28, 0.24, 0.34) * exp(-(dPlayer * dPlayer) / (190.0 * 190.0));

    col *= lightAccum;
    if (u_cyberTex > 0.5) {
      // Wet-chrome glossy reflection of the light pools + unlit emissive pixels / chevrons
      col += specAcc * gloss * 0.36;
      if (u_cyberTex > 1.5) {
        // Tokyo: puddles mirror the broad light pools; indoor polish gets a stronger spec kick
        col += (lightAccum - u_ambientColor) * wetMask * 0.32;
        col += specAcc * gloss * 0.18 * step(6.5, u_chasmMode);
      }
      col = mix(col, emisCol, emis);
    }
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
  if (u_heightFog > 0.0 || u_southFade > 0.0) {
    // Height fog: anything below z=0 sinks into the void (abyss grid keeps half so it stays legible)
    float hFog = clamp(-v_wz / 55.0, 0.0, 1.0) * u_heightFog;
    if (v_mat > 2.9 && v_mat < 3.5) hFog *= 0.5;
    float south = smoothstep(u_arenaSize.y - 64.0, u_arenaSize.y + 120.0, v_world.y) * u_southFade;
    // The horizon glow is the sky: keep it out of the void fog so it actually reads
    col = mix(col, u_fogColor * 0.6, max(fog, hFog) * (1.0 - 0.8 * skyGlow));
    col *= 1.0 - 0.8 * south;
  } else {
    col = mix(col, u_fogColor, fog);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

const WALL_VERT = `
attribute vec3 a_pos;
attribute vec2 a_uv;
attribute vec3 a_color;
attribute float a_anim;
uniform mat4 u_vp;
// Precision MUST match the WALL_FRAG declarations (mediump) or the program fails to link
uniform mediump float u_time;
uniform mediump float u_beatPulse;
varying vec2 v_uv;
varying vec3 v_world;
varying vec3 v_color;
varying float v_viewZ;
void main() {
  vec3 p = a_pos;
  // Hover motion: a_anim = amp + phase * 0.999 (amp 0 = static geometry, every non-cyber biome)
  float amp = floor(a_anim);
  if (amp > 0.5) {
    p.z += amp * (0.5 * sin(u_time * 1.8 + fract(a_anim) * 6.2832) + 0.25 * u_beatPulse);
  }
  gl_Position = u_vp * vec4(p, 1.0);
  v_uv = a_uv;
  v_world = p;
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
uniform vec3 u_ambientColor;
uniform float u_trimAlpha;
uniform mediump float u_time;
uniform mediump float u_beatPulse;
uniform vec4 u_lights[8];
uniform vec3 u_lightPal[3];
uniform float u_lightCount;
uniform float u_cyberTex;
uniform float u_heightFog;
uniform float u_southFade;
uniform float u_lightSigma;
uniform float u_chasmZ;
// Uniform budget (<= 16 vec4 rows): the castle path never reads the arena trim colour, so the
// rim colour shares that slot (render() uploads rimColor for castles, the beat trim otherwise).
#define u_rimColor u_trimColor
uniform float u_rimStrength;
uniform vec2 u_arenaSize;
varying vec2 v_uv;
varying vec3 v_world;
varying vec3 v_color;
varying float v_viewZ;
vec3 lightPalColor(float w) {
  return w < 0.5 ? u_lightPal[0] : (w < 1.5 ? u_lightPal[1] : u_lightPal[2]);
}
void main() {
  vec3 col;
  float wallEmis = 0.0;
  vec3 wallEmisCol = vec3(0.0);
  float lookOn = step(0.001, u_rimStrength);
  float isHolo = step(v_uv.x, -2.5);
  if (u_isCastle > 0.5 && isHolo > 0.5) {
    // Additive hard-light hologram: upward-scrolling scanlines + fast flicker, beat-reactive
    float scan = 0.55 + 0.45 * step(0.5, fract(v_world.z * 0.35 - u_time * 1.6));
    float flick = 0.92 + 0.08 * sin(u_time * 37.0 + v_world.x * 0.7);
    col = v_color * scan * flick * (1.0 + u_beatPulse * 0.4);
  } else if (u_isCastle > 0.5) {
    if (v_uv.x < -1.5) {
      if (lookOn > 0.5) {
        // Capped emissive: never clips flat white, faces keep their baked shading
        col = min(v_color * (0.78 + u_beatPulse * 0.14), vec3(0.92));
      } else {
        col = v_color * (1.05 + u_beatPulse * 0.28);
      }
    } else {
      if (v_uv.x < -0.5) {
        vec2 qp = floor(v_world.xy / 2.0 + v_world.z * 0.5);
        float grain = fract(sin(dot(qp, vec2(12.9898, 78.233))) * 43758.5453);
        col = v_color * (0.92 + 0.14 * grain) * mix(0.80, 1.08, clamp(v_uv.y, 0.0, 1.0));
      } else {
        vec4 tex4;
        if (u_cyberTex > 1.5) {
          // Neon Tokyo 4-band wall atlas (128 x 512, 1 texel = 1u): band = floor(v), top-anchored.
          // 0 playable lip, 1 shopfront / rooftop edge, 2 deep curtain wall, 3 distant tower
          float slot = floor(v_uv.y);
          float fv = clamp(v_uv.y - slot, 0.012, 0.988);
          tex4 = texture2D(u_wallTex, vec2(v_uv.x, (slot + fv) * 0.25), -0.5);
        } else {
          tex4 = texture2D(u_wallTex, v_uv);
        }
        vec3 tex = tex4.rgb;
        col = tex * v_color;
        if (u_cyberTex > 0.5) {
          // Cyber facade: v is anchored to the cliff top (grounding gradient replaces fract AO);
          // alpha < 0.5 marks lit skyscraper windows that ignore lighting & fog-darkening
          wallEmis = 1.0 - step(0.5, tex4.a);
          wallEmisCol = tex * 1.1;
        } else {
          // Ambient occlusion near base of wall & subtle top lip highlight
          float vLocal = fract(v_uv.y);
          col *= mix(0.68, 1.05, smoothstep(0.0, 0.3, vLocal));
        }
      }

      vec3 lightAccum = v_uv.x < -0.5 ? min(u_ambientColor * 1.24 + vec3(0.05, 0.03, 0.0), vec3(0.92)) : (u_ambientColor + vec3(0.04, 0.04, 0.04));
      float flicker = 0.92 + 0.08 * sin(u_time * 11.0);
      float sig2 = u_lightSigma * u_lightSigma;
      for (int i = 0; i < 8; i++) {
        if (float(i) >= u_lightCount) break;
        float d = distance(v_world, u_lights[i].xyz);
        float att = exp(-(d * d) / sig2);
        lightAccum += lightPalColor(u_lights[i].w) * att * (1.0 + u_beatPulse * 0.2) * flicker;
      }
      col *= lightAccum;

      if (lookOn > 0.5) {
        // Grounding gradient: bases sink into the abyss, tops stay lit
        float h01 = clamp((v_world.z - u_chasmZ) / max(1.0, -u_chasmZ + 40.0), 0.0, 1.0);
        float shade = mix(0.45, 1.0, h01);
#ifdef HAS_DERIV
        // Screen-space derivative normals: cool NW key light + thin cyan top rim on vertical faces
        vec3 N = normalize(cross(dFdx(v_world), dFdy(v_world)));
        if (N.z < -0.9) N = -N;
        vec3 key = normalize(vec3(-0.45, -0.55, 0.70));
        float ndl = 0.55 + 0.45 * max(dot(N, key), 0.0);
        float isTop = step(0.9, abs(N.z));
        col *= ndl * shade * 1.15;
        if (v_uv.x < -0.5) {
          float rim = (1.0 - isTop) * smoothstep(0.88, 1.0, v_uv.y) * u_rimStrength;
          col += u_rimColor * rim;
        }
#else
        col *= shade;
#endif
      }
      col = mix(col, wallEmisCol, wallEmis);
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
  if (isHolo > 0.5) {
    // Additive blending: fog must ATTENUATE (mixing toward fog colour would brighten)
    float hFogH = clamp(-v_world.z / 55.0, 0.0, 1.0) * u_heightFog;
    float southH = smoothstep(u_arenaSize.y - 64.0, u_arenaSize.y + 120.0, v_world.y) * u_southFade;
    col *= (1.0 - max(fog, hFogH)) * (1.0 - 0.8 * southH);
  } else if (u_heightFog > 0.0 || u_southFade > 0.0) {
    float hFog = clamp(-v_world.z / 55.0, 0.0, 1.0) * u_heightFog;
    float south = smoothstep(u_arenaSize.y - 64.0, u_arenaSize.y + 120.0, v_world.y) * u_southFade;
    col = mix(col, u_fogColor * 0.6, max(fog, hFog));
    col *= 1.0 - 0.8 * south;
  } else {
    col = mix(col, u_fogColor, fog);
  }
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
    console.warn('[Hd2dWebGlStage] shader compile failed:', gl.getShaderInfoLog(sh));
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
    console.warn('[Hd2dWebGlStage] program link failed:', gl.getProgramInfoLog(prog));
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
  private readonly holoBuf: WebGLBuffer | null = null;
  private readonly tileTex: WebGLTexture | null = null;
  private readonly wallTex: WebGLTexture | null = null;
  private readonly stairTex: WebGLTexture | null = null;
  private readonly lavaTex: WebGLTexture | null = null;
  private anisoExt: EXT_texture_filter_anisotropic | null = null;
  private lastTile: HTMLCanvasElement | null = null;
  private castleTexturesReady = false;
  private lastBiome: WorldBiomeId | null = null;
  private lastCastleStage: CastleStageTheme | null = null;
  private lastCastleTexVersion = -1;
  private lastW = -1;
  private lastH = -1;
  private lastCastle: CastleTerrain | null | undefined = undefined;
  private chasmZ = 0;
  private floorVertCount = 0;
  private wallVertCount = 0;
  private holoVertCount = 0;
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

    // Screen-space derivatives: wall rim/key normals + floor anti-tiling seam fix (graceful fallback)
    const hasDeriv = !!gl.getExtension('OES_standard_derivatives');
    const derivHeader = '#extension GL_OES_standard_derivatives : enable\n#define HAS_DERIV 1\n';
    const floorProg = (hasDeriv ? createProgram(gl, FLOOR_VERT, derivHeader + FLOOR_FRAG) : null)
      ?? createProgram(gl, FLOOR_VERT, FLOOR_FRAG);
    const wallFragSrc = hasDeriv ? `${derivHeader}${WALL_FRAG}` : WALL_FRAG;
    const wallProg = createProgram(gl, WALL_VERT, wallFragSrc) ?? createProgram(gl, WALL_VERT, WALL_FRAG);
    const floorBuf = gl.createBuffer();
    const wallBuf = gl.createBuffer();
    const holoBuf = gl.createBuffer();
    const tileTex = gl.createTexture();
    const wallTex = gl.createTexture();
    const stairTex = gl.createTexture();
    const lavaTex = gl.createTexture();
    if (!floorProg || !wallProg || !floorBuf || !wallBuf || !holoBuf || !tileTex || !wallTex || !stairTex || !lavaTex) return;

    this.canvas = canvas;
    this.gl = gl;
    this.floorProg = floorProg;
    this.wallProg = wallProg;
    this.floorBuf = floorBuf;
    this.wallBuf = wallBuf;
    this.holoBuf = holoBuf;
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

  private ensureCastleTextures(stage: CastleStageTheme, biome: WorldBiomeId): void {
    if (!this.gl) return;
    if (!this.castleTexturesReady) {
      this.castleTexturesReady = true;
      this.uploadRepeatTex(this.lavaTex!, getCastleLavaTexture());
    }
    const ver = getCastleTexturesVersion();
    if (biome !== this.lastBiome || this.lastCastleStage !== stage || this.lastCastleTexVersion !== ver) {
      this.lastBiome = biome;
      this.lastCastleStage = stage;
      this.lastCastleTexVersion = ver;
      const floorTex = getCastleFloorTexture(stage, biome);
      this.lastTile = floorTex;
      this.uploadRepeatTex(this.tileTex!, floorTex);
      this.uploadRepeatTex(this.wallTex!, getCastleWallTexture(stage, biome));
      this.uploadRepeatTex(this.stairTex!, getCastleStairTexture(stage, biome));
    }
  }

  private ensureGeometry(w: number, h: number, castle?: CastleTerrain | null): void {
    const gl = this.gl;
    if (!gl || (this.lastW === w && this.lastH === h && this.lastCastle === castle)) return;
    this.lastW = w;
    this.lastH = h;
    this.lastCastle = castle;

    const floorVerts: number[] = []; // x, y, z, mat
    // Opaque walls/props & additive holograms share one 9-float layout: x, y, z, u, v, r, g, b, anim
    const wallVerts: number[] = [];
    const holoVerts: number[] = [];
    /** Current hover-animation tag stamped on every emitted vertex (0 = static). */
    let curAnim = 0;
    /** Unified vertex emitter: appends one 9-float wall vertex tagged with the current anim value. */
    const emit = (x: number, y: number, z: number, u: number, v: number, r: number, g: number, b: number) => {
      wallVerts.push(x, y, z, u, v, r, g, b, curAnim);
    };
    /** Emits any number of packed 8-float (x,y,z,u,v,r,g,b) vertices through `emit`. */
    const emitVerts = (...vals: number[]) => {
      for (let i = 0; i + 7 < vals.length; i += 8) {
        emit(vals[i], vals[i + 1], vals[i + 2], vals[i + 3], vals[i + 4], vals[i + 5], vals[i + 6], vals[i + 7]);
      }
    };
    /** Runs `fn` with hover motion: amp = integer world units of bob, phase in [0,1). */
    const withAnim = (amp: number, phase: number, fn: () => void) => {
      const prev = curAnim;
      const ph = phase - Math.floor(phase);
      curAnim = Math.max(0, Math.round(amp)) + ph * 0.999;
      try {
        fn();
      } finally {
        curAnim = prev;
      }
    };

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
      r: number, g: number, b: number, slot = 0,
    ) => {
      if (zHigh <= zLow) return;
      const len = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
      if (isTokyoStage) {
        // Neon Tokyo human-scale atlas: 1 texel = 1u (128u per band), top-anchored, split into
        // <= 128u segments so v never leaves its band (v = slot + depth-below-top / 128)
        const uT = len / 128;
        let top = zHigh;
        while (top > zLow + 1e-3) {
          const bot = Math.max(zLow, top - 128);
          const vB = slot + Math.min(0.999, (top - bot) / 128);
          emitVerts(
            x0, y0, bot, 0, vB, r, g, b,
            x1, y1, bot, uT, vB, r, g, b,
            x1, y1, top, uT, slot, r, g, b,
            x0, y0, bot, 0, vB, r, g, b,
            x1, y1, top, uT, slot, r, g, b,
            x0, y0, top, 0, slot, r, g, b,
          );
          top = bot;
        }
        return;
      }
      const uSpan = len / 64;
      const vSpan = (zHigh - zLow) / 64;
      // Cyber facades anchor v to the cliff TOP (v = (zHigh - z) / 64) so the silver cap & lit
      // window rows always sit at the lip; every other biome keeps the original bottom-anchored v.
      const vLo = isMaskedStage ? vSpan : 0;
      const vHi = isMaskedStage ? 0 : vSpan;
      emitVerts(
        x0, y0, zLow, 0, vLo, r, g, b,
        x1, y1, zLow, uSpan, vLo, r, g, b,
        x1, y1, zHigh, uSpan, vHi, r, g, b,
        x0, y0, zLow, 0, vLo, r, g, b,
        x1, y1, zHigh, uSpan, vHi, r, g, b,
        x0, y0, zHigh, 0, vHi, r, g, b,
      );
    };

    const isBattlefield = castle?.stage === 'battlefield';
    const isCyberStage = castle?.biome === 'cyber_grid';
    const isTokyoStage = castle?.biome === 'neon_tokyo';
    // Shared 128u material-masked look (top-anchored lit facades, NW-key face shading, deep void)
    const isMaskedStage = isCyberStage || isTokyoStage;
    // Earthen dirt-bank styling is a battlefield look for organic biomes only (never neon city decks)
    const isEarthenBattlefield = isBattlefield && !isMaskedStage;
    const pushWallTri = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      r: number, g: number, b: number,
      uSent?: number,
    ) => {
      if (uSent !== undefined) {
        emitVerts(
          x0, y0, z0, uSent, 0, r, g, b,
          x1, y1, z1, uSent, 0, r, g, b,
          x2, y2, z2, uSent, 1, r, g, b,
        );
        return;
      }
      if (isTokyoStage) {
        // Tokyo ramp side walls: band 0 (playable lip), 1 texel = 1u, anchored to the tri top
        const t1 = Math.max(0.01, Math.hypot(x1 - x0, y1 - y0)) / 128;
        const t2 = Math.max(0.01, Math.hypot(x2 - x0, y2 - y0)) / 128;
        const maxZ = Math.max(z0, z1, z2);
        const vz = (z: number) => Math.min(0.999, (maxZ - z) / 128);
        emitVerts(
          x0, y0, z0, 0, vz(z0), r, g, b,
          x1, y1, z1, t1, vz(z1), r, g, b,
          x2, y2, z2, t2, vz(z2), r, g, b,
        );
        return;
      }
      const u1 = Math.max(0.01, Math.hypot(x1 - x0, y1 - y0)) / 64;
      const u2 = Math.max(0.01, Math.hypot(x2 - x0, y2 - y0)) / 64;
      const minZ = Math.min(z0, z1, z2);
      emitVerts(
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
      if (isEarthenBattlefield) {
        const er = r * 0.27;
        const eg = g * 0.20;
        const eb = b * 0.14;
        if (zAdj <= zMin + 0.5) {
          if (z0 > z1) pushWallTri(x0, y0, z1, x1, y1, z1, x0, y0, z0, er, eg, eb, -1.0);
          else pushWallTri(x0, y0, z0, x1, y1, z0, x1, y1, z1, er, eg, eb, -1.0);
          if (zAdj < zMin) pushMatQuad(x0, y0, x1, y1, zAdj, zMin, er, eg, eb, -1.0);
        } else if (zAdj >= zMax - 0.5) {
          if (z0 > z1) pushWallTri(x0, y0, z0, x1, y1, z1, x1, y1, z0, er, eg, eb, -1.0);
          else pushWallTri(x0, y0, z0, x1, y1, z1, x0, y0, z1, er, eg, eb, -1.0);
          if (zAdj > zMax) pushMatQuad(x0, y0, x1, y1, zMax, zAdj, er, eg, eb, -1.0);
        } else {
          if (z0 > z1) pushWallTri(x0, y0, z1, x1, y1, z1, x0, y0, z0, er, eg, eb, -1.0);
          else pushWallTri(x0, y0, z0, x1, y1, z0, x1, y1, z1, er, eg, eb, -1.0);
          pushMatQuad(x0, y0, x1, y1, zMin, zAdj, er, eg, eb, -1.0);
        }
        return;
      }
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
      emitVerts(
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
      emitVerts(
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
      // Cyber Grid: NW key light (top brightest, east side darkest); emissive keeps readable faces w/o clipping
      const fF = isMaskedStage ? (emissive ? 1.0 : 0.8) : 1.0;
      const fW = isMaskedStage ? (emissive ? 0.75 : 0.66) : 0.72;
      const fE = isMaskedStage ? (emissive ? 0.75 : 0.52) : 0.72;
      const fWb = isMaskedStage ? fW : 0.8;
      const fEb = isMaskedStage ? fE : 0.8;
      pushMatQuad(x0, y1, x1, y1, zBot, zTop, r * fF, g * fF, b * fF, uSent);
      pushMatQuad(x0, y0, x0, y1, zBot, zTop, r * fW, g * fW, b * fWb, uSent);
      pushMatQuad(x1, y1, x1, y0, zBot, zTop, r * fE, g * fE, b * fEb, uSent);
      const fT = isMaskedStage ? (emissive ? 0.88 : 1.3) : 1.15;
      const fTg = isMaskedStage ? fT : 1.12;
      const tr = r * fT;
      const tg = g * fTg;
      const tb = b * fT;
      emitVerts(
        x0, y0, zTop, uSent, 1, tr, tg, tb,
        x1, y0, zTop, uSent, 1, tr, tg, tb,
        x1, y1, zTop, uSent, 1, tr, tg, tb,
        x0, y0, zTop, uSent, 1, tr, tg, tb,
        x1, y1, zTop, uSent, 1, tr, tg, tb,
        x0, y1, zTop, uSent, 1, tr, tg, tb,
      );
    };

    /** Cyber hardware: dark graphite body + lit bevel cap + front-top catch-light edge (3-value read). */
    const pushCyberHW = (cx: number, cy: number, z: number, bw: number, bd: number, bh: number, tone = 0.1) => {
      pushMatBox3D(cx, cy, z, bw, bd, bh, tone, tone * 1.1, tone * 1.45);
      pushMatBox3D(cx, cy, z + bh, Math.max(1, bw - 2), Math.max(1, bd - 2), 1, tone * 2.4, tone * 2.6, tone * 3.0);
      pushMatBox3D(cx, cy + bd * 0.5 - 0.6, z + bh - 1.2, bw, 1.4, 1.2, 0.3, 0.36, 0.46);
    };

    /** Soft contact shadow slab anchoring a prop to the floor (offset SE, away from the NW key). */
    const pushContactShadow = (cx: number, cy: number, z: number, bw: number, bd: number) => {
      if (isCyberStage) {
        pushMatBox3D(cx + 2, cy + 3, z + 0.3, bw + 6, bd + 6, 0.2, 0.04, 0.06, 0.10);
      } else if (isTokyoStage) {
        pushMatBox3D(cx + 2, cy + 3, z + 0.3, bw + 6, bd + 6, 0.2, 0.05, 0.04, 0.07);
      } else {
        pushMatBox3D(cx + 2, cy + 3, z + 0.3, bw + 6, bd + 6, 0.2, 0.015, 0.018, 0.03);
      }
    };

    // ------------------------------------------------------------------------------------------
    // A1. Arbitrary-hull primitives (sci-fi grammar: canted, tapered, rotated, floating geometry)
    // mode 0 = solid matte (uv.x -1), 1 = emissive (uv.x -2), 2 = additive hologram (uv.x -3)
    // ------------------------------------------------------------------------------------------
    type V3 = [number, number, number];
    const DEG = Math.PI / 180;
    const vSub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const vAdd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const vScale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
    const vLerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const vCross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const vDot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const vLen = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
    const vNorm = (a: V3): V3 => {
      const l = vLen(a);
      return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
    };
    /** Rotate a local offset by tiltX (about X), tiltY (about Y) then yaw (about Z). */
    const vRot = (p: V3, tiltX: number, tiltY: number, yaw: number): V3 => {
      let [x, y, z] = p;
      if (tiltX) {
        const c = Math.cos(tiltX), s = Math.sin(tiltX);
        [y, z] = [y * c - z * s, y * s + z * c];
      }
      if (tiltY) {
        const c = Math.cos(tiltY), s = Math.sin(tiltY);
        [x, z] = [x * c + z * s, -x * s + z * c];
      }
      if (yaw) {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        [x, y] = [x * c - y * s, x * s + y * c];
      }
      return [x, y, z];
    };
    /** Same NW-key convention as pushMatBox3D: south 0.80, west 0.66, east 0.52, top 1.30. */
    const faceShade = (n: V3, mode: number): number => {
      const nz = Math.max(0, Math.min(1, n[2]));
      if (mode === 1) {
        const sideE = 0.75 + 0.25 * Math.max(0, n[1]);
        return sideE + (0.88 - sideE) * nz;
      }
      const side = 0.59 - 0.07 * n[0] + 0.21 * n[1];
      return side + (1.3 - side) * nz;
    };
    const pushFaceRaw = (pts: V3[], r: number, g: number, b: number, mode: number, inside?: V3) => {
      let n = vCross(vSub(pts[1], pts[0]), vSub(pts[2], pts[0]));
      if (pts.length === 4 && vLen(n) < 1e-6) n = vCross(vSub(pts[2], pts[0]), vSub(pts[3], pts[0]));
      if (vLen(n) < 1e-3) return; // degenerate (collapsed wedge face)
      n = vNorm(n);
      if (inside) {
        let c: V3 = [0, 0, 0];
        for (const q of pts) c = vAdd(c, q);
        c = vScale(c, 1 / pts.length);
        if (vDot(n, vSub(c, inside)) < 0) n = vScale(n, -1);
      } else if (n[2] < 0) {
        n = vScale(n, -1);
      }
      const f = mode === 2 ? 1 : faceShade(n, mode);
      const fr = r * f, fg = g * f, fb = b * f;
      const u = mode === 0 ? -1 : mode === 1 ? -2 : -3;
      let zMin = Infinity, zMax = -Infinity;
      for (const q of pts) {
        zMin = Math.min(zMin, q[2]);
        zMax = Math.max(zMax, q[2]);
      }
      const span = zMax - zMin;
      const vOf = (z: number) => (span < 1e-3 ? 1 : (z - zMin) / span);
      const out = mode === 2 ? holoVerts : wallVerts;
      const put = (q: V3) => out.push(q[0], q[1], q[2], u, vOf(q[2]), fr, fg, fb, curAnim);
      put(pts[0]); put(pts[1]); put(pts[2]);
      if (pts.length === 4) {
        put(pts[0]); put(pts[2]); put(pts[3]);
      }
    };
    const pushFace4 = (p0: V3, p1: V3, p2: V3, p3: V3, r: number, g: number, b: number, mode = 0, inside?: V3) =>
      pushFaceRaw([p0, p1, p2, p3], r, g, b, mode, inside);
    const pushFaceTri = (p0: V3, p1: V3, p2: V3, r: number, g: number, b: number, mode = 0, inside?: V3) =>
      pushFaceRaw([p0, p1, p2], r, g, b, mode, inside);
    /** 8-corner hull: c[0..3] bottom NW, NE, SE, SW; c[4..7] top NW, NE, SE, SW. 5 faces (no bottom). */
    const pushHull8 = (c: V3[], r: number, g: number, b: number, mode = 0) => {
      let inside: V3 = [0, 0, 0];
      for (const q of c) inside = vAdd(inside, q);
      inside = vScale(inside, 1 / 8);
      pushFace4(c[4], c[5], c[6], c[7], r, g, b, mode, inside); // top
      pushFace4(c[3], c[2], c[6], c[7], r, g, b, mode, inside); // south
      pushFace4(c[0], c[1], c[5], c[4], r, g, b, mode, inside); // north
      pushFace4(c[0], c[3], c[7], c[4], r, g, b, mode, inside); // west
      pushFace4(c[1], c[2], c[6], c[5], r, g, b, mode, inside); // east
    };
    const pushOBox = (
      cx: number, cy: number, z: number, bw: number, bd: number, bh: number, yaw: number,
      r: number, g: number, b: number, mode = 0,
    ) => {
      const hw = bw * 0.5, hd = bd * 0.5;
      const loc: Array<[number, number]> = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
      const c: V3[] = [];
      for (const zz of [z, z + bh]) {
        for (const [lx, ly] of loc) {
          const q = vRot([lx, ly, 0], 0, 0, yaw);
          c.push([cx + q[0], cy + q[1], zz]);
        }
      }
      pushHull8(c, r, g, b, mode);
    };
    /** Slab pitched about its base centre (pitch > 0 leans its top toward the camera / south). */
    const pushTiltSlab = (
      cx: number, cy: number, z: number, bw: number, bd: number, bh: number, pitch: number, yaw: number,
      r: number, g: number, b: number, mode = 0, lz0 = 0,
    ) => {
      const hw = bw * 0.5, hd = bd * 0.5;
      const loc: Array<[number, number]> = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const c: V3[] = [];
      for (const lz of [lz0, lz0 + bh]) {
        for (const [lx, ly] of loc) {
          const py = ly * cp + lz * sp;
          const pz = -ly * sp + lz * cp;
          const q = vRot([lx, py, 0], 0, 0, yaw);
          c.push([cx + q[0], cy + q[1], z + pz]);
        }
      }
      pushHull8(c, r, g, b, mode);
    };
    /** Oriented square beam between any two points (trusses, canted edges, booms, ring segments). */
    const pushStrut = (p0: V3, p1: V3, thick: number, r: number, g: number, b: number, mode = 0) => {
      const dir = vSub(p1, p0);
      const len = vLen(dir);
      if (len < 1e-3) return;
      const dn = vScale(dir, 1 / len);
      const ref: V3 = Math.abs(dn[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
      const u = vScale(vNorm(vCross(dn, ref)), thick * 0.5);
      const v = vScale(vNorm(vCross(dn, u)), thick * 0.5);
      const ring = (p: V3): V3[] => [
        vSub(vSub(p, u), v), vSub(vAdd(p, u), v), vAdd(vAdd(p, u), v), vAdd(vSub(p, u), v),
      ];
      pushHull8([...ring(p0), ...ring(p1)], r, g, b, mode);
    };
    /** Segmented ring (gyroscope) rotated by tiltX / tiltY / yaw around its centre. */
    const pushRing = (
      cx: number, cy: number, cz: number, radius: number, segs: number, thick: number,
      tiltX: number, tiltY: number, yaw: number, r: number, g: number, b: number, mode = 1,
    ) => {
      const pts: V3[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const q = vRot([Math.cos(a) * radius, Math.sin(a) * radius, 0], tiltX, tiltY, yaw);
        pts.push([cx + q[0], cy + q[1], cz + q[2]]);
      }
      for (let i = 0; i < segs; i++) {
        const a = pts[i];
        const bb = pts[(i + 1) % segs];
        // Slight overshoot so joints close up
        pushStrut(vLerp(a, bb, -0.04), vLerp(a, bb, 1.04), thick, r, g, b, mode);
      }
    };
    /** N-gon prism / tapered frustum / pyramid (rTop = 0 or rBot = 0). */
    const pushFrustum = (
      cx: number, cy: number, z: number, rBot: number, rTop: number, h: number, sides: number, rot: number,
      r: number, g: number, b: number, mode = 0, cap = true,
    ) => {
      const inside: V3 = [cx, cy, z + h * 0.5];
      const at = (rad: number, i: number, zz: number): V3 => {
        const a = rot + (i / sides) * Math.PI * 2;
        return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, zz];
      };
      for (let i = 0; i < sides; i++) {
        const b0 = at(rBot, i, z), b1 = at(rBot, i + 1, z);
        const t0 = at(rTop, i, z + h), t1 = at(rTop, i + 1, z + h);
        if (rTop < 1e-3) pushFaceTri(b0, b1, t0, r, g, b, mode, inside);
        else if (rBot < 1e-3) pushFaceTri(b0, t1, t0, r, g, b, mode, inside);
        else pushFace4(b0, b1, t1, t0, r, g, b, mode, inside);
      }
      if (cap && rTop > 1e-3) {
        const c: V3 = [cx, cy, z + h];
        for (let i = 0; i < sides; i++) pushFaceTri(c, at(rTop, i, z + h), at(rTop, i + 1, z + h), r, g, b, mode);
      }
    };
    /** Octahedron "data crystal" (two pyramids tip-to-tip) centred at zc. */
    const pushOcta = (
      cx: number, cy: number, zc: number, rad: number, halfH: number, rot: number,
      r: number, g: number, b: number, mode = 1,
    ) => {
      pushFrustum(cx, cy, zc - halfH, 0, rad, halfH, 4, rot, r, g, b, mode, false);
      pushFrustum(cx, cy, zc, rad, 0, halfH, 4, rot, r, g, b, mode, false);
    };
    // A2. Additive hard-light hologram faces (drawn in a separate blended pass)
    const pushHoloQuad = (p0: V3, p1: V3, p2: V3, p3: V3, r: number, g: number, b: number) =>
      pushFace4(p0, p1, p2, p3, r, g, b, 2);
    const pushHoloTri = (p0: V3, p1: V3, p2: V3, r: number, g: number, b: number) =>
      pushFaceTri(p0, p1, p2, r, g, b, 2);
    /** Per-vertex gradient quad: p0,p1 take colour cA, p2,p3 take cB. mode 1 emissive (opaque), 2 holo. */
    const pushGradQuad = (p0: V3, p1: V3, p2: V3, p3: V3, cA: V3, cB: V3, mode: 1 | 2) => {
      const out = mode === 2 ? holoVerts : wallVerts;
      const u = mode === 2 ? -3 : -2;
      const put = (q: V3, c: V3, v: number) => out.push(q[0], q[1], q[2], u, v, c[0], c[1], c[2], curAnim);
      put(p0, cA, 0); put(p1, cA, 0); put(p2, cB, 1);
      put(p0, cA, 0); put(p2, cB, 1); put(p3, cB, 1);
    };
    const pushHoloGradQuad = (p0: V3, p1: V3, p2: V3, p3: V3, cA: V3, cB: V3) => pushGradQuad(p0, p1, p2, p3, cA, cB, 2);
    /** Soft radial additive floor glow (centre colour fading to black at the rim). */
    const pushHoloDisc = (cx: number, cy: number, z: number, rx: number, ry: number, c: V3, segs = 14) => {
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        holoVerts.push(
          cx, cy, z, -3, 1, c[0], c[1], c[2], curAnim,
          cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry, z, -3, 1, 0, 0, 0, curAnim,
          cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry, z, -3, 1, 0, 0, 0, curAnim,
        );
      }
    };
    /** Prop light footprint: additive glow decal 2.5x the footprint in the prop's accent colour. */
    const pushGlowDecal = (cx: number, cy: number, z: number, fw: number, fd: number, c: V3) =>
      pushHoloDisc(cx, cy, z + 0.35, Math.max(14, fw * 1.25), Math.max(14, fd * 1.25), c);
    /** A4. Deterministic per-instance variation in [0, 1) from world position. */
    const vhOf = (x: number, y: number): number => {
      const t = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      return t - Math.floor(t);
    };
    const CYAN: V3 = [0.14, 0.92, 1.0];
    const PALE: V3 = [0.55, 0.92, 1.0];
    const cy3 = (k: number): V3 => [CYAN[0] * k, CYAN[1] * k, CYAN[2] * k];
    // Pass 3 three-material system: ivory/silver shell (brighter than the floor), gunmetal frame, hot core
    const IVORY: V3 = [0.74, 0.78, 0.83];
    const SILVER: V3 = [0.5, 0.55, 0.62];
    const GUN: V3 = [0.1, 0.11, 0.14];
    const AMBER: V3 = [1.0, 0.62, 0.18];
    const WHITE_HOT: V3 = [0.86, 0.97, 1.0];
    const am3 = (k: number): V3 => [AMBER[0] * k, AMBER[1] * k, AMBER[2] * k];
    const pushCrystalNode = (x: number, y: number, z: number, discR: number, crystR: number, phase: number) => {
      pushFrustum(x, y, z, discR, discR * 0.85, 1.5, 6, phase * Math.PI, 0.07, 0.08, 0.11);
      const [er, eg, eb] = cy3(0.6);
      pushRing(x, y, z + 1.5, discR * 0.86, 6, 1.2, 0, 0, phase * Math.PI, er, eg, eb, 1);
      withAnim(1, phase, () => {
        pushOcta(x, y, z + 5 + crystR * 1.5, crystR, crystR * 1.5, phase * Math.PI, PALE[0], PALE[1], PALE[2], 1);
      });
    };

    this.chasmZ = 0;
    if (castle) {
      const biome: WorldBiomeId = castle.biome ?? 'metal_castle';
      const isCyber = biome === 'cyber_grid';
      const isTokyo = biome === 'neon_tokyo';
      const theme = WORLD_BIOMES[biome] ?? WORLD_BIOMES.metal_castle;
      const [rbR, rbG, rbB] = theme.runnerPalette.body;
      const [rtR, rtG, rtB] = theme.runnerPalette.trim;
      const rfR = Math.min(1, rtR * 1.08);
      const rfG = Math.min(1, rtG * 1.08);
      const rfB = Math.min(1, rtB * 1.08);
      const { cols, rows, tiers, bridges, ramps, pillars, braziers, torches, parapets, props3d } = castle;
      // Cyber Grid always uses the deep abyss (render-only depth; gameplay uses tiers, not chasmZ)
      // Neon Tokyo real depths: 34u (2.2 m) canal embankment, 208u (13 m) rooftop drop
      const chasmZ = isTokyo
        ? (isBattlefield ? -34 : castle.stage === 'castle_dungeon' ? -208 : -2.2 * CASTLE_TIER_H)
        : isBattlefield && !isCyber ? -10 : -2.2 * CASTLE_TIER_H;
      this.chasmZ = chasmZ;
      const cellZ = (cx: number, cy: number): number => {
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return chasmZ;
        const t = tiers[cy * cols + cx];
        return t <= -2 ? chasmZ : t * CASTLE_TIER_H;
      };

      // Neon Tokyo Stage 1 HIDDEN CITY SHRINE precinct floor materials (v_mat): 0.25 cedar deck
      // (raised dais + boardwalk ring around the approach), 0.35 raked gravel sando courtyard,
      // 0 = wet-slate city pavement on the outer alley flanks & south street edge
      const shrineStage = isTokyo && isBattlefield;
      const shrineMat = (cx: number, cy: number): number => {
        if (!shrineStage || cx < 0 || cy < 0 || cx >= cols || cy >= rows) return 0;
        const ci = cy * cols + cx;
        const t = tiers[ci];
        if (t <= -2 || bridges[ci] === 1 || ramps[ci] !== null) return 0;
        if (t >= 1 && cx >= 10 && cx <= 25 && cy >= 2 && cy <= 7) return 0.25;
        if (cy >= 8 && cy <= 20 && (cx === 10 || cx === 25)) return 0.25;
        if (cy === 8 && cx >= 10 && cx <= 25) return 0.25;
        if (cx >= 11 && cx <= 24 && cy >= 9 && cy <= 20) return 0.35;
        return 0;
      };
      const rampMatNS = shrineStage ? 1.25 : 1;
      const rampMatEW = shrineStage ? 4.25 : 4;
      const SHRINE_CEDAR: V3 = [0.24, 0.14, 0.08];
      const SHRINE_VERM: V3 = [0.72, 0.16, 0.1];

      // ======================================================================================
      // NEON TOKYO kit — only ever invoked when biome === 'neon_tokyo' (every other biome untouched).
      // 3-material grammar: cream / ivory / vermilion / chrome shell + charcoal frame + glowing core.
      // ======================================================================================
      const NT_CREAM: V3 = [0.84, 0.78, 0.68];
      const NT_IVORY: V3 = [0.9, 0.88, 0.82];
      const NT_VERM: V3 = [0.8, 0.17, 0.12];
      const NT_CHROME: V3 = [0.62, 0.64, 0.7];
      const NT_CHAR: V3 = [0.1, 0.09, 0.11];
      const NT_STEEL: V3 = [0.36, 0.38, 0.44];
      const NT_TIMBER: V3 = [0.46, 0.29, 0.16];
      const NT_CONCRETE: V3 = [0.6, 0.57, 0.53];
      const NT_WARM: V3 = [1.0, 0.62, 0.28];
      const NT_LANTERN_RED: V3 = [1.0, 0.36, 0.22];
      const NT_PINK: V3 = [1.0, 0.34, 0.68];
      const NT_CYAN: V3 = [0.24, 0.84, 1.0];
      const NT_GOLD: V3 = [1.0, 0.78, 0.3];
      const NT_WHITE: V3 = [1.0, 0.95, 0.9];
      const NT_NEONS: V3[] = [NT_PINK, NT_CYAN, NT_GOLD];
      const k3 = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
      const ntBox = (cx: number, cy: number, z: number, bw: number, bd: number, bh: number, c: V3, emissive = false) =>
        pushMatBox3D(cx, cy, z, bw, bd, bh, c[0], c[1], c[2], emissive);

      /** Paper chochin lantern hanging from zTop: charcoal hook cap, glowing barrel, vermilion foot + band. */
      const pushChochin = (x: number, y: number, zTop: number, r: number, hgt: number, c: V3, phase: number, sway = 1) => {
        withAnim(sway, phase, () => {
          const zb = zTop - 1.5 - hgt;
          pushFrustum(x, y, zTop - 1.5, r * 0.62, r * 0.62, 1.5, 8, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
          pushFrustum(x, y, zb + hgt * 0.5, r, r * 0.68, hgt * 0.5, 8, 0, c[0], c[1], c[2], 1, false);
          pushFrustum(x, y, zb, r * 0.68, r, hgt * 0.5, 8, 0, c[0], c[1], c[2], 1, false);
          pushFrustum(x, y, zb + hgt * 0.42, r * 1.03, r * 1.03, hgt * 0.16, 8, 0, 0.72, 0.14, 0.08, 1, false);
          pushFrustum(x, y, zb - 1.5, r * 0.62, r * 0.62, 1.5, 8, 0, NT_VERM[0], NT_VERM[1], NT_VERM[2]);
        });
      };
      /** Warm landing lantern post (gooseneck arm + chochin + floor pool). */
      const pushLanternPost = (x: number, y: number, z: number, phase: number) => {
        pushContactShadow(x, y, z, 8, 8);
        pushFrustum(x, y, z, 5, 4.5, 3, 8, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
        pushOBox(x, y, z + 3, 3.4, 3.4, 33, 0, NT_CHAR[0] * 1.6, NT_CHAR[1] * 1.6, NT_CHAR[2] * 1.6);
        pushStrut([x, y, z + 34], [x + 7, y, z + 34], 3, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
        pushChochin(x + 7, y, z + 33, 4.4, 10, NT_WARM, phase);
        pushGlowDecal(x + 7, y, z, 16, 16, k3(NT_WARM, 0.22));
      };
      /** Traditional stone toro (ishidoro, 36u): base, shaft, platform, glowing firebox, kasa roof, hoju. */
      const pushStoneToro = (x: number, y: number, z: number, phase: number) => {
        const G: V3 = [0.36, 0.35, 0.34];
        const Gd: V3 = [0.26, 0.25, 0.25];
        const rot = phase * Math.PI;
        pushContactShadow(x, y, z, 14, 14);
        pushFrustum(x, y, z, 8, 7, 3, 6, rot, Gd[0], Gd[1], Gd[2]);
        pushFrustum(x, y, z + 3, 3.2, 2.8, 12, 8, rot, G[0], G[1], G[2]);
        pushFrustum(x, y, z + 15, 4, 6.5, 3, 6, rot, Gd[0], Gd[1], Gd[2]);
        pushFrustum(x, y, z + 18, 4.6, 4.6, 7, 6, rot, NT_WARM[0] * 0.95, NT_WARM[1] * 0.95, NT_WARM[2] * 0.95, 1);
        for (let i = 0; i < 6; i++) {
          const a = rot + (i / 6) * Math.PI * 2;
          pushStrut([x + Math.cos(a) * 4.8, y + Math.sin(a) * 4.8, z + 18], [x + Math.cos(a) * 4.8, y + Math.sin(a) * 4.8, z + 25], 1.4, Gd[0], Gd[1], Gd[2]);
        }
        pushFrustum(x, y, z + 25, 9.5, 9.5, 1.2, 6, rot, G[0], G[1], G[2]);
        pushFrustum(x, y, z + 26.2, 9.5, 2, 6, 6, rot, Gd[0], Gd[1], Gd[2]);
        for (let i = 0; i < 6; i++) {
          const a = rot + (i / 6) * Math.PI * 2;
          pushStrut([x + Math.cos(a) * 9, y + Math.sin(a) * 9, z + 25.8], [x + Math.cos(a) * 10.6, y + Math.sin(a) * 10.6, z + 27.6], 1.6, G[0], G[1], G[2]);
        }
        pushFrustum(x, y, z + 32.2, 1.6, 2.2, 1.5, 8, 0, G[0], G[1], G[2]);
        pushOcta(x, y, z + 35, 1.8, 1.6, 0, G[0], G[1], G[2], 0);
        pushGlowDecal(x, y, z, 18, 18, k3(NT_WARM, 0.22));
      };
      /** Cool neon bollard: steel post, hot neon band, glowing cap (pink or cyan to match its light). */
      const pushNeonBollard = (x: number, y: number, z: number, c: V3) => {
        pushContactShadow(x, y, z, 10, 10);
        pushFrustum(x, y, z, 5.5, 5, 3, 8, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
        pushFrustum(x, y, z + 3, 4.5, 4.2, 9.5, 8, 0, NT_STEEL[0], NT_STEEL[1], NT_STEEL[2]);
        pushFrustum(x, y, z + 9, 4.8, 4.8, 2.5, 8, 0, c[0] * 0.9, c[1] * 0.9, c[2] * 0.9, 1);
        pushFrustum(x, y, z + 12.5, 4.4, 3, 1.5, 8, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
        pushFrustum(x, y, z + 14, 2.4, 2.4, 1, 8, 0, c[0], c[1], c[2], 1);
        pushGlowDecal(x, y, z, 10, 10, k3(c, 0.16));
      };
      /** Curved beam (kasagi): segmented hull lifting quadratically toward both upturned ends. */
      const pushCurvedBeam = (cx: number, cy: number, zc: number, bw: number, bd: number, bh: number, lift: number, c: V3, segs = 8) => {
        const hd = bd * 0.5;
        for (let i = 0; i < segs; i++) {
          const u0 = -1 + (2 * i) / segs;
          const u1 = -1 + (2 * (i + 1)) / segs;
          const xa = cx + u0 * bw * 0.5;
          const xb = cx + u1 * bw * 0.5;
          const za = zc + lift * u0 * u0;
          const zb = zc + lift * u1 * u1;
          pushHull8([
            [xa, cy - hd, za], [xb, cy - hd, zb], [xb, cy + hd, zb], [xa, cy + hd, za],
            [xa, cy - hd, za + bh], [xb, cy - hd, zb + bh], [xb, cy + hd, zb + bh], [xa, cy + hd, za + bh],
          ], c[0], c[1], c[2]);
        }
      };

      /** Canal footbridge (arched vermilion handrail + lantern at the apex) or rooftop sky-walk rails. */
      const pushTokyoBridgeCell = (x: number, y: number, wx0: number, wy0: number, wx1: number, wy1: number) => {
        const br = (bx: number, by: number) => bx >= 0 && by >= 0 && bx < cols && by < rows && bridges[by * cols + bx] === 1;
        const ch = (bx: number, by: number) => bx >= 0 && by >= 0 && bx < cols && by < rows && tiers[by * cols + bx] <= -2 && !br(bx, by);
        const canal = castle.stage === 'battlefield';
        const accent: V3 = canal ? NT_PINK : NT_CYAN;
        if (!br(x, y + 1)) {
          // Steel girder fascia + neon under-deck strip reflecting into the water / street haze
          pushMatQuad(wx0, wy1, wx1, wy1, -6, 0, 0.12, 0.11, 0.13, -1.0);
          const a = k3(accent, 0.75);
          pushMatQuad(wx0, wy1 + 0.15, wx1, wy1 + 0.15, -5, -2.5, a[0], a[1], a[2], -2.0);
        }
        const railCol = canal ? NT_VERM : NT_CHROME;
        const side = (alongX: boolean, c: number) => {
          let a = alongX ? x : y;
          let b = a;
          if (alongX) {
            while (br(a - 1, y)) a--;
            while (br(b + 1, y)) b++;
          } else {
            while (br(x, a - 1)) a--;
            while (br(x, b + 1)) b++;
          }
          const r0 = a * CASTLE_TILE;
          const r1 = (b + 1) * CASTLE_TILE;
          const len = Math.max(1, r1 - r0);
          const t0 = alongX ? wx0 : wy0;
          const t1 = alongX ? wx1 : wy1;
          const zr = (s: number) => 15 + (canal ? 6 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - r0) / len))) : 0);
          const P = (s: number, z: number): V3 => (alongX ? [s, c, z] : [c, s, z]);
          for (let k = 0; k < 2; k++) {
            const s0 = t0 + ((t1 - t0) * k) / 2;
            const s1 = t0 + ((t1 - t0) * (k + 1)) / 2;
            pushStrut(P(s0, zr(s0)), P(s1, zr(s1)), 3, railCol[0], railCol[1], railCol[2]);
            pushStrut(P(s0, zr(s0) * 0.5), P(s1, zr(s1) * 0.5), 1.4, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
          }
          const posts: number[] = [];
          for (let s = r0 + 2; s < r1 - 8; s += 16) posts.push(s);
          posts.push(r1 - 2);
          for (const s of posts) {
            if (s < t0 || s >= t1) continue;
            const p = P(s, 0);
            pushMatBox3D(p[0], p[1], 0, 3, 3, zr(s), NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
          }
          const sm = (t0 + t1) * 0.5;
          if (!canal) {
            // Sky-walk kick light running along the deck edge
            const p = P(sm, 0);
            const kc = k3(NT_CYAN, 0.7);
            pushMatBox3D(p[0], p[1], 0.3, alongX ? t1 - t0 : 1.2, alongX ? 1.2 : t1 - t0, 1, kc[0], kc[1], kc[2], true);
          } else {
            const mid = (r0 + r1) * 0.5;
            if (mid >= t0 && mid < t1) {
              const p = P(mid, 0);
              pushChochin(p[0], p[1], zr(mid) + 3 + 7, 3.2, 7, NT_WARM, vhOf(p[0], p[1]));
            }
          }
        };
        if (ch(x - 1, y)) side(false, wx0 + 1.5);
        if (ch(x + 1, y)) side(false, wx1 - 1.5);
        if (ch(x, y - 1)) side(true, wy0 + 1.5);
        if (ch(x, y + 1)) side(true, wy1 - 1.5);
      };

      /** Hero-scale Neon Tokyo props. Returns false for non-Tokyo kinds (legacy chain handles them). */
      const pushTokyoProp = (pr: (typeof props3d)[number]): boolean => {
        const z0 = pr.baseZ;
        const vh = vhOf(pr.x, pr.y);
        switch (pr.kind as string) {
          case 'torii_arch': {
            // 1:1 walk-through torii (128 x 80): tapered round hashira to 66u, nuki at 56u, curved
            // upturned kasagi at 72-80u, glyph signboard hanging at 40-53u, chochin hanging to ~38u
            const gw = 128;
            const gd = 14;
            const px = gw * 0.5 - 9;
            pushGlowDecal(pr.x, pr.y, z0, gw * 0.6, gd, k3(NT_WARM, 0.14));
            for (const sx of [-px, px]) {
              pushContactShadow(pr.x + sx, pr.y, z0, 14, 14);
              pushFrustum(pr.x + sx, pr.y, z0, 9, 8, 6, 8, 22.5 * DEG, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
              pushFrustum(pr.x + sx, pr.y, z0 + 6, 6.5, 5.5, 60, 12, 0, NT_VERM[0], NT_VERM[1], NT_VERM[2]);
              pushFrustum(pr.x + sx, pr.y, z0 + 6, 7, 7, 2.5, 12, 0, 0.62, 0.48, 0.2);
            }
            ntBox(pr.x, pr.y, z0 + 56, gw + 10, 6, 5, NT_VERM);
            ntBox(pr.x, pr.y, z0 + 61, 8, 5, 7, NT_CHAR);
            ntBox(pr.x, pr.y, z0 + 68, gw + 16, gd - 4, 4, NT_VERM);
            pushCurvedBeam(pr.x, pr.y, z0 + 72, gw + 26, gd, 3.5, 4, NT_VERM);
            pushCurvedBeam(pr.x, pr.y, z0 + 75.5, gw + 30, gd - 4, 2.5, 5, [0.2, 0.12, 0.12]);
            pushStrut([pr.x - 14, pr.y, z0 + 56], [pr.x - 14, pr.y, z0 + 53], 1, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            pushStrut([pr.x + 14, pr.y, z0 + 56], [pr.x + 14, pr.y, z0 + 53], 1, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            ntBox(pr.x, pr.y + 1, z0 + 40, 38, 4, 13, NT_CHAR);
            ntBox(pr.x, pr.y + 3.2, z0 + 41.5, 34, 0.8, 10, k3(NT_PINK, 0.85), true);
            for (let gi = 0; gi < 4; gi++) {
              const gx = pr.x - 12 + gi * 8;
              ntBox(gx, pr.y + 3.8, z0 + 43, 1.2, 0.6, 6.5, NT_WHITE, true);
              ntBox(gx, pr.y + 3.8, z0 + 47, 5, 0.6, 1.1, NT_WHITE, true);
              if (gi % 2 === 0) ntBox(gx + 1.2, pr.y + 3.8, z0 + 44.5, 3.5, 0.6, 1.1, NT_WHITE, true);
            }
            const hc = k3(NT_PINK, 0.14);
            pushHoloQuad([pr.x - 22, pr.y + 4.6, z0 + 38], [pr.x + 22, pr.y + 4.6, z0 + 38], [pr.x + 22, pr.y + 4.6, z0 + 56], [pr.x - 22, pr.y + 4.6, z0 + 56], hc[0], hc[1], hc[2]);
            for (const sx of [-gw * 0.3, gw * 0.3]) {
              pushStrut([pr.x + sx, pr.y, z0 + 56], [pr.x + sx, pr.y, z0 + 52], 0.8, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
              pushChochin(pr.x + sx, pr.y, z0 + 52, 4.4, 11, NT_LANTERN_RED, vh + sx * 0.01);
            }
            return true;
          }
          case 'vending_machine': {
            // 1:1 jihanki (20 x 14 x 32 ≈ 1.3 x 0.9 x 2.0 m): ivory/red chassis, backlit 3x5 drink
            // window at chest height, glowing canopy header, floor pool
            const vw = 20;
            const vd = 14;
            const vhh = 32;
            const fy = pr.y + vd * 0.5;
            const canopy = vh < 0.5 ? NT_CYAN : NT_PINK;
            pushGlowDecal(pr.x, fy + 4, z0, vw, 10, k3(canopy, 0.14));
            pushContactShadow(pr.x, pr.y, z0, vw, vd);
            ntBox(pr.x, pr.y, z0, vw + 1, vd + 1, 3, NT_CHAR);
            ntBox(pr.x, pr.y, z0 + 3, vw, vd, vhh - 7, NT_IVORY);
            ntBox(pr.x, pr.y, z0 + vhh * 0.62, vw + 0.4, vd + 0.4, 2, NT_VERM);
            ntBox(pr.x, fy + 0.4, z0 + 4, vw - 3, 1.2, 9, NT_VERM);
            ntBox(pr.x, fy + 0.9, z0 + 5, vw - 7, 1.2, 3, NT_CHAR);
            const wz = z0 + 14;
            const wh = 12.5;
            ntBox(pr.x, fy + 0.5, wz, vw - 2.5, 1.4, wh, NT_CHAR);
            ntBox(pr.x, fy + 1.0, wz + 0.8, vw - 4, 1.2, wh - 1.6, [0.7, 0.8, 0.88], true);
            const cans: V3[] = [NT_PINK, NT_CYAN, NT_GOLD, NT_WHITE, NT_LANTERN_RED];
            const cw = (vw - 4) / 5;
            const chh = (wh - 1.6) / 3;
            for (let r = 0; r < 3; r++) {
              for (let c = 0; c < 5; c++) {
                const cx = pr.x - (vw - 4) * 0.5 + (c + 0.5) * cw;
                const cz = wz + 1.2 + r * chh;
                ntBox(cx, fy + 1.8, cz, cw - 0.9, 0.9, chh - 1.3, k3(cans[(r * 2 + c) % 5], 0.92), true);
              }
            }
            ntBox(pr.x, pr.y + 1, z0 + vhh - 5, vw + 1.5, vd + 1.5, 4, k3(canopy, 0.85), true);
            ntBox(pr.x, pr.y + 1, z0 + vhh - 1, vw + 2, vd + 2, 1, NT_CHAR);
            const gc = k3(canopy, 0.1);
            pushHoloQuad([pr.x - vw * 0.5, fy + 3, wz], [pr.x + vw * 0.5, fy + 3, wz], [pr.x + vw * 0.5, fy + 3, wz + wh], [pr.x - vw * 0.5, fy + 3, wz + wh], gc[0], gc[1], gc[2]);
            return true;
          }
          case 'arcade_cab': {
            // 1:1 candy cab (18 x 22 x 32): control deck at waist (15u), leaning CRT 16-26u,
            // neon marquee 26-30u, coin door below
            const aw = 18;
            const ad = 22;
            const fy = pr.y + ad * 0.5;
            const scr = vh < 0.5 ? NT_CYAN : NT_PINK;
            const mq = vh < 0.5 ? NT_PINK : NT_GOLD;
            pushGlowDecal(pr.x, fy + 5, z0, aw, 12, k3(scr, 0.12));
            pushContactShadow(pr.x, pr.y, z0, aw, ad);
            ntBox(pr.x, pr.y, z0, aw + 1, ad + 1, 2, NT_CHAR);
            ntBox(pr.x, pr.y, z0 + 2, aw, ad, 11, NT_IVORY);
            ntBox(pr.x, fy + 0.4, z0 + 3, 7, 1, 5, NT_CHAR);
            ntBox(pr.x - 1.6, fy + 1, z0 + 5.5, 1.4, 0.6, 1.6, [1.0, 0.3, 0.2], true);
            ntBox(pr.x + 1.6, fy + 1, z0 + 5.5, 1.4, 0.6, 1.6, [1.0, 0.3, 0.2], true);
            pushTiltSlab(pr.x, fy - 4, z0 + 13, aw + 1, 8, 2, 12 * DEG, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            pushStrut([pr.x - 5, fy - 3, z0 + 15], [pr.x - 5, fy - 3, z0 + 17.5], 1.1, NT_CHROME[0], NT_CHROME[1], NT_CHROME[2]);
            pushOcta(pr.x - 5, fy - 3, z0 + 18.4, 1.5, 1.5, 0, 1.0, 0.22, 0.2, 1);
            const btn: V3[] = [NT_PINK, NT_CYAN, NT_GOLD];
            for (let i = 0; i < 3; i++) ntBox(pr.x + 1 + i * 3, fy - 2.6, z0 + 15, 2.2, 2.2, 1, btn[i], true);
            ntBox(pr.x, pr.y - 5, z0 + 13, aw, ad - 10, 15, NT_IVORY);
            ntBox(pr.x - aw * 0.5 + 1, fy - 7.5, z0 + 13, 2, 5, 15, NT_IVORY);
            ntBox(pr.x + aw * 0.5 - 1, fy - 7.5, z0 + 13, 2, 5, 15, NT_IVORY);
            pushTiltSlab(pr.x, fy - 5, z0 + 15.5, aw - 3, 2.5, 10, -18 * DEG, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            pushTiltSlab(pr.x, fy - 3.7, z0 + 16.5, aw - 6, 1, 8, -18 * DEG, 0, scr[0] * 0.85, scr[1] * 0.85, scr[2] * 0.85, 1);
            ntBox(pr.x, fy - 7, z0 + 26, aw, 4, 4, k3(mq, 0.9), true);
            ntBox(pr.x, pr.y - 3, z0 + 30, aw + 1, ad - 4, 1.5, NT_CHAR);
            const sc = k3(scr, 0.12);
            pushHoloQuad([pr.x - aw * 0.4, fy - 1, z0 + 16.5], [pr.x + aw * 0.4, fy - 1, z0 + 16.5], [pr.x + aw * 0.4, fy - 4, z0 + 25], [pr.x - aw * 0.4, fy - 4, z0 + 25], sc[0], sc[1], sc[2]);
            return true;
          }
          case 'street_lamp': {
            // 1:1 swan-neck streetlamp (64u ≈ 4.1 m): steel pole to 56u, neck to 64u, amber globe 52-58u
            const dir = vh < 0.5 ? 1 : -1;
            const gx = pr.x + 14 * dir;
            pushContactShadow(pr.x, pr.y, z0, 10, 10);
            pushFrustum(pr.x, pr.y, z0, 6, 5, 4, 8, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            pushFrustum(pr.x, pr.y, z0 + 4, 2.2, 1.8, 52, 8, 0, NT_STEEL[0], NT_STEEL[1], NT_STEEL[2]);
            pushFrustum(pr.x, pr.y, z0 + 22, 2.7, 2.7, 2.2, 8, 0, NT_CHROME[0], NT_CHROME[1], NT_CHROME[2]);
            const neck: V3[] = [[pr.x, pr.y, z0 + 55], [pr.x + 3 * dir, pr.y, z0 + 61], [pr.x + 9 * dir, pr.y, z0 + 64], [gx, pr.y, z0 + 61.5]];
            for (let i = 0; i < 3; i++) pushStrut(neck[i], neck[i + 1], 3, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            pushFrustum(gx, pr.y, z0 + 58, 6, 2, 3.5, 8, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            pushFrustum(gx, pr.y, z0 + 52, 2.5, 4.5, 3, 8, 0, NT_WARM[0], NT_WARM[1], NT_WARM[2], 1, false);
            pushFrustum(gx, pr.y, z0 + 55, 4.5, 3.8, 3, 8, 0, NT_WARM[0], NT_WARM[1], NT_WARM[2], 1, false);
            ntBox(pr.x - 3.5 * dir, pr.y, z0 + 30, 4, 1, 14, NT_VERM);
            pushGlowDecal(gx, pr.y, z0, 18, 18, k3(NT_WARM, 0.2));
            pushHoloTri([gx - 8, pr.y, z0 + 2], [gx + 8, pr.y, z0 + 2], [gx, pr.y, z0 + 52], 0.1, 0.06, 0.02);
            return true;
          }
          case 'yatai_stall': {
            // 1:1 stand-up ramen yatai (48 x 30, 44u ridge): counter top at 15u (≈1 m), posts to
            // 34u, eaves at 34u, ridge 42u, noren 22-34u (head height), chochin at the eave corners
            const sw = 48;
            const sd = 30;
            const fy = pr.y + sd * 0.5;
            pushGlowDecal(pr.x, fy + 4, z0, sw, 14, k3(NT_WARM, 0.2));
            pushContactShadow(pr.x, pr.y, z0, sw, sd);
            for (const s of [-1, 1]) {
              pushRing(pr.x + s * (sw * 0.5 + 1.5), pr.y + 3, z0 + 6.5, 6, 10, 3, 0, 90 * DEG, 0, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2], 0);
              ntBox(pr.x + s * (sw * 0.5 + 1.5), pr.y + 3, z0 + 4.5, 2, 4, 4, NT_TIMBER);
            }
            ntBox(pr.x, pr.y, z0 + 2, sw, sd, 11, NT_TIMBER);
            ntBox(pr.x, fy + 0.4, z0 + 3.5, sw - 8, 1, 7.5, NT_CREAM);
            ntBox(pr.x, fy + 1.0, z0 + 5.5, sw - 16, 0.8, 3.5, k3(NT_WARM, 0.9), true);
            for (let i = 0; i < 3; i++) ntBox(pr.x - 8 + i * 8, fy + 1.5, z0 + 6, 2, 0.5, 2.5, NT_VERM);
            ntBox(pr.x, pr.y + 2, z0 + 13, sw + 4, sd + 4, 2, [0.62, 0.42, 0.24]);
            for (let i = 0; i < 3; i++) pushFrustum(pr.x - 12 + i * 12, fy - 1, z0 + 15, 2, 3, 2, 8, 0, NT_IVORY[0], NT_IVORY[1], NT_IVORY[2]);
            for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
              ntBox(pr.x + sx * (sw * 0.5 - 2), pr.y + sy * (sd * 0.5 - 2), z0 + 15, 3, 3, 19, k3(NT_TIMBER, 0.8));
            }
            const ex0 = pr.x - sw * 0.5 - 5;
            const ex1 = pr.x + sw * 0.5 + 5;
            const zr = z0 + 42;
            const ze = z0 + 34;
            const yr = pr.y;
            const yeS = fy + 6;
            const yeN = pr.y - sd * 0.5 - 6;
            const roofC: V3 = [0.16, 0.18, 0.26];
            pushHull8([[ex0, yr, zr], [ex1, yr, zr], [ex1, yeS, ze], [ex0, yeS, ze],
              [ex0, yr, zr + 2.5], [ex1, yr, zr + 2.5], [ex1, yeS, ze + 2.5], [ex0, yeS, ze + 2.5]], roofC[0], roofC[1], roofC[2]);
            pushHull8([[ex0, yeN, ze], [ex1, yeN, ze], [ex1, yr, zr], [ex0, yr, zr],
              [ex0, yeN, ze + 2.5], [ex1, yeN, ze + 2.5], [ex1, yr, zr + 2.5], [ex0, yr, zr + 2.5]], roofC[0], roofC[1], roofC[2]);
            pushStrut([ex0, yr, zr + 2.5], [ex1, yr, zr + 2.5], 3, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            const nN = 5;
            const span = sw - 4;
            for (let i = 0; i < nN; i++) {
              const nx = pr.x - span * 0.5 + (i + 0.5) * (span / nN);
              ntBox(nx, yeS - 1.8, ze - 12, span / nN - 1.2, 0.8, 12, NT_VERM);
              ntBox(nx, yeS - 1.2, ze - 7, 2, 0.4, 2, NT_IVORY);
            }
            pushChochin(ex0 + 3, yeS - 1, ze - 0.5, 4, 9, NT_WARM, vh);
            pushChochin(ex1 - 3, yeS - 1, ze - 0.5, 4, 9, NT_WARM, vh + 0.37);
            pushHoloQuad([pr.x - 14, fy - 1, z0 + 17], [pr.x + 14, fy - 1, z0 + 17], [pr.x + 14, fy - 1, z0 + 27], [pr.x - 14, fy - 1, z0 + 27], 0.05, 0.045, 0.04);
            return true;
          }
          case 'neon_billboard': {
            // 1:1 cantilevered Shinjuku sign mast (112u ≈ 7 m): asymmetric leaning steel truss, sign box
            // 14 x 6 x 64 starting at 44u (well above head height), edge tubes, glyph strokes, halo
            const dir = vh < 0.5 ? 1 : -1;
            const mi = Math.floor(vh * 3) % 3;
            const main = NT_NEONS[mi];
            const edge = NT_NEONS[(mi + 1) % 3];
            const H = 112;
            pushContactShadow(pr.x, pr.y, z0, 18, 18);
            ntBox(pr.x, pr.y, z0, 18, 18, 6, NT_CHAR);
            const legs: Array<[number, number]> = [[-6, -6], [6, -6], [6, 6], [-6, 6]];
            const bot = (i: number): V3 => [pr.x + legs[i][0], pr.y + legs[i][1], z0 + 6];
            const top = (i: number): V3 => [pr.x + legs[i][0] * 0.6 + 3 * dir, pr.y + legs[i][1] * 0.6, z0 + H];
            for (let i = 0; i < 4; i++) pushStrut(bot(i), top(i), 3, NT_STEEL[0], NT_STEEL[1], NT_STEEL[2]);
            const L = (i: number, t: number) => vLerp(bot(i), top(i), t);
            const bc = k3(NT_STEEL, 0.8);
            for (let k = 0; k < 7; k++) {
              const ta = k / 7;
              const tb = (k + 1) / 7;
              pushStrut(L(3, ta), L(2, tb), 1.8, bc[0], bc[1], bc[2]);
              pushStrut(L(0, ta), L(3, tb), 1.8, bc[0], bc[1], bc[2]);
            }
            const signX = pr.x + 20 * dir;
            const sz0 = z0 + 44;
            const sh = 64;
            for (const az of [sz0 + 4, sz0 + sh - 4]) {
              pushStrut([pr.x + 4 * dir, pr.y, az], [signX, pr.y, az], 3, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            }
            ntBox(signX, pr.y, sz0, 14, 6, sh, NT_CHAR);
            ntBox(signX, pr.y + 3.2, sz0 + 2, 10, 0.8, sh - 4, k3(main, 0.88), true);
            const ec = k3(edge, 0.95);
            ntBox(signX - 6, pr.y + 3.4, sz0 + 1, 1.4, 1, sh - 2, ec, true);
            ntBox(signX + 6, pr.y + 3.4, sz0 + 1, 1.4, 1, sh - 2, ec, true);
            ntBox(signX, pr.y + 3.4, sz0 + 1, 13.4, 1, 1.4, ec, true);
            ntBox(signX, pr.y + 3.4, sz0 + sh - 2.4, 13.4, 1, 1.4, ec, true);
            const gN = Math.floor((sh - 8) / 10);
            for (let g = 0; g < gN; g++) {
              const gz = sz0 + 5 + g * 10;
              const hv = vhOf(signX + g * 1.7, pr.y + g * 3.1);
              ntBox(signX, pr.y + 4, gz + 3.5, 7, 0.6, 1.2, NT_WHITE, true);
              ntBox(signX - 1.5 + hv * 3, pr.y + 4, gz, 1.2, 0.6, 7, NT_WHITE, true);
              if (hv > 0.4) ntBox(signX + 1.5, pr.y + 4, gz + 0.5, 3, 0.6, 1.2, NT_WHITE, true);
            }
            const hc = k3(main, 0.16);
            pushHoloQuad([signX - 11, pr.y + 5, sz0 - 2], [signX + 11, pr.y + 5, sz0 - 2], [signX + 11, pr.y + 5, sz0 + sh + 2], [signX - 11, pr.y + 5, sz0 + sh + 2], hc[0], hc[1], hc[2]);
            ntBox(pr.x + 3 * dir, pr.y, z0 + H, 3, 3, 3, [0.95, 0.12, 0.1], true);
            pushGlowDecal(signX, pr.y + 6, z0, 16, 14, k3(main, 0.16));
            return true;
          }
          case 'chochin_lantern': {
            // Non-blocking: single hanging chochin or a sagging festival string of alternating lanterns
            const alongX = pr.w >= pr.d;
            const len = Math.max(pr.w, pr.d);
            const n = Math.max(1, Math.min(6, Math.round(len / 20)));
            const hook = z0 + Math.max(36, pr.h);
            pushGlowDecal(pr.x, pr.y, z0, Math.max(16, (alongX ? pr.w : 16) * 0.8), Math.max(16, (alongX ? 16 : pr.d) * 0.8), k3(NT_WARM, 0.1));
            if (n === 1) {
              pushStrut([pr.x, pr.y, hook + 6], [pr.x, pr.y, hook], 0.8, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
              pushChochin(pr.x, pr.y, hook, 4.4, 10, vh < 0.3 ? NT_LANTERN_RED : NT_WARM, vh);
              return true;
            }
            const P = (t: number): V3 => {
              const s = -len * 0.5 + len * t;
              const z = hook + 4 - 4 * Math.sin(Math.PI * t);
              return alongX ? [pr.x + s, pr.y, z] : [pr.x, pr.y + s, z];
            };
            for (let i = 0; i < 6; i++) pushStrut(P(i / 6), P((i + 1) / 6), 0.8, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
            for (let i = 0; i < n; i++) {
              const p = P((i + 0.5) / n);
              pushChochin(p[0], p[1], p[2], 3.6, 8, i % 2 === 0 ? NT_WARM : NT_LANTERN_RED, vh + i * 0.17);
            }
            return true;
          }
          case 'sakura_tree': {
            // 1:1 spreading Japanese cherry (24 x 24 trunk footprint): curved dark trunk, 5 wide primary
            // limbs + twigs, broad asymmetric umbrella canopy (~50u) of 12 flattened horizontal blossom
            // pads in 3 sakura pinks (upper tiers sway), warm trunk uplight, petal-strewn ground
            const bark: V3 = [0.16, 0.11, 0.1];
            const shades: V3[] = [[0.74, 0.38, 0.52], [0.93, 0.54, 0.69], [0.99, 0.77, 0.85]];
            const yaw = vh * Math.PI * 2;
            const lean = (vh - 0.5) * 6;
            // Canopy centre drifts with the lean for an asymmetric silhouette
            const ccx = pr.x + lean * 1.2;
            const ccy = pr.y + (vhOf(pr.y, pr.x) - 0.5) * 4;
            pushContactShadow(pr.x, pr.y, z0, 22, 22);
            pushHoloDisc(ccx, ccy + 2, z0 + 0.3, 36, 30, [0.1, 0.03, 0.06]);
            for (let i = 0; i < 12; i++) {
              const a = yaw + i * 2.4;
              const rr = 6 + 26 * vhOf(i * 3.3 + pr.x, pr.y + i);
              const px = ccx + Math.cos(a) * rr;
              const py = ccy + Math.sin(a) * rr * 0.85;
              const ca = Math.cos(a * 1.7);
              const sa = Math.sin(a * 1.7);
              pushFace4([px - ca, py - sa * 0.7, z0 + 0.3], [px + sa * 0.7, py - ca, z0 + 0.3], [px + ca, py + sa * 0.7, z0 + 0.3], [px - sa * 0.7, py + ca, z0 + 0.3], 0.7, 0.42, 0.52, 0);
            }
            pushFrustum(pr.x, pr.y, z0, 6, 4, 6, 8, vh, bark[0], bark[1], bark[2]);
            const T0: V3 = [pr.x, pr.y, z0 + 4];
            const T1: V3 = [pr.x + lean * 0.6, pr.y + 1, z0 + 20];
            const T2: V3 = [pr.x + lean * 0.9, pr.y, z0 + 31];
            pushStrut(T0, T1, 5.5, bark[0], bark[1], bark[2]);
            pushStrut(T1, T2, 4.5, bark[0], bark[1], bark[2]);
            // 5 wide primary limbs (+ a twig each) radiating out and up to the outer canopy ring
            const pad = (cx: number, cy: number, cz: number, r: number, c: V3, ph: number) => {
              pushFrustum(cx, cy, cz - r * 0.3, r * 0.72, r, r * 0.3, 9, ph * 3, c[0], c[1], c[2]);
              pushFrustum(cx, cy, cz, r, r * 0.58, r * 0.34, 9, ph * 3, c[0] * 1.04, c[1] * 1.04, c[2] * 1.04);
            };
            const outer: Array<[number, number, number]> = [];
            for (let i = 0; i < 7; i++) {
              const a = yaw + (i / 7) * Math.PI * 2 + (vhOf(pr.x + i, pr.y) - 0.5) * 0.5;
              const rad = 15 + 6 * vhOf(pr.x - i * 1.9, pr.y + i * 2.3);
              outer.push([ccx + Math.cos(a) * rad, ccy + Math.sin(a) * rad * 0.9, z0 + 42 + 5 * vhOf(i * 7.7, pr.x)]);
            }
            for (let i = 0; i < 5; i++) {
              const o = outer[(i * 3) % 7];
              const mid: V3 = [(T2[0] + o[0]) * 0.5, (T2[1] + o[1]) * 0.5, T2[2] + (o[2] - T2[2]) * 0.4];
              pushStrut(T2, mid, 3.4, bark[0], bark[1], bark[2]);
              pushStrut(mid, [o[0], o[1], o[2] - 3], 2.6, bark[0], bark[1], bark[2]);
              const twig: V3 = [o[0] + (o[0] - T2[0]) * 0.18, o[1] + (o[1] - T2[1]) * 0.18, o[2] + 1];
              pushStrut(mid, twig, 1.8, bark[0], bark[1], bark[2]);
            }
            // Lower outer ring (7 pads, darker undersides) — wide umbrella spread
            outer.forEach(([cx, cy, cz], i) => {
              const r = 9 + 2 * vhOf(cx, cy);
              pad(cx, cy, cz, r, shades[i % 2 === 0 ? 0 : 1], vh + i * 0.31);
            });
            // Upper tier (4 pads) + crown (1 pad) sway gently in the breeze
            for (let i = 0; i < 4; i++) {
              const a = yaw + 0.6 + (i / 4) * Math.PI * 2;
              const rad = 7 + 3 * vhOf(pr.x + i * 4.1, pr.y);
              const cx = ccx + Math.cos(a) * rad;
              const cy = ccy + Math.sin(a) * rad * 0.9;
              withAnim(1, vh + i * 0.17, () => pad(cx, cy, z0 + 51 + 3 * vhOf(i, pr.y), 10 + vhOf(cx, i), shades[1 + (i % 2)], vh + i));
            }
            withAnim(1, vh + 0.5, () => pad(ccx, ccy, z0 + 59, 8.5, shades[2], vh + 9));
            // Warm uplight washing the trunk
            ntBox(pr.x + 3, pr.y + 4, z0, 3, 2, 1.5, NT_WARM, true);
            pushHoloTri([pr.x - 6, pr.y + 3, z0 + 1], [pr.x + 6, pr.y + 3, z0 + 1], [pr.x + lean * 0.8, pr.y + 1, z0 + 38], 0.09, 0.05, 0.03);
            for (let i = 0; i < 5; i++) {
              const hv = vhOf(pr.x + i * 7.1, pr.y - i * 3.7);
              const mx = ccx + (hv - 0.5) * 56;
              const my = ccy + (vhOf(pr.y + i, pr.x) - 0.5) * 44;
              const mz = z0 + 10 + hv * 30;
              withAnim(2 + (i % 2), hv, () => {
                pushHoloQuad([mx - 1.2, my, mz], [mx + 0.4, my - 0.8, mz + 0.6], [mx + 1.2, my, mz + 1.3], [mx - 0.4, my + 0.8, mz + 0.7], 0.42, 0.13, 0.24);
              });
            }
            return true;
          }
          case 'shrine_hall': {
            // 1:1 Shinto main hall (112 x 44, ~64u): granite plinth + timber stair, cedar sanctuary with
            // glowing shoji doors, veranda posts, saisen-bako, shimenawa + shide, concave hipped
            // irimoya-style slate roof (124 x 54, eaves 36u, ridge 60u) with upturned corners, gold
            // katsuogi / chigi finials, twin red chochin and a warm amber floor glow
            const GRANITE: V3 = [0.3, 0.3, 0.32];
            const CEDAR: V3 = [0.42, 0.26, 0.15];
            const DARKWOOD: V3 = [0.2, 0.12, 0.08];
            const TIMBER: V3 = [0.5, 0.34, 0.2];
            const SLATE: V3 = [0.17, 0.18, 0.22];
            const GOLD: V3 = [0.86, 0.66, 0.24];
            const PAPER: V3 = [1.0, 0.82, 0.55];
            const yF = pr.y + 22;
            pushGlowDecal(pr.x, yF + 8, z0, 96, 28, k3(NT_WARM, 0.24));
            pushContactShadow(pr.x, pr.y, z0, 112, 44);
            // Plinth + timber entrance stair (3 steps out from the south face)
            ntBox(pr.x, pr.y, z0, 112, 44, 7, GRANITE);
            ntBox(pr.x, pr.y, z0 + 7, 113, 45, 1, [0.38, 0.37, 0.38]);
            for (let k = 0; k < 3; k++) ntBox(pr.x, yF + 5 - k * 2, z0, 28, 2, (k + 1) * 2.67, TIMBER);
            ntBox(pr.x - 14.5, yF + 3, z0, 1.6, 6, 10, DARKWOOD);
            ntBox(pr.x + 14.5, yF + 3, z0, 1.6, 6, 10, DARKWOOD);
            // Sanctuary body (96 x 32 x 30) + veranda deck
            ntBox(pr.x, pr.y - 2, z0 + 8, 96, 32, 30, CEDAR);
            ntBox(pr.x, pr.y + 18.5, z0 + 8, 104, 7, 1.2, TIMBER);
            // Glowing shoji doors (6 bays) with dark lattice
            const yD = pr.y + 14;
            for (let i = 0; i < 6; i++) {
              const cx = pr.x - 40 + i * 16;
              ntBox(cx, yD + 0.4, z0 + 10, 14, 0.8, 21, k3(PAPER, 0.85), true);
              for (const lx of [-3.5, 0, 3.5]) ntBox(cx + lx, yD + 1, z0 + 10, 0.8, 0.5, 21, DARKWOOD);
              for (const lz of [5, 10.5, 16]) ntBox(cx, yD + 1, z0 + 10 + lz, 14, 0.5, 0.8, DARKWOOD);
            }
            ntBox(pr.x, yD + 0.6, z0 + 31, 96, 1.2, 1.8, DARKWOOD);
            const hc = k3(NT_WARM, 0.1);
            pushHoloQuad([pr.x - 46, yD + 3, z0 + 9], [pr.x + 46, yD + 3, z0 + 9], [pr.x + 46, yD + 3, z0 + 30], [pr.x - 46, yD + 3, z0 + 30], hc[0], hc[1], hc[2]);
            // Veranda posts (front row) + back corner posts
            for (let i = 0; i < 7; i++) if (i !== 3) ntBox(pr.x - 48 + i * 16, pr.y + 20.5, z0 + 8, 3.2, 3.2, 28, DARKWOOD);
            ntBox(pr.x - 48, pr.y - 17, z0 + 8, 3.2, 3.2, 28, DARKWOOD);
            ntBox(pr.x + 48, pr.y - 17, z0 + 8, 3.2, 3.2, 28, DARKWOOD);
            ntBox(pr.x, pr.y + 20.5, z0 + 35, 100, 2.5, 2, DARKWOOD);
            // Saisen-bako offering box with slatted top + gold trim
            ntBox(pr.x, pr.y + 18.5, z0 + 9.2, 16, 6, 6.5, [0.45, 0.3, 0.17]);
            for (let i = 0; i < 5; i++) ntBox(pr.x - 6 + i * 3, pr.y + 18.5, z0 + 15.7, 1.2, 5.6, 0.8, DARKWOOD);
            ntBox(pr.x, pr.y + 21.6, z0 + 14, 16.4, 0.4, 1, GOLD);
            // Shimenawa (thick braided straw rope, sagging) + white shide zigzags
            const ropeY = pr.y + 21.8;
            const ropeZ = (t: number) => z0 + 33.5 - 3 * Math.sin(Math.PI * t);
            const ropeSegs = 8;
            for (let i = 0; i < ropeSegs; i++) {
              const ta = i / ropeSegs;
              const tb = (i + 1) / ropeSegs;
              const xa = pr.x - 36 + 72 * ta;
              const xb = pr.x - 36 + 72 * tb;
              pushStrut([xa, ropeY, ropeZ(ta)], [xb, ropeY, ropeZ(tb)], 3.2, 0.72, 0.62, 0.36);
              pushStrut([xa, ropeY + 0.8, ropeZ(ta) + (i % 2 ? 0.7 : -0.7)], [xb, ropeY + 0.8, ropeZ(tb) + (i % 2 ? -0.7 : 0.7)], 1.4, 0.6, 0.5, 0.28);
            }
            for (const sx of [-24, -8, 8, 24]) {
              const t = (sx + 36) / 72;
              const zr = ropeZ(t) - 1.8;
              for (let k = 0; k < 4; k++) ntBox(pr.x + sx + (k % 2 ? 0.9 : -0.9), ropeY + 1.4, zr - 2 - k * 2.1, 2, 0.4, 2, [0.92, 0.92, 0.9]);
            }
            // Concave hipped roof: rings shrink from the eave (124 x 54 @ 36u) to the ridge (@ 60u)
            const ZE = z0 + 36;
            const ZR = z0 + 60;
            const segs = 6;
            const ring = (t: number): [number, number, number] => [62 - 22 * t, 27 * (1 - t), ZE + (ZR - ZE) * Math.pow(t, 1.5)];
            for (let k = 0; k < segs; k++) {
              const [hx0, hy0, za] = ring(k / segs);
              const [hx1, hy1, zb] = ring((k + 1) / segs);
              const tint = k % 2 === 0 ? 1.0 : 0.88;
              const c = k3(SLATE, tint);
              const X = pr.x;
              const Y = pr.y;
              pushFace4([X - hx0, Y + hy0, za], [X + hx0, Y + hy0, za], [X + hx1, Y + hy1, zb], [X - hx1, Y + hy1, zb], c[0], c[1], c[2], 0);
              pushFace4([X + hx0, Y - hy0, za], [X - hx0, Y - hy0, za], [X - hx1, Y - hy1, zb], [X + hx1, Y - hy1, zb], c[0], c[1], c[2], 0);
              pushFace4([X + hx0, Y + hy0, za], [X + hx0, Y - hy0, za], [X + hx1, Y - hy1, zb], [X + hx1, Y + hy1, zb], c[0] * 0.92, c[1] * 0.92, c[2] * 0.92, 0);
              pushFace4([X - hx0, Y - hy0, za], [X - hx0, Y + hy0, za], [X - hx1, Y + hy1, zb], [X - hx1, Y - hy1, zb], c[0] * 0.92, c[1] * 0.92, c[2] * 0.92, 0);
            }
            // Eave fascia band + upturned corner eaves
            ntBox(pr.x, pr.y + 27 - 1, ZE - 2, 124, 2, 2, DARKWOOD);
            ntBox(pr.x, pr.y - 27 + 1, ZE - 2, 124, 2, 2, DARKWOOD);
            ntBox(pr.x - 61, pr.y, ZE - 2, 2, 54, 2, DARKWOOD);
            ntBox(pr.x + 61, pr.y, ZE - 2, 2, 54, 2, DARKWOOD);
            for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
              pushStrut([pr.x + sx * 60, pr.y + sy * 25.5, ZE], [pr.x + sx * 65, pr.y + sy * 29.5, ZE + 4], 2.6, SLATE[0], SLATE[1], SLATE[2]);
            }
            // Ridge beam + gold katsuogi logs + crossed chigi finials
            pushStrut([pr.x - 40, pr.y, ZR + 0.8], [pr.x + 40, pr.y, ZR + 0.8], 3.5, 0.12, 0.12, 0.15);
            for (let i = 0; i < 5; i++) {
              const kx = pr.x - 24 + i * 12;
              pushStrut([kx, pr.y - 4, ZR + 3], [kx, pr.y + 4, ZR + 3], 3, DARKWOOD[0], DARKWOOD[1], DARKWOOD[2]);
              ntBox(kx, pr.y + 4.4, ZR + 1.6, 3.2, 0.8, 2.8, GOLD);
              ntBox(kx, pr.y - 4.4, ZR + 1.6, 3.2, 0.8, 2.8, GOLD);
            }
            for (const sx of [-1, 1]) {
              const ex = pr.x + sx * 40;
              pushStrut([ex, pr.y - 3, ZR - 1], [ex + sx * 4, pr.y + 3, ZR + 9], 1.8, DARKWOOD[0], DARKWOOD[1], DARKWOOD[2]);
              pushStrut([ex, pr.y + 3, ZR - 1], [ex + sx * 4, pr.y - 3, ZR + 9], 1.8, DARKWOOD[0], DARKWOOD[1], DARKWOOD[2]);
              pushOcta(ex + sx * 4, pr.y + 3, ZR + 9.5, 1.3, 1.3, 0, GOLD[0], GOLD[1], GOLD[2], 0);
              pushOcta(ex + sx * 4, pr.y - 3, ZR + 9.5, 1.3, 1.3, 0, GOLD[0], GOLD[1], GOLD[2], 0);
            }
            // Twin red chochin flanking the entrance
            for (const sx of [-20, 20]) {
              pushStrut([pr.x + sx, pr.y + 24, ZE - 1], [pr.x + sx, pr.y + 24, ZE - 3], 0.8, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
              pushChochin(pr.x + sx, pr.y + 24, ZE - 3, 3.8, 9, NT_LANTERN_RED, vh + sx * 0.01);
            }
            return true;
          }
          case 'garden_planter': {
            // 1:1 raised planter (36 x 18 or 24 x 24, 18u body): board-formed concrete, cedar cap lip,
            // dark soil, rounded dark-emerald shrubs, swaying bamboo tufts, warm embedded uplight
            const sq = Math.abs(pr.w - pr.d) < 6;
            const alongY = !sq && pr.d > pr.w;
            const bw = sq ? 24 : alongY ? 18 : 36;
            const bd = sq ? 24 : alongY ? 36 : 18;
            // Shrine: warm dark-cedar timber planter; Plaza / Rooftop: board-formed concrete
            const CON: V3 = shrineStage ? [0.34, 0.21, 0.12] : [0.5, 0.48, 0.46];
            const CEDAR: V3 = shrineStage ? [0.26, 0.15, 0.08] : [0.5, 0.32, 0.2];
            const BOARD: V3 = shrineStage ? [0.22, 0.13, 0.07] : [0.36, 0.35, 0.34];
            const greens: V3[] = [[0.06, 0.18, 0.1], [0.08, 0.22, 0.12], [0.1, 0.28, 0.15]];
            pushContactShadow(pr.x, pr.y, z0, bw, bd);
            ntBox(pr.x, pr.y, z0, bw, bd, 14, CON);
            ntBox(pr.x, pr.y + bd * 0.5 + 0.1, z0 + 4.5, bw - 1, 0.3, 0.6, BOARD);
            ntBox(pr.x, pr.y + bd * 0.5 + 0.1, z0 + 9.5, bw - 1, 0.3, 0.6, BOARD);
            ntBox(pr.x, pr.y - bd * 0.5 + 1.25, z0 + 14, bw + 1, 2.5, 1.5, CEDAR);
            ntBox(pr.x, pr.y + bd * 0.5 - 1.25, z0 + 14, bw + 1, 2.5, 1.5, CEDAR);
            ntBox(pr.x - bw * 0.5 + 1.25, pr.y, z0 + 14, 2.5, bd - 4, 1.5, CEDAR);
            ntBox(pr.x + bw * 0.5 - 1.25, pr.y, z0 + 14, 2.5, bd - 4, 1.5, CEDAR);
            ntBox(pr.x, pr.y, z0 + 13.6, bw - 4, bd - 4, 1.2, [0.08, 0.06, 0.05]);
            const n = sq ? 4 : 5;
            const long = Math.max(bw, bd) - 8;
            for (let i = 0; i < n; i++) {
              const hv = vhOf(pr.x + i * 5.3, pr.y + i * 2.9);
              const t = sq ? [[-5, -5], [5, -4], [-4, 5], [5, 5]][i] : [-long * 0.5 + (i + 0.5) * (long / n), (hv - 0.5) * 4];
              const sx = sq ? pr.x + t[0] : alongY ? pr.x + t[1] : pr.x + t[0];
              const sy2 = sq ? pr.y + t[1] : alongY ? pr.y + t[0] : pr.y + t[1];
              const r = 4 + 2 * hv;
              const c = greens[i % 3];
              pushFrustum(sx, sy2, z0 + 14.5, r * 0.8, r, r * 0.6, 8, hv, c[0], c[1], c[2]);
              pushFrustum(sx, sy2, z0 + 14.5 + r * 0.6, r, r * 0.5, r * 0.7, 8, hv, c[0] * 1.1, c[1] * 1.1, c[2] * 1.1);
            }
            for (let i = 0; i < 3; i++) {
              const hv = vhOf(pr.x - i * 4.1, pr.y + i * 6.7);
              const bx = pr.x + (alongY ? (hv - 0.5) * 6 : (i - 1) * (bw * 0.28));
              const by = pr.y + (alongY ? (i - 1) * (bd * 0.28) : (hv - 0.5) * 6);
              const topZ = z0 + 30 + hv * 4;
              withAnim(1, hv, () => {
                pushStrut([bx, by, z0 + 14.5], [bx + (hv - 0.5) * 3, by, topZ], 1.6, 0.3, 0.5, 0.22);
                pushStrut([bx + 1.5, by + 1, z0 + 14.5], [bx + 2.5, by + 1, topZ - 5], 1.4, 0.26, 0.44, 0.2);
                pushOcta(bx + (hv - 0.5) * 3, by, topZ, 2.6, 1.6, hv * 3, 0.12, 0.32, 0.14, 0);
                pushOcta(bx + 2.5, by + 1, topZ - 5, 2.2, 1.4, hv * 5, 0.1, 0.28, 0.12, 0);
              });
            }
            const uc = k3(NT_WARM, 0.85);
            ntBox(pr.x, pr.y + bd * 0.5 + 0.4, z0 + 0.8, bw - 6, 1, 2.5, uc, true);
            pushGlowDecal(pr.x, pr.y + bd * 0.5 + 4, z0, bw, 10, k3(NT_WARM, 0.14));
            pushHoloTri([pr.x - bw * 0.4, pr.y + bd * 0.5 + 1, z0 + 3], [pr.x + bw * 0.4, pr.y + bd * 0.5 + 1, z0 + 3], [pr.x, pr.y + bd * 0.5 - 2, z0 + 24], 0.07, 0.045, 0.02);
            return true;
          }
          case 'neon_bollard': {
            pushNeonBollard(pr.x, pr.y, z0, vh < 0.5 ? NT_PINK : NT_CYAN);
            return true;
          }
          default:
            return false;
        }
      };

      /** Shinjuku skyline: amber→sakura→indigo sky, lit-window towers with vertical neon signs, motes. */
      const pushTokyoSkyline = (skirtZ: number) => {
        const skyX0 = -900;
        const skyX1 = w + 900;
        const skyY = -700;
        const skyAmber: V3 = [0.3, 0.13, 0.05];
        const skyPink: V3 = [0.24, 0.06, 0.2];
        const skyIndigo: V3 = [0.035, 0.025, 0.12];
        pushGradQuad([skyX0, skyY, skirtZ - 600], [skyX1, skyY, skirtZ - 600], [skyX1, skyY, 40], [skyX0, skyY, 40], skyAmber, skyPink, 1);
        pushGradQuad([skyX0, skyY, 40], [skyX1, skyY, 40], [skyX1, skyY, 700], [skyX0, skyY, 700], skyPink, skyIndigo, 1);
        const towerLift = Math.max(0, -81 - skirtZ);
        const tower = (tx: number, ty: number, tw: number, td: number, th: number) => {
          if (castle.stage === 'castle_hall' && tx + tw * 0.5 > w * 0.18 && tx - tw * 0.5 < w * 0.82 && ty - td * 0.5 < -40 && ty + td * 0.5 > -240) return;
          const seed = vhOf(tx * 0.37, ty * 0.91 + th);
          const x0 = tx - tw * 0.5;
          const x1 = tx + tw * 0.5;
          const y0 = ty - td * 0.5;
          const y1 = ty + td * 0.5;
          // Towers rise from the (deeper) skirt; lift keeps their crowns at the Pass 2 skyline height
          const zt = skirtZ + th + towerLift;
          // Band 3: distant curtain walls with real floor-height windows, dimmed back into the fog
          pushWallQuad(x0, y1, x1, y1, skirtZ, zt, 0.55, 0.5, 0.49, 3);
          pushWallQuad(x0, y0, x0, y1, skirtZ, zt, 0.36, 0.33, 0.36, 3);
          pushWallQuad(x1, y1, x1, y0, skirtZ, zt, 0.28, 0.26, 0.3, 3);
          pushFace4([x0, y0, zt], [x1, y0, zt], [x1, y1, zt], [x0, y1, zt], 0.06, 0.05, 0.08, 0);
          const crown = NT_NEONS[Math.floor(seed * 3) % 3];
          ntBox(tx, ty, zt - 2.5, tw + 1.5, td + 1.5, 2.5, k3(crown, 0.5), true);
          if (seed > 0.25) {
            const fr = seed * 7 - Math.floor(seed * 7);
            const sx = x0 + tw * (0.2 + 0.6 * fr);
            const sh = Math.min(th * 0.45, 70);
            ntBox(sx, y1 + 1.2, zt - 8 - sh, 4, 2.4, sh, k3(NT_NEONS[Math.floor(seed * 11) % 3], 0.7), true);
          }
          if (th > 150) ntBox(tx, ty, zt, 3, 3, 3, [0.9, 0.1, 0.08], true);
        };
        for (let ry = 36; ry < h; ry += 108) {
          const h1 = 68 + ((ry * 13) % 72);
          const h2 = 104 + ((ry * 17) % 88);
          // Flank towers pushed well clear of the arena fence so they read as distant megastructures
          tower(-200, ry, 72, 80, h1 + 20);
          tower(w + 200, ry + 24, 72, 80, h1 + 34);
          tower(-320, ry + 42, 96, 96, h2 + 30);
          tower(w + 320, ry + 10, 96, 96, h2 + 52);
        }
        for (const [rowY, rowStep, rowOff] of [[-220, 150, 0], [-400, 170, 65]] as const) {
          for (let rx = -200 + rowOff; rx < w + 200; rx += rowStep) {
            const hh = ((rx * 31 + rowY * 7) >>> 0) % 997;
            tower(rx, rowY, 60 + ((hh * 7) % 51), 60 + ((hh * 13) % 31), 140 + (hh % 121));
          }
        }
        // Drifting sakura petals (tilted pink quads) + warm lantern motes over canal & decks
        for (let i = 0; i < 52; i++) {
          const hx = vhOf(i * 13.37 + 1.1, i * 7.91 + 3.3);
          const hy = vhOf(i * 5.17 + 9.4, i * 11.23 + 0.7);
          const hz = vhOf(i * 3.71 + 4.2, i * 2.93 + 8.8);
          const mx = 24 + hx * (w - 48);
          const my = 24 + hy * (h - 48);
          const cz = cellZ(Math.floor(mx / CASTLE_TILE), Math.floor(my / CASTLE_TILE));
          // Over a deep drop, motes still float near deck height (never 200u down the shaft)
          const mz = cz <= chasmZ + 0.5 ? Math.max(chasmZ, -60) + 18 + hz * 36 : cz + 14 + hz * 34;
          const lanternMote = i % 4 === 0;
          withAnim(2 + (i % 2), hz, () => {
            if (lanternMote) {
              pushHoloQuad([mx - 1, my, mz - 1], [mx + 1, my, mz - 1], [mx + 1, my, mz + 1], [mx - 1, my, mz + 1], 0.42, 0.24, 0.08);
            } else {
              const a = hz * Math.PI;
              const ca = Math.cos(a) * 1.3;
              const sa = Math.sin(a) * 1.3;
              pushHoloQuad([mx - ca, my - sa, mz], [mx + sa * 0.5, my - ca * 0.5, mz + 0.6], [mx + ca, my + sa, mz + 1.4], [mx - sa * 0.5, my + ca * 0.5, mz + 0.8], 0.42, 0.13, 0.24);
            }
          });
        }
      };

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = y * cols + x;
          const t = tiers[idx];
          const isChasm = t <= -2;
          const wx0 = x * CASTLE_TILE;
          const wy0 = y * CASTLE_TILE;
          if (wx0 >= w || wy0 >= h) continue;
          const wx1 = Math.min(wx0 + CASTLE_TILE, w);
          const wy1 = Math.min(wy0 + CASTLE_TILE, h);
          const ramp = ramps[idx];

          if (ramp) {
            if (ramp.dir === 'N') {
              const hasSouth = y < rows - 1 && ramps[(y + 1) * cols + x]?.dir === 'N';
              const hasNorth = y > 0 && ramps[(y - 1) * cols + x]?.dir === 'N';
              const zMid = (ramp.from + 0.5 * (ramp.to - ramp.from)) * CASTLE_TIER_H;
              const zTop = hasSouth ? ramp.to * CASTLE_TIER_H : hasNorth ? zMid : ramp.to * CASTLE_TIER_H;
              const zBot = hasSouth ? zMid : ramp.from * CASTLE_TIER_H;
              pushFloorQuad(wx0, wy0, zTop, wx1, wy0, zTop, wx1, wy1, zBot, wx0, wy1, zBot, rampMatNS);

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
              pushFloorQuad(wx0, wy0, zN, wx1, wy0, zN, wx1, wy1, zS, wx0, wy1, zS, rampMatNS);

              if (x > 0 && ramps[y * cols + (x - 1)] === null) {
                pushRampSide(wx0, wy0, zN, wx0, wy1, zS, cellZ(x - 1, y), 0.72, 0.72, 0.8);
              }
              if (x < cols - 1 && ramps[y * cols + (x + 1)] === null) {
                pushRampSide(wx1, wy0, zN, wx1, wy1, zS, cellZ(x + 1, y), 0.72, 0.72, 0.8);
              }
            } else if (ramp.dir === 'W') {
              const zL = ramp.to * CASTLE_TIER_H;
              const zR = ramp.from * CASTLE_TIER_H;
              pushFloorQuad(wx0, wy0, zL, wx1, wy0, zR, wx1, wy1, zR, wx0, wy1, zL, rampMatEW);
              if (y > 0 && ramps[(y - 1) * cols + x] === null) {
                pushRampSide(wx0, wy0, zL, wx1, wy0, zR, cellZ(x, y - 1), 0.9, 0.9, 0.95);
              }
              if (y < rows - 1 && ramps[(y + 1) * cols + x] === null) {
                pushRampSide(wx0, wy1, zL, wx1, wy1, zR, cellZ(x, y + 1), 1.0, 0.98, 1.02);
              }
            } else {
              const zL = ramp.from * CASTLE_TIER_H;
              const zR = ramp.to * CASTLE_TIER_H;
              pushFloorQuad(wx0, wy0, zL, wx1, wy0, zR, wx1, wy1, zR, wx0, wy1, zL, rampMatEW);
              if (y > 0 && ramps[(y - 1) * cols + x] === null) {
                pushRampSide(wx0, wy0, zL, wx1, wy0, zR, cellZ(x, y - 1), 0.9, 0.9, 0.95);
              }
              if (y < rows - 1 && ramps[(y + 1) * cols + x] === null) {
                pushRampSide(wx0, wy1, zL, wx1, wy1, zR, cellZ(x, y + 1), 1.0, 0.98, 1.02);
              }
            }
          } else {
            const wz = isChasm ? chasmZ : t * CASTLE_TIER_H;
            pushFloorQuad(wx0, wy0, wz, wx1, wy0, wz, wx1, wy1, wz, wx0, wy1, wz, isChasm ? 3 : shrineMat(x, y));

            const zS = cellZ(x, y + 1);
            const zN = cellZ(x, y - 1);
            const zW = cellZ(x - 1, y);
            const zE = cellZ(x + 1, y);
            const isDirtBank = isEarthenBattlefield && y >= 3;
            const pushCliff = (
              cx0: number, cy0: number, cx1: number, cy1: number,
              zLow: number, zHigh: number, r: number, g: number, b: number,
            ) => {
              if (isDirtBank) {
                pushMatQuad(cx0, cy0, cx1, cy1, zLow, zHigh, r * 0.27, g * 0.20, b * 0.14, -1.0);
              } else if (isTokyo && castle.stage === 'castle_dungeon' && zLow <= chasmZ + 0.5 && zHigh - zLow > 26) {
                // Rooftop drop: 26u human-scale concrete plinth lip, then deep structural curtain wall
                pushWallQuad(cx0, cy0, cx1, cy1, zHigh - 26, zHigh, r, g, b, 0);
                pushWallQuad(cx0, cy0, cx1, cy1, zLow, zHigh - 26, r, g, b, 2);
              } else {
                pushWallQuad(cx0, cy0, cx1, cy1, zLow, zHigh, r, g, b);
              }
            };
            if (y < rows - 1 && ramps[(y + 1) * cols + x] === null && wz > zS) {
              pushCliff(wx0, wy1, wx1, wy1, zS, wz, 1.0, 0.98, 1.02);
            }
            if (y > 0 && ramps[(y - 1) * cols + x] === null && wz > zN) {
              pushCliff(wx1, wy0, wx0, wy0, zN, wz, 0.9, 0.9, 0.95);
            }
            if (x > 0 && ramps[y * cols + (x - 1)] === null && wz > zW) {
              pushCliff(wx0, wy0, wx0, wy1, zW, wz, 0.72, 0.72, 0.8);
            }
            if (x < cols - 1 && ramps[y * cols + (x + 1)] === null && wz > zE) {
              pushCliff(wx1, wy1, wx1, wy0, zE, wz, 0.72, 0.72, 0.8);
            }

            // Cyber Grid emissive floor rim lips along every walkable edge that drops away
            if (isCyber && !isChasm) {
              const lipW = 2.5;
              const lipH = 0.6;
              const edgeDrops = (nx: number, ny: number, nz: number): boolean => {
                if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return wz > chasmZ;
                const nIdx = ny * cols + nx;
                return ramps[nIdx] === null && bridges[nIdx] !== 1 && wz > nz + 0.5;
              };
              const tw = wx1 - wx0;
              const th = wy1 - wy0;
              if (edgeDrops(x, y + 1, zS)) pushMatBox3D(wx0 + tw * 0.5, wy1 - lipW * 0.5, wz, tw, lipW, lipH, 0.12, 0.62, 0.74, true);
              if (edgeDrops(x, y - 1, zN)) pushMatBox3D(wx0 + tw * 0.5, wy0 + lipW * 0.5, wz, tw, lipW, lipH, 0.12, 0.62, 0.74, true);
              if (edgeDrops(x - 1, y, zW)) pushMatBox3D(wx0 + lipW * 0.5, wy0 + th * 0.5, wz, lipW, th, lipH, 0.12, 0.62, 0.74, true);
              if (edgeDrops(x + 1, y, zE)) pushMatBox3D(wx1 - lipW * 0.5, wy0 + th * 0.5, wz, lipW, th, lipH, 0.12, 0.62, 0.74, true);
            } else if (isTokyo && !isChasm) {
              // Neon Tokyo: matte yellow tenji tactile curb on every drop edge + a hot neon fascia band
              // just below the lip where the edge falls into canal / street void (pink canal, cyan rooftop)
              const dropKind = (nx: number, ny: number, nz: number): number => {
                if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return wz > chasmZ ? 2 : 0;
                const nIdx = ny * cols + nx;
                if (ramps[nIdx] !== null || bridges[nIdx] === 1 || wz <= nz + 0.5) return 0;
                return nz <= chasmZ + 0.5 ? 2 : 1;
              };
              const tw = wx1 - wx0;
              const th = wy1 - wy0;
              const neonLip: V3 = castle.stage === 'castle_dungeon' ? [0.16, 0.7, 0.86] : [0.9, 0.3, 0.6];
              const sm = shrineMat(x, y);
              const tokyoLip = (cx: number, cy: number, bw: number, bd: number, ox: number, oy: number, kind: number) => {
                if (kind === 0) return;
                if (sm > 0) {
                  // Traditional dark-cedar veranda edge + vermilion lacquer fascia (no city tenji curb)
                  ntBox(cx, cy, wz, bw, bd, 1.2, SHRINE_CEDAR);
                  ntBox(cx + ox, cy + oy, wz - 3.5, bw + Math.abs(oy) * 0.4, bd + Math.abs(ox) * 0.4, 3, SHRINE_VERM);
                  if (sm < 0.3 && tiers[idx] >= 1) {
                    // Tamagaki post-and-rail fence just inside the dais edge (posts every 16u)
                    const alongEdgeX = bw > bd;
                    const inX = alongEdgeX ? 0 : -Math.sign(ox) * 2.5;
                    const inY = alongEdgeX ? -Math.sign(oy) * 2.5 : 0;
                    const len = alongEdgeX ? bw : bd;
                    const fx = cx + inX;
                    const fyy = cy + inY;
                    for (const o of [-len * 0.5 + 4, -len * 0.5 + 20]) {
                      ntBox(alongEdgeX ? fx + o : fx, alongEdgeX ? fyy : fyy + o, wz + 1.2, 2.4, 2.4, 11, SHRINE_VERM);
                      ntBox(alongEdgeX ? fx + o : fx, alongEdgeX ? fyy : fyy + o, wz + 12.2, 3, 3, 1, SHRINE_CEDAR);
                    }
                    ntBox(fx, fyy, wz + 6, alongEdgeX ? len : 1.4, alongEdgeX ? 1.4 : len, 1.2, SHRINE_VERM);
                    ntBox(fx, fyy, wz + 10.4, alongEdgeX ? len : 1.6, alongEdgeX ? 1.6 : len, 1.4, SHRINE_CEDAR);
                  }
                  return;
                }
                if (castle.stage === 'battlefield') {
                  // Stage 1 Shrine koi pond outer edges use traditional dark cedar & stone coping (no yellow street tenji)
                  ntBox(cx, cy, wz, bw, bd, 1.0, SHRINE_CEDAR);
                  if (kind === 2) {
                    ntBox(cx + ox, cy + oy, wz - 3.5, bw + Math.abs(oy) * 0.4, bd + Math.abs(ox) * 0.4, 2.5, SHRINE_VERM);
                  }
                  return;
                }
                pushMatBox3D(cx, cy, wz, bw, bd, 0.8, 0.78, 0.62, 0.14);
                if (kind === 2) {
                  pushMatBox3D(cx + ox, cy + oy, wz - 4, bw + Math.abs(oy) * 0.4, bd + Math.abs(ox) * 0.4, 2.5, neonLip[0], neonLip[1], neonLip[2], true);
                }
              };
              tokyoLip(wx0 + tw * 0.5, wy1 - 1.25, tw, 2.5, 0, 0.4, dropKind(x, y + 1, zS));
              tokyoLip(wx0 + tw * 0.5, wy0 + 1.25, tw, 2.5, 0, -0.4, dropKind(x, y - 1, zN));
              tokyoLip(wx0 + 1.25, wy0 + th * 0.5, 2.5, th, -0.4, 0, dropKind(x - 1, y, zW));
              tokyoLip(wx1 - 1.25, wy0 + th * 0.5, 2.5, th, 0.4, 0, dropKind(x + 1, y, zE));
              if (sm > 0.3) {
                // Dark cedar border curbs framing the raked gravel courtyard
                const curbTo = (nx: number, ny: number): boolean => {
                  if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return false;
                  const ni = ny * cols + nx;
                  return tiers[ni] === tiers[idx] && bridges[ni] !== 1 && ramps[ni] === null && shrineMat(nx, ny) < 0.3;
                };
                if (curbTo(x, y + 1)) ntBox(wx0 + tw * 0.5, wy1 - 1.25, wz, tw, 2.5, 1.5, SHRINE_CEDAR);
                if (curbTo(x, y - 1)) ntBox(wx0 + tw * 0.5, wy0 + 1.25, wz, tw, 2.5, 1.5, SHRINE_CEDAR);
                if (curbTo(x - 1, y)) ntBox(wx0 + 1.25, wy0 + th * 0.5, wz, 2.5, th, 1.5, SHRINE_CEDAR);
                if (curbTo(x + 1, y)) ntBox(wx1 - 1.25, wy0 + th * 0.5, wz, 2.5, th, 1.5, SHRINE_CEDAR);
              }
            }
          }

          // Cyber Grid amber ramp-entrance lips (stairs read as interactive entrances)
          if (isCyber && ramp) {
            const zHi = ramp.to * CASTLE_TIER_H;
            const nextSame = (nx: number, ny: number): boolean =>
              nx >= 0 && ny >= 0 && nx < cols && ny < rows && ramps[ny * cols + nx]?.dir === ramp.dir;
            const tw = wx1 - wx0;
            const th = wy1 - wy0;
            if (ramp.dir === 'N' && !nextSame(x, y - 1)) pushMatBox3D(wx0 + tw * 0.5, wy0 + 1.25, zHi, tw, 2.5, 0.6, 0.85, 0.52, 0.14, true);
            else if (ramp.dir === 'S' && !nextSame(x, y + 1)) pushMatBox3D(wx0 + tw * 0.5, wy1 - 1.25, zHi, tw, 2.5, 0.6, 0.85, 0.52, 0.14, true);
            else if (ramp.dir === 'W' && !nextSame(x - 1, y)) pushMatBox3D(wx0 + 1.25, wy0 + th * 0.5, zHi, 2.5, th, 0.6, 0.85, 0.52, 0.14, true);
            else if (ramp.dir === 'E' && !nextSame(x + 1, y)) pushMatBox3D(wx1 - 1.25, wy0 + th * 0.5, zHi, 2.5, th, 0.6, 0.85, 0.52, 0.14, true);
          } else if (isTokyo && ramp) {
            // Subway-stair landing: yellow tenji nosing bar + warm amber under-lip edge light
            const zHi = ramp.to * CASTLE_TIER_H;
            const nextSame = (nx: number, ny: number): boolean =>
              nx >= 0 && ny >= 0 && nx < cols && ny < rows && ramps[ny * cols + nx]?.dir === ramp.dir;
            const tw = wx1 - wx0;
            const th = wy1 - wy0;
            const nose = (cx: number, cy: number, bw: number, bd: number) => {
              if (shrineStage) {
                // Shrine dais stair: dark cedar nosing beam with a vermilion riser band (no tenji stripe)
                ntBox(cx, cy, zHi, bw, bd, 1, SHRINE_CEDAR);
                ntBox(cx, cy, zHi - 2.5, bw * 0.98, bd * 0.98, 1.6, SHRINE_VERM);
                return;
              }
              pushMatBox3D(cx, cy, zHi, bw, bd, 0.7, 0.8, 0.64, 0.14);
              pushMatBox3D(cx, cy, zHi - 1.6, bw * 0.98, bd * 0.98, 1.2, 0.95, 0.6, 0.22, true);
            };
            if (ramp.dir === 'N' && !nextSame(x, y - 1)) nose(wx0 + tw * 0.5, wy0 + 1.25, tw, 2.5);
            else if (ramp.dir === 'S' && !nextSame(x, y + 1)) nose(wx0 + tw * 0.5, wy1 - 1.25, tw, 2.5);
            else if (ramp.dir === 'W' && !nextSame(x - 1, y)) nose(wx0 + 1.25, wy0 + th * 0.5, 2.5, th);
            else if (ramp.dir === 'E' && !nextSame(x + 1, y)) nose(wx1 - 1.25, wy0 + th * 0.5, 2.5, th);
          }

          // Solid continuous bridge deck + side-only railings (never across walking entrances!)
          if (bridges[idx] === 1) {
            // Cyber bridge orientation encoded in the mat (2.25 = E-W, 2.75 = N-S) for chevron flow
            let bridgeMat = 2;
            if (isCyber || isTokyo) {
              const ew = (x > 0 && bridges[y * cols + (x - 1)] === 1) || (x < cols - 1 && bridges[y * cols + (x + 1)] === 1);
              const nsb = (y > 0 && bridges[(y - 1) * cols + x] === 1) || (y < rows - 1 && bridges[(y + 1) * cols + x] === 1);
              bridgeMat = nsb && !ew ? 2.75 : 2.25;
            }
            pushFloorQuad(wx0, wy0, 0, wx1, wy0, 0, wx1, wy1, 0, wx0, wy1, 0, bridgeMat);
            if (isCyber) {
              // Smoked-glass light-bridge: dark slate undercut face + emissive side rails over the void only
              const hasBridgeW = x > 0 && bridges[y * cols + (x - 1)] === 1;
              const hasBridgeE = x < cols - 1 && bridges[y * cols + (x + 1)] === 1;
              const hasBridgeN = y > 0 && bridges[(y - 1) * cols + x] === 1;
              const hasBridgeS = y < rows - 1 && bridges[(y + 1) * cols + x] === 1;
              const isChasmW = x > 0 && tiers[y * cols + (x - 1)] <= -2 && !hasBridgeW;
              const isChasmE = x < cols - 1 && tiers[y * cols + (x + 1)] <= -2 && !hasBridgeE;
              const isChasmN = y > 0 && tiers[(y - 1) * cols + x] <= -2 && !hasBridgeN;
              const isChasmS = y < rows - 1 && tiers[(y + 1) * cols + x] <= -2 && !hasBridgeS;
              if (!hasBridgeS) {
                // Thin glass deck edge + additive hard-light sheet fading down into the void
                pushMatQuad(wx0, wy1, wx1, wy1, -2.5, 0, 0.2, 0.26, 0.32, -1.0);
                pushHoloGradQuad([wx0, wy1 + 0.2, -2.5], [wx1, wy1 + 0.2, -2.5], [wx1, wy1 + 0.2, chasmZ + 20], [wx0, wy1 + 0.2, chasmZ + 20],
                  [0.04, 0.18, 0.22], [0, 0, 0]);
              }
              const tw = wx1 - wx0;
              const th = wy1 - wy0;
              const rail = (cx: number, cy: number, bw: number, bd: number) => {
                pushMatBox3D(cx, cy, 0, bw, bd, 3, 0.08, 0.1, 0.14);
                pushMatBox3D(cx, cy, 3, bw, bd, 1.2, 0.14, 0.78, 0.92, true);
              };
              if (isChasmW) rail(wx0 + 1.5, wy0 + th * 0.5, 3, th);
              if (isChasmE) rail(wx1 - 1.5, wy0 + th * 0.5, 3, th);
              if (isChasmN) rail(wx0 + tw * 0.5, wy0 + 1.5, tw, 3);
              if (isChasmS) rail(wx0 + tw * 0.5, wy1 - 1.5, tw, 3);
            } else if (isTokyo) {
              pushTokyoBridgeCell(x, y, wx0, wy0, wx1, wy1);
            } else if (isBattlefield) {
              pushMatQuad(wx0, wy1, wx1, wy1, -10, 0, 0.30, 0.19, 0.11, -1.0);
              const hasBridgeW = x > 0 && bridges[y * cols + (x - 1)] === 1;
              const hasBridgeE = x < cols - 1 && bridges[y * cols + (x + 1)] === 1;
              const hasBridgeN = y > 0 && bridges[(y - 1) * cols + x] === 1;
              const hasBridgeS = y < rows - 1 && bridges[(y + 1) * cols + x] === 1;
              const isChasmW = x > 0 && tiers[y * cols + (x - 1)] <= -2 && !hasBridgeW;
              const isChasmE = x < cols - 1 && tiers[y * cols + (x + 1)] <= -2 && !hasBridgeE;
              const isChasmN = y > 0 && tiers[(y - 1) * cols + x] <= -2 && !hasBridgeN;
              const isChasmS = y < rows - 1 && tiers[(y + 1) * cols + x] <= -2 && !hasBridgeS;
              if (isChasmW) pushMatBox3D(wx0 + 2.5, wy0 + 16, 0, 5, CASTLE_TILE, 8, 0.34, 0.22, 0.12);
              if (isChasmE) pushMatBox3D(wx1 - 2.5, wy0 + 16, 0, 5, CASTLE_TILE, 8, 0.34, 0.22, 0.12);
              if (isChasmN) pushMatBox3D(wx0 + 16, wy0 + 2.5, 0, CASTLE_TILE, 5, 8, 0.34, 0.22, 0.12);
              if (isChasmS) pushMatBox3D(wx0 + 16, wy1 - 2.5, 0, CASTLE_TILE, 5, 8, 0.34, 0.22, 0.12);
            } else {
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
      }

      // ======================================================================================
      // NEON TOKYO one-off landmarks (world-placed geometry — NEVER baked into the repeating tile)
      // ======================================================================================
      if (isTokyo) {
        const isWalk = (cx: number, cy: number) =>
          cx >= 0 && cy >= 0 && cx < cols && cy < rows && tiers[cy * cols + cx] >= 0 && bridges[cy * cols + cx] !== 1;
        /** Flat painted decal rectangle hugging a floor at z (matte, lit like the floor). */
        const decal = (x0: number, y0: number, x1: number, y1: number, z: number, c: V3) =>
          pushFace4([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c[0], c[1], c[2], 0);
        const landmarkCells = new Set<number>();

        // (a) Helipad: citadel climax only, on the central raised pad holding spawn
        const pcx = Math.floor(576 / CASTLE_TILE);
        const pcy = Math.floor(416 / CASTLE_TILE);
        const padTier = tiers[pcy * cols + pcx];
        // Helipad: ONE per Stage 3 rooftop, on the spawn platform when it is >= 6x6 flat tiles
        if (castle.stage === 'castle_dungeon' && padTier >= 0) {
          const onPad = (cx: number, cy: number) =>
            cx >= 0 && cy >= 0 && cx < cols && cy < rows && tiers[cy * cols + cx] === padTier && ramps[cy * cols + cx] === null;
          let ax = pcx;
          let bx = pcx;
          let ay = pcy;
          let by = pcy;
          while (onPad(ax - 1, pcy)) ax--;
          while (onPad(bx + 1, pcy)) bx++;
          while (onPad(pcx, ay - 1)) ay--;
          while (onPad(pcx, by + 1)) by++;
          const px0 = ax * CASTLE_TILE;
          const px1 = (bx + 1) * CASTLE_TILE;
          const py0 = ay * CASTLE_TILE;
          const py1 = (by + 1) * CASTLE_TILE;
          const hcx = (px0 + px1) * 0.5;
          const hcy = (py0 + py1) * 0.5;
          const pz = padTier * CASTLE_TIER_H + 0.25;
          const rOut = Math.min(112, Math.min(px1 - px0, py1 - py0) * 0.5 - 18);
          if (rOut > 40 && bx - ax + 1 >= 6 && by - ay + 1 >= 6) {
            // Worn-white touchdown ring (48 segments, per-segment wear tone, 2 scuffed gaps)
            const ringW = 7;
            const segs = 48;
            for (let i = 0; i < segs; i++) {
              const wear = vhOf(i * 3.1, 7.7);
              if (wear > 0.95) continue;
              const a0 = (i / segs) * Math.PI * 2;
              const a1 = ((i + 1) / segs) * Math.PI * 2;
              const ri = rOut - ringW;
              const k = 0.52 + 0.1 * wear;
              pushFace4(
                [hcx + Math.cos(a0) * ri, hcy + Math.sin(a0) * ri, pz],
                [hcx + Math.cos(a1) * ri, hcy + Math.sin(a1) * ri, pz],
                [hcx + Math.cos(a1) * rOut, hcy + Math.sin(a1) * rOut, pz],
                [hcx + Math.cos(a0) * rOut, hcy + Math.sin(a0) * rOut, pz],
                k, k, k * 1.03, 0,
              );
            }
            // Giant H
            const hH = rOut * 1.1;
            const hW = rOut * 0.78;
            const post = Math.max(10, rOut * 0.16);
            const hc: V3 = [0.6, 0.6, 0.62];
            decal(hcx - hW * 0.5, hcy - hH * 0.5, hcx - hW * 0.5 + post, hcy + hH * 0.5, pz + 0.05, hc);
            decal(hcx + hW * 0.5 - post, hcy - hH * 0.5, hcx + hW * 0.5, hcy + hH * 0.5, pz + 0.05, hc);
            decal(hcx - hW * 0.5 + post, hcy - post * 0.5, hcx + hW * 0.5 - post, hcy + post * 0.5, pz + 0.05, hc);
            // Dashed yellow TLOF outline inset 10u from the pad edge
            const yc: V3 = [0.72, 0.56, 0.12];
            const ix0 = px0 + 10;
            const ix1 = px1 - 10;
            const iy0 = py0 + 10;
            const iy1 = py1 - 10;
            for (let sx = ix0; sx < ix1; sx += 24) {
              const ex = Math.min(ix1, sx + 16);
              decal(sx, iy0, ex, iy0 + 3, pz, yc);
              decal(sx, iy1 - 3, ex, iy1, pz, yc);
            }
            for (let sy = iy0; sy < iy1; sy += 24) {
              const ey = Math.min(iy1, sy + 16);
              decal(ix0, sy, ix0 + 3, ey, pz, yc);
              decal(ix1 - 3, sy, ix1, ey, pz, yc);
            }
            // 16 flush perimeter edge lights alternating green / amber
            const studs: Array<[number, number]> = [];
            for (let i = 0; i < 5; i++) {
              const t = i / 4;
              studs.push([ix0 + (ix1 - ix0) * t, iy0 - 4], [ix0 + (ix1 - ix0) * t, iy1 + 4]);
            }
            for (let i = 1; i < 4; i++) {
              const t = i / 4;
              studs.push([ix0 - 4, iy0 + (iy1 - iy0) * t], [ix1 + 4, iy0 + (iy1 - iy0) * t]);
            }
            studs.forEach(([sx, sy], i) => {
              const c: V3 = i % 2 === 0 ? [0.2, 0.95, 0.42] : [1.0, 0.66, 0.2];
              ntBox(sx, sy, pz - 0.25, 3.2, 3.2, 1.2, c, true);
            });
            for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) landmarkCells.add(y * cols + x);
          }
        }

        // (b) Zebra crosswalks: ONLY on the land rows where canal footbridges touch down
        if (castle.stage === 'battlefield') {
          const br = (bx: number, by: number) => bx >= 0 && by >= 0 && bx < cols && by < rows && bridges[by * cols + bx] === 1;
          type Landing = { x: number; y: number; dx: number; dy: number };
          const landings: Landing[] = [];
          for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
              if (!br(x, y)) continue;
              for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
                const lx = x + dx;
                const ly = y + dy;
                // Bridge must run along this axis (bridge cell continues on the opposite side)
                if (!br(x - dx, y - dy)) continue;
                if (!isWalk(lx, ly) || ramps[ly * cols + lx] !== null) continue;
                landings.push({ x: lx, y: ly, dx, dy });
              }
            }
          }
          // Group contiguous landing cells (same row/col + direction) into crosswalk spans
          const used = new Set<string>();
          let crosswalks = 0;
          for (const l of landings) {
            const key = `${l.x},${l.y},${l.dx},${l.dy}`;
            if (used.has(key) || crosswalks >= 6) continue;
            const alongX = l.dy !== 0; // N/S landing => span runs along x
            const has = (x: number, y: number) => landings.some((m) => m.x === x && m.y === y && m.dx === l.dx && m.dy === l.dy);
            let a = alongX ? l.x : l.y;
            let b = a;
            while (alongX ? has(a - 1, l.y) : has(l.x, a - 1)) a--;
            while (alongX ? has(b + 1, l.y) : has(l.x, b + 1)) b++;
            for (let k = a; k <= b; k++) used.add(alongX ? `${k},${l.y},${l.dx},${l.dy}` : `${l.x},${k},${l.dx},${l.dy}`);
            crosswalks++;
            // 2 land cells outward from the bridge (the second only if still walkable at the same height)
            const z = cellZ(l.x, l.y) + 0.22;
            const depthCells = isWalk(l.x + l.dx, l.y + l.dy) && cellZ(l.x + l.dx, l.y + l.dy) === cellZ(l.x, l.y) ? 2 : 1;
            const s0 = a * CASTLE_TILE + 4;
            const s1 = (b + 1) * CASTLE_TILE - 4;
            // Outward extent along the travel axis
            const nearEdge = alongX ? (l.dy < 0 ? (l.y + 1) * CASTLE_TILE : l.y * CASTLE_TILE) : (l.dx < 0 ? (l.x + 1) * CASTLE_TILE : l.x * CASTLE_TILE);
            const dir = alongX ? l.dy : l.dx;
            const span = depthCells * CASTLE_TILE - 6;
            void span;
            // Shrine bridge landing: 3 warm dark-cedar threshold boards (never a city zebra crossing)
            for (let k = 0; k < 3; k++) {
              const tc = nearEdge + dir * (1 + k * 7 + 3);
              const tone = 0.85 + 0.2 * vhOf(tc, s0 + k);
              const c = k3(SHRINE_CEDAR, tone);
              const zz = z - 0.22;
              if (alongX) ntBox((s0 + s1) * 0.5, tc, zz, s1 - s0, 6, 0.6, c);
              else ntBox(tc, (s0 + s1) * 0.5, zz, 6, s1 - s0, 0.6, c);
            }
            for (let k = a; k <= b; k++) {
              for (let d = 0; d < depthCells; d++) {
                const cx = alongX ? k : l.x + l.dx * d;
                const cy = alongX ? l.y + l.dy * d : k;
                landmarkCells.add(cy * cols + cx);
              }
            }
          }

          // (c) At most 3 cast-iron manholes on open promenade, clear of everything
          const clearOf = (wx: number, wy: number) => {
            for (const pr of props3d) if (Math.abs(pr.x - wx) < pr.w * 0.5 + 30 && Math.abs(pr.y - wy) < pr.d * 0.5 + 30) return false;
            for (const b of braziers) if (Math.hypot(b.x - wx, b.y - wy) < 48) return false;
            for (const p of pillars) if (Math.abs(p.x - wx) < p.w * 0.5 + 24 && Math.abs(p.y - wy) < p.d * 0.5 + 24) return false;
            return true;
          };
          const cands: Array<{ x: number; y: number; k: number }> = [];
          for (let y = 2; y < rows - 2; y++) {
            for (let x = 2; x < cols - 2; x++) {
              let ok = true;
              for (let oy = -2; oy <= 2 && ok; oy++) {
                for (let ox = -2; ox <= 2 && ok; ox++) {
                  const ni = (y + oy) * cols + (x + ox);
                  if (!isWalk(x + ox, y + oy) || ramps[ni] !== null || landmarkCells.has(ni) || shrineMat(x + ox, y + oy) > 0) ok = false;
                  else if (tiers[ni] !== tiers[y * cols + x]) ok = false;
                }
              }
              if (!ok || (x === pcx && y === pcy)) continue;
              const wx = (x + 0.5) * CASTLE_TILE;
              const wy = (y + 0.5) * CASTLE_TILE;
              if (!clearOf(wx, wy)) continue;
              cands.push({ x, y, k: vhOf(x * 1.3 + 0.5, y * 2.7 + 0.25) });
            }
          }
          cands.sort((p, q) => p.k - q.k);
          const picked: Array<{ x: number; y: number }> = [];
          for (const c of cands) {
            if (picked.length >= 3) break;
            if (picked.some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < 7)) continue;
            picked.push(c);
          }
          for (const m of picked) {
            const wx = (m.x + 0.5) * CASTLE_TILE;
            const wy = (m.y + 0.5) * CASTLE_TILE;
            const z = cellZ(m.x, m.y);
            // 1:1 manhole (r = 6u ≈ 0.8 m across)
            pushFrustum(wx, wy, z, 6, 6, 0.3, 14, 0, 0.2, 0.2, 0.24);
            pushFrustum(wx, wy, z + 0.3, 5, 5, 0.15, 14, 0, 0.1, 0.1, 0.13);
            decal(wx - 4.3, wy - 0.6, wx + 4.3, wy + 0.6, z + 0.5, [0.2, 0.2, 0.24]);
            decal(wx - 0.6, wy - 4.3, wx + 0.6, wy + 4.3, z + 0.5, [0.2, 0.2, 0.24]);
            decal(wx - 3, wy - 3, wx - 2, wy + 3, z + 0.5, [0.17, 0.17, 0.2]);
            decal(wx + 2, wy - 3, wx + 3, wy + 3, z + 0.5, [0.17, 0.17, 0.2]);
          }
        }
      }

      // True 3D WebGL Stone Battlement Towers & Columns (or sleek Tron monoliths in cyber_grid)
      for (const p of pillars) {
        if (isCyber) {
          // Graphite monolith (lit bevel cap + catch-light edge) anchored by a contact shadow
          pushContactShadow(p.x, p.y, p.baseZ, p.w, p.d);
          pushCyberHW(p.x, p.y, p.baseZ, p.w, p.d, p.h, 0.09);
          // Lit megastructure facade texture on the camera-facing front face
          pushWallQuad(p.x - p.w * 0.5 + 1, p.y + p.d * 0.5 + 0.25, p.x + p.w * 0.5 - 1, p.y + p.d * 0.5 + 0.25,
            p.baseZ + 2, p.baseZ + p.h - 2, 0.85, 0.88, 0.95);
          // Vertical cyan corner strips (2.5u min so they never shimmer sub-pixel), intensity 0.6
          const ex = p.w * 0.5 - 1.1;
          const ey = p.d * 0.5 - 1.1;
          const stripH = Math.max(4, p.h - 2);
          for (const [sx, sy] of [[-ex, ey], [ex, ey], [-ex, -ey], [ex, -ey]] as const) {
            pushMatBox3D(p.x + sx, p.y + sy, p.baseZ + 1, 2.5, 2.5, stripH, 0.14 * 0.6, 0.92 * 0.6, 1.0 * 0.6, true);
          }
          // Glowing top beacon ring (hollow-style perimeter bands + recessed dark cap)
          const cz = p.baseZ + p.h;
          const rw = p.w + 2;
          const rd = p.d + 2;
          pushMatBox3D(p.x, p.y + rd * 0.5 - 1, cz, rw, 2, 2.5, 0.14, 0.92, 1.0, true);
          pushMatBox3D(p.x, p.y - rd * 0.5 + 1, cz, rw, 2, 2.5, 0.14, 0.92, 1.0, true);
          pushMatBox3D(p.x - rw * 0.5 + 1, p.y, cz, 2, rd, 2.5, 0.14, 0.92, 1.0, true);
          pushMatBox3D(p.x + rw * 0.5 - 1, p.y, cz, 2, rd, 2.5, 0.14, 0.92, 1.0, true);
          pushMatBox3D(p.x, p.y, cz + 0.2, p.w - 2, p.d - 2, 1.8, 0.06, 0.07, 0.11);
        } else if (isTokyo) {
          // Concrete utility column: charcoal plinth, lit storefront facade, neon sign band, steel cap
          const neon = NT_NEONS[Math.floor(vhOf(p.x, p.y) * 3) % 3];
          pushContactShadow(p.x, p.y, p.baseZ, p.w, p.d);
          ntBox(p.x, p.y, p.baseZ, p.w + 4, p.d + 4, 6, NT_CHAR);
          if (castle.stage === 'castle_hall') {
            // Tower Street Plaza: 1:1 fluted concrete lobby column (never a window texture) — light
            // concrete shaft, darker flutes, bronze base / capital / abacus, warm civic uplight wash
            const z = p.baseZ;
            const r = Math.max(6, Math.min(p.w, p.d) * 0.5);
            const sh = Math.max(20, p.h - 14);
            const BRONZE: V3 = [0.48, 0.36, 0.18];
            pushFrustum(p.x, p.y, z + 2, r + 3, r + 2.5, 5, 16, 0, BRONZE[0], BRONZE[1], BRONZE[2]);
            pushFrustum(p.x, p.y, z + 7, r, r * 0.94, sh, 16, 0, 0.55, 0.53, 0.5);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2 + Math.PI / 16;
              pushStrut([p.x + Math.cos(a) * r * 0.95, p.y + Math.sin(a) * r * 0.95, z + 8],
                [p.x + Math.cos(a) * r * 0.9, p.y + Math.sin(a) * r * 0.9, z + 6 + sh], 1.6, 0.44, 0.42, 0.4);
            }
            pushFrustum(p.x, p.y, z + 7 + sh, r * 0.94, r + 3, 4, 16, 0, BRONZE[0], BRONZE[1], BRONZE[2]);
            ntBox(p.x, p.y, z + 11 + sh, 2 * r + 8, 2 * r + 8, 3, k3(BRONZE, 0.8));
            ntBox(p.x, p.y + r + 2.5, z + 0.5, 4, 2, 1.2, NT_WARM, true);
            pushGlowDecal(p.x, p.y + r + 4, z, 2 * r + 6, 12, k3(NT_WARM, 0.16));
            const gc = k3(NT_WARM, 0.07);
            pushHoloGradQuad([p.x - r, p.y + r + 1.6, z + 2], [p.x + r, p.y + r + 1.6, z + 2], [p.x + r, p.y + r + 1.6, z + sh * 0.8], [p.x - r, p.y + r + 1.6, z + sh * 0.8], gc, [0, 0, 0]);
            continue;
          }
          ntBox(p.x, p.y, p.baseZ + 6, p.w, p.d, Math.max(4, p.h - 10), NT_CONCRETE);
          ntBox(p.x, p.y, p.baseZ + p.h * 0.7, p.w + 1.5, p.d + 1.5, 3, k3(neon, 0.85), true);
          ntBox(p.x, p.y, p.baseZ + p.h - 4, p.w + 3, p.d + 3, 4, NT_CHAR);
        } else {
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
      }

      // True 3D Iron Brazier Pedestals (or flush-mounted Tron light nodes in cyber_grid)
      for (let bi = 0; bi < braziers.length; bi++) {
        const b = braziers[bi];
        if (isCyber) {
          // Flush hex emitter disc + floating hovering data crystal (no pedestal)
          pushCrystalNode(b.x, b.y, b.z, 10.5, 4.5, vhOf(b.x, b.y));
        } else if (isTokyo) {
          // Lights 0-3 = warm landing chochin posts; 4-7 = neon bollards matching their pal colour
          // S1 shrine & S3 rooftop garden: stone toro; S2 street plaza keeps the gooseneck lantern posts
          if (bi < 4 && castle.stage === 'castle_hall') pushLanternPost(b.x, b.y, b.z, vhOf(b.x, b.y));
          else if (bi < 4) pushStoneToro(b.x, b.y, b.z, vhOf(b.x, b.y));
          else pushNeonBollard(b.x, b.y, b.z, bi % 2 === 1 ? NT_PINK : NT_CYAN);
        } else {
          pushBox3D(b.x, b.y, b.z, 14, 14, 14, 0.72);
          pushBox3D(b.x, b.y, b.z + 14, 18, 18, 4, 0.6);
        }
      }

      // True 3D Architectural Props (Sarcophagi, Obelisks, Altar, Anvils, Knight Statues, Cages, Benches, Gothic Arch)
      for (const pr of props3d) {
        if (isTokyo && pushTokyoProp(pr)) continue;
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
          if (isCyber) {
            // Sleek recessed fiber-optic conduit channel (dark glass center + razor-thin 1.8px glowing edge rails, NO fringe tassels)
            pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, pr.h, rbR, rbG, rbB);
            // Bright fiber-optic lane trim: 2.5u rails at ~0.85 final intensity (emissive gain 0.78)
            const fk = 0.85 / 0.78;
            const [fr0, fg0, fb0] = [Math.min(1, rtR * fk), Math.min(1, rtG * fk), Math.min(1, rtB * fk)];
            if (pr.w > pr.d) {
              pushMatBox3D(pr.x, pr.y - pr.d * 0.5 + 1.25, pr.baseZ + 0.3, pr.w, 2.5, pr.h, fr0, fg0, fb0, true);
              pushMatBox3D(pr.x, pr.y + pr.d * 0.5 - 1.25, pr.baseZ + 0.3, pr.w, 2.5, pr.h, fr0, fg0, fb0, true);
            } else {
              pushMatBox3D(pr.x - pr.w * 0.5 + 1.25, pr.y, pr.baseZ + 0.3, 2.5, pr.d, pr.h, fr0, fg0, fb0, true);
              pushMatBox3D(pr.x + pr.w * 0.5 - 1.25, pr.y, pr.baseZ + 0.3, 2.5, pr.d, pr.h, fr0, fg0, fb0, true);
            }
          } else {
            // Orientation-aware biome-themed velvet runner with trim bands & woven fringe tassels
            pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, pr.h, rbR, rbG, rbB);
            if (pr.w > pr.d) {
              // East-West horizontal runner: edge trim + West/East hem bands & fringe tassels
              pushMatBox3D(pr.x, pr.y - pr.d * 0.5 + 3, pr.baseZ + 0.3, pr.w, 4, pr.h, rtR, rtG, rtB);
              pushMatBox3D(pr.x, pr.y + pr.d * 0.5 - 3, pr.baseZ + 0.3, pr.w, 4, pr.h, rtR, rtG, rtB);
              pushMatBox3D(pr.x - pr.w * 0.5 + 2, pr.y, pr.baseZ + 0.3, 4, pr.d - 2, pr.h, rtR, rtG, rtB);
              pushMatBox3D(pr.x + pr.w * 0.5 - 2, pr.y, pr.baseZ + 0.3, 4, pr.d - 2, pr.h, rtR, rtG, rtB);
              for (let ty = -pr.d * 0.5 + 5; ty <= pr.d * 0.5 - 5; ty += 7) {
                pushMatBox3D(pr.x - pr.w * 0.5 - 2, pr.y + ty, pr.baseZ, 4, 3, pr.h * 0.85, rfR, rfG, rfB);
                pushMatBox3D(pr.x + pr.w * 0.5 + 2, pr.y + ty, pr.baseZ, 4, 3, pr.h * 0.85, rfR, rfG, rfB);
              }
            } else {
              // North-South vertical runner: edge trim + North/South hem bands & fringe tassels
              pushMatBox3D(pr.x - pr.w * 0.5 + 3, pr.y, pr.baseZ + 0.3, 4, pr.d, pr.h, rtR, rtG, rtB);
              pushMatBox3D(pr.x + pr.w * 0.5 - 3, pr.y, pr.baseZ + 0.3, 4, pr.d, pr.h, rtR, rtG, rtB);
              pushMatBox3D(pr.x, pr.y - pr.d * 0.5 + 2, pr.baseZ + 0.3, pr.w - 2, 4, pr.h, rtR, rtG, rtB);
              pushMatBox3D(pr.x, pr.y + pr.d * 0.5 - 2, pr.baseZ + 0.3, pr.w - 2, 4, pr.h, rtR, rtG, rtB);
              for (let tx = -pr.w * 0.5 + 5; tx <= pr.w * 0.5 - 5; tx += 7) {
                pushMatBox3D(pr.x + tx, pr.y - pr.d * 0.5 - 2, pr.baseZ, 3, 4, pr.h * 0.85, rfR, rfG, rfB);
                pushMatBox3D(pr.x + tx, pr.y + pr.d * 0.5 + 2, pr.baseZ, 3, 4, pr.h * 0.85, rfR, rfG, rfB);
              }
            }
          }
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
        } else if (pr.kind === 'palisade') {
          // Angled/staggered row of sharpened charred oak stakes bound by horizontal crossbeam with dark iron tips
          const spanX = Math.max(24, pr.w);
          const count = Math.max(4, Math.floor(spanX / 9));
          const stepX = spanX / count;
          const startX = pr.x - spanX * 0.5 + stepX * 0.5;
          for (let i = 0; i < count; i++) {
            const sx = startX + i * stepX;
            const sy = pr.y + (i % 2 === 0 ? -2.5 : 2.5);
            const sh = (pr.h > 10 ? pr.h : 26) + (i % 3) * 3;
            pushMatBox3D(sx, sy, pr.baseZ, 6, 5, sh - 6, 0.28, 0.17, 0.1);
            pushMatBox3D(sx, sy + 1, pr.baseZ + sh - 6, 4.5, 4, 4, 0.38, 0.24, 0.13);
            pushMatBox3D(sx, sy + 2, pr.baseZ + sh - 2, 3, 3, 5, 0.18, 0.2, 0.24);
          }
          // Horizontal timber crossbeam + iron binding straps
          pushMatBox3D(pr.x, pr.y + 3, pr.baseZ + 11, spanX + 2, 4, 4, 0.42, 0.26, 0.13);
          pushMatBox3D(pr.x - spanX * 0.32, pr.y + 3.5, pr.baseZ + 10.5, 3, 5, 5, 0.2, 0.21, 0.26);
          pushMatBox3D(pr.x + spanX * 0.32, pr.y + 3.5, pr.baseZ + 10.5, 3, 5, 5, 0.2, 0.21, 0.26);
        } else if (pr.kind === 'siege_tent') {
          // Sturdy timber corner posts + sloped crimson/canvas pavilion canopy with gold trim ridge beam
          const tw = Math.max(36, pr.w);
          const td = Math.max(28, pr.d);
          const postH = 24;
          for (const px of [-tw * 0.44, tw * 0.44]) {
            for (const py of [-td * 0.42, td * 0.42]) {
              pushMatBox3D(pr.x + px, pr.y + py, pr.baseZ, 4, 4, postH, 0.36, 0.22, 0.11);
            }
          }
          // Stepped sloped crimson/canvas pavilion canopy tiers
          pushMatBox3D(pr.x, pr.y, pr.baseZ + postH - 2, tw + 4, td + 4, 6, 0.68, 0.14, 0.15);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + postH + 4, tw - 6, td - 6, 6, 0.78, 0.22, 0.2);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + postH + 10, tw - 16, td - 14, 5, 0.86, 0.78, 0.64);
          // Gold trim edge valance & ridge beam
          pushMatBox3D(pr.x, pr.y + td * 0.5 + 1, pr.baseZ + postH - 2, tw + 4, 2, 2.5, 0.92, 0.72, 0.22);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + postH + 15, tw - 12, 4, 3.5, 0.94, 0.74, 0.22);
          // Pennant finials at ridge ends
          pushMatBox3D(pr.x - (tw - 14) * 0.5, pr.y, pr.baseZ + postH + 18, 3, 3, 7, 0.92, 0.72, 0.2);
          pushMatBox3D(pr.x + (tw - 14) * 0.5, pr.y, pr.baseZ + postH + 18, 3, 3, 7, 0.92, 0.72, 0.2);
        } else if (pr.kind === 'portcullis_gate') {
          // Closed castle gatehouse: twin stone piers, solid dark archway backing, overhead battlement lintel & full-height forged-iron portcullis
          const gw = Math.max(88, pr.w);
          const gd = Math.max(20, pr.d);
          const pierW = 22;
          const archH = 44;
          const leftX = pr.x - gw * 0.5 + pierW * 0.5;
          const rightX = pr.x + gw * 0.5 - pierW * 0.5;
          const innerSpan = Math.max(24, gw - pierW * 2 - 4);
          // Solid dark stone archway recess behind the closed bars (no floating in empty space)
          pushMatBox3D(pr.x, pr.y - 4, pr.baseZ, innerSpan + 8, 8, archH, 0.11, 0.11, 0.14);
          // Stone piers with dark iron reinforcement bands
          pushMatBox3D(leftX, pr.y, pr.baseZ, pierW, gd, archH, 0.34, 0.34, 0.37);
          pushMatBox3D(rightX, pr.y, pr.baseZ, pierW, gd, archH, 0.34, 0.34, 0.37);
          pushMatBox3D(leftX, pr.y, pr.baseZ + 12, pierW + 2, gd + 2, 3, 0.18, 0.2, 0.24);
          pushMatBox3D(leftX, pr.y, pr.baseZ + 30, pierW + 2, gd + 2, 3, 0.18, 0.2, 0.24);
          pushMatBox3D(rightX, pr.y, pr.baseZ + 12, pierW + 2, gd + 2, 3, 0.18, 0.2, 0.24);
          pushMatBox3D(rightX, pr.y, pr.baseZ + 30, pierW + 2, gd + 2, 3, 0.18, 0.2, 0.24);
          // Overhead battlement lintel + merlons
          pushMatBox3D(pr.x, pr.y, pr.baseZ + archH, gw + 4, gd + 4, 12, 0.38, 0.38, 0.41);
          const merlonCount = Math.max(3, Math.floor(gw / 24));
          const mStep = gw / merlonCount;
          const mStart = pr.x - gw * 0.5 + mStep * 0.5;
          for (let i = 0; i < merlonCount; i++) {
            pushMatBox3D(mStart + i * mStep, pr.y, pr.baseZ + archH + 12, 12, gd + 2, 8, 0.44, 0.44, 0.48);
          }
          // Full-height closed forged-iron portcullis grate bars reaching down to baseZ
          const barCount = Math.max(4, Math.floor(innerSpan / 9));
          const bStep = innerSpan / barCount;
          const bStart = pr.x - innerSpan * 0.5 + bStep * 0.5;
          for (let i = 0; i < barCount; i++) {
            pushMatBox3D(bStart + i * bStep, pr.y + 3, pr.baseZ, 2.5, 3, archH, 0.16, 0.18, 0.22);
          }
          for (const hz of [8, 18, 28, 37]) {
            pushMatBox3D(pr.x, pr.y + 3, pr.baseZ + hz, innerSpan + 4, 4, 2.5, 0.2, 0.22, 0.26);
          }
        } else if (pr.kind === 'catapult') {
          // Heavy dark-oak timber chassis + 4 iron-rimmed wheels + A-frame + throwing arm + stone boulder
          pushMatBox3D(pr.x - 14, pr.y, pr.baseZ + 3, 6, 34, 6, 0.36, 0.22, 0.12);
          pushMatBox3D(pr.x + 14, pr.y, pr.baseZ + 3, 6, 34, 6, 0.36, 0.22, 0.12);
          pushMatBox3D(pr.x, pr.y - 12, pr.baseZ + 3, 30, 6, 5, 0.38, 0.24, 0.13);
          pushMatBox3D(pr.x, pr.y + 12, pr.baseZ + 3, 30, 6, 5, 0.38, 0.24, 0.13);
          for (const wx of [-18, 18]) {
            for (const wy of [-12, 12]) {
              pushMatBox3D(pr.x + wx, pr.y + wy, pr.baseZ, 4, 10, 10, 0.24, 0.16, 0.1);
              pushMatBox3D(pr.x + wx, pr.y + wy, pr.baseZ + 3, 5, 4, 4, 0.18, 0.2, 0.24);
            }
          }
          pushMatBox3D(pr.x - 10, pr.y - 2, pr.baseZ + 8, 5, 6, 18, 0.42, 0.26, 0.14);
          pushMatBox3D(pr.x + 10, pr.y - 2, pr.baseZ + 8, 5, 6, 18, 0.42, 0.26, 0.14);
          pushMatBox3D(pr.x, pr.y - 2, pr.baseZ + 22, 26, 5, 4, 0.2, 0.21, 0.25);
          // Angled throwing arm + iron boulder cup + grey stone projectile
          pushMatBox3D(pr.x, pr.y + 4, pr.baseZ + 12, 5, 24, 4, 0.46, 0.29, 0.15);
          pushMatBox3D(pr.x, pr.y + 14, pr.baseZ + 16, 10, 10, 4, 0.22, 0.24, 0.28);
          pushMatBox3D(pr.x, pr.y + 14, pr.baseZ + 19, 7, 7, 6, 0.5, 0.5, 0.54);
        } else if (pr.kind === 'barricade') {
          // Crossed sharpened oak chevaux-de-frise stakes + heavy horizontal log + iron spike tips
          const bw = Math.max(32, pr.w);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 7, bw, 7, 7, 0.36, 0.22, 0.12);
          const posts = Math.max(3, Math.floor(bw / 11));
          const step = bw / posts;
          const startX = pr.x - bw * 0.5 + step * 0.5;
          for (let i = 0; i < posts; i++) {
            const sx = startX + i * step;
            pushMatBox3D(sx, pr.y - 3, pr.baseZ, 4, 4, 18, 0.42, 0.26, 0.14);
            pushMatBox3D(sx, pr.y + 3, pr.baseZ, 4, 4, 16, 0.34, 0.2, 0.11);
            pushMatBox3D(sx, pr.y - 3, pr.baseZ + 18, 2.5, 2.5, 4, 0.22, 0.24, 0.28);
            pushMatBox3D(sx, pr.y + 3, pr.baseZ + 16, 2.5, 2.5, 4, 0.22, 0.24, 0.28);
          }
        } else if (pr.kind === 'battering_ram') {
          // Wheeled timber siege frame + pitched hide roof + suspended iron-capped oak ramming beam
          for (const wx of [-14, 14]) {
            for (const wy of [-16, 16]) {
              pushMatBox3D(pr.x + wx, pr.y + wy, pr.baseZ, 4, 8, 8, 0.24, 0.16, 0.1);
            }
          }
          pushMatBox3D(pr.x - 11, pr.y, pr.baseZ + 4, 5, 38, 18, 0.34, 0.2, 0.11);
          pushMatBox3D(pr.x + 11, pr.y, pr.baseZ + 4, 5, 38, 18, 0.34, 0.2, 0.11);
          // Suspended heavy ram beam + forged iron ram head pointing North (-Y)
          pushMatBox3D(pr.x, pr.y - 2, pr.baseZ + 9, 8, 44, 8, 0.48, 0.3, 0.16);
          pushMatBox3D(pr.x, pr.y - 24, pr.baseZ + 8, 11, 8, 10, 0.2, 0.22, 0.26);
          // Pitched hide/timber siege roof
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 22, 30, 40, 4, 0.44, 0.28, 0.16);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 26, 20, 38, 4, 0.52, 0.34, 0.2);
        } else if (pr.kind === 'campfire') {
          // Stone ring + crossed charred logs + glowing emissive ember core
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            pushMatBox3D(pr.x + Math.cos(a) * 8, pr.y + Math.sin(a) * 8, pr.baseZ, 5, 5, 4, 0.38, 0.38, 0.42);
          }
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 1, 12, 4, 3, 0.22, 0.13, 0.08);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 1, 4, 12, 3, 0.22, 0.13, 0.08);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 3, 7, 7, 5, 1.0, 0.48, 0.08, true);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 7, 4, 4, 4, 1.0, 0.85, 0.25, true);
        } else if (pr.kind === 'broken_wagon') {
          // Wrecked wooden wagon bed + intact wheel + fallen wheel + spilled crates
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 4, 34, 20, 5, 0.38, 0.23, 0.12);
          pushMatBox3D(pr.x, pr.y - 8, pr.baseZ + 9, 34, 3, 6, 0.32, 0.19, 0.1);
          pushMatBox3D(pr.x - 14, pr.y + 10, pr.baseZ, 4, 10, 10, 0.26, 0.16, 0.09);
          // Fallen broken wheel on ground
          pushMatBox3D(pr.x + 15, pr.y + 11, pr.baseZ, 10, 9, 3, 0.26, 0.16, 0.09);
          // Spilled supply crates
          pushMatBox3D(pr.x - 6, pr.y + 2, pr.baseZ + 9, 10, 10, 8, 0.56, 0.36, 0.18);
          pushMatBox3D(pr.x + 8, pr.y - 1, pr.baseZ + 9, 9, 9, 7, 0.48, 0.3, 0.14);
        } else if (pr.kind === 'server_rack') {
          // TWISTED DATA STACK (pass 3): silver hex plinth, 7 yaw-twisted 30x20 slabs alternating
          // IVORY / GUNMETAL (the twist reads through value), cyan seams + one amber status seam,
          // and a big floating white-hot crown crystal on a hologram light cone.
          const vh = vhOf(pr.x, pr.y);
          const twist = vh < 0.5 ? 1 : -1;
          const rot = vh * Math.PI;
          const z0 = pr.baseZ;
          pushGlowDecal(pr.x, pr.y, z0, 30, 20, [0.04, 0.17, 0.21]);
          pushContactShadow(pr.x, pr.y, z0, 32, 24);
          pushFrustum(pr.x, pr.y, z0, 19, 17, 3, 6, rot, SILVER[0], SILVER[1], SILVER[2]);
          const [sr, sg, sb] = cy3(0.65);
          pushRing(pr.x, pr.y, z0 + 3, 17.2, 6, 2.5, 0, 0, rot, sr, sg, sb, 1);
          const slabs = 7;
          for (let i = 0; i < slabs; i++) {
            const zz = z0 + 3 + i * 6.2;
            const yaw = i * 7 * DEG * twist;
            const m = i % 2 === 0 ? IVORY : GUN;
            pushOBox(pr.x, pr.y, zz, 30, 20, 5, yaw, m[0], m[1], m[2]);
            if (i < slabs - 1) {
              const e = i === 3 ? am3(0.85) : cy3(0.75);
              pushOBox(pr.x, pr.y, zz + 5, 28, 18, 1.2, yaw + 3.5 * DEG * twist, e[0], e[1], e[2], 1);
            }
          }
          const top = z0 + 3 + (slabs - 1) * 6.2 + 5;
          pushHoloTri([pr.x - 10, pr.y, top], [pr.x + 10, pr.y, top], [pr.x, pr.y, top + 14], 0.05, 0.2, 0.26);
          pushHoloTri([pr.x, pr.y - 8, top], [pr.x, pr.y + 8, top], [pr.x, pr.y, top + 14], 0.05, 0.2, 0.26);
          withAnim(2, vh, () => {
            pushOcta(pr.x, pr.y, top + 17, 7, 8.5, rot, WHITE_HOT[0], WHITE_HOT[1], WHITE_HOT[2], 1);
          });
        } else if (pr.kind === 'holo_pylon') {
          // GYRO BEACON (pass 3): silver plinth, wide hologram column, white-hot r8 core inside a cyan
          // r18 ring + an AMBER r14 ring (dual-tone), 3 orbiting r3 satellites. Zero stem.
          const vh = vhOf(pr.x, pr.y);
          const rot = vh * Math.PI;
          const z0 = pr.baseZ;
          pushGlowDecal(pr.x, pr.y, z0, 24, 24, [0.05, 0.19, 0.23]);
          pushFrustum(pr.x, pr.y, z0, 14, 12, 3, 6, rot, SILVER[0], SILVER[1], SILVER[2]);
          const [rr0, rg0, rb0] = cy3(0.65);
          pushRing(pr.x, pr.y, z0 + 3, 12.4, 6, 2.5, 0, 0, rot, rr0, rg0, rb0, 1);
          const hc: V3 = [0.042, 0.196, 0.238];
          pushHoloQuad([pr.x - 3, pr.y, z0 + 3], [pr.x + 3, pr.y, z0 + 3], [pr.x + 3, pr.y, z0 + 52], [pr.x - 3, pr.y, z0 + 52], hc[0], hc[1], hc[2]);
          pushHoloQuad([pr.x, pr.y - 3, z0 + 3], [pr.x, pr.y + 3, z0 + 3], [pr.x, pr.y + 3, z0 + 52], [pr.x, pr.y - 3, z0 + 52], hc[0], hc[1], hc[2]);
          withAnim(2, vh, () => {
            pushOcta(pr.x, pr.y, z0 + 30, 8, 11, rot, WHITE_HOT[0], WHITE_HOT[1], WHITE_HOT[2], 1);
            const [gr, gg, gb] = cy3(0.8);
            pushRing(pr.x, pr.y, z0 + 30, 18, 12, 3, 28 * DEG, 0, rot, gr, gg, gb, 1);
            const [ar, ag, ab] = am3(0.85);
            pushRing(pr.x, pr.y, z0 + 30, 14, 12, 3, 0, -32 * DEG, 45 * DEG + rot, ar, ag, ab, 1);
          });
          for (let i = 0; i < 3; i++) {
            const ang = vh * Math.PI * 2 + (i * Math.PI * 2) / 3;
            withAnim(3, vh + i / 3, () => {
              const [cr, cg, cb] = cy3(0.85);
              pushOcta(pr.x + Math.cos(ang) * 22, pr.y + Math.sin(ang) * 22, z0 + 38, 3, 4.5, ang, cr, cg, cb, 1);
            });
          }
        } else if (pr.kind === 'vending_machine') {
          // Showa retro drink vending machine with bright backlit display window & pickup slot
          const vw = Math.max(22, pr.w);
          const vd = Math.max(16, pr.d);
          const vh = Math.max(36, pr.h);
          pushMatBox3D(pr.x, pr.y, pr.baseZ, vw, vd, 4, 0.16, 0.16, 0.2);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 4, vw, vd, vh * 0.42, 0.84, 0.18, 0.24);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 4 + vh * 0.42, vw, vd, vh * 0.5, 0.92, 0.92, 0.96);
          pushMatBox3D(pr.x, pr.y + vd * 0.5 + 0.5, pr.baseZ + 19, vw - 5, 2, 13, 0.92, 0.96, 1.0, true);
          for (let r = 0; r < 2; r++) {
            const cz = pr.baseZ + 21 + r * 6;
            pushMatBox3D(pr.x - 5, pr.y + vd * 0.5 + 1.2, cz, 4, 1.5, 4, 0.96, 0.3, 0.38, true);
            pushMatBox3D(pr.x, pr.y + vd * 0.5 + 1.2, cz, 4, 1.5, 4, 0.25, 0.82, 0.98, true);
            pushMatBox3D(pr.x + 5, pr.y + vd * 0.5 + 1.2, cz, 4, 1.5, 4, 0.98, 0.78, 0.24, true);
          }
          // Dispenser slot & top sign lip
          pushMatBox3D(pr.x, pr.y + vd * 0.5 + 0.6, pr.baseZ + 6, vw - 8, 2, 6, 0.12, 0.12, 0.16);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + vh - 2, vw + 1, vd + 1, 3, 0.96, 0.42, 0.78, true);
        } else if (pr.kind === 'torii_arch') {
          // Walkable Japanese Torii gate: left & right pillars + double crossbeams (nuki & kasagi)
          const gw = Math.max(88, pr.w);
          const gd = Math.max(16, pr.d);
          const pierW = 10;
          const archH = 44;
          const leftX = pr.x - gw * 0.5 + pierW * 0.5 + 4;
          const rightX = pr.x + gw * 0.5 - pierW * 0.5 - 4;
          // Dark stone base collars (kamebara)
          pushMatBox3D(leftX, pr.y, pr.baseZ, pierW + 4, gd - 2, 7, 0.18, 0.18, 0.22);
          pushMatBox3D(rightX, pr.y, pr.baseZ, pierW + 4, gd - 2, 7, 0.18, 0.18, 0.22);
          // Twin vermilion pillars (hashira)
          pushMatBox3D(leftX, pr.y, pr.baseZ + 7, pierW, pierW, archH - 7, 0.82, 0.18, 0.16);
          pushMatBox3D(rightX, pr.y, pr.baseZ + 7, pierW, pierW, archH - 7, 0.82, 0.18, 0.16);
          // Lower crossbeam (nuki) projecting past both pillars
          pushMatBox3D(pr.x, pr.y, pr.baseZ + archH - 12, gw + 10, 6, 5, 0.82, 0.18, 0.16);
          // Center tablet (gakuzuka)
          pushMatBox3D(pr.x, pr.y, pr.baseZ + archH - 7, 10, 5, 7, 0.12, 0.12, 0.16);
          pushMatBox3D(pr.x, pr.y + 2.8, pr.baseZ + archH - 5, 6, 1.5, 4, 0.94, 0.78, 0.28);
          // Upper double crossbeam: vermilion shimaki + wide black-lacquered kasagi cap
          pushMatBox3D(pr.x, pr.y, pr.baseZ + archH, gw + 18, gd - 2, 5, 0.86, 0.2, 0.16);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + archH + 5, gw + 26, gd + 4, 4, 0.12, 0.11, 0.14);
        } else if (pr.kind === 'arcade_cab') {
          // Retro upright arcade cabinet with glowing CRT screen, control deck & illuminated marquee
          const aw = Math.max(20, pr.w);
          const ad = Math.max(20, pr.d);
          pushMatBox3D(pr.x, pr.y, pr.baseZ, aw, ad, 16, 0.18, 0.16, 0.28);
          pushMatBox3D(pr.x, pr.y - 2, pr.baseZ + 16, aw, ad - 4, 18, 0.22, 0.18, 0.34);
          // Control deck + joystick & buttons
          pushMatBox3D(pr.x, pr.y + ad * 0.38, pr.baseZ + 15, aw, 9, 4, 0.14, 0.14, 0.22);
          pushMatBox3D(pr.x - 5, pr.y + ad * 0.48, pr.baseZ + 19, 2.5, 2.5, 4, 0.98, 0.24, 0.32, true);
          pushMatBox3D(pr.x + 3, pr.y + ad * 0.48, pr.baseZ + 19, 2.5, 2.5, 2, 0.24, 0.92, 1.0, true);
          pushMatBox3D(pr.x + 7, pr.y + ad * 0.48, pr.baseZ + 19, 2.5, 2.5, 2, 0.98, 0.82, 0.24, true);
          // Glowing CRT screen & top marquee
          pushMatBox3D(pr.x, pr.y + ad * 0.28, pr.baseZ + 20, aw - 5, 2.5, 11, 0.28, 0.92, 1.0, true);
          pushMatBox3D(pr.x, pr.y + ad * 0.32, pr.baseZ + 33, aw, 4, 5, 0.98, 0.42, 0.84, true);
        } else if (pr.kind === 'grand_piano') {
          // Glossy ebony grand piano with 3 legs, ivory keyboard & angled raised lid
          const pw = Math.max(40, pr.w);
          const pd = Math.max(30, pr.d);
          // Legs
          pushMatBox3D(pr.x - pw * 0.4, pr.y + pd * 0.36, pr.baseZ, 4, 4, 12, 0.12, 0.11, 0.14);
          pushMatBox3D(pr.x + pw * 0.4, pr.y + pd * 0.36, pr.baseZ, 4, 4, 12, 0.12, 0.11, 0.14);
          pushMatBox3D(pr.x + pw * 0.12, pr.y - pd * 0.36, pr.baseZ, 4, 4, 12, 0.12, 0.11, 0.14);
          // Main body & tapered tail
          pushMatBox3D(pr.x, pr.y + pd * 0.12, pr.baseZ + 12, pw, pd * 0.62, 8, 0.1, 0.09, 0.12);
          pushMatBox3D(pr.x + pw * 0.16, pr.y - pd * 0.24, pr.baseZ + 12, pw * 0.56, pd * 0.42, 8, 0.1, 0.09, 0.12);
          // Ivory keyboard front tray
          pushMatBox3D(pr.x - pw * 0.05, pr.y + pd * 0.45, pr.baseZ + 12.5, pw * 0.78, 6, 3.5, 0.95, 0.93, 0.86);
          pushMatBox3D(pr.x - pw * 0.05, pr.y + pd * 0.42, pr.baseZ + 15.5, pw * 0.72, 2.5, 1.8, 0.12, 0.12, 0.14);
          // Raised lid + brass prop rod
          pushMatBox3D(pr.x - pw * 0.04, pr.y - 2, pr.baseZ + 22, pw * 0.86, pd * 0.52, 2.5, 0.14, 0.13, 0.17);
          pushMatBox3D(pr.x + pw * 0.28, pr.y + 4, pr.baseZ + 18, 2, 2, 6, 0.92, 0.74, 0.26);
        } else if (pr.kind === 'street_lamp') {
          // Cast-iron streetlamp post with glowing warm/biome lantern globe & peaked hood
          pushMatBox3D(pr.x, pr.y, pr.baseZ, 10, 10, 6, 0.18, 0.19, 0.24);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 6, 4, 4, 30, 0.2, 0.21, 0.26);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 33, 12, 3, 2.5, 0.22, 0.24, 0.28);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 36, 9, 9, 8, 1.0, 0.84, 0.44, true);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 44, 12, 12, 3, 0.16, 0.17, 0.22);
        } else if (pr.kind === 'amp_stack') {
          // Full rock/hip-hop Marshall-style speaker stack (lower cab, upper cab, amp head)
          const sw = Math.max(24, pr.w);
          const sd = Math.max(16, pr.d);
          pushMatBox3D(pr.x, pr.y, pr.baseZ, sw, sd, 16, 0.14, 0.14, 0.17);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 16, sw, sd - 1, 15, 0.16, 0.16, 0.19);
          // Front grille cloth
          pushMatBox3D(pr.x, pr.y + sd * 0.5 + 0.4, pr.baseZ + 2, sw - 4, 1.6, 12, 0.26, 0.25, 0.24);
          pushMatBox3D(pr.x, pr.y + sd * 0.5, pr.baseZ + 18, sw - 4, 1.6, 11, 0.26, 0.25, 0.24);
          // Top amp head with gold/brass control panel & glowing red power indicator
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 31, sw - 2, sd - 3, 8, 0.12, 0.12, 0.15);
          pushMatBox3D(pr.x, pr.y + (sd - 3) * 0.5 + 0.4, pr.baseZ + 33, sw - 6, 1.5, 4, 0.88, 0.72, 0.3);
          pushMatBox3D(pr.x + sw * 0.28, pr.y + (sd - 3) * 0.5 + 0.8, pr.baseZ + 34, 2.5, 1.5, 2, 1.0, 0.22, 0.18, true);
        } else if (pr.kind === 'oil_drum') {
          // Industrial steel oil drum cluster with rolling ribs & hazard accent band
          const drums = [
            { dx: -5, dy: -3, h: 18, r: 0.58, g: 0.22, b: 0.14 },
            { dx: 6, dy: 4, h: 16, r: 0.26, g: 0.32, b: 0.38 },
          ];
          for (const d of drums) {
            pushMatBox3D(pr.x + d.dx, pr.y + d.dy, pr.baseZ, 12, 12, d.h, d.r, d.g, d.b);
            pushMatBox3D(pr.x + d.dx, pr.y + d.dy, pr.baseZ + 5, 13, 13, 2, 0.18, 0.2, 0.24);
            pushMatBox3D(pr.x + d.dx, pr.y + d.dy, pr.baseZ + d.h - 6, 13, 13, 2, 0.88, 0.68, 0.2);
          }
        } else if (pr.kind === 'palm_tree') {
          // Segmented curved trunk + radiating lush tropical palm fronds
          pushMatBox3D(pr.x, pr.y, pr.baseZ, 10, 10, 6, 0.48, 0.36, 0.22);
          pushMatBox3D(pr.x + 1, pr.y, pr.baseZ + 6, 8, 8, 12, 0.54, 0.38, 0.22);
          pushMatBox3D(pr.x + 2.5, pr.y - 1, pr.baseZ + 18, 7, 7, 12, 0.58, 0.42, 0.24);
          pushMatBox3D(pr.x + 3.5, pr.y - 1, pr.baseZ + 30, 6, 6, 10, 0.6, 0.44, 0.25);
          const cx = pr.x + 3.5;
          const cy = pr.y - 1;
          const cz = pr.baseZ + 39;
          // Crown core & 4 cardinal + 2 angled frond canopies
          pushMatBox3D(cx, cy, cz, 12, 12, 5, 0.2, 0.56, 0.24);
          pushMatBox3D(cx - 14, cy, cz - 1, 18, 8, 4, 0.24, 0.64, 0.28);
          pushMatBox3D(cx + 14, cy, cz - 1, 18, 8, 4, 0.24, 0.64, 0.28);
          pushMatBox3D(cx, cy - 13, cz - 1, 8, 18, 4, 0.22, 0.6, 0.26);
          pushMatBox3D(cx, cy + 13, cz - 1, 8, 18, 4, 0.26, 0.68, 0.3);
          // Drooping bright tips
          pushMatBox3D(cx - 22, cy, cz - 4, 8, 7, 3, 0.34, 0.74, 0.3);
          pushMatBox3D(cx + 22, cy, cz - 4, 8, 7, 3, 0.34, 0.74, 0.3);
        } else if (pr.kind === 'market_stall') {
          // Timber corner posts + wooden display counter + striped festive awning canopy
          const mw = Math.max(40, pr.w);
          const md = Math.max(26, pr.d);
          const postH = 26;
          for (const px of [-mw * 0.44, mw * 0.44]) {
            for (const py of [-md * 0.4, md * 0.4]) {
              pushMatBox3D(pr.x + px, pr.y + py, pr.baseZ, 3.5, 3.5, postH, 0.42, 0.26, 0.14);
            }
          }
          // Counter table & stacked produce/goods crates
          pushMatBox3D(pr.x, pr.y + md * 0.16, pr.baseZ, mw - 6, md * 0.56, 11, 0.52, 0.34, 0.18);
          pushMatBox3D(pr.x - mw * 0.24, pr.y + md * 0.16, pr.baseZ + 11, 9, 8, 4, 0.92, 0.46, 0.18);
          pushMatBox3D(pr.x, pr.y + md * 0.16, pr.baseZ + 11, 9, 8, 5, 0.28, 0.74, 0.36);
          pushMatBox3D(pr.x + mw * 0.24, pr.y + md * 0.16, pr.baseZ + 11, 9, 8, 4, 0.94, 0.78, 0.22);
          // Striped canopy awning
          const stripes = 5;
          const sW = (mw + 4) / stripes;
          const startX = pr.x - (mw + 4) * 0.5 + sW * 0.5;
          for (let i = 0; i < stripes; i++) {
            const isA = i % 2 === 0;
            pushMatBox3D(
              startX + i * sW, pr.y, pr.baseZ + postH, sW + 0.2, md + 6, 4.5,
              isA ? 0.84 : 0.94, isA ? 0.24 : 0.88, isA ? 0.2 : 0.74,
            );
          }
          pushMatBox3D(pr.x, pr.y, pr.baseZ + postH + 4.5, mw - 4, md - 6, 3, 0.9, 0.72, 0.24);
        } else if (pr.kind === 'fountain') {
          // Tiered sunlit limestone plaza fountain with sparkling turquoise water basin & spout
          const fw = Math.max(36, pr.w);
          const fd = Math.max(32, pr.d);
          pushMatBox3D(pr.x, pr.y, pr.baseZ, fw, fd, 8, 0.76, 0.72, 0.64);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 6.5, fw - 8, fd - 8, 3, 0.18, 0.74, 0.82, true);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 8, 12, 12, 12, 0.82, 0.78, 0.7);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 18, 22, 22, 5, 0.84, 0.8, 0.72);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 22, 16, 16, 2.5, 0.28, 0.86, 0.92, true);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 24, 5, 5, 8, 0.66, 0.96, 1.0, true);
        } else if (pr.kind === 'astrolabe') {
          // Astral marble dais + nested brass armillary rings + glowing cosmic celestial core
          pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w, pr.d, 8, 0.22, 0.22, 0.34);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 8, 12, 12, 10, 0.32, 0.32, 0.48);
          // Brass outer cradle frame
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 18, 22, 4, 3, 0.92, 0.78, 0.36);
          pushMatBox3D(pr.x - 10, pr.y, pr.baseZ + 21, 3, 4, 16, 0.92, 0.78, 0.36);
          pushMatBox3D(pr.x + 10, pr.y, pr.baseZ + 21, 3, 4, 16, 0.92, 0.78, 0.36);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 37, 22, 4, 3, 0.92, 0.78, 0.36);
          // Crossed orthogonal brass meridian ring
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 28, 26, 26, 2.5, 0.86, 0.74, 0.32);
          // Glowing celestial orb core
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 25, 8, 8, 8, 0.62, 0.78, 1.0, true);
        } else if (pr.kind === 'totem_post') {
          // Carved frontier cedar totem post with painted tribal bands & outstretched wings
          pushMatBox3D(pr.x, pr.y, pr.baseZ, 16, 16, 5, 0.44, 0.4, 0.36);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 5, 11, 11, 10, 0.54, 0.3, 0.16);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 15, 12, 12, 5, 0.84, 0.24, 0.18);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 20, 10, 10, 10, 0.22, 0.62, 0.66);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 30, 11, 11, 7, 0.92, 0.74, 0.24);
          // Outstretched carved wings
          pushMatBox3D(pr.x - 13, pr.y, pr.baseZ + 30, 16, 4, 6, 0.58, 0.32, 0.16);
          pushMatBox3D(pr.x + 13, pr.y, pr.baseZ + 30, 16, 4, 6, 0.58, 0.32, 0.16);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 37, 8, 8, 5, 0.78, 0.22, 0.16);
        } else if (pr.kind === 'laser_gate') {
          // SCANNER GANTRY (pass 3): h 84, 24u canted blades with an IVORY outer shell & GUNMETAL inner
          // half, 2-step ivory/silver shoes, a hovering ivory emitter bar with a white-hot underside
          // across 5u air gaps, scan curtains & an asymmetric sensor boom. Feet stay on the collision
          // piers at x ± (w/2 - 9).
          const vh = vhOf(pr.x, pr.y);
          const mx = vh < 0.5 ? 1 : -1;
          const gw = Math.max(88, pr.w);
          const gd = Math.max(14, pr.d);
          const z0 = pr.baseZ;
          const leftX = pr.x - gw * 0.5 + 9;
          const rightX = pr.x + gw * 0.5 - 9;
          const shoeZ = z0 + 6;
          const bladeTop = z0 + 78;
          const lean = 12;
          const hbW = 12;
          const htW = 3.5;
          const tipY = pr.y - 3;
          const hb = gd * 0.5;
          const ht = (gd - 4) * 0.5;
          pushHoloDisc(pr.x, tipY, z0 + 0.35, gw * 0.55, 30, [0.04, 0.17, 0.21]);
          const bladeHalf = (bA: number, bB: number, tA: number, tB: number, m: V3) => {
            const bx0 = Math.min(bA, bB), bx1 = Math.max(bA, bB);
            const tx0 = Math.min(tA, tB), tx1 = Math.max(tA, tB);
            pushHull8([
              [bx0, pr.y - hb, shoeZ], [bx1, pr.y - hb, shoeZ], [bx1, pr.y + hb, shoeZ], [bx0, pr.y + hb, shoeZ],
              [tx0, tipY - ht, bladeTop], [tx1, tipY - ht, bladeTop], [tx1, tipY + ht, bladeTop], [tx0, tipY + ht, bladeTop],
            ], m[0], m[1], m[2]);
          };
          for (const [fx, inward] of [[leftX, 1], [rightX, -1]] as const) {
            pushContactShadow(fx, pr.y, z0, 26, gd + 4);
            pushOBox(fx, pr.y, z0, 26, gd + 4, 3, 0, IVORY[0], IVORY[1], IVORY[2]);
            pushOBox(fx, pr.y, z0 + 3, 22, gd + 1, 3, 0, SILVER[0], SILVER[1], SILVER[2]);
            const tx = fx + inward * lean;
            const outerB = fx - inward * hbW;
            const innerB = fx + inward * hbW;
            const outerT = tx - inward * htW;
            const innerT = tx + inward * htW;
            bladeHalf(outerB, fx, outerT, tx, IVORY);
            bladeHalf(fx, innerB, tx, innerT, GUN);
            const [er, eg, eb] = cy3(0.85);
            pushStrut(
              [innerB + inward * 0.6, pr.y + hb + 0.5, shoeZ],
              [innerT + inward * 0.6, tipY + ht + 0.5, bladeTop],
              3, er, eg, eb, 1,
            );
          }
          const barX0 = leftX + lean + htW + 5;
          const barX1 = rightX - lean - htW - 5;
          const barW = Math.max(8, barX1 - barX0);
          const barCx = (barX0 + barX1) * 0.5;
          withAnim(1, vh, () => {
            pushOBox(barCx, tipY, z0 + 80, barW, gd - 4, 5, 0, IVORY[0], IVORY[1], IVORY[2]);
            pushOBox(barCx, tipY, z0 + 79, barW - 4, 3, 1.2, 0, WHITE_HOT[0], WHITE_HOT[1], WHITE_HOT[2], 1);
            for (const ex of [barX0 + 2, barX1 - 2]) {
              pushOcta(ex, tipY, z0 + 82.5, 2.4, 3, 0, CYAN[0], CYAN[1], CYAN[2], 1);
            }
          });
          const cxL = leftX + hbW;
          const cxR = rightX - hbW;
          for (const [cyOff, k] of [[-3.5, 1.0], [-2.5, 0.6]] as const) {
            const yy = pr.y + cyOff;
            pushHoloQuad([cxL, yy, z0 + 1], [cxR, yy, z0 + 1], [barX1, yy, z0 + 79], [barX0, yy, z0 + 79], 0.05 * k, 0.22 * k, 0.28 * k);
          }
          const [fr, fg, fb] = cy3(0.75);
          pushMatBox3D(pr.x, tipY, z0, Math.max(8, cxR - cxL), 2.5, 0.5, fr, fg, fb, true);
          // Asymmetric cantilevered sensor boom + hex lens on side mx
          const sideFx = mx > 0 ? rightX : leftX;
          const sideInward = mx > 0 ? -1 : 1;
          const outward = -sideInward;
          const bladeOuterAt = (zz: number) => {
            const t = (zz - shoeZ) / (bladeTop - shoeZ);
            return (sideFx - sideInward * hbW) + (sideInward * lean + sideInward * (hbW - htW)) * t;
          };
          const s0: V3 = [bladeOuterAt(z0 + 50) + outward * 1, pr.y - 1, z0 + 50];
          const s1: V3 = [s0[0] + outward * 16, pr.y - 2, z0 + 64];
          pushStrut(s0, s1, 3, GUN[0], GUN[1], GUN[2]);
          pushFrustum(s1[0], s1[1], s1[2] - 2, 4, 3, 4, 6, 0, PALE[0], PALE[1], PALE[2], 1);
        } else if (pr.kind === 'light_barrier') {
          // HOVER SHIELD PROJECTOR (pass 3): ivory trapezoid sled (depth 10) over a gunmetal keel,
          // amber-tipped chevron fins, a 34u translucent hard-light wall with hex-cell lines,
          // a floating top edge and embedded diamonds. No posts anywhere.
          const vh = vhOf(pr.x, pr.y);
          const bw = Math.max(24, pr.w);
          const bd = Math.max(8, pr.d);
          const bh = Math.max(34, pr.h);
          const isHoriz = bw >= bd;
          const span = isHoriz ? bw : bd;
          const z0 = pr.baseZ;
          const L = (a: number, c: number, zz: number): V3 => (isHoriz ? [pr.x + a, pr.y + c, zz] : [pr.x + c, pr.y + a, zz]);
          const len = span - 4;
          const wl = span - 10;
          const ctr = L(0, 0, z0);
          pushHoloDisc(ctr[0], ctr[1], z0 + 0.35, isHoriz ? span * 0.75 : 18, isHoriz ? 18 : span * 0.75, [0.05, 0.2, 0.25]);
          withAnim(1, vh, () => {
            const hl = len * 0.5;
            pushHull8([
              L(-hl + 3, -3, z0 + 3), L(hl - 3, -3, z0 + 3), L(hl - 3, 3, z0 + 3), L(-hl + 3, 3, z0 + 3),
              L(-hl, -5, z0 + 9), L(hl, -5, z0 + 9), L(hl, 5, z0 + 9), L(-hl, 5, z0 + 9),
            ], IVORY[0], IVORY[1], IVORY[2]);
            const kc = L(0, 0, z0 + 1.6);
            pushOBox(kc[0], kc[1], z0 + 1.6, isHoriz ? len - 10 : 4, isHoriz ? 4 : len - 10, 1.6, 0, GUN[0], GUN[1], GUN[2]);
            const [ur, ug, ub] = cy3(0.8);
            pushOBox(kc[0], kc[1], z0 + 1.0, isHoriz ? len - 14 : 3, isHoriz ? 3 : len - 14, 0.6, 0, ur, ug, ub, 1);
            for (const sgn of [-1, 1]) {
              for (const c of [-3.5, 3.5]) {
                pushStrut(L(sgn * (hl - 1), c, z0 + 8), L(sgn * (hl + 7), c / 3, z0 + 13), 3, GUN[0], GUN[1], GUN[2]);
              }
              const tip = L(sgn * (hl + 7.5), 0, z0 + 13);
              const [ar, ag, ab] = am3(0.9);
              pushOcta(tip[0], tip[1], tip[2], 2.4, 3.2, 0, ar, ag, ab, 1);
            }
            pushHoloQuad(L(-wl * 0.5, 0, z0 + 9), L(wl * 0.5, 0, z0 + 9), L(wl * 0.5, 0, z0 + bh), L(-wl * 0.5, 0, z0 + bh), 0.06, 0.26, 0.32);
            // Hex-cell lines: 3 dim horizontal emissive struts inside the hard-light plane
            const [lr, lg, lb] = cy3(0.4);
            for (let k = 1; k <= 3; k++) {
              const lz = z0 + 9 + (k * (bh - 9)) / 4;
              pushStrut(L(-wl * 0.5 + 2, 0.4, lz), L(wl * 0.5 - 2, 0.4, lz), 2.5, lr, lg, lb, 1);
            }
            const [tr0, tg0, tb0] = cy3(0.9);
            pushStrut(L(-wl * 0.5, 0, z0 + bh + 2), L(wl * 0.5, 0, z0 + bh + 2), 3, tr0, tg0, tb0, 1);
            for (let i = 0; i < 3; i++) {
              const fh = vhOf(pr.x + i * 17.3, pr.y - i * 9.1);
              const dp = L((i - 1) * (wl / 3), 0.6, z0 + 12 + fh * Math.max(1, bh - 18));
              pushOcta(dp[0], dp[1], dp[2], 2.4, 3, 45 * DEG, PALE[0], PALE[1], PALE[2], 1);
            }
          });
        } else if (pr.kind === 'data_terminal') {
          // CANTILEVER HOLO-KIOSK (pass 3): gunmetal back-leaning stem, IVORY 34u console shell pitched
          // toward the camera with an AMBER screen face, and a hovering amber 36x22 holo screen + UI bars.
          const vh = vhOf(pr.x, pr.y);
          const mx = vh < 0.5 ? 1 : -1;
          const z0 = pr.baseZ;
          const stemX = pr.x + mx * 7;
          pushHoloDisc(pr.x, pr.y, z0 + 0.35, 30, 22, [0.1, 0.06, 0.015]);
          pushContactShadow(pr.x, pr.y, z0, 28, 16);
          const stemPitch = -18 * DEG;
          pushTiltSlab(stemX, pr.y, z0, 10, 8, 20, stemPitch, 0, GUN[0], GUN[1], GUN[2]);
          const stemTopY = pr.y + 20 * Math.sin(stemPitch);
          const stemTopZ = z0 + 20 * Math.cos(stemPitch);
          const [sr, sg, sb] = cy3(0.65);
          pushOBox(stemX, stemTopY, stemTopZ, 7, 5, 1.5, 0, sr, sg, sb, 1);
          const conX = pr.x - mx * 2;
          const conY = stemTopY + 2;
          const conZ = stemTopZ + 1.5;
          const conPitch = 30 * DEG;
          pushTiltSlab(conX, conY, conZ, 34, 14, 3, conPitch, 0, IVORY[0], IVORY[1], IVORY[2]);
          const [ar, ag, ab] = am3(0.75);
          pushTiltSlab(conX, conY, conZ, 26, 10, 0.6, conPitch, 0, ar, ag, ab, 1, 3);
          const xs = conX - mx * 3;
          const ys = conY - 5;
          const zb = conZ + 3 + 9;
          const sh = 22;
          const back = sh * Math.sin(10 * DEG);
          pushHoloTri([conX - 13, conY - 3, conZ + 3], [conX + 13, conY - 3, conZ + 3], [xs, ys, zb], 0.12, 0.07, 0.02);
          withAnim(1, vh, () => {
            pushHoloQuad([xs - 18, ys, zb], [xs + 18, ys, zb], [xs + 18, ys - back, zb + sh], [xs - 18, ys - back, zb + sh], 0.32, 0.19, 0.05);
            for (let i = 0; i < 4; i++) {
              const hh = 4 + i * 4.5;
              const blen = 8 + vhOf(pr.x + i * 5.1, pr.y + i * 3.7) * 18;
              const by = ys - back * (hh / sh) + 0.5;
              const k = i === 3 ? WHITE_HOT : am3(0.85);
              pushStrut([xs - 14, by, zb + hh], [xs - 14 + blen, by, zb + hh], 2.5, k[0], k[1], k[2], 1);
            }
          });
        } else if ((pr.kind as string) === 'relay_mast') {
          // GANTRY RELAY MAST (pass 3): silver hex base, IVORY 3.5u triangular rails, GUNMETAL 2.5u braces
          // every 16u (no sub-pixel lattice, no tripod feet), gunmetal boom + counterweight, an ivory
          // dish pod pitched toward the camera with a cyan core, and a hovering AMBER beacon.
          const vh = vhOf(pr.x, pr.y);
          const mx = vh < 0.5 ? 1 : -1;
          const z0 = pr.baseZ;
          const mh = Math.max(56, pr.h - 8);
          const rot = vh * Math.PI * 2;
          const dx = mx * mh * Math.tan(6 * DEG);
          const zr = z0 + 3;
          pushHoloDisc(pr.x, pr.y, z0 + 0.35, 22, 22, [0.09, 0.055, 0.015]);
          pushContactShadow(pr.x, pr.y, z0, 20, 20);
          pushFrustum(pr.x, pr.y, z0, 11, 9.5, 3, 6, rot, SILVER[0], SILVER[1], SILVER[2]);
          const B: V3[] = [];
          const T: V3[] = [];
          for (let i = 0; i < 3; i++) {
            const a = rot + (i * Math.PI * 2) / 3;
            B.push([pr.x + Math.cos(a) * 8, pr.y + Math.sin(a) * 8, zr]);
            T.push([pr.x + dx + Math.cos(a) * 4, pr.y + Math.sin(a) * 4, z0 + mh]);
          }
          const railAt = (i: number, zz: number): V3 => vLerp(B[i], T[i], (zz - zr) / (z0 + mh - zr));
          for (let i = 0; i < 3; i++) pushStrut(B[i], T[i], 3.5, IVORY[0], IVORY[1], IVORY[2]);
          for (let za = zr + 4; za + 16 <= z0 + mh; za += 16) {
            for (let i = 0; i < 3; i++) {
              const j = (i + 1) % 3;
              pushStrut(railAt(i, za), railAt(j, za + 16), 2.5, GUN[0], GUN[1], GUN[2]);
              pushStrut(railAt(i, za), railAt(j, za), 2.5, GUN[0], GUN[1], GUN[2]);
            }
          }
          const boomZ = z0 + Math.min(52, mh - 6);
          const A: V3 = [pr.x + dx * ((boomZ - zr) / (z0 + mh - zr)), pr.y, boomZ];
          const E: V3 = [A[0] + mx * 28, A[1], boomZ];
          pushStrut(A, E, 3, GUN[0], GUN[1], GUN[2]);
          const cw: V3 = [A[0] - mx * 9, A[1], boomZ - 4];
          pushStrut(A, [cw[0], cw[1], boomZ], 3, GUN[0], GUN[1], GUN[2]);
          pushOBox(cw[0], cw[1], cw[2], 8, 8, 6, 0, GUN[0] * 1.3, GUN[1] * 1.3, GUN[2] * 1.3);
          pushTiltSlab(E[0], E[1] + 1, E[2] - 1, 14, 14, 3, 40 * DEG, 0, IVORY[0], IVORY[1], IVORY[2]);
          const [dr, dg, db] = cy3(0.85);
          pushTiltSlab(E[0], E[1] + 1, E[2] - 1, 5, 5, 0.6, 40 * DEG, 0, dr, dg, db, 1, 3);
          pushHoloTri([E[0], E[1] + 3, E[2] + 1], [E[0] - 8, E[1] + 22, E[2] - 12], [E[0] + 8, E[1] + 22, E[2] - 12], 0.04, 0.16, 0.2);
          withAnim(1, vh, () => {
            const [ar, ag, ab] = am3(0.95);
            pushOcta(pr.x + dx, pr.y, z0 + mh + 5, 3, 4, rot, ar, ag, ab, 1);
          });
        } else if ((pr.kind as string) === 'data_shard') {
          // DATA SHARD CLUSTER (non-blocking atmosphere): hovering octahedron crystals, mostly over the abyss
          const vh = vhOf(pr.x, pr.y);
          const count = 3 + Math.floor(vh * 3);
          const zc = pr.baseZ < 0 ? -18 : pr.baseZ + 14;
          const spread = Math.max(12, Math.min(24, pr.w * 0.6));
          for (let i = 0; i < count; i++) {
            const hv = vhOf(pr.x + i * 31.7, pr.y - i * 17.9);
            const ang = vh * Math.PI * 2 + i * 2.39996;
            const rad = i === 0 ? 0 : spread * (0.45 + 0.55 * hv);
            const size = (2.5 + hv * 2.5) * 1.5;
            const dark = i % 3 === 2;
            withAnim(hv < 0.5 ? 2 : 3, vh + i * 0.27, () => {
              const x = pr.x + Math.cos(ang) * rad;
              const y = pr.y + Math.sin(ang) * rad;
              const z = zc + (hv - 0.5) * 16;
              if (dark) pushOcta(x, y, z, size, size * 1.5, ang, 0.08, 0.1, 0.14, 0);
              else pushOcta(x, y, z, size, size * 1.5, ang, CYAN[0] * 0.55, CYAN[1] * 0.55, CYAN[2] * 0.55, 1);
            });
          }
        } else {
          // anvil / smithy station
          pushMatBox3D(pr.x, pr.y, pr.baseZ, pr.w - 10, pr.d - 6, 9, 0.42, 0.23, 0.11);
          pushMatBox3D(pr.x, pr.y, pr.baseZ + 9, pr.w, pr.d - 2, 6, 0.28, 0.3, 0.36);
        }
      }

      // True 3D Iron Wall-Mounted Torch Sconces (or sleek cyan light nodes in cyber_grid)
      for (const t of torches) {
        if (isCyber) {
          // Small hex emitter + floating crystal (wall-mounted light node)
          pushCrystalNode(t.x, t.y, t.z - 4, 6, 3, vhOf(t.x, t.y));
        } else if (isTokyo) {
          // Wall-hung chochin on a charcoal bracket
          pushStrut([t.x, t.y, t.z + 2], [t.x, t.y + 5, t.z + 2], 1.6, NT_CHAR[0], NT_CHAR[1], NT_CHAR[2]);
          pushChochin(t.x, t.y + 5, t.z + 2, 3.6, 8, NT_WARM, vhOf(t.x, t.y));
        } else {
          pushBox3D(t.x, t.y, t.z - 8, 5, 5, 12, 0.55);
          pushBox3D(t.x, t.y, t.z + 4, 8, 8, 3, 0.65);
        }
      }

      // True 3D Crenellated Battlement Parapets (or sleek hard-light barriers in cyber_grid)
      for (const pw of parapets) {
        if (isCyber) {
          // Obsidian base rail (h=4) + thinner glowing cyan/amber hard-light glass barrier (NO stone merlons)
          pushMatBox3D(pw.x, pw.y, pw.baseZ, pw.w, pw.d, 4, 0.08, 0.1, 0.14);
          const glassW = pw.merlons === 'x' ? pw.w : Math.min(pw.w, 3);
          const glassD = pw.merlons === 'x' ? Math.min(pw.d, 3) : pw.d;
          pushContactShadow(pw.x, pw.y, pw.baseZ, pw.w, pw.d);
          const glassH = Math.max(8, pw.h - 2);
          pushMatBox3D(pw.x, pw.y, pw.baseZ + 4, glassW, glassD, glassH, 0.14, 0.78, 0.96, true);
          pushMatBox3D(pw.x, pw.y, pw.baseZ + 4 + glassH, glassW, glassD, 2.5, 0.45, 0.96, 1.0, true);
        } else if (isTokyo) {
          // Steel guard rail: yellow/black kick band, charcoal posts every 16u, chrome top & mid rails
          const alongX = pw.merlons === 'x';
          const len = alongX ? pw.w : pw.d;
          const thick = Math.min(alongX ? pw.d : pw.w, 3);
          const railH = 16;
          // Camera-facing (drop on the SOUTH side) rails never run as a solid full-length wall:
          // collision is unchanged, but they render as a low see-through post-and-wire rail
          const southTy = Math.floor((pw.y + pw.d * 0.5 + 4) / CASTLE_TILE);
          const southTx = Math.floor(pw.x / CASTLE_TILE);
          if (alongX && cellZ(southTx, southTy) < pw.baseZ - 1) {
            const pN = Math.max(2, Math.round(len / 32) + 1);
            for (let i = 0; i < pN; i++) {
              const o = -len * 0.5 + 1.5 + (i * (len - 3)) / (pN - 1);
              ntBox(pw.x + o, pw.y, pw.baseZ, 2.5, 2.5, 9, NT_CHAR);
            }
            ntBox(pw.x, pw.y, pw.baseZ + 9, pw.w, 1.2, 1.2, NT_CHROME);
            continue;
          }
          pushContactShadow(pw.x, pw.y, pw.baseZ, pw.w, pw.d);
          const segN = Math.max(1, Math.round(len / 8));
          const segL = len / segN;
          for (let i = 0; i < segN; i++) {
            const o = -len * 0.5 + (i + 0.5) * segL;
            const c: V3 = i % 2 === 0 ? [0.8, 0.64, 0.14] : NT_CHAR;
            ntBox(alongX ? pw.x + o : pw.x, alongX ? pw.y : pw.y + o, pw.baseZ, alongX ? segL : thick, alongX ? thick : segL, 3, c);
          }
          const postN = Math.max(2, Math.round(len / 16) + 1);
          for (let i = 0; i < postN; i++) {
            const o = -len * 0.5 + 1.5 + (i * (len - 3)) / (postN - 1);
            ntBox(alongX ? pw.x + o : pw.x, alongX ? pw.y : pw.y + o, pw.baseZ + 3, 3, 3, railH - 3, NT_CHAR);
          }
          ntBox(pw.x, pw.y, pw.baseZ + railH * 0.55, alongX ? pw.w : 1.4, alongX ? 1.4 : pw.d, 1.4, NT_STEEL);
          ntBox(pw.x, pw.y, pw.baseZ + railH, alongX ? pw.w : 3, alongX ? 3 : pw.d, 1.8, NT_CHROME);
        } else {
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
      }

      // Outer Perimeter + Out-of-Bounds Terrain Skirt (eliminates empty grey void beyond edges)
      const wallTop = CASTLE_TIER_H * 2 + 28;
      const skirt = 480;
      // Cyber: seamless lineless void (mat 6) sunk below the abyss so the grid never reaches the foreground
      const skirtZ = isCyber || isTokyo ? chasmZ - 24 : isBattlefield ? -8 : -20;
      const skirtMat = isCyber || isTokyo ? 6 : 5;
      pushFloorQuad(-skirt, -skirt, skirtZ, 0, -skirt, skirtZ, 0, h + skirt, skirtZ, -skirt, h + skirt, skirtZ, skirtMat);
      pushFloorQuad(w, -skirt, skirtZ, w + skirt, -skirt, skirtZ, w + skirt, h + skirt, skirtZ, w, h + skirt, skirtZ, skirtMat);
      pushFloorQuad(0, h, skirtZ, w, h, skirtZ, w, h + skirt, skirtZ, 0, h + skirt, skirtZ, skirtMat);
      pushFloorQuad(0, -skirt, skirtZ, w, -skirt, skirtZ, w, 0, skirtZ, 0, 0, skirtZ, skirtMat);

      if (isCyber) {
        // Distant fogged city megastructures — NORTH (behind the arena) and far W/E flanks only.
        // Nothing is ever placed south of the arena (closest to camera). Cyan-only bands at 0.45.
        // Vertical gradient sky backdrop (per-vertex colour, pre-compensated for emissive gain + fog):
        // teal horizon glow -> magenta band -> deep indigo zenith, far behind the skyline.
        const skyX0 = -900;
        const skyX1 = w + 900;
        const skyY = -700;
        const skyTeal: V3 = [0.04, 0.28, 0.36];
        const skyMag: V3 = [0.2, 0.07, 0.31];
        const skyIndigo: V3 = [0.04, 0.027, 0.147];
        pushGradQuad([skyX0, skyY, skirtZ - 600], [skyX1, skyY, skirtZ - 600], [skyX1, skyY, 40], [skyX0, skyY, 40], skyTeal, skyMag, 1);
        pushGradQuad([skyX0, skyY, 40], [skyX1, skyY, 40], [skyX1, skyY, 700], [skyX0, skyY, 700], skyMag, skyIndigo, 1);

        // City megastructures: textured lit-window facades (front/W/E) + dark roof + crown bands
        const emitSkyTower = (tx: number, ty: number, tw: number, td: number, th: number) => {
          const x0 = tx - tw * 0.5;
          const x1 = tx + tw * 0.5;
          const y0 = ty - td * 0.5;
          const y1 = ty + td * 0.5;
          const zt = skirtZ + th;
          pushWallQuad(x0, y1, x1, y1, skirtZ, zt, 0.62, 0.66, 0.78);
          pushWallQuad(x0, y0, x0, y1, skirtZ, zt, 0.42, 0.45, 0.55);
          pushWallQuad(x1, y1, x1, y0, skirtZ, zt, 0.34, 0.36, 0.46);
          pushFace4([x0, y0, zt], [x1, y0, zt], [x1, y1, zt], [x0, y1, zt], 0.05, 0.07, 0.11, 0);
          const k = 0.45;
          pushMatBox3D(tx, ty, skirtZ + th - 2.5, tw + 1.5, td + 1.5, 2.5, 0.14 * k, 0.92 * k, 1.0 * k, true);
          if (th > 50) {
            pushMatBox3D(tx, ty, skirtZ + th * 0.62, tw + 1, td + 1, 2.5, 0.14 * k * 0.8, 0.92 * k * 0.8, 1.0 * k * 0.8, true);
          }
          if (th > 90) {
            pushMatBox3D(tx, ty, skirtZ + th * 0.34, tw + 1, td + 1, 2.5, 0.14 * k * 0.6, 0.92 * k * 0.6, 1.0 * k * 0.6, true);
          }
        };
        for (let ry = 36; ry < h; ry += 108) {
          const h1 = 68 + ((ry * 13) % 72);
          const h2 = 104 + ((ry * 17) % 88);
          emitSkyTower(-96, ry, 52, 68, h1);
          emitSkyTower(w + 96, ry + 24, 52, 68, h1 + 14);
          emitSkyTower(-190, ry + 42, 74, 82, h2);
          emitSkyTower(w + 190, ry + 10, 74, 82, h2 + 22);
        }
        for (const [rowY, rowStep, rowOff] of [[-120, 130, 0], [-300, 150, 65]] as const) {
          for (let rx = -200 + rowOff; rx < w + 200; rx += rowStep) {
            const hh = ((rx * 31 + rowY * 7) >>> 0) % 997;
            const th = 140 + (hh % 121);
            const tw = 60 + ((hh * 7) % 51);
            const td = 60 + ((hh * 13) % 31);
            emitSkyTower(rx, rowY, tw, td, th);
          }
        }

        // ~50 floating data motes (2x2 additive holo quads) drifting over the abyss and the decks
        for (let i = 0; i < 52; i++) {
          const hx = vhOf(i * 13.37 + 1.1, i * 7.91 + 3.3);
          const hy = vhOf(i * 5.17 + 9.4, i * 11.23 + 0.7);
          const hz = vhOf(i * 3.71 + 4.2, i * 2.93 + 8.8);
          const mx0 = 24 + hx * (w - 48);
          const my0 = 24 + hy * (h - 48);
          const cz = cellZ(Math.floor(mx0 / CASTLE_TILE), Math.floor(my0 / CASTLE_TILE));
          const mz = cz <= chasmZ + 0.5 ? chasmZ + 14 + hz * 40 : cz + 14 + hz * 30;
          const amberMote = i % 9 === 0;
          const mc: V3 = amberMote ? [0.42, 0.25, 0.06] : [0.1, 0.45, 0.55];
          withAnim(2 + (i % 2), hz, () => {
            pushHoloQuad([mx0 - 1, my0, mz - 1], [mx0 + 1, my0, mz - 1], [mx0 + 1, my0, mz + 1], [mx0 - 1, my0, mz + 1], mc[0], mc[1], mc[2]);
          });
        }
      } else if (isTokyo) {
        pushTokyoSkyline(skirtZ);
      } else {
        // Stepped 3D rocky out-of-bounds cliff/boulder formations framing West, East & South edges
        const [sr, sg, sb] = theme.skirtColor;
        for (let ry = 40; ry < h; ry += 110) {
          const bw = 56 + ((ry * 7) % 36);
          const bh = 28 + ((ry * 11) % 26);
          pushMatBox3D(-bw * 0.5 - 6, ry, skirtZ, bw, 86, bh, sr * 1.35, sg * 1.35, sb * 1.35);
          pushMatBox3D(w + bw * 0.5 + 6, ry + 28, skirtZ, bw, 86, bh, sr * 1.35, sg * 1.35, sb * 1.35);
          pushMatBox3D(-bw - 42, ry + 40, skirtZ, 82, 96, bh + 18, sr * 1.05, sg * 1.05, sb * 1.05);
          pushMatBox3D(w + bw + 42, ry + 10, skirtZ, 82, 96, bh + 18, sr * 1.05, sg * 1.05, sb * 1.05);
        }
        for (let rx = 60; rx < w; rx += 140) {
          const bh = 18 + ((rx * 5) % 14);
          pushMatBox3D(rx, h + 38, skirtZ, 98, 56, bh, sr * 1.25, sg * 1.25, sb * 1.25);
        }
      }

      if (isCyber) {
        // Sleek obsidian perimeter curb walls with glowing electric-cyan rail trim (NO stone merlons or dirt berms)
        // N/W/E curbs rooted at the abyss floor (no floating slabs) — height fog swallows their bases
        pushMatBox3D(w * 0.5, CASTLE_TILE * 0.5, chasmZ, w, CASTLE_TILE, 18 - chasmZ, 0.07, 0.08, 0.12);
        pushMatBox3D(w * 0.5, CASTLE_TILE - 1.5, 18, w, 3, 2.5, 0.14 * 0.7, 0.92 * 0.7, 1.0 * 0.7, true);
        pushMatBox3D(CASTLE_TILE * 0.5, h * 0.5, chasmZ, CASTLE_TILE, h, 14 - chasmZ, 0.07, 0.08, 0.12);
        pushMatBox3D(CASTLE_TILE - 1.5, h * 0.5, 14, 3, h, 2.5, 0.14 * 0.7, 0.92 * 0.7, 1.0 * 0.7, true);
        pushMatBox3D(w - CASTLE_TILE * 0.5, h * 0.5, chasmZ, CASTLE_TILE, h, 14 - chasmZ, 0.07, 0.08, 0.12);
        pushMatBox3D(w - CASTLE_TILE + 1.5, h * 0.5, 14, 3, h, 2.5, 0.14 * 0.7, 0.92 * 0.7, 1.0 * 0.7, true);
        // South edge = low-profile cutaway: 1.5u dark lip + dim rail, only over walkable bottom-row cells
        const southRow = rows - 1;
        for (let x = 0; x < cols; x++) {
          const t = tiers[southRow * cols + x];
          if (t <= -2 && bridges[southRow * cols + x] !== 1) continue;
          const lx0 = x * CASTLE_TILE;
          if (lx0 >= w) continue;
          const lw = Math.min(CASTLE_TILE, w - lx0);
          const lz = t <= -2 ? 0 : t * CASTLE_TIER_H;
          pushMatBox3D(lx0 + lw * 0.5, h - 2, lz, lw, 4, 1.5, 0.05, 0.06, 0.09);
          pushMatBox3D(lx0 + lw * 0.5, h - 2, lz + 1.5, lw, 2.5, 0.8, 0.08, 0.42, 0.52, true);
        }
      } else if (isTokyo) {
        // Storefront city blocks rooted in the void: N lit facade + pink roof neon + vertical sign blades,
        // W/E low blocks with amber rails, low-profile amber south cutaway lip
        // Canal / arcade: real 1-storey shopfront (64u above the row-1 floor, band 1).
        // Rooftop: low 16u concrete roof edge (band 0 plinth lip, band 2 structure below) — no shops.
        const isRoof = castle.stage === 'castle_dungeon';
        let floorTop = 0;
        for (let x = 0; x < cols; x++) {
          const t1 = tiers[cols + x];
          if (t1 >= 0) floorTop = Math.max(floorTop, t1 * CASTLE_TIER_H);
        }
        const isPlaza = castle.stage === 'castle_hall';
        const facadeH = isPlaza ? 96 : 64;
        const nH = isRoof ? 16 : floorTop + facadeH;
        const blk: V3 = [0.08, 0.075, 0.1];
        ntBox(w * 0.5, CASTLE_TILE * 0.5, chasmZ, w, CASTLE_TILE, nH - chasmZ, blk);
        const fy = CASTLE_TILE + 0.25;
        if (isRoof) {
          pushWallQuad(0, fy, w, fy, nH - 26, nH, 0.8, 0.78, 0.82, 0);
          pushWallQuad(0, fy, w, fy, chasmZ, nH - 26, 0.8, 0.78, 0.82, 2);
          ntBox(w * 0.5, CASTLE_TILE * 0.5, nH, w, CASTLE_TILE, 2, [0.42, 0.44, 0.48]);
        } else {
          pushWallQuad(0, fy, w, fy, nH - facadeH, nH, 0.8, 0.78, 0.82, 1);
          if (nH - facadeH > chasmZ) pushWallQuad(0, fy, w, fy, chasmZ, nH - facadeH, 0.8, 0.78, 0.82, 0);
          ntBox(w * 0.5, CASTLE_TILE * 0.5, nH, w, CASTLE_TILE + 1, 3, isPlaza ? [0.24, 0.24, 0.27] : NT_CHAR);
        }
        if (isPlaza) {
          // Illuminated cantilevered entrance canopy over the grand steps (2 steel hangers)
          const cz = floorTop + 60;
          ntBox(w * 0.5, CASTLE_TILE + 20, cz, 320, 40, 3, NT_CHAR);
          ntBox(w * 0.5, CASTLE_TILE + 39, cz - 0.8, 316, 1.5, 0.8, NT_WARM, true);
          ntBox(w * 0.5, CASTLE_TILE + 20, cz - 0.4, 300, 30, 0.4, k3(NT_WARM, 0.5), true);
          for (const hx of [-120, 120]) {
            pushStrut([w * 0.5 + hx, CASTLE_TILE + 38, cz + 3], [w * 0.5 + hx, CASTLE_TILE + 1, cz + 30], 1.8, NT_STEEL[0], NT_STEEL[1], NT_STEEL[2]);
          }
          pushGlowDecal(w * 0.5, CASTLE_TILE + 26, floorTop, 300, 36, k3(NT_WARM, 0.1));

          // The big Shinjuku tower looming over the forecourt (band 3 floor-height curtain wall)
          const tx0 = w * 0.18;
          const tx1 = w * 0.82;
          const ty0 = -240;
          const ty1 = -40;
          const tTop = 520;
          const tBase = chasmZ - 24;
          pushWallQuad(tx0, ty1, tx1, ty1, tBase, tTop, 0.62, 0.58, 0.58, 3);
          pushWallQuad(tx0, ty0, tx0, ty1, tBase, tTop, 0.4, 0.37, 0.4, 3);
          pushWallQuad(tx1, ty1, tx1, ty0, tBase, tTop, 0.32, 0.3, 0.34, 3);
          pushFace4([tx0, ty0, tTop], [tx1, ty0, tTop], [tx1, ty1, tTop], [tx0, ty1, tTop], 0.06, 0.05, 0.08, 0);
          // Setback crown + neon crown bands + red aviation lights
          const cx0 = w * 0.3;
          const cx1 = w * 0.7;
          pushWallQuad(cx0, ty1 - 40, cx1, ty1 - 40, tTop, tTop + 80, 0.5, 0.47, 0.48, 3);
          pushWallQuad(cx0, ty0 + 40, cx0, ty1 - 40, tTop, tTop + 80, 0.34, 0.32, 0.35, 3);
          pushWallQuad(cx1, ty1 - 40, cx1, ty0 + 40, tTop, tTop + 80, 0.28, 0.26, 0.3, 3);
          pushFace4([cx0, ty0 + 40, tTop + 80], [cx1, ty0 + 40, tTop + 80], [cx1, ty1 - 40, tTop + 80], [cx0, ty1 - 40, tTop + 80], 0.06, 0.05, 0.08, 0);
          ntBox((tx0 + tx1) * 0.5, (ty0 + ty1) * 0.5, tTop - 4, tx1 - tx0 + 2, ty1 - ty0 + 2, 4, k3(NT_CYAN, 0.55), true);
          ntBox((cx0 + cx1) * 0.5, (ty0 + ty1) * 0.5, tTop + 76, cx1 - cx0 + 2, ty1 - ty0 - 78, 4, k3(NT_PINK, 0.6), true);
          for (const ax of [cx0 + 4, cx1 - 4]) ntBox(ax, ty1 - 44, tTop + 80, 4, 4, 4, [0.95, 0.12, 0.1], true);

          // W / E covered side arcade awnings (arcade cabs tuck beneath); posts dodge props
          const ay0 = 7 * CASTLE_TILE;
          const ay1 = h - 2 * CASTLE_TILE;
          for (const side of [-1, 1]) {
            const ax = side < 0 ? 52 : w - 52;
            const px = side < 0 ? 68 : w - 68;
            ntBox(ax, (ay0 + ay1) * 0.5, 44, 40, ay1 - ay0, 2.5, NT_CHAR);
            ntBox(px + side * -3, (ay0 + ay1) * 0.5, 43, 1.5, ay1 - ay0 - 4, 0.8, NT_WARM, true);
            for (let py = ay0 + 16; py < ay1; py += 96) {
              const blocked = props3d.some((q) => Math.abs(q.x - px) < q.w * 0.5 + 8 && Math.abs(q.y - py) < q.d * 0.5 + 8)
                || braziers.some((b) => Math.hypot(b.x - px, b.y - py) < 20);
              if (!blocked) ntBox(px, py, 0, 3, 3, 44, NT_STEEL);
            }
          }
        }
        ntBox(w * 0.5, CASTLE_TILE - 1.5, nH + (isRoof ? 2 : 3), w, 3, 2.5, k3(isRoof ? NT_CYAN : NT_PINK, 0.7), true);
        let si = 0;
        for (let sx = 72; sx < w - 24; sx += 144) {
          const nc = NT_NEONS[si++ % 3];
          ntBox(sx, CASTLE_TILE * 0.5, nH, 8, 3, 21, NT_CHAR);
          ntBox(sx, CASTLE_TILE * 0.5 + 1.9, nH + 2, 6, 0.8, 17, k3(nc, 0.85), true);
        }
        ntBox(CASTLE_TILE * 0.5, h * 0.5, chasmZ, CASTLE_TILE, h, 14 - chasmZ, blk);
        ntBox(CASTLE_TILE - 1.5, h * 0.5, 14, 3, h, 2.5, k3(NT_WARM, 0.6), true);
        ntBox(w - CASTLE_TILE * 0.5, h * 0.5, chasmZ, CASTLE_TILE, h, 14 - chasmZ, blk);
        ntBox(w - CASTLE_TILE + 1.5, h * 0.5, 14, 3, h, 2.5, k3(NT_WARM, 0.6), true);
        const southRow = rows - 1;
        for (let x = 0; x < cols; x++) {
          const t = tiers[southRow * cols + x];
          if (t <= -2 && bridges[southRow * cols + x] !== 1) continue;
          const lx0 = x * CASTLE_TILE;
          if (lx0 >= w) continue;
          const lw = Math.min(CASTLE_TILE, w - lx0);
          const lz = t <= -2 ? 0 : t * CASTLE_TIER_H;
          pushMatBox3D(lx0 + lw * 0.5, h - 2, lz, lw, 4, 1.5, 0.06, 0.05, 0.07);
          pushMatBox3D(lx0 + lw * 0.5, h - 2, lz + 1.5, lw, 2.5, 0.8, 0.5, 0.3, 0.1, true);
        }
      } else if (castle.stage === 'battlefield') {
        pushBox3D(w * 0.5, CASTLE_TILE * 0.5, 0, w, CASTLE_TILE, wallTop, 0.96);
        for (let mx = CASTLE_TILE * 1.5; mx < w - CASTLE_TILE; mx += 40) {
          pushBox3D(mx, CASTLE_TILE * 0.5, wallTop, 18, CASTLE_TILE + 2, 10, 1.08);
        }
        // Low earthen & charred-timber perimeter berms along West, East, and South edges
        pushMatBox3D(CASTLE_TILE * 0.5, h * 0.5, 0, CASTLE_TILE, h, 20, 0.28, 0.21, 0.14);
        pushMatBox3D(w - CASTLE_TILE * 0.5, h * 0.5, 0, CASTLE_TILE, h, 20, 0.28, 0.21, 0.14);
        pushMatBox3D(w * 0.5, h - CASTLE_TILE * 0.5, 0, w, CASTLE_TILE, 10, 0.24, 0.18, 0.12);
      } else {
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

    this.wallVertCount = wallVerts.length / 9;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wallBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wallVerts), gl.STATIC_DRAW);

    this.holoVertCount = holoVerts.length / 9;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.holoBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(holoVerts.length ? holoVerts : [0, 0, 0, 0, 0, 0, 0, 0, 0]), gl.STATIC_DRAW);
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
    const biome: WorldBiomeId = castle?.biome ?? 'metal_castle';
    const theme = WORLD_BIOMES[biome] ?? WORLD_BIOMES.metal_castle;
    if (castle) {
      this.ensureCastleTextures(castle.stage, biome);
      this.ensureTileTexture(getCastleFloorTexture(castle.stage, biome));
    } else {
      this.ensureTileTexture(p.tileCanvas);
    }

    const vp = buildHd2dViewProjMatrix(p.camCX, p.camCY, this.viewW, this.viewH);
    const fog = castle ? theme.fog[castle.stage] : hexToRgb(p.bgHex);
    const ambient = castle ? theme.ambient[castle.stage] : [0.46, 0.44, 0.58];
    const lightColor = castle ? theme.lightColor : [1.0, 0.62, 0.28];
    const skirtColor = castle ? theme.skirtColor : [0.15, 0.13, 0.12];
    const chasmMode = castle ? theme.chasmMode[castle.stage] : 0.0;
    const trim = hexToRgb(p.beatProgress < 0.2 ? p.highlightHex : p.accentHex);
    // Optional readability look (defaults keep every non-cyber biome pixel-identical)
    const heightFog = castle ? theme.heightFog ?? 0 : 0;
    const southFade = castle ? theme.southFade ?? 0 : 0;
    const rimStrength = castle ? theme.rimStrength ?? 0 : 0;
    const rimColor = castle ? theme.rimColor ?? [0, 0, 0] : [0, 0, 0];
    const lightSigma = castle ? theme.lightSigma ?? 175 : 175;

    // vec4 lights: xyz position, w palette index. Cyber: lights 0-3 (ramp/bridge landings) amber,
    // 4-7 cyan. Every other biome keeps w = 0 => u_lightPal[0] = biome light colour (unchanged).
    const isCyberLook = !!castle && biome === 'cyber_grid';
    // Neon Tokyo: lights 0-3 warm sodium/lantern amber (pal 1), 4-7 alternate cyan (pal 0) / sakura (pal 2)
    const isTokyoLook = !!castle && biome === 'neon_tokyo';
    const lightArr = new Float32Array(32);
    let lightCount = 0;
    if (castle) {
      lightCount = Math.min(8, castle.braziers.length);
      for (let i = 0; i < lightCount; i++) {
        const b = castle.braziers[i];
        const isLanternHead = isTokyoLook && castle.stage === 'castle_hall' && i < 4;
        lightArr[i * 4] = isLanternHead ? b.x + 7 : b.x;
        lightArr[i * 4 + 1] = b.y;
        lightArr[i * 4 + 2] = isLanternHead ? b.z + 28 : b.z + 20;
        lightArr[i * 4 + 3] = isTokyoLook ? (i < 4 ? 1 : i % 2 === 1 ? 2 : 0) : isCyberLook && i < 4 ? 1 : 0;
      }
    }
    const themeExt = theme as { lightPalette?: ReadonlyArray<readonly [number, number, number]>; floorTileSpan?: number };
    const pal: ReadonlyArray<readonly [number, number, number]> = isCyberLook
      ? themeExt.lightPalette ?? [[0.24, 0.88, 1.0], [1.0, 0.66, 0.24], [1.0, 0.3, 0.84]]
      : isTokyoLook
      ? themeExt.lightPalette ?? [[0.22, 0.86, 1.0], [1.0, 0.68, 0.3], [1.0, 0.4, 0.72]]
      : [
        [lightColor[0], lightColor[1], lightColor[2]],
        [lightColor[0], lightColor[1], lightColor[2]],
        [lightColor[0], lightColor[1], lightColor[2]],
      ];
    const palArr = new Float32Array(9);
    for (let i = 0; i < 3; i++) {
      const c = pal[i] ?? pal[0];
      palArr[i * 3] = c[0];
      palArr[i * 3 + 1] = c[1];
      palArr[i * 3 + 2] = c[2];
    }
    const cyberTex = isCyberLook ? 1.0 : isTokyoLook ? 2.0 : 0.0;
    const floorTileSpan = castle
      ? themeExt.floorTileSpan ?? (isCyberLook || isTokyoLook ? 128.0 : castle.stage === 'battlefield' ? 256.0 : 64.0)
      : 64.0;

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
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_chasmMode'), chasmMode);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_floorTileSpan'), floorTileSpan);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_cyberTex'), cyberTex);
    gl.uniform3fv(gl.getUniformLocation(this.floorProg, 'u_lightPal'), palArr);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.floorProg, 'u_vp'), false, vp);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_arenaSize'), p.width, p.height);
    gl.uniform2f(gl.getUniformLocation(this.floorProg, 'u_playerPos'), p.playerX, p.playerY);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_beatPulse'), p.beatPulse);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_time'), p.elapsedSec ?? 0);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_fogColor'), fog[0], fog[1], fog[2]);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_ambientColor'), ambient[0], ambient[1], ambient[2]);
    gl.uniform3f(gl.getUniformLocation(this.floorProg, 'u_skirtColor'), skirtColor[0], skirtColor[1], skirtColor[2]);
    gl.uniform4fv(gl.getUniformLocation(this.floorProg, 'u_lights'), lightArr);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_lightCount'), lightCount);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_beatProgress'), p.beatProgress);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_heightFog'), heightFog);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_southFade'), southFade);
    gl.uniform1f(gl.getUniformLocation(this.floorProg, 'u_lightSigma'), lightSigma);
    gl.drawArrays(gl.TRIANGLES, 0, this.floorVertCount);

    // 2. Textured 3D Cliff Walls, Battlement Towers, Columns & Braziers
    gl.useProgram(this.wallProg);
    const wStride = 9 * 4;
    const wPos = gl.getAttribLocation(this.wallProg, 'a_pos');
    const wUv = gl.getAttribLocation(this.wallProg, 'a_uv');
    const wCol = gl.getAttribLocation(this.wallProg, 'a_color');
    const wAnim = gl.getAttribLocation(this.wallProg, 'a_anim');
    const bindWallAttribs = (buf: WebGLBuffer | null) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(wPos);
      gl.vertexAttribPointer(wPos, 3, gl.FLOAT, false, wStride, 0);
      gl.enableVertexAttribArray(wUv);
      gl.vertexAttribPointer(wUv, 2, gl.FLOAT, false, wStride, 3 * 4);
      gl.enableVertexAttribArray(wCol);
      gl.vertexAttribPointer(wCol, 3, gl.FLOAT, false, wStride, 5 * 4);
      if (wAnim >= 0) {
        gl.enableVertexAttribArray(wAnim);
        gl.vertexAttribPointer(wAnim, 1, gl.FLOAT, false, wStride, 8 * 4);
      }
    };
    bindWallAttribs(this.wallBuf);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.wallTex);
    gl.uniform1i(gl.getUniformLocation(this.wallProg, 'u_wallTex'), 3);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_isCastle'), isCastle);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.wallProg, 'u_vp'), false, vp);
    const trimOrRim = castle ? rimColor : trim;
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_trimColor'), trimOrRim[0], trimOrRim[1], trimOrRim[2]);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_fogColor'), fog[0], fog[1], fog[2]);
    gl.uniform3f(gl.getUniformLocation(this.wallProg, 'u_ambientColor'), ambient[0], ambient[1], ambient[2]);
    gl.uniform3fv(gl.getUniformLocation(this.wallProg, 'u_lightPal'), palArr);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_cyberTex'), cyberTex);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_trimAlpha'), 0.55 + p.beatPulse * 0.45);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_time'), p.elapsedSec ?? 0);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_beatPulse'), p.beatPulse);
    gl.uniform4fv(gl.getUniformLocation(this.wallProg, 'u_lights'), lightArr);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_lightCount'), lightCount);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_heightFog'), heightFog);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_southFade'), southFade);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_lightSigma'), lightSigma);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_chasmZ'), this.chasmZ);
    gl.uniform1f(gl.getUniformLocation(this.wallProg, 'u_rimStrength'), rimStrength);
    gl.uniform2f(gl.getUniformLocation(this.wallProg, 'u_arenaSize'), p.width, p.height);
    gl.drawArrays(gl.TRIANGLES, 0, this.wallVertCount);

    // 3. Additive hard-light holograms (depth-tested against opaque geometry, no depth writes)
    if (this.holoVertCount > 0) {
      bindWallAttribs(this.holoBuf);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, this.holoVertCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    if (wAnim >= 0) gl.disableVertexAttribArray(wAnim);

    return this.canvas;
  }
}
