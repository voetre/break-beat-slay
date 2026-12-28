import { button, clamp, h, kbd } from './dom';

const BPM = 120;
const BEAT_MS = 60_000 / BPM; // 500 ms
const TARGET_TAPS = 8;
const OUTLIER_MS = 250;
const OFFSET_CLAMP_MS = 200;
const MANUAL_CLAMP_MS = 250;
const LOOKAHEAD_SEC = 0.1;

/**
 * Computes a recommended global beat offset (ms) from tap deltas:
 * - Rejects non-finite values and outliers beyond ±250 ms
 * - Computes the median of remaining values
 * - Rounds to nearest integer and clamps to [-200, 200]
 * - Returns 0 if no valid deltas remain
 */
export function computeCalibrationOffset(deltasMs: number[]): number {
  const valid = deltasMs.filter((d) => Number.isFinite(d) && Math.abs(d) <= OUTLIER_MS);
  if (valid.length === 0) return 0;
  valid.sort((a, b) => a - b);
  const mid = Math.floor(valid.length / 2);
  const median = valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
  const rounded = Math.round(clamp(median, -OFFSET_CLAMP_MS, OFFSET_CLAMP_MS));
  return rounded === 0 ? 0 : rounded;
}

export interface CalibrationModalHandlers {
  onSave(offsetMs: number): void;
  onCancel(): void;
}

type AudioContextCtor = new () => AudioContext;

function createAudioContext(): AudioContext | null {
  try {
    const g = globalThis as unknown as {
      AudioContext?: AudioContextCtor;
      webkitAudioContext?: AudioContextCtor;
    };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    return Ctor ? new Ctor() : null;
  } catch {
    return null;
  }
}

function formatOffset(ms: number): string {
  const v = Math.round(ms);
  if (v === 0) return '0 ms';
  return `${v > 0 ? '+' : ''}${v} ms`;
}

/**
 * PS1-styled Audio/Visual Beat Calibration Wizard.
 * Plays a 120 BPM Web Audio metronome click synced to a converging diamond reticle.
 */
export class CalibrationModal {
  readonly el: HTMLElement;

  private readonly handlers: CalibrationModalHandlers;
  private deltas: number[] = [];
  private offsetMs: number;
  private destroyed = false;

  // Timing / audio state
  private audioCtx: AudioContext | null = null;
  private startAudioSec = 0;
  private startPerfMs = 0;
  private nextBeatIndex = 0;
  private lastFlashBeat = -1;
  private rafId = 0;
  private hitFlash = 0;

  // DOM refs
  private readonly reticleOuter: HTMLElement;
  private readonly reticleCore: HTMLElement;
  private readonly beatLabel: HTMLElement;
  private readonly tapCountEl: HTMLElement;
  private readonly lastDeltaEl: HTMLElement;
  private readonly offsetValEl: HTMLElement;
  private readonly dotsTrack: HTMLElement;
  private readonly tapPad: HTMLButtonElement;
  private readonly statusEl: HTMLElement;

