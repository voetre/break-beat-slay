/**
 * Octopath-style HD-2D perspective projection & exact inverse ground-plane unprojection.
 * Keeps gameplay coordinates 100% orthogonal in GameEngine while rendering a tilted 2.5D stage.
 */

export const HD2D_TILT = 0.28;
export const HD2D_Y_SQUASH = 0.62;
export const HD2D_CENTER_Y_RATIO = 0.56;

export interface Hd2dPoint {
  sx: number;
  sy: number;
  scale: number;
  depth: number;
}

const MAX_NEAR_DEPTH = 2.2;

function clampDepth(d: number): number {
  return d > MAX_NEAR_DEPTH ? MAX_NEAR_DEPTH : d;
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
  const rx = wx - camCenterX;
  const ry = wy - camCenterY;
  const halfH = viewH * 0.5;
  const depth = clampDepth(ry / halfH);
  const scale = 1 / (1 - depth * HD2D_TILT);
  const sx = viewW * 0.5 + rx * scale;
  const sy = viewH * HD2D_CENTER_Y_RATIO + ry * HD2D_Y_SQUASH * scale - wz * scale;
  return { sx, sy, scale, depth };
}

/** Analytical inverse of projectHd2d on the wz = 0 ground plane for pixel-exact aiming. */
export function unprojectHd2d(
  sx: number,
  sy: number,
  camCenterX: number,
  camCenterY: number,
  viewW = 480,
  viewH = 270,
): { wx: number; wy: number } {
  const halfH = viewH * 0.5;
  const dy = sy - viewH * HD2D_CENTER_Y_RATIO;
  const denom = Math.max(0.05, HD2D_Y_SQUASH + (dy * HD2D_TILT) / halfH);
  const ry = dy / denom;
  const depth = clampDepth(ry / halfH);
  const scale = 1 / (1 - depth * HD2D_TILT);
  const rx = (sx - viewW * 0.5) / scale;
  return { wx: camCenterX + rx, wy: camCenterY + ry };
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
): boolean {
  const p = projectHd2d(wx, wy, 0, camCenterX, camCenterY, viewW, viewH);
  return p.sx > -margin && p.sx < viewW + margin && p.sy > -margin && p.sy < viewH + margin;
}
