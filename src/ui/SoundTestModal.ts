import { BeatClock } from '../audio/BeatClock';
import { SynthEngine } from '../audio/SynthEngine';
import { GENRE_LIST } from '../data/genres';
import type { GenreDefinition, ParentGenreId, SongPhase } from '../types/game';
import { button, clamp, h, isTypingTarget, kbd } from './dom';

export interface SoundTestHandlers {
  onClose(): void;
  onPlayGenre(genreId: ParentGenreId, bpm: number): void;
}

export interface SoundTestVolumes {
  master: number;
  music: number;
  sfx: number;
}

type PreviewPhase = Extract<SongPhase, 'INTRO' | 'VERSE' | 'CHORUS' | 'FINAL_BOSS'>;

const PHASES: readonly { id: PreviewPhase; label: string }[] = [
  { id: 'INTRO', label: 'INTRO' },
  { id: 'VERSE', label: 'VERSE' },
  { id: 'CHORUS', label: 'CHORUS' },
  { id: 'FINAL_BOSS', label: 'FINAL_BOSS' },
];

const FFT_BARS = 32;
const MIN_BPM = 60;
const MAX_BPM = 210;

function fmtTrackIndex(idx: number, total: number): string {
  return `${String(idx + 1).padStart(3, '0')}/${String(total).padStart(3, '0')}`;
}

/**
 * Classic PS1 SOUND TEST boombox modal:
 * browse all parent genres, audition live procedural synth tracks with
 * phase layering, BPM override, and a 32-bar real-time FFT visualizer.
 */
export class SoundTestModal {
  readonly el: HTMLElement;

  private readonly genres: readonly GenreDefinition[] = GENRE_LIST;
  private readonly synth = new SynthEngine();
  private readonly clock = new BeatClock();
  private readonly volumes: SoundTestVolumes;

  private activeIndex = 0;
  private bpm = 128;
  private phase: PreviewPhase = 'CHORUS';
  private fever = false;
  private playing = false;
  private destroyed = false;
  private hasAudioContext = false;
  private rafId = 0;
  private lastFrameMs = 0;
  private filterQuery = '';
  private peakBars = new Float32Array(FFT_BARS);

  private readonly indexBadge: HTMLElement;
  private readonly genreNameEl: HTMLElement;
  private readonly genreMetaEl: HTMLElement;
  private readonly genreDescEl: HTMLElement;
  private readonly bpmValueEl: HTMLElement;
  private readonly bpmSlider: HTMLInputElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly searchInput: HTMLInputElement;
  private readonly listEl: HTMLElement;
  private readonly fftCanvas: HTMLCanvasElement;
  private readonly fftCtx: CanvasRenderingContext2D | null;
  private readonly phaseButtons = new Map<PreviewPhase, HTMLButtonElement>();
  private readonly feverBtn: HTMLButtonElement;
  private readonly winEl: HTMLElement;

