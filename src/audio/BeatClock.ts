import type { BeatJudgment } from '../types/game';

/** Base judgment windows (milliseconds, one-sided). */
export const PERFECT_WINDOW_MS = 90;
export const GOOD_WINDOW_MS = 180;

const MIN_BPM = 30;
const MAX_BPM = 300;
/** If interpolated time drifts further than this from the external source, snap instead of smoothing. */
const EXTERNAL_SNAP_THRESHOLD_SEC = 0.25;
/** Tap-tempo: taps further apart than this reset the sequence. */
const TAP_RESET_MS = 2000;
const TAP_HISTORY = 8;

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm) || bpm <= 0) return 120;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, bpm));
}

export interface TimingResult {
  judgment: BeatJudgment;
  /** Signed error in ms relative to nearest beat (negative = early). */
  errorMs: number;
}

/**
 * High precision beat clock.
 *
 * Time sources (in priority order):
 *  1. External time (e.g. YouTube `getCurrentTime()`), passed to `update()`. Because the IFrame API
 *     only reports coarse time steps, we anchor on each new external value and interpolate with
 *     `performance.now()` in between, gently correcting drift.
 *  2. An optional internal time provider (e.g. `() => audioCtx.currentTime`).
 *  3. Accumulated `dtSec` from `update()`.
 */
export class BeatClock {
  private bpm = 120;
  private offsetMs = 0;
  private running = false;
  private paused = false;

  /** Current song time in seconds (smoothed). */
  private songTime = 0;
  /** performance.now() at the last update (used to extrapolate between updates for judging). */
  private lastUpdatePerf = 0;

  // External source interpolation state.
  private extAnchorTime = Number.NaN;
  private extAnchorPerf = 0;
  private usingExternal = false;

  // Internal provider state.
  private internalProvider: (() => number) | null = null;
  private internalBase = 0;
  private internalSongBase = 0;

  private tapTimes: number[] = [];

  start(bpm: number, offsetMs = 0): void {
    this.bpm = clampBpm(bpm);
    this.offsetMs = Number.isFinite(offsetMs) ? offsetMs : 0;
    this.songTime = 0;
    this.running = true;
    this.paused = false;
    this.usingExternal = false;
    this.extAnchorTime = Number.NaN;
    this.lastUpdatePerf = nowMs();
    this.rebaseInternal();
  }

  stop(): void {
    this.running = false;
    this.paused = false;
  }

  pause(): void {
    if (!this.running || this.paused) return;
    this.paused = true;
  }

  resume(): void {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.lastUpdatePerf = nowMs();
    this.extAnchorTime = Number.NaN; // force re-anchor on next external tick
    this.rebaseInternal();
  }

  /**
   * Use a monotonic internal time source (seconds), e.g. `() => audioContext.currentTime`.
   * Pass null to fall back to accumulated dt.
   */
  setInternalTimeProvider(provider: (() => number) | null): void {
    this.internalProvider = provider;
    this.rebaseInternal();
  }

  setBpm(bpm: number): void {
    // Preserve current beat phase is not desirable for music sync; song time stays, beat grid changes.
    this.bpm = clampBpm(bpm);
  }

  setOffset(ms: number): void {
    this.offsetMs = Number.isFinite(ms) ? ms : 0;
  }

  /** Hard-set song time (e.g. after seek). */
  seek(timeSec: number): void {
    this.songTime = Math.max(0, timeSec);
    this.extAnchorTime = Number.NaN;
    this.lastUpdatePerf = nowMs();
    this.rebaseInternal();
  }

