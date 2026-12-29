/**
 * Octopath-style true 3D pinhole-camera perspective projection, exact inverse
 * ground-plane unprojection, and matching WebGL 4×4 view-projection matrix.
 * Keeps gameplay coordinates 100% orthogonal in GameEngine while rendering a rigid 3D stage.
 */

export const HD2D_FOV_Y_DEG = 36;
export const HD2D_PITCH_DEG = 40;
export const HD2D_NEAR_Z = 20;
export const HD2D_FAR_Z = 4000;

const PITCH_RAD = (HD2D_PITCH_DEG * Math.PI) / 180;
const SIN_P = Math.sin(PITCH_RAD);
const COS_P = Math.cos(PITCH_RAD);
const TAN_HALF_FOV = Math.tan((HD2D_FOV_Y_DEG * Math.PI) / 360);

/** Vertical foreshortening factor of the ground plane (sin(pitch)). */
export const HD2D_Y_SQUASH = SIN_P;

export interface Hd2dPoint {
  sx: number;
  sy: number;
  scale: number;
  depth: number;
}

function focalLength(viewH: number): number {
  return (viewH * 0.5) / TAN_HALF_FOV;
}

/** Projects a world-space point (wx, wy, wz) onto the 480×270 HD-2D viewport. */
export function projectHd2d(
  wx: number,
  wy: number,
  wz: number,
  camCenterX: number,
  camCenterY: number,
  viewW = 480,
  viewH = 270,
): Hd2dPoint {
  const f = focalLength(viewH);
  const D = f;
  const rx = wx - camCenterX;
  const ry = wy - camCenterY;
  const cy = ry * SIN_P - wz * COS_P;
  const cz = D - ry * COS_P - wz * SIN_P;
  const clampedCz = cz < HD2D_NEAR_Z ? HD2D_NEAR_Z : cz;
  const scale = f / clampedCz;
  const sx = viewW * 0.5 + rx * scale;
  const sy = viewH * 0.5 + cy * scale;
  const depth = (D - cz) / (viewH * 0.5);
  return { sx, sy, scale, depth };
}

/** Analytical inverse of projectHd2d on the `wz = planeZ` plane via 3D ray-plane intersection. */
export function unprojectHd2d(
  sx: number,
  sy: number,
  camCenterX: number,
  camCenterY: number,
  viewW = 480,
  viewH = 270,
  planeZ = 0,
): { wx: number; wy: number } {
  const f = focalLength(viewH);
  const D = f;
  const dy = sy - viewH * 0.5;
  const denom = Math.max(1e-3, SIN_P * D + dy * COS_P);
  const czAtPlane = D - planeZ * SIN_P;
  const ry = (dy * czAtPlane + planeZ * COS_P * D) / denom;
  const cz = Math.max(HD2D_NEAR_Z, D - ry * COS_P - planeZ * SIN_P);
  const scale = f / cz;
  const rx = (sx - viewW * 0.5) / scale;
  return { wx: camCenterX + rx, wy: camCenterY + ry };
}

/**
 * Column-major 4×4 WebGL view-projection matrix matching `projectHd2d` identically.
 */
export function buildHd2dViewProjMatrix(
  camCenterX: number,
  camCenterY: number,
  viewW = 480,
  viewH = 270,
): Float32Array {
  const f = focalLength(viewH);
  const D = f;
  const kx = (2 * f) / viewW;
  const ky = (2 * f) / viewH;
  const a = (HD2D_FAR_Z + HD2D_NEAR_Z) / (HD2D_FAR_Z - HD2D_NEAR_Z);
  const b = -(2 * HD2D_FAR_Z * HD2D_NEAR_Z) / (HD2D_FAR_Z - HD2D_NEAR_Z);
  const wOffset = D + COS_P * camCenterY;

  return new Float32Array([
    // Col 0
    kx, 0, 0, 0,
    // Col 1
    0, -ky * SIN_P, -a * COS_P, -COS_P,
    // Col 2
    0, ky * COS_P, -a * SIN_P, -SIN_P,
    // Col 3
    -kx * camCenterX, ky * SIN_P * camCenterY, a * wOffset + b, wOffset,
  ]);
}

/** Fast frustum cull for world-space objects in HD-2D view. */
export function isInHd2dView(
  wx: number,
  wy: number,
  camCenterX: number,
  camCenterY: number,
  margin = 72,
  viewW = 480,
  viewH = 270,
  wz = 0,
): boolean {
  const p = projectHd2d(wx, wy, wz, camCenterX, camCenterY, viewW, viewH);
  return p.sx > -margin && p.sx < viewW + margin && p.sy > -margin && p.sy < viewH + margin;
}