  constructor(initialOffsetMs: number, handlers: CalibrationModalHandlers) {
    this.handlers = handlers;
    this.offsetMs = Number.isFinite(initialOffsetMs)
      ? Math.round(clamp(initialOffsetMs, -MANUAL_CLAMP_MS, MANUAL_CLAMP_MS))
      : 0;
    if (Object.is(this.offsetMs, -0)) this.offsetMs = 0;

    this.reticleOuter = h('div', { class: 'calib-diamond calib-diamond--outer', attrs: { 'aria-hidden': 'true' } });
    this.reticleCore = h('div', { class: 'calib-diamond calib-diamond--core', attrs: { 'aria-hidden': 'true' } });
    this.beatLabel = h('span', { class: 'calib-beat-num' }, '120 BPM');

    this.tapCountEl = h('span', { class: 'calib-count' }, `0/${TARGET_TAPS}`);
    this.lastDeltaEl = h('span', { class: 'calib-last-delta' }, 'TAP ON THE CLICK');
    this.offsetValEl = h('span', { class: 'calib-offset-val' }, formatOffset(this.offsetMs));
    this.statusEl = h('p', { class: 'ps1-sub calib-status' }, 'Tap Space or click the pad when the diamond locks onto the center.');

    this.dotsTrack = h(
      'div',
      { class: 'calib-timeline', attrs: { 'aria-label': 'Early and late tap history' } },
      h('div', { class: 'calib-timeline-axis', attrs: { 'aria-hidden': 'true' } }),
      h('div', { class: 'calib-timeline-center', attrs: { 'aria-hidden': 'true' } }),
      h('span', { class: 'calib-tick calib-tick--left' }, 'EARLY -200'),
      h('span', { class: 'calib-tick calib-tick--mid' }, '0'),
      h('span', { class: 'calib-tick calib-tick--right' }, '+200 LATE'),
    );

    this.tapPad = button(
      [
        h('span', { class: 'calib-pad-label' }, 'TAP ON BEAT'),
        h('span', { class: 'calib-pad-sub' }, ['PRESS ', kbd('SPACE'), ' OR CLICK']),
      ],
      () => this.recordTap(),
      'ps1-btn--primary calib-pad',
      { 'aria-label': 'Tap on beat' },
    );

    this.el = h(
      'div',
      {
        class: 'modal-backdrop calib-backdrop',
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Beat Calibration Wizard' },
        on: { click: (e) => e.target === this.el && this.cancel() },
      },
      h(
        'div',
        { class: 'ps1-win calib-win' },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', { class: 'ps1-title', style: 'font-size:16px' }, '♪ BEAT CALIBRATION'),
          this.beatLabel,
        ),
        this.statusEl,
        h(
          'div',
          { class: 'calib-stage' },
          this.reticleOuter,
          this.reticleCore,
          h('div', { class: 'calib-crosshair-h', attrs: { 'aria-hidden': 'true' } }),
          h('div', { class: 'calib-crosshair-v', attrs: { 'aria-hidden': 'true' } }),
        ),
        this.tapPad,
        h(
          'div',
          { class: 'calib-stats' },
          h('div', { class: 'calib-stat' }, h('span', { class: 'ps1-label' }, 'TAPS'), this.tapCountEl),
          h('div', { class: 'calib-stat' }, h('span', { class: 'ps1-label' }, 'LAST TAP'), this.lastDeltaEl),
        ),
        this.dotsTrack,
        h(
          'div',
          { class: 'calib-offset-row' },
          h('span', { class: 'ps1-label' }, 'RECOMMENDED OFFSET'),
          h(
            'div',
            { class: 'calib-nudge-group' },
            button('-5ms', () => this.nudge(-5), 'calib-nudge-btn', { 'aria-label': 'Decrease offset by 5 milliseconds' }),
            this.offsetValEl,
            button('+5ms', () => this.nudge(5), 'calib-nudge-btn', { 'aria-label': 'Increase offset by 5 milliseconds' }),
          ),
        ),
        h(
          'div',
          { class: 'modal-actions calib-actions' },
          button('RESET', () => this.reset()),
          button('CANCEL', () => this.cancel(), 'ps1-btn--danger'),
          button('SAVE OFFSET', () => this.save(), 'ps1-btn--go'),
        ),
      ),
    );