  constructor(
    private readonly handlers: SoundTestHandlers,
    volumes: Partial<SoundTestVolumes> = {},
  ) {
    this.volumes = {
      master: clamp(volumes.master ?? 0.8, 0, 1),
      music: clamp(volumes.music ?? 0.8, 0, 1),
      sfx: clamp(volumes.sfx ?? 0.8, 0, 1),
    };

    const initial = this.genres[0];
    this.bpm = clamp(initial?.defaultBpm ?? 128, MIN_BPM, MAX_BPM);
    this.synth.setVolumes(this.volumes.master, this.volumes.music, this.volumes.sfx);
    if (initial) this.synth.setGenre(initial.id);
    this.synth.setIntensity(this.phase, this.fever);

    this.indexBadge = h('span', { class: 'soundtest-index' }, fmtTrackIndex(0, this.genres.length));
    this.genreNameEl = h('div', { class: 'soundtest-genre-name' });
    this.genreMetaEl = h('div', { class: 'soundtest-genre-meta' });
    this.genreDescEl = h('p', { class: 'soundtest-genre-desc' });

    this.fftCanvas = document.createElement('canvas');
    this.fftCanvas.className = 'soundtest-fft';
    this.fftCanvas.width = 512;
    this.fftCanvas.height = 112;
    this.fftCanvas.setAttribute('role', 'img');
    this.fftCanvas.setAttribute('aria-label', '32-bar real-time audio spectrum visualizer');
    this.fftCtx = this.fftCanvas.getContext('2d');

    this.playBtn = button('▶ PLAY', () => void this.togglePlay(), 'ps1-btn--go soundtest-play-btn');

    this.bpmValueEl = h('span', { class: 'soundtest-bpm-val' }, `${this.bpm} BPM`);
    this.bpmSlider = h('input', {
      class: 'soundtest-bpm-slider',
      attrs: {
        type: 'range',
        min: MIN_BPM,
        max: MAX_BPM,
        step: 1,
        value: this.bpm,
        'aria-label': 'Tempo BPM',
      },
      on: {
        input: () => {
          const val = clamp(Math.round(Number(this.bpmSlider.value)), MIN_BPM, MAX_BPM);
          this.setBpm(val);
        },
      },
    });

    const phaseRow = h('div', { class: 'soundtest-phases', attrs: { role: 'group', 'aria-label': 'Phase layering' } });
    for (const p of PHASES) {
      const btn = button(
        p.label,
        () => this.setPhase(p.id),
        'soundtest-phase-pill',
        { 'aria-pressed': p.id === this.phase ? 'true' : 'false' },
      );
      this.phaseButtons.set(p.id, btn);
      phaseRow.appendChild(btn);
    }
    this.feverBtn = button(
      'FEVER!',
      () => this.toggleFever(),
      'soundtest-phase-pill soundtest-phase-pill--fever',
      { 'aria-pressed': 'false' },
    );
    phaseRow.appendChild(this.feverBtn);

    this.searchInput = h('input', {
      class: 'ps1-input soundtest-search',
      attrs: {
        type: 'search',
        placeholder: `Search ${this.genres.length} genres… (e.g. synthwave, metal, bossa)`,
        'aria-label': 'Search genres',
      },
      on: {
        input: () => {
          this.filterQuery = this.searchInput.value.trim().toLowerCase();
          this.renderGenreList();
        },
      },
    });

    this.listEl = h('div', { class: 'soundtest-list', attrs: { role: 'listbox', 'aria-label': 'Genres' } });

    const deckControls = h(
      'div',
      { class: 'soundtest-transport' },
      button('◀ PREV', () => this.stepGenre(-1), 'soundtest-nav-btn'),
      this.playBtn,
      button('NEXT ▶', () => this.stepGenre(1), 'soundtest-nav-btn'),
    );

    const bpmRow = h(
      'div',
      { class: 'soundtest-bpm-row' },
      h('span', { class: 'soundtest-bpm-label' }, 'BPM'),
      this.bpmSlider,
      this.bpmValueEl,
    );

    const deck = h(
      'div',
      { class: 'soundtest-deck' },
      h(
        'div',
        { class: 'soundtest-display' },
        h(
          'div',
          { class: 'soundtest-display-head' },
          this.indexBadge,
          h('span', { class: 'soundtest-spu-tag' }, 'PS1 SPU · 44.1kHz'),
        ),
        this.genreNameEl,
        this.genreMetaEl,
        this.genreDescEl,
        h('div', { class: 'soundtest-fft-wrap' }, this.fftCanvas),
      ),
      deckControls,
      bpmRow,
      h('div', { class: 'soundtest-phase-label' }, 'PHASE LAYERING'),
      phaseRow,
      button(
        '⚔ SLAY TO THIS BEAT',
        () => this.launchActiveGenre(),
        'ps1-btn--primary ps1-btn--block soundtest-launch-btn',
      ),
    );

    const browser = h(
      'div',
      { class: 'soundtest-browser' },
      this.searchInput,
      this.listEl,
    );

    const win = h(
      'div',
      { class: 'ps1-win soundtest-win' },
      h(
        'div',
        { class: 'soundtest-header' },
        h('div', { class: 'ps1-title' }, '🔊 SOUND TEST'),
        button(['CLOSE ', kbd('ESC')], () => this.close(), 'soundtest-close-btn'),
      ),
      h('div', { class: 'soundtest-body' }, deck, browser),
    );
    this.winEl = win;

    this.el = h(
      'div',
      {
        class: 'modal-backdrop soundtest-backdrop',
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sound Test Boombox' },
        on: {
          click: (e) => {
            if (e.target === this.el) this.close();
          },
        },
      },
      win,
    );

    this.syncGenreUI();
    this.syncPhaseUI();
    this.renderGenreList();
    this.startLoop();
  }

  private get activeGenre(): GenreDefinition {
    return this.genres[this.activeIndex] ?? this.genres[0];
  }

