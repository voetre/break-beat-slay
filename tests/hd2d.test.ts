import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SaveManager, SAVE_KEY } from '../src/game/SaveManager';
import { projectHd2d, unprojectHd2d } from '../src/graphics/Hd2dProjection';

describe('HD-2D projection & settings', () => {
  it('scales background smaller, center at 1.0, and foreground larger', () => {
    const camX = 640;
    const camY = 360;
    const back = projectHd2d(camX, camY - 100, 0, camX, camY);
    const mid = projectHd2d(camX, camY, 0, camX, camY);
    const front = projectHd2d(camX, camY + 100, 0, camX, camY);

    expect(back.scale).toBeLessThan(1.0);
    expect(mid.scale).toBeCloseTo(1.0, 5);
    expect(front.scale).toBeGreaterThan(1.0);
    expect(back.sy).toBeLessThan(mid.sy);
    expect(front.sy).toBeGreaterThan(mid.sy);
  });

  it('lifts wz > 0 upward on screen without shifting sx', () => {
    const p0 = projectHd2d(700, 400, 0, 640, 360);
    const pAir = projectHd2d(700, 400, 24, 640, 360);
    expect(pAir.sx).toBeCloseTo(p0.sx, 5);
    expect(pAir.sy).toBeLessThan(p0.sy);
  });

  it('round-trips unprojectHd2d(projectHd2d(wx, wy, 0)) within 1e-3', () => {
    const camX = 640;
    const camY = 360;
    for (const wx of [480, 560, 640, 720, 820]) {
      for (const wy of [260, 310, 360, 410, 460]) {
        const proj = projectHd2d(wx, wy, 0, camX, camY);
        const back = unprojectHd2d(proj.sx, proj.sy, camX, camY);
        expect(back.wx).toBeCloseTo(wx, 3);
        expect(back.wy).toBeCloseTo(wy, 3);
      }
    }
  });

  it('defaults hd2dMode to true in SaveManager and persists false', () => {
    expect(DEFAULT_SETTINGS.hd2dMode).toBe(true);
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    const sm1 = new SaveManager(storage);
    expect(sm1.getSettings().hd2dMode).toBe(true);
    sm1.updateSettings({ hd2dMode: false });

    const sm2 = new SaveManager(storage);
    expect(mem.has(SAVE_KEY)).toBe(true);
    expect(sm2.getSettings().hd2dMode).toBe(false);
  });

  it('keeps distant points round-tripping and world vertical lines collinear without kinking', () => {
    const camX = 640;
    const camY = 360;

    // Distant point near top of viewport (depth < -3)
    const farProj = projectHd2d(500, camY - 450, 0, camX, camY);
    expect(farProj.depth).toBeLessThan(-3);
    const farUnproj = unprojectHd2d(farProj.sx, farProj.sy, camX, camY);
    expect(farUnproj.wx).toBeCloseTo(500, 3);
    expect(farUnproj.wy).toBeCloseTo(camY - 450, 3);

    // Collinearity check along wx = 500 across wy = 0, 200, 400
    const p0 = projectHd2d(500, 0, 0, camX, camY);
    const p1 = projectHd2d(500, 200, 0, camX, camY);
    const p2 = projectHd2d(500, 400, 0, camX, camY);
    const cross = (p1.sx - p0.sx) * (p2.sy - p0.sy) - (p1.sy - p0.sy) * (p2.sx - p0.sx);
    expect(cross).toBeCloseTo(0, 3);
  });
});