    this.ensureInlineFallbackStyles();
    this.startClock();
    this.rafId = requestAnimationFrame(this.tick);
  }

  handleKey(e: KeyboardEvent): boolean {
    const key = e.key.toLowerCase();
    if (key === 'escape') {
      this.cancel();
      return true;
    }
    if (key === ' ' || e.code === 'Space') {
      if (!e.repeat) this.recordTap();
      return true;
    }
    if (key === 'r') {
      this.reset();
      return true;
    }
    if (key === 'arrowleft' || key === '[') {
      this.nudge(-5);
      return true;
    }
    if (key === 'arrowright' || key === ']') {
      this.nudge(5);
      return true;
    }
    return false;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        /* ignore close errors */
      }
      this.audioCtx = null;
    }
  }

  private startClock(): void {
    this.startPerfMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.nextBeatIndex = 0;
    this.lastFlashBeat = -1;

    if (!this.audioCtx) {
      this.audioCtx = createAudioContext();
    }
    if (this.audioCtx) {
      try {
        if (this.audioCtx.state === 'suspended') {
          void this.audioCtx.resume().catch(() => undefined);
        }
        this.startAudioSec = this.audioCtx.currentTime;
      } catch {
        this.startAudioSec = 0;
      }
    }
  }

  private getElapsedMs(): number {
    if (this.audioCtx && this.audioCtx.state === 'running') {
      return Math.max(0, (this.audioCtx.currentTime - this.startAudioSec) * 1000);
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return Math.max(0, now - this.startPerfMs);
  }

  private scheduleClick(beatIndex: number): void {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running') return;
    const when = this.startAudioSec + (beatIndex * BEAT_MS) / 1000;
    if (when < ctx.currentTime - 0.05) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const isDownbeat = beatIndex % 4 === 0;
      osc.type = isDownbeat ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isDownbeat ? 1280 : 880, when);
      osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 420 : 320, when + 0.035);

      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(isDownbeat ? 0.32 : 0.22, when + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(when);
      osc.stop(when + 0.06);
    } catch {
      /* ignore Web Audio scheduling errors */
    }
  }

  private tick = (): void => {
    if (this.destroyed) return;

    // Keep AudioContext running after a user gesture unlocks it.
    if (this.audioCtx && this.audioCtx.state === 'running') {
      const elapsedSec = this.audioCtx.currentTime - this.startAudioSec;
      while (this.startAudioSec + (this.nextBeatIndex * BEAT_MS) / 1000 <= this.audioCtx.currentTime + LOOKAHEAD_SEC) {
        if (this.nextBeatIndex * (BEAT_MS / 1000) >= elapsedSec - 0.05) {
          this.scheduleClick(this.nextBeatIndex);
        }
        this.nextBeatIndex++;
      }
    }

    const elapsedMs = this.getElapsedMs();
    const beatPos = elapsedMs / BEAT_MS;
    const beatIdx = Math.floor(beatPos);
    const phase = beatPos - beatIdx; // 0..1

    // Outer diamond shrinks smoothly from 2.2 -> 1.0 as it approaches the next beat.
    const scale = 2.2 - phase * 1.2;
    this.reticleOuter.style.transform = `translate(-50%, -50%) rotate(45deg) scale(${scale.toFixed(3)})`;
    this.reticleOuter.style.opacity = `${(0.25 + phase * 0.75).toFixed(3)}`;

    if (beatIdx !== this.lastFlashBeat) {
      this.lastFlashBeat = beatIdx;
      const isDownbeat = beatIdx % 4 === 0;
      this.beatLabel.textContent = `120 BPM · BEAT ${(beatIdx % 4) + 1}`;
      this.reticleCore.classList.toggle('is-downbeat', isDownbeat);
      this.reticleCore.classList.add('is-pulse');
      window.setTimeout(() => this.reticleCore.classList.remove('is-pulse'), 90);
    }

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - 0.08);
      this.tapPad.style.filter = `brightness(${(1 + this.hitFlash * 0.5).toFixed(2)})`;
    } else if (this.tapPad.style.filter) {
      this.tapPad.style.filter = '';
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private recordTap(): void {
    if (this.destroyed) return;
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().then(() => {
        if (this.audioCtx && !this.destroyed) {
          this.startAudioSec = this.audioCtx.currentTime;
          this.startPerfMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          this.nextBeatIndex = 1;
          this.scheduleClick(1);
        }
      }).catch(() => undefined);
    }

    if (this.deltas.length >= TARGET_TAPS) {
      this.statusEl.textContent = '8/8 taps recorded! Save offset, nudge ±5ms, or hit RESET to try again.';
      return;
    }

    const elapsedMs = this.getElapsedMs();
    const beatPos = elapsedMs / BEAT_MS;
    const nearestBeat = Math.round(beatPos);
    const deltaMs = (beatPos - nearestBeat) * BEAT_MS;

    this.deltas.push(deltaMs);
    this.hitFlash = 1;
    this.renderTapResult(deltaMs);

    const validCount = this.deltas.filter((d) => Number.isFinite(d) && Math.abs(d) <= OUTLIER_MS).length;
    this.offsetMs = computeCalibrationOffset(this.deltas);
    this.offsetValEl.textContent = formatOffset(this.offsetMs);
    this.tapCountEl.textContent = `${this.deltas.length}/${TARGET_TAPS}`;

    if (this.deltas.length >= TARGET_TAPS) {
      this.tapPad.classList.add('is-complete');
      this.statusEl.textContent = validCount > 0
        ? `Done! Recommended offset: ${formatOffset(this.offsetMs)}. Fine-tune or SAVE OFFSET.`
        : 'All taps were outliers (±250ms). Hit RESET and try again.';
    } else {
      this.statusEl.textContent = `${TARGET_TAPS - this.deltas.length} tap${TARGET_TAPS - this.deltas.length === 1 ? '' : 's'} remaining — keep steady on the beat!`;
    }
  }

  private renderTapResult(deltaMs: number): void {
    const rounded = Math.round(deltaMs);
    const isOutlier = Math.abs(deltaMs) > OUTLIER_MS;
    if (isOutlier) {
      this.lastDeltaEl.textContent = `${formatOffset(rounded)} (IGNORED)`;
      this.lastDeltaEl.dataset.tone = 'outlier';
    } else if (Math.abs(rounded) <= 15) {
      this.lastDeltaEl.textContent = `${formatOffset(rounded)} ON BEAT`;
      this.lastDeltaEl.dataset.tone = 'perfect';
    } else {
      this.lastDeltaEl.textContent = `${formatOffset(rounded)} ${rounded < 0 ? 'EARLY' : 'LATE'}`;
      this.lastDeltaEl.dataset.tone = rounded < 0 ? 'early' : 'late';
    }

    const clamped = clamp(deltaMs, -200, 200);
    const pct = 50 + (clamped / 200) * 46; // keep inside track edges
    const dot = h('span', {
      class: `calib-dot${isOutlier ? ' is-outlier' : Math.abs(rounded) <= 15 ? ' is-perfect' : rounded < 0 ? ' is-early' : ' is-late'}`,
      style: { left: `${pct.toFixed(1)}%` },
      attrs: { title: `Tap #${this.deltas.length}: ${formatOffset(rounded)}` },
    });
    this.dotsTrack.appendChild(dot);
  }

  private nudge(deltaMs: number): void {
    const next = Math.round(clamp(this.offsetMs + deltaMs, -MANUAL_CLAMP_MS, MANUAL_CLAMP_MS));
    this.offsetMs = Object.is(next, -0) ? 0 : next;
    this.offsetValEl.textContent = formatOffset(this.offsetMs);
  }

  private reset(): void {
    this.deltas = [];
    this.offsetMs = 0;
    this.tapCountEl.textContent = `0/${TARGET_TAPS}`;
    this.lastDeltaEl.textContent = 'TAP ON THE CLICK';
    delete this.lastDeltaEl.dataset.tone;
    this.offsetValEl.textContent = formatOffset(this.offsetMs);
    this.tapPad.classList.remove('is-complete');
    this.statusEl.textContent = 'Tap Space or click the pad when the diamond locks onto the center.';
    this.dotsTrack.querySelectorAll('.calib-dot').forEach((d) => d.remove());
    this.startClock();
  }

  private save(): void {
    const val = this.offsetMs;
    this.destroy();
    this.handlers.onSave(val);
  }

  private cancel(): void {
    this.destroy();
    this.handlers.onCancel();
  }

  /** Lightweight scoped baseline styles in case external CSS rules are absent. */
  private ensureInlineFallbackStyles(): void {
    const STYLE_ID = 'calib-modal-base-style';
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .calib-win { width: min(100%, 540px); display: flex; flex-direction: column; gap: 14px; }
      .calib-beat-num { font-size: 13px; letter-spacing: 0.08em; color: #ffe066; }
      .calib-status { margin: 0; font-size: 17px; min-height: 24px; }
      .calib-stage {
        position: relative; height: 112px; display: flex; align-items: center; justify-content: center;
        background: radial-gradient(circle, rgba(255,224,102,0.12), rgba(10,8,24,0.85) 70%);
        border: 2px solid rgba(155,155,184,0.35); overflow: hidden;
      }
      .calib-crosshair-h { position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: rgba(255,255,255,0.12); }
      .calib-crosshair-v { position: absolute; top: 0; bottom: 0; left: 50%; width: 1px; background: rgba(255,255,255,0.12); }
      .calib-diamond {
        position: absolute; left: 50%; top: 50%; width: 42px; height: 42px;
        transform: translate(-50%, -50%) rotate(45deg); pointer-events: none;
      }
      .calib-diamond--core { border: 3px solid #ffe066; background: rgba(255,224,102,0.14); transition: transform 60ms ease, background 60ms ease; }
      .calib-diamond--core.is-pulse { transform: translate(-50%, -50%) rotate(45deg) scale(1.18); background: rgba(255,224,102,0.48); }
      .calib-diamond--core.is-downbeat { border-color: #ff5da2; }
      .calib-diamond--outer { border: 2px solid #5df2ff; box-shadow: 0 0 12px rgba(93,242,255,0.45); }
      .calib-pad {
        width: 100%; padding: 14px 16px; display: flex; flex-direction: column; align-items: center; gap: 4px;
      }
      .calib-pad.is-complete { opacity: 0.78; }
      .calib-pad-label { font-size: 16px; font-weight: bold; letter-spacing: 0.1em; }
      .calib-pad-sub { font-size: 12px; opacity: 0.85; }
      .calib-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .calib-stat { display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.15); }
      .calib-count, .calib-last-delta { font-family: monospace; font-size: 15px; }
      .calib-last-delta[data-tone="perfect"] { color: #7dff8b; }
      .calib-last-delta[data-tone="early"] { color: #5df2ff; }
      .calib-last-delta[data-tone="late"] { color: #ff8c5a; }
      .calib-last-delta[data-tone="outlier"] { color: #ff5566; }
      .calib-timeline {
        position: relative; height: 42px; background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.2);
      }
      .calib-timeline-axis { position: absolute; left: 4%; right: 4%; top: 44%; height: 2px; background: rgba(255,255,255,0.22); }
      .calib-timeline-center { position: absolute; left: 50%; top: 18%; bottom: 32%; width: 2px; background: #ffe066; transform: translateX(-50%); }
      .calib-tick { position: absolute; bottom: 2px; font-size: 10px; opacity: 0.65; letter-spacing: 0.04em; }
      .calib-tick--left { left: 6px; }
      .calib-tick--mid { left: 50%; transform: translateX(-50%); color: #ffe066; }
      .calib-tick--right { right: 6px; }
      .calib-dot {
        position: absolute; top: 44%; width: 10px; height: 10px; border-radius: 50%;
        transform: translate(-50%, -50%); border: 1px solid #0d0a12;
      }
      .calib-dot.is-perfect { background: #7dff8b; }
      .calib-dot.is-early { background: #5df2ff; }
      .calib-dot.is-late { background: #ff8c5a; }
      .calib-dot.is-outlier { background: #ff5566; opacity: 0.6; }
      .calib-offset-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
      .calib-nudge-group { display: flex; align-items: center; gap: 8px; }
      .calib-offset-val { min-width: 78px; text-align: center; font-family: monospace; font-size: 18px; color: #ffe066; }
      .calib-nudge-btn { padding: 6px 10px; font-size: 13px; }
      .calib-actions { flex-wrap: wrap; gap: 8px; }
    `;
    document.head.appendChild(style);
  }
}