  private selectGenre(index: number, scrollIntoView = true): void {
    const count = this.genres.length;
    if (count === 0) return;
    const next = ((index % count) + count) % count;
    this.activeIndex = next;
    const g = this.activeGenre;
    this.synth.setGenre(g.id);
    this.setBpm(clamp(g.defaultBpm, MIN_BPM, MAX_BPM));
    this.syncGenreUI();
    this.updateListSelection(scrollIntoView);
  }

  private stepGenre(delta: number): void {
    this.selectGenre(this.activeIndex + delta, true);
  }

  private setBpm(nextBpm: number): void {
    this.bpm = clamp(Math.round(nextBpm), MIN_BPM, MAX_BPM);
    this.bpmSlider.value = String(this.bpm);
    this.bpmValueEl.textContent = `${this.bpm} BPM`;
    this.clock.setBpm(this.bpm);
  }

  private setPhase(phase: PreviewPhase): void {
    this.phase = phase;
    this.synth.setIntensity(this.phase, this.fever);
    this.syncPhaseUI();
  }

  private toggleFever(): void {
    this.fever = !this.fever;
    this.synth.setIntensity(this.phase, this.fever);
    this.syncPhaseUI();
  }

  private async togglePlay(): Promise<void> {
    if (this.playing) {
      this.stopPlayback();
      return;
    }
    this.synth.init();
    this.hasAudioContext = this.synth.getContext() !== null;
    await this.synth.resume();
    if (this.destroyed) return;
    const g = this.activeGenre;
    this.synth.setVolumes(this.volumes.master, this.volumes.music, this.volumes.sfx);
    this.synth.setGenre(g.id);
    this.synth.setIntensity(this.phase, this.fever);
    this.synth.setMusicEnabled(true);
    this.clock.start(this.bpm, 0);
    this.playing = true;
    this.playBtn.textContent = '■ STOP';
    this.playBtn.classList.add('is-playing');
    this.winEl.classList.add('is-playing');
  }

  private stopPlayback(): void {
    this.playing = false;
    this.clock.stop();
    this.synth.setMusicEnabled(false);
    this.playBtn.textContent = '▶ PLAY';
    this.playBtn.classList.remove('is-playing');
    this.winEl.classList.remove('is-playing');
  }

  private launchActiveGenre(): void {
    const genreId = this.activeGenre.id;
    const bpm = this.bpm;
    this.stopPlayback();
    this.handlers.onPlayGenre(genreId, bpm);
  }

  private close(): void {
    this.stopPlayback();
    this.handlers.onClose();
  }

  private syncGenreUI(): void {
    const g = this.activeGenre;
    this.winEl.style.setProperty('--st-accent', g.palette.accent);
    this.winEl.style.setProperty('--st-highlight', g.palette.highlight);
    this.winEl.style.setProperty('--st-bg', g.palette.bg);
    this.indexBadge.textContent = fmtTrackIndex(this.activeIndex, this.genres.length);
    this.genreNameEl.textContent = g.name.toUpperCase();
    this.genreMetaEl.textContent = `BPM ${g.bpmRange[0]}–${g.bpmRange[1]} · FLOOR: ${g.floorPattern.toUpperCase()}`;
    this.genreDescEl.textContent = g.description;
  }

