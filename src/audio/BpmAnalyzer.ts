import type { SongTerrainProfile, SongTrack } from '../types/game';

export interface BpmAnalysisResult {
  bpm: number;
  source: 'cache' | 'audio-dsp' | 'itunes-dsp' | 'fallback';
  found: boolean;
  genreHint?: string;
  confidence?: number;
  terrainProfile?: SongTerrainProfile;
}

const BPM_CACHE_KEY = 'bbs_bpm_cache_v1';
const MAX_CACHE_ENTRIES = 200;

/** Strips YouTube/upload noise from artist + title so iTunes Search matches cleanly. */
export function cleanSearchQuery(artist: string, title: string): string {
  const cleanPart = (s: string) =>
    s
      .replace(/\s*-\s*topic\b/gi, '')
      .replace(/[\[(]\s*(official\s*(music\s*)?(video|audio|lyric\s*video|visualizer)|lyrics?|hd|4k|hq|remastered|explicit|clean)\s*[\])]/gi, ' ')
      .replace(/\b(feat\.?|ft\.?)\s+[^([\]]+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const a = cleanPart(artist);
  const t = cleanPart(title);
  if (!a || a.toLowerCase() === 'unknown' || a.toLowerCase() === 'youtube') return t;
  return `${a} ${t}`.trim();
}

export function trackBpmCacheKey(track: Pick<SongTrack, 'source' | 'youtubeId' | 'artist' | 'title'>): string | null {
  if (track.source === 'youtube' && track.youtubeId) return `yt:${track.youtubeId}`;
  if (track.source === 'local' && track.title) return `local:${track.artist}|${track.title}`;
  return null;
}

export function getCachedTrackBpm(key: string | null): number | null {
  if (!key || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BPM_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, number>;
    const v = map[key];
    return typeof v === 'number' && Number.isFinite(v) && v >= 50 && v <= 240 ? Math.round(v) : null;
  } catch {
    return null;
  }
}

export function setCachedTrackBpm(key: string | null, bpm: number): void {
  if (!key || typeof localStorage === 'undefined') return;
  const rounded = Math.round(bpm);
  if (!Number.isFinite(rounded) || rounded < 50 || rounded > 240) return;
  try {
    const raw = localStorage.getItem(BPM_CACHE_KEY);
    const map: Record<string, number> = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    delete map[key];
    map[key] = rounded;
    const keys = Object.keys(map);
    if (keys.length > MAX_CACHE_ENTRIES) {
      for (const old of keys.slice(0, keys.length - MAX_CACHE_ENTRIES)) {
        delete map[old];
      }
    }
    localStorage.setItem(BPM_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

/**
 * Pure on-device Multi-Band Spectral Flux + Autocorrelation tempo estimator.
 * Splits mono PCM into low (<180 Hz) and mid/percussion (>180 Hz) bands,
 * extracts onset flux, and evaluates harmonic autocorrelation across 65..195 BPM.
 */
export function detectBpmFromPcm(samples: Float32Array, sampleRate: number): { bpm: number; confidence: number } {
  const n = samples.length;
  if (n < sampleRate * 2 || sampleRate <= 0) return { bpm: 120, confidence: 0 };

  const hopSize = Math.max(128, Math.round(sampleRate * 0.01));
  const frameCount = Math.floor(n / hopSize);
  if (frameCount < 48) return { bpm: 120, confidence: 0 };

  const alpha = 1 - Math.exp((-2 * Math.PI * 180) / sampleRate);
  const lowEnergy = new Float32Array(frameCount);
  const midEnergy = new Float32Array(frameCount);

  let lp = 0;
  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSize;
    let sumLo = 0;
    let sumMid = 0;
    for (let i = 0; i < hopSize; i++) {
      const s = samples[start + i];
      lp += alpha * (s - lp);
      const hp = s - lp;
      sumLo += lp * lp;
      sumMid += hp * hp;
    }
    lowEnergy[f] = Math.sqrt(sumLo / hopSize);
    midEnergy[f] = Math.sqrt(sumMid / hopSize);
  }

  // Half-wave rectified spectral flux
  const rawFlux = new Float32Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const dLo = Math.max(0, lowEnergy[f] - lowEnergy[f - 1]);
    const dMid = Math.max(0, midEnergy[f] - midEnergy[f - 1]);
    rawFlux[f] = 0.65 * dLo + 0.35 * dMid;
  }

  // Adaptive local mean subtraction (15-frame window) + 3-tap smoothing to avoid frame quantization
  const rawOdf = new Float32Array(frameCount);
  const winHalf = 7;
  for (let f = 0; f < frameCount; f++) {
    const lo = Math.max(0, f - winHalf);
    const hi = Math.min(frameCount - 1, f + winHalf);
    let sum = 0;
    for (let k = lo; k <= hi; k++) sum += rawFlux[k];
    const mean = sum / (hi - lo + 1);
    rawOdf[f] = Math.max(0, rawFlux[f] - mean * 1.05);
  }
  const odf = new Float32Array(frameCount);
  for (let f = 1; f < frameCount - 1; f++) {
    odf[f] = 0.25 * rawOdf[f - 1] + 0.5 * rawOdf[f] + 0.25 * rawOdf[f + 1];
  }

  let energySum = 0;
  for (let f = 0; f < frameCount; f++) energySum += odf[f] * odf[f];
  if (energySum <= 1e-9) return { bpm: 120, confidence: 0 };

  const frameRate = sampleRate / hopSize;
  const corrAtLag = (lagFloat: number): number => {
    const lag0 = Math.floor(lagFloat);
    const frac = lagFloat - lag0;
    const maxI = frameCount - lag0 - 2;
    if (lag0 < 1 || maxI <= 8) return 0;
    let c0 = 0;
    let c1 = 0;
    for (let i = 0; i < maxI; i++) {
      const v = odf[i];
      if (v <= 0) continue;
      c0 += v * odf[i + lag0];
      c1 += v * odf[i + lag0 + 1];
    }
    return (c0 * (1 - frac) + c1 * frac) / energySum;
  };

  let bestBpm = 120;
  let bestScore = -1;
  const scores = new Map<number, number>();

  for (let bpm = 65; bpm <= 195; bpm += 0.5) {
    const lag = (60 * frameRate) / bpm;
    const c1 = corrAtLag(lag);
    const c2 = corrAtLag(lag * 2);
    const c3 = corrAtLag(lag * 3);
    // Mild tempo prior centered around 122 BPM to stabilize ties
    const prior = 1 - Math.abs(bpm - 122) * 0.001;
    const score = (c1 + 0.55 * c2 + 0.3 * c3) * prior;
    scores.set(bpm, score);
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  // Octave disambiguation: prefer double-time (e.g. 174 DnB over 87) when strong pulse exists at 2×
  if (bestBpm < 100 && bestBpm * 2 <= 195) {
    const dbl = Math.round(bestBpm * 4) / 2;
    const dblLag = (60 * frameRate) / dbl;
    const baseLag = (60 * frameRate) / bestBpm;
    const cDbl = corrAtLag(dblLag);
    const cBase = corrAtLag(baseLag);
    if (cBase > 0 && cDbl >= cBase * 0.72) {
      bestBpm = dbl;
      bestScore = scores.get(dbl) ?? bestScore;
    }
  }

  return {
    bpm: Math.round(bestBpm),
    confidence: Math.max(0, Math.min(1, bestScore)),
  };
}

/** Extracts 64 normalized frequency-band slices from PCM to sculpt 3D terrain heightmaps. */
export function extractTerrainProfileFromPcm(samples: Float32Array, sampleRate: number): SongTerrainProfile {
  const SLICES = 64;
  const bass = new Array<number>(SLICES).fill(0);
  const mids = new Array<number>(SLICES).fill(0);
  const highs = new Array<number>(SLICES).fill(0);
  if (samples.length < SLICES || sampleRate <= 0) {
    return { bass, mids, highs, dynamicRange: 0 };
  }

  const aLo = 1 - Math.exp((-2 * Math.PI * 180) / sampleRate);
  const aHi = 1 - Math.exp((-2 * Math.PI * 2500) / sampleRate);
  const chunk = Math.floor(samples.length / SLICES);

  let lpLo = 0;
  let lpHi = 0;
  for (let s = 0; s < SLICES; s++) {
    const start = s * chunk;
    const end = s === SLICES - 1 ? samples.length : start + chunk;
    let sumB = 0;
    let sumM = 0;
    let sumH = 0;
    for (let i = start; i < end; i++) {
      const x = samples[i];
      lpLo += aLo * (x - lpLo);
      lpHi += aHi * (x - lpHi);
      const mid = lpHi - lpLo;
      const hi = x - lpHi;
      sumB += lpLo * lpLo;
      sumM += mid * mid;
      sumH += hi * hi;
    }
    const n = Math.max(1, end - start);
    bass[s] = Math.sqrt(sumB / n);
    mids[s] = Math.sqrt(sumM / n);
    highs[s] = Math.sqrt(sumH / n);
  }

  const normalize = (arr: number[]): number[] => {
    const max = Math.max(1e-6, ...arr);
    const min = Math.min(...arr);
    const span = Math.max(1e-6, max - min);
    return arr.map((v) => Math.max(0, Math.min(1, (v - min) / span)));
  };

  const nB = normalize(bass);
  const nM = normalize(mids);
  const nH = normalize(highs);
  const rmsAll = bass.map((b, i) => (b + mids[i] + highs[i]) / 3);
  const dr = Math.max(0, Math.min(1, (Math.max(...rmsAll) - Math.min(...rmsAll)) / Math.max(1e-6, Math.max(...rmsAll))));
  return { bass: nB, mids: nM, highs: nH, dynamicRange: dr };
}

export function analyzeAudioBuffer(buf: AudioBuffer): { bpm: number; confidence: number; terrainProfile: SongTerrainProfile } {
  const maxSamples = Math.min(buf.length, Math.floor(buf.sampleRate * 35));
  const chCount = Math.max(1, buf.numberOfChannels);
  const mono = new Float32Array(maxSamples);
  for (let c = 0; c < chCount; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < maxSamples; i++) {
      mono[i] += ch[i] / chCount;
    }
  }
  const bpmRes = detectBpmFromPcm(mono, buf.sampleRate);
  return { ...bpmRes, terrainProfile: extractTerrainProfileFromPcm(mono, buf.sampleRate) };
}

async function decodeAndAnalyze(arrayBuf: ArrayBuffer): Promise<{ bpm: number; confidence: number; terrainProfile: SongTerrainProfile }> {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) throw new Error('AudioContext unavailable');
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    return analyzeAudioBuffer(decoded);
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

async function fetchWithTimeout(url: string, timeoutMs: number, parentSignal?: AbortSignal): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onParentAbort = () => ctrl.abort();
  parentSignal?.addEventListener('abort', onParentAbort, { once: true });
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

interface ItunesResult {
  trackName?: string;
  artistName?: string;
  previewUrl?: string;
  primaryGenreName?: string;
}

/**
 * Pre-analyzes a YouTube or local track on-device before a run begins.
 * Falls back cleanly if the track cannot be found or decoded.
 */
export async function preAnalyzeTrackBpm(
  track: SongTrack,
  localUrl?: string,
  opts?: { onStatus?: (msg: string) => void; signal?: AbortSignal },
): Promise<BpmAnalysisResult> {
  const key = trackBpmCacheKey(track);
  const cached = getCachedTrackBpm(key);
  if (cached !== null) {
    return { bpm: cached, source: 'cache', found: true };
  }

  if (track.source === 'local' && localUrl) {
    try {
      opts?.onStatus?.('DECODING LOCAL AUDIO ON-DEVICE…');
      const res = await fetchWithTimeout(localUrl, 5000, opts?.signal);
      const buf = await res.arrayBuffer();
      opts?.onStatus?.('COMPUTING SPECTRAL FLUX BPM…');
      const { bpm, confidence, terrainProfile } = await decodeAndAnalyze(buf);
      setCachedTrackBpm(key, bpm);
      return { bpm, source: 'audio-dsp', found: true, confidence, terrainProfile };
    } catch {
      return { bpm: track.bpm, source: 'fallback', found: false };
    }
  }

  if (track.source === 'youtube') {
    try {
      const query = cleanSearchQuery(track.artist, track.title);
      if (!query) return { bpm: track.bpm, source: 'fallback', found: false };
      opts?.onStatus?.('LOOKING UP AUDIO PREVIEW…');
      const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=3`;
      const res = await fetchWithTimeout(searchUrl, 4500, opts?.signal);
      if (!res.ok) return { bpm: track.bpm, source: 'fallback', found: false };
      const data = (await res.json()) as { results?: ItunesResult[] };
      const match = data.results?.find((r) => Boolean(r.previewUrl));
      if (!match?.previewUrl) {
        return { bpm: track.bpm, source: 'fallback', found: false };
      }

      opts?.onStatus?.('ANALYZING TEMPO ON-DEVICE…');
      const audioRes = await fetchWithTimeout(match.previewUrl, 4500, opts?.signal);
      if (!audioRes.ok) return { bpm: track.bpm, source: 'fallback', found: false };
      const arr = await audioRes.arrayBuffer();
      const { bpm, confidence, terrainProfile } = await decodeAndAnalyze(arr);
      setCachedTrackBpm(key, bpm);
      return {
        bpm,
        source: 'itunes-dsp',
        found: true,
        genreHint: match.primaryGenreName,
        confidence,
        terrainProfile,
      };
    } catch {
      return { bpm: track.bpm, source: 'fallback', found: false };
    }
  }

  return { bpm: track.bpm, source: 'fallback', found: true };
}