  update(dtSec: number, externalTimeSec?: number): void {
    const perf = nowMs();
    if (externalTimeSec !== undefined && Number.isFinite(externalTimeSec)) {
      this.usingExternal = true;
      this.updateExternal(externalTimeSec, perf);
      this.lastUpdatePerf = perf;
      return;
    }
    this.usingExternal = false;
    if (!this.running || this.paused) {
      this.lastUpdatePerf = perf;
      return;
    }
    if (this.internalProvider) {
      const t = this.internalProvider();
      if (Number.isFinite(t)) {
        this.songTime = this.internalSongBase + (t - this.internalBase);
      }
    } else {
      const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(dtSec, 0.25)) : 0;
      this.songTime += dt;
    }
    this.lastUpdatePerf = perf;
  }

  private updateExternal(ext: number, perf: number): void {
    if (this.paused || !this.running) {
      // Still follow the external source so we're aligned on resume.
      this.songTime = ext;
      this.extAnchorTime = ext;
      this.extAnchorPerf = perf;
      return;
    }
    if (ext !== this.extAnchorTime) {
      // New tick from the external source.
      this.extAnchorTime = ext;
      this.extAnchorPerf = perf;
    }
    const estimate = this.extAnchorTime + (perf - this.extAnchorPerf) / 1000;
    const drift = estimate - this.songTime;
    if (Math.abs(drift) > EXTERNAL_SNAP_THRESHOLD_SEC) {
      this.songTime = estimate;
    } else {
      // Advance by elapsed wall time, then correct ~20% of drift: smooth yet converging.
      const advanced = this.songTime + Math.max(0, (perf - this.lastUpdatePerf) / 1000);
      this.songTime = advanced + (estimate - advanced) * 0.2;
    }
  }

  private rebaseInternal(): void {
    if (this.internalProvider) {
      const t = this.internalProvider();
      this.internalBase = Number.isFinite(t) ? t : 0;
      this.internalSongBase = this.songTime;
    }
  }

  /** Song time at the last update (seconds). */
  getSongTime(): number {
    return this.songTime;
  }

  /** Song time extrapolated to "right now" — used for input judging between frames. */
  getSongTimeNow(): number {
    if (!this.running || this.paused) return this.songTime;
    const extra = (nowMs() - this.lastUpdatePerf) / 1000;
    return this.songTime + Math.max(0, Math.min(extra, 0.1));
  }

  getBpm(): number {
    return this.bpm;
  }

  getOffsetMs(): number {
    return this.offsetMs;
  }

  getBeatDurationSec(): number {
    return 60 / this.bpm;
  }

  isRunning(): boolean {
    return this.running && !this.paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isUsingExternalTime(): boolean {
    return this.usingExternal;
  }

  /** Continuous beat position (beats since offset; may be negative before the first beat). */
  getBeatPosition(timeSec: number = this.songTime): number {
    return ((timeSec - this.offsetMs / 1000) * this.bpm) / 60;
  }

  getBeatIndex(): number {
    return Math.floor(this.getBeatPosition());
  }

  getBeatProgress(): number {
    const pos = this.getBeatPosition();
    return pos - Math.floor(pos);
  }

  /** Index of the current subdivision (e.g. divisions=4 → 16th notes). */
  getSubdivisionIndex(divisions: number): number {
    return Math.floor(this.getBeatPosition() * Math.max(1, divisions));
  }

  /** Song time (seconds) at which a given (possibly fractional) beat occurs. */
  getTimeOfBeat(beat: number): number {
    return (beat * 60) / this.bpm + this.offsetMs / 1000;
  }

  /** Signed error (ms) between now and the nearest beat. Negative = early. */
  getTimingErrorMs(timeSec: number = this.getSongTimeNow()): number {
    const pos = this.getBeatPosition(timeSec);
    const frac = pos - Math.round(pos);
    return frac * (60000 / this.bpm);
  }

  judgeTimingDetailed(windowScale = 1): TimingResult {
    const scale = Number.isFinite(windowScale) && windowScale > 0 ? windowScale : 1;
    const errorMs = this.getTimingErrorMs();
    const abs = Math.abs(errorMs);
    // Windows can never exceed half a beat (otherwise everything is "on beat").
    const halfBeat = 30000 / this.bpm;
    const perfect = Math.min(PERFECT_WINDOW_MS * scale, halfBeat);
    const good = Math.min(GOOD_WINDOW_MS * scale, halfBeat);
    let judgment: BeatJudgment = 'OFF';
    if (abs <= perfect) judgment = 'PERFECT';
    else if (abs <= good) judgment = 'GOOD';
    return { judgment, errorMs };
  }

  judgeTiming(windowScale = 1): BeatJudgment {
    return this.judgeTimingDetailed(windowScale).judgment;
  }

  /**
   * Register a tap. Returns the estimated BPM once at least 4 taps are recorded, else null.
   */
  tapBpm(): number | null {
    const t = nowMs();
    const last = this.tapTimes[this.tapTimes.length - 1];
    if (last !== undefined && t - last > TAP_RESET_MS) {
      this.tapTimes = [];
    }
    this.tapTimes.push(t);
    if (this.tapTimes.length > TAP_HISTORY) this.tapTimes.shift();
    if (this.tapTimes.length < 4) return null;
    const intervals: number[] = [];
    for (let i = 1; i < this.tapTimes.length; i++) {
      intervals.push(this.tapTimes[i] - this.tapTimes[i - 1]);
    }
    // Median for robustness against a sloppy tap.
    const sorted = [...intervals].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    if (median <= 0) return null;
    return Math.round(clampBpm(60000 / median) * 10) / 10;
  }

  resetTaps(): void {
    this.tapTimes = [];
  }
}