  private syncPhaseUI(): void {
    for (const [id, btn] of this.phaseButtons) {
      const active = id === this.phase;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    this.feverBtn.classList.toggle('is-active', this.fever);
    this.feverBtn.setAttribute('aria-pressed', this.fever ? 'true' : 'false');
  }

  private renderGenreList(): void {
    this.listEl.textContent = '';
    const q = this.filterQuery;
    let count = 0;

    for (let i = 0; i < this.genres.length; i++) {
      const g = this.genres[i];
      if (
        q &&
        !g.name.toLowerCase().includes(q) &&
        !g.id.toLowerCase().includes(q) &&
        !g.floorPattern.toLowerCase().includes(q)
      ) {
        continue;
      }
      count++;
      const selected = i === this.activeIndex;
      const item = h(
        'button',
        {
          class: `soundtest-item${selected ? ' is-selected' : ''}`,
          dataset: { idx: String(i) },
          style: { '--item-accent': g.palette.accent },
          attrs: { type: 'button', role: 'option', 'aria-selected': selected ? 'true' : 'false' },
          on: { click: () => this.selectGenre(i, false) },
        },
        h('span', { class: 'soundtest-item-num' }, String(i + 1).padStart(3, '0')),
        h('span', { class: 'soundtest-item-name' }, g.name),
        h('span', { class: 'soundtest-item-bpm' }, `${g.defaultBpm}`),
      );
      this.listEl.appendChild(item);
    }

    if (count === 0) {
      this.listEl.appendChild(h('div', { class: 'soundtest-empty' }, 'No matching genres.'));
    }
  }

  private updateListSelection(scrollIntoView: boolean): void {
    let selectedEl: HTMLElement | null = null;
    for (const child of Array.from(this.listEl.children)) {
      if (!(child instanceof HTMLElement) || child.dataset.idx === undefined) continue;
      const isSel = Number(child.dataset.idx) === this.activeIndex;
      child.classList.toggle('is-selected', isSel);
      child.setAttribute('aria-selected', isSel ? 'true' : 'false');
      if (isSel) selectedEl = child;
    }
    if (scrollIntoView && selectedEl) {
      selectedEl.scrollIntoView({ block: 'nearest' });
    }
  }

  private startLoop(): void {
    if (typeof requestAnimationFrame !== 'function') {
      this.drawVisualizer(0);
      return;
    }
    this.lastFrameMs = 0;
    const tick = (nowMs: number): void => {
      if (this.destroyed) return;
      const dt = this.lastFrameMs > 0 ? Math.min(0.1, Math.max(0, (nowMs - this.lastFrameMs) / 1000)) : 0.016;
      this.lastFrameMs = nowMs;

      if (this.playing) {
        this.clock.update(dt);
        this.synth.update(this.clock);
      }
      this.drawVisualizer(nowMs / 1000);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private drawVisualizer(timeSec: number): void {
    const ctx = this.fftCtx;
    if (!ctx) return;
    const w = this.fftCanvas.width;
    const ch = this.fftCanvas.height;
    const g = this.activeGenre;

    // Background + subtle CRT scanlines
    ctx.fillStyle = '#070615';
    ctx.fillRect(0, 0, w, ch);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let y = 0; y < ch; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    const spec = this.playing ? this.synth.getSpectrum() : null;
    let hasSignal = false;
    if (spec) {
      for (let i = 0; i < Math.min(FFT_BARS, spec.length); i++) {
        if (spec[i] > 2) {
          hasSignal = true;
          break;
        }
      }
    }

    const padX = 8;
    const padY = 8;
    const usableW = w - padX * 2;
    const usableH = ch - padY * 2;
    const slotW = usableW / FFT_BARS;
    const barW = Math.max(4, Math.floor(slotW - 3));
    const beatProgress = this.playing ? this.clock.getBeatProgress() : (timeSec * (this.bpm / 60)) % 1;
    const pulse = Math.pow(1 - beatProgress, 2.2);

    const grad = ctx.createLinearGradient(0, ch - padY, 0, padY);
    grad.addColorStop(0, g.palette.accent);
    grad.addColorStop(0.68, g.palette.highlight);
    grad.addColorStop(1, '#ffffff');

    for (let i = 0; i < FFT_BARS; i++) {
      let norm: number;
      if (hasSignal && spec) {
        norm = spec[i] / 255;
      } else {
        const wave = 0.5 + 0.5 * Math.sin(timeSec * (this.playing ? 5.2 : 2.1) + i * 0.48);
        const shape = 1 - Math.abs(i / (FFT_BARS - 1) - 0.35) * 0.9;
        norm = this.playing
          ? clamp((0.18 + 0.55 * pulse) * clamp(shape, 0.25, 1) * (0.65 + 0.35 * wave), 0.08, 0.92)
          : clamp((0.06 + 0.14 * pulse) * (0.5 + 0.5 * wave), 0.04, 0.24);
      }

      if (norm >= this.peakBars[i]) {
        this.peakBars[i] = norm;
      } else {
        this.peakBars[i] = Math.max(norm, this.peakBars[i] - 0.018);
      }

      const barH = Math.max(3, Math.round(norm * usableH));
      const x = Math.round(padX + i * slotW);
      const y = ch - padY - barH;

      ctx.fillStyle = grad;
      ctx.fillRect(x, y, barW, barH);

      // Peak cap pip
      const peakY = Math.round(ch - padY - this.peakBars[i] * usableH) - 3;
      ctx.fillStyle = g.palette.highlight;
      ctx.fillRect(x, Math.max(2, peakY), barW, 2);
    }
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.close();
      return true;
    }
    if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
      return false;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.stepGenre(-1);
      return true;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.stepGenre(1);
      return true;
    }
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      void this.togglePlay();
      return true;
    }
    return false;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopPlayback();
    if (this.rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.hasAudioContext || this.synth.getContext() !== null) {
      this.synth.dispose();
    }
  }
}
