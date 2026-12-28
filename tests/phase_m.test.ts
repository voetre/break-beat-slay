import { describe, it, expect } from 'vitest';
import { SynthEngine } from '../src/audio/SynthEngine';
import { SaveManager } from '../src/game/SaveManager';
import type { RunSummary } from '../src/types/game';

describe('Phase M — Live FFT Analyser, Run Log & Persistence', () => {
  it('SynthEngine.getSpectrum() safely returns null in headless Node environments', () => {
    const synth = new SynthEngine();
    expect(synth.getSpectrum()).toBeNull();
    synth.setGenre('electronic');
    synth.setIntensity('CHORUS', true);
    expect(synth.getSpectrum()).toBeNull();
  });

  it('SaveManager persists run history and career totals cleanly for Run Log tab', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const save = new SaveManager(storage);
    const run: RunSummary = {
      id: 'run_m_1',
      timestamp: 1700000000000,
      trackTitle: 'Phase M Anthem',
      parentGenre: 'synthwave',
      subgenres: ['acid', 'eurobeat'],
      victory: true,
      score: 42000,
      kills: 150,
      maxCombo: 88,
      accuracyPct: 94,
      durationSec: 165,
      levelReached: 14,
      characterId: 'neon_ronin',
      peakStyleRank: 'SS',
      creditsEarned: 185,
    };

    save.recordRun(run);
    const reloaded = new SaveManager(storage);
    const history = reloaded.getData().runHistory;
    expect(history).toHaveLength(1);
    expect(history[0].trackTitle).toBe('Phase M Anthem');
    expect(history[0].victory).toBe(true);
    expect(history[0].peakStyleRank).toBe('SS');
    expect(history[0].creditsEarned).toBe(185);
    expect(reloaded.getData().highScore).toBe(42000);
  });

  it('SaveManager sanitizes globalBeatOffsetMs within [-250, 250]', () => {
    const save = new SaveManager({
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    expect(save.getData().settings.globalBeatOffsetMs).toBe(0);
    save.updateSettings({ globalBeatOffsetMs: 999 });
    expect(save.getData().settings.globalBeatOffsetMs).toBe(250);
    save.updateSettings({ globalBeatOffsetMs: -999 });
    expect(save.getData().settings.globalBeatOffsetMs).toBe(-250);
    save.updateSettings({ globalBeatOffsetMs: -35.6 });
    expect(save.getData().settings.globalBeatOffsetMs).toBe(-36);
  });
});
