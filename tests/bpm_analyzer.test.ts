import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cleanSearchQuery,
  detectBpmFromPcm,
  getCachedTrackBpm,
  setCachedTrackBpm,
  trackBpmCacheKey,
} from '../src/audio/BpmAnalyzer';

function makeKickBuffer(bpm: number, durationSec = 16, sampleRate = 22050): Float32Array {
  const total = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(total);
  const beatSamples = Math.round((60 / bpm) * sampleRate);
  const pulseLen = Math.floor(sampleRate * 0.08);
  for (let start = 0; start + pulseLen < total; start += beatSamples) {
    for (let i = 0; i < pulseLen; i++) {
      const env = Math.exp(-i / (sampleRate * 0.018));
      out[start + i] += Math.sin((2 * Math.PI * 80 * i) / sampleRate) * env;
    }
  }
  return out;
}

describe('On-device BPM analyzer (Spectral Flux + Autocorrelation)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects 120, 140, and 174 BPM kick patterns within ±2 BPM', () => {
    for (const target of [120, 140, 174]) {
      const pcm = makeKickBuffer(target);
      const res = detectBpmFromPcm(pcm, 22050);
      expect(Math.abs(res.bpm - target)).toBeLessThanOrEqual(2);
      expect(res.confidence).toBeGreaterThan(0.1);
    }
  });

  it('cleans YouTube noise from artist/title search queries', () => {
    expect(cleanSearchQuery('SLESS - Topic', 'I Like It (Official Audio) [HD]')).toBe('SLESS I Like It');
    expect(cleanSearchQuery('YouTube', 'Renegade Snares (Official Video) feat. MC')).toBe('Renegade Snares');
  });

  it('persists and retrieves per-track BPM in localStorage cache', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });

    const key = trackBpmCacheKey({ source: 'youtube', youtubeId: '1VNja0fI-lE', artist: 'SLESS', title: 'I Like It' });
    expect(key).toBe('yt:1VNja0fI-lE');
    expect(getCachedTrackBpm(key)).toBeNull();
    setCachedTrackBpm(key, 174);
    expect(getCachedTrackBpm(key)).toBe(174);
  });
});
