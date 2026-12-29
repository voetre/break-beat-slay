import { BOSSES_BY_GENRE, ENEMIES_BY_GENRE } from '../data/enemies';
import { GENRE_LIST } from '../data/genres';
import type { AlbumTour, DailyChallenge } from '../data/tours';
import { getEntitySprite, getFloorTile } from '../graphics/PixelArtEngine';
import type { EnemyDefinition, GenreDefinition, ParentGenreId } from '../types/game';
import { getGenre } from './adapters';
import { button, clear, fmtNum, h, kbd } from './dom';
import { type ControllerBrand, getPadGlyphs } from './GamepadInput';
import { createGbaIcon } from './GbaIcons';
import type { SongSelectorTab } from './SongSelector';

const ATTRACT_W = 480;
const ATTRACT_H = 270;
const ATTRACT_GENRE_DURATION_S = 7;
const ICONIC_ATTRACT_GENRES: readonly ParentGenreId[] = [
  'synthwave',
  'electronic',
  'rock',
  'metal',
  'hiphop',
  'jazz',
  'funk',
  'dnb',
  'psytrance',
  'chiptune',
  'gamelan',
  'baroque',
  'darksynth',
  'reggae',
  'classical',
  'ambient',
];

interface ParadeActor {
  def: EnemyDefinition;
  x: number;
  y: number;
  speed: number;
  bobOffset: number;
  scale: number;
  dir: 1 | -1;
}

export interface TitleScreenHandlers {
  onPlay(tab: SongSelectorTab): void;
  onQuickJam(): void;
  onCodex(): void;
  onSettings(): void;
  /** Opens the Beat Shop & DJ Classes room (optional for backward compatibility). */
  onShop?(): void;
  /** Opens the Audio/Visual Beat Calibration Wizard (optional for backward compatibility). */
  onOpenCalibration?(): void;
  /** Phase F: launch today's Daily Challenge. */
  onDaily?(): void;
  /** Phase F: launch an Album Tour (3-track medley) by id. */
  onTour?(tourId: string): void;
  /** Roll a random genre/subgenres/DJ class run (optional for backward compatibility). */
  onSurpriseMe?(): void;
  /** Opens the PS1 Sound Test boombox modal (optional for backward compatibility). */
  onOpenSoundTest?(): void;
  /** Launches a random-genre Boss Rush run (optional for backward compatibility). */
  onBossRush?(): void;
}

/** Phase F game-mode data shown on the title screen. */
export interface TitleModes {
  daily?: DailyChallenge;
  dailyCleared?: boolean;
  dailyBest?: number;
  tours?: readonly AlbumTour[];
}

export class TitleScreen {
  readonly el: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly creditsEl: HTMLElement;
  private readonly padBadgeEl: HTMLElement;
  private readonly footEl: HTMLElement;
  private readonly attractCanvas: HTMLCanvasElement;
  private readonly attractCtx: CanvasRenderingContext2D | null;
  private readonly attractGenres: readonly GenreDefinition[];
  private attractGenreIdx = 0;
  private attractGenreTime = 0;
  private attractTime = 0;
  private attractLastMs = 0;
  private attractRaf = 0;
  private attractRunning = false;
  private attractHasConnected = false;
  private parade: ParadeActor[] = [];
  private readonly onVisibilityChange: () => void;
  private tourPicker: HTMLElement | null = null;
  private tourOpener: HTMLElement | null = null;

  constructor(
    highScore: number,
    runs: number,
    private readonly handlers: TitleScreenHandlers,
    credits = 0,
    private readonly modes: TitleModes = {},
  ) {
    this.scoreEl = h('span', { class: 'memcard-value' }, fmtNum(highScore));
    this.creditsEl = h(
      'span',
      { class: 'credit-pill', attrs: { title: 'Beat Credits', 'aria-live': 'polite' } },
      `★ ${fmtNum(credits)}₵`,
    );

    const canvas = document.createElement('canvas');
    canvas.className = 'title-attract-canvas';
    canvas.width = ATTRACT_W;
    canvas.height = ATTRACT_H;
    canvas.setAttribute('aria-hidden', 'true');
    this.attractCanvas = canvas;
    this.attractCtx = canvas.getContext('2d');
    if (this.attractCtx) {
      this.attractCtx.imageSmoothingEnabled = false;
    }

    const iconic = ICONIC_ATTRACT_GENRES
      .map((id) => GENRE_LIST.find((g) => g.id === id))
      .filter((g): g is GenreDefinition => g !== undefined);
    this.attractGenres = iconic.length > 0 ? iconic : GENRE_LIST;
    if (this.attractGenres.length > 0) {
      this.rebuildParade(this.attractGenres[0]);
    }

    this.onVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        this.cancelAttractFrame();
      } else if (this.attractRunning && this.el.isConnected) {
        this.attractLastMs = 0;
        this.scheduleAttractFrame();
      }
    };

    const logo = h(
      'h1',
      { class: 'logo', attrs: { 'aria-label': 'Break Beat Slay' } },
      h('span', { class: 'logo-line' }, 'BREAK'),
      h('span', { class: 'logo-line' }, 'BEAT'),
      h('span', { class: 'logo-line' }, 'SLAY'),
    );

    this.padBadgeEl = h('span', { class: 'badge pad-badge', attrs: { hidden: true } }, '🎮 PAD');

    const statsBar = h(
      'div',
      { class: 'title-stats-bar ps1-inset' },
      h(
        'div',
        { class: 'title-stat' },
        this.creditsEl,
        h('span', { class: 'title-stat-sep', attrs: { 'aria-hidden': 'true' } }, '|'),
        h('span', { class: 'title-stat-copy' }, h('span', { class: 'title-stat-label' }, 'HI '), this.scoreEl),
      ),
      h(
        'div',
        { class: 'title-stat-badges' },
        this.padBadgeEl,
        runs > 0 ? h('span', { class: 'badge' }, `${runs} RUN${runs === 1 ? '' : 'S'}`) : null,
      ),
    );

    const tours = this.modes.tours ?? [];
    const playCart = button(
      [
        createGbaIcon('play', 2),
        h(
          'span',
          { class: 'gba-cart-copy' },
          h('span', { class: 'gba-cart-title' }, '▶ PLAY'),
          h('span', { class: 'gba-cart-sub' }, 'CURATED · YT · MP3'),
        ),
      ],
      () => handlers.onPlay('jukebox'),
      'gba-cart gba-cart--play',
    );

    const toursCart =
      tours.length > 0 && handlers.onTour
        ? button(
            [
              createGbaIcon('tours', 2),
              h(
                'span',
                { class: 'gba-cart-copy' },
                h('span', { class: 'gba-cart-title' }, 'TOURS'),
                h('span', { class: 'gba-cart-sub' }, `${tours.length} × 3-TRACK MEDLEYS`),
              ),
            ],
            (ev) => {
              this.tourOpener = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
              this.openTourPicker();
            },
            'gba-cart gba-cart--tours',
            { 'aria-haspopup': 'dialog' },
          )
        : null;

    const bossCart = handlers.onBossRush
      ? button(
          [
            createGbaIcon('boss', 2),
            h(
              'span',
              { class: 'gba-cart-copy' },
              h('span', { class: 'gba-cart-title' }, 'BOSS RUSH'),
              h('span', { class: 'gba-cart-sub' }, 'GAUNTLET · [B]'),
            ),
          ],
          () => handlers.onBossRush?.(),
          'gba-cart gba-cart--boss',
        )
      : null;

    const utilDock = h(
      'div',
      { class: 'gba-util-dock' },
      handlers.onShop
        ? button([createGbaIcon('shop', 2), h('span', null, 'SHOP')], () => handlers.onShop?.(), 'gba-util-btn')
        : null,
      button([createGbaIcon('codex', 2), h('span', null, 'CODEX')], () => handlers.onCodex(), 'gba-util-btn'),
      handlers.onOpenCalibration
        ? button(
            [createGbaIcon('sync', 2), h('span', null, 'SYNC')],
            () => handlers.onOpenCalibration?.(),
            'gba-util-btn',
          )
        : null,
      button([createGbaIcon('setup', 2), h('span', null, 'SETUP')], () => handlers.onSettings(), 'gba-util-btn'),
    );

    this.footEl = h('div', { class: 'title-foot ps1-inset' });
    this.renderFootHints(false, 'generic');

    const menu = h(
      'nav',
      { class: 'title-menu ps1-win gba-menu-frame', attrs: { 'aria-label': 'Main menu' } },
      statsBar,
      h('div', { class: 'gba-hero-row' }, playCart, toursCart, bossCart),
      utilDock,
      this.footEl,
    );

    this.el = h(
      'section',
      { class: 'screen title-screen', attrs: { 'aria-label': 'Title screen' } },
      this.attractCanvas,
      h(
        'div',
        { class: 'screen-inner' },
        logo,
        menu,
        h('div', { class: 'press-start' }, 'PRESS ENTER FOR CURATED JUKEBOX'),
      ),
    );

    this.startAttract();
  }

  /** Starts the attract-mode canvas loop (auto-pauses when hidden or detached). */
  startAttract(): void {
    if (!this.attractCtx || this.attractGenres.length === 0) return;
    if (this.attractRunning) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderAttractFrame();
    if (reducedMotion) return;

    this.attractRunning = true;
    this.attractLastMs = 0;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.scheduleAttractFrame();
  }

  /** Stops the attract-mode canvas loop and detaches listeners so gameplay uses 0 CPU. */
  stopAttract(): void {
    this.attractRunning = false;
    this.cancelAttractFrame();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  private cancelAttractFrame(): void {
    if (this.attractRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.attractRaf);
    }
    this.attractRaf = 0;
  }

  private scheduleAttractFrame(): void {
    if (this.attractRaf || typeof requestAnimationFrame !== 'function') return;
    this.attractRaf = requestAnimationFrame(this.attractTick);
  }

  private readonly attractTick = (nowMs: number): void => {
    this.attractRaf = 0;
    if (!this.attractRunning) return;

    if (this.el.isConnected) {
      this.attractHasConnected = true;
    } else if (this.attractHasConnected) {
      this.stopAttract();
      return;
    }

    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }

    if (this.el.isConnected && !this.el.hidden) {
      const style = typeof getComputedStyle === 'function' ? getComputedStyle(this.el) : null;
      const visible = !style || (style.display !== 'none' && style.visibility !== 'hidden');
      if (visible) {
        const dt = this.attractLastMs > 0 ? Math.min(0.05, Math.max(0, (nowMs - this.attractLastMs) / 1000)) : 0.016;
        this.attractLastMs = nowMs;
        this.attractTime += dt;
        this.attractGenreTime += dt;

        if (this.attractGenreTime >= ATTRACT_GENRE_DURATION_S) {
          this.attractGenreTime -= ATTRACT_GENRE_DURATION_S;
          this.attractGenreIdx = (this.attractGenreIdx + 1) % this.attractGenres.length;
          this.rebuildParade(this.attractGenres[this.attractGenreIdx]);
        }

        this.updateParade(dt);
        this.renderAttractFrame();
      } else {
        this.attractLastMs = nowMs;
      }
    }

    this.scheduleAttractFrame();
  };

  private rebuildParade(genre: GenreDefinition): void {
    const regulars = ENEMIES_BY_GENRE[genre.id] ?? [];
    const bosses = BOSSES_BY_GENRE[genre.id] ?? [];
    const chosen: EnemyDefinition[] = [];

    for (let i = 0; i < Math.min(5, regulars.length); i++) {
      chosen.push(regulars[i]);
    }
    if (bosses.length > 0) {
      chosen.push(bosses[this.attractGenreIdx % bosses.length]);
    } else if (regulars.length > 5) {
      chosen.push(regulars[5]);
    }

    this.parade = chosen.map((def, i) => {
      const isBoss = def.isBoss;
      const lane = i % 3;
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const spreadX = (i / Math.max(1, chosen.length)) * (ATTRACT_W + 72) - 36;
      const baseY = isBoss ? 196 : 112 + lane * 44;
      const speed = (isBoss ? 14 : 18 + (i % 3) * 5) * dir;
      return {
        def,
        x: spreadX,
        y: baseY,
        speed,
        bobOffset: i * 1.15,
        scale: isBoss ? 2 : 2,
        dir,
      };
    });
  }

  private updateParade(dt: number): void {
    const pad = 64;
    for (const actor of this.parade) {
      actor.x += actor.speed * dt;
      if (actor.speed > 0 && actor.x > ATTRACT_W + pad) {
        actor.x = -pad;
      } else if (actor.speed < 0 && actor.x < -pad) {
        actor.x = ATTRACT_W + pad;
      }
    }
  }

  private renderAttractFrame(): void {
    const ctx = this.attractCtx;
    if (!ctx || this.attractGenres.length === 0) return;

    const genre = this.attractGenres[this.attractGenreIdx];
    const palette = genre.palette;
    const t = this.attractTime;
    const bps = Math.max(0.8, (genre.defaultBpm || 120) / 60);
    const beatPhase = (t * bps) % 1;
    const beatPulse = Math.pow(1 - beatPhase, 2.6);
    const animFrame = Math.floor(t * bps * 2) & 1;

    ctx.imageSmoothingEnabled = false;

    // 1. Live tileable floor pattern scrolling smoothly
    const tile = getFloorTile(genre.floorPattern, palette, beatPulse);
    const tileSize = tile.width || 32;
    const scrollX = Math.floor(t * 16) % tileSize;
    const scrollY = Math.floor(t * 10) % tileSize;
    for (let y = -tileSize + scrollY; y < ATTRACT_H; y += tileSize) {
      for (let x = -tileSize + scrollX; x < ATTRACT_W; x += tileSize) {
        ctx.drawImage(tile, Math.floor(x), Math.floor(y));
      }
    }

    // 2. Subtle atmospheric scrim so foreground Title UI stays razor-readable
    const scrim = ctx.createLinearGradient(0, 0, 0, ATTRACT_H);
    scrim.addColorStop(0, 'rgba(6, 4, 18, 0.72)');
    scrim.addColorStop(0.45, 'rgba(8, 6, 22, 0.50)');
    scrim.addColorStop(1, 'rgba(5, 4, 15, 0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, ATTRACT_W, ATTRACT_H);

    // 3. Two sweeping soft spotlight cones
    const drawSpotlight = (originX: number, sweepOffset: number, color: string): void => {
      const targetX = ATTRACT_W * 0.5 + Math.sin(t * 0.42 + sweepOffset) * 150;
      const halfSpread = 68 + beatPulse * 14;
      const grad = ctx.createLinearGradient(originX, 0, targetX, ATTRACT_H);
      grad.addColorStop(0, `${color}38`);
      grad.addColorStop(0.55, `${color}16`);
      grad.addColorStop(1, `${color}00`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(originX - 10, 0);
      ctx.lineTo(originX + 10, 0);
      ctx.lineTo(targetX + halfSpread, ATTRACT_H);
      ctx.lineTo(targetX - halfSpread, ATTRACT_H);
      ctx.closePath();
      ctx.fill();
    };
    drawSpotlight(44, 0, palette.accent);
    drawSpotlight(ATTRACT_W - 44, Math.PI * 0.85, palette.highlight);

    // 4. Subtle beat-pulsing bottom equalizer silhouette
    const bars = 32;
    const barW = Math.floor(ATTRACT_W / bars);
    for (let i = 0; i < bars; i++) {
      const wave = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.8 + i * 0.55));
      const barH = Math.floor((12 + wave * 34) * (0.68 + beatPulse * 0.48));
      const bx = i * barW;
      const by = ATTRACT_H - barH;
      ctx.fillStyle = 'rgba(8, 6, 20, 0.58)';
      ctx.fillRect(bx, by, barW - 2, barH);
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = 0.28 + beatPulse * 0.22;
      ctx.fillRect(bx, by, barW - 2, 2);
      ctx.globalAlpha = 1;
    }

    // 5. Lively parade of 5-6 animated 2-frame pixel-art creatures/bosses
    const sorted = [...this.parade].sort((a, b) => a.y - b.y);
    for (const actor of sorted) {
      const sprite = getEntitySprite(
        actor.def.spriteShape,
        actor.def.spriteSeed,
        palette,
        undefined,
        actor.def.isBoss,
        animFrame,
      );
      const drawW = sprite.width * actor.scale;
      const drawH = sprite.height * actor.scale;
      const bobY = Math.round(Math.sin(t * 3.1 + actor.bobOffset) * (actor.def.isBoss ? 2 : 3) - beatPulse * 2);
      const cx = Math.floor(actor.x);
      const cy = Math.floor(actor.y + bobY);

      // Soft contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      const shW = Math.floor(drawW * 0.58);
      const shH = Math.max(4, Math.floor(drawH * 0.14));
      ctx.fillRect(Math.floor(cx - shW / 2), Math.floor(actor.y + drawH * 0.36), shW, shH);

      ctx.save();
      ctx.translate(cx, cy);
      if (actor.dir < 0) ctx.scale(-1, 1);
      ctx.globalAlpha = actor.def.isBoss ? 0.92 : 0.85;
      ctx.drawImage(sprite, Math.floor(-drawW / 2), Math.floor(-drawH / 2), drawW, drawH);
      ctx.restore();
    }

    // 6. Gentle cross-genre dim fade on transitions (first 0.35s / last 0.35s)
    const fadeWindow = 0.35;
    let fade = 0;
    if (this.attractGenreTime < fadeWindow) {
      fade = 1 - this.attractGenreTime / fadeWindow;
    } else if (this.attractGenreTime > ATTRACT_GENRE_DURATION_S - fadeWindow) {
      fade = (this.attractGenreTime - (ATTRACT_GENRE_DURATION_S - fadeWindow)) / fadeWindow;
    }
    if (fade > 0) {
      ctx.fillStyle = `rgba(5, 4, 15, ${(fade * 0.65).toFixed(3)})`;
      ctx.fillRect(0, 0, ATTRACT_W, ATTRACT_H);
    }
  }

  setHighScore(score: number): void {
    this.scoreEl.textContent = fmtNum(score);
  }

  setCredits(credits: number): void {
    this.creditsEl.textContent = `★ ${fmtNum(credits)}₵`;
  }

  /** Shows/hides the connected controller badge and updates control hints. */
  setControllerConnected(connected: boolean, brand: ControllerBrand = 'generic'): void {
    this.padBadgeEl.hidden = !connected;
    this.padBadgeEl.textContent =
      brand === 'playstation' ? '🎮 PS PAD' : brand === 'nintendo' ? '🎮 PRO PAD' : '🎮 PAD';
    this.renderFootHints(connected, brand);
  }

  private renderFootHints(padConnected: boolean, brand: ControllerBrand): void {
    clear(this.footEl);
    if (padConnected) {
      const g = getPadGlyphs(brand);
      this.footEl.append(
        h('span', null, kbd('LS'), ' MOVE'),
        h('span', null, kbd('RS'), ' AIM'),
        h('span', null, kbd(g.attack), ' SLASH'),
        h('span', null, kbd(g.dash), ' DASH'),
        h('span', null, kbd(g.breakBtn), ' BREAK'),
        h('span', null, kbd(g.tap), ' TAP BPM'),
        h('span', null, kbd(g.pause), ' PLAY'),
      );
      return;
    }
    this.footEl.append(
      h('span', null, kbd('WASD'), ' MOVE'),
      h('span', null, kbd('CLICK'), ' SLASH ON BEAT'),
      h('span', null, kbd('SHIFT'), ' DASH'),
      h('span', null, kbd('SPACE'), ' BREAK'),
      h('span', null, kbd('T'), ' TAP BPM'),
      h('span', null, kbd('ESC'), ' PAUSE'),
    );
  }

  /** Title-only shortcuts. Returns true if handled. */
  handleKey(e: KeyboardEvent): boolean {
    if (this.tourPicker) {
      if (e.key === 'Escape') {
        this.closeTourPicker();
        return true;
      }
      return false; // let Tab/Enter/Space drive the picker buttons natively
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    ) {
      return false;
    }
    const key = e.key.toLowerCase();
    if (key === 'b' && !e.metaKey && !e.ctrlKey && !e.altKey && this.handlers.onBossRush) {
      this.handlers.onBossRush();
      return true;
    }
    if (key === 'a' && this.handlers.onTour && this.modes.tours?.length) {
      this.openTourPicker();
      return true;
    }
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      this.handlers.onPlay('jukebox');
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- Phase F modes

  private openTourPicker(): void {
    if (this.tourPicker || !this.handlers.onTour) return;
    const tours = this.modes.tours ?? [];
    const close = button('Back', () => this.closeTourPicker());
    const picker = h(
      'div',
      {
        class: 'modal-backdrop tour-picker',
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Album Tour picker' },
        on: { click: (e) => e.target === picker && this.closeTourPicker() },
      },
      h(
        'div',
        { class: 'ps1-win tour-picker-win' },
        h('div', { class: 'ps1-title' }, '💿 ALBUM TOUR'),
        h('p', { class: 'ps1-sub tour-picker-hint' }, 'Clear 3 tracks back-to-back. Fall once and the tour ends.'),
        h(
          'div',
          { class: 'tour-grid' },
          tours.map((t) =>
            button(
              [
                h('span', { class: 'tour-card-head' }, h('span', { class: 'tour-card-name' }, `${t.icon} ${t.name}`), h('span', { class: 'daily-badge' }, `+${fmtNum(t.creditBonus)}¢`)),
                h('span', { class: 'tour-card-desc' }, t.description),
                h(
                  'span',
                  { class: 'tour-tracklist' },
                  t.tracks.map((tr, i) => h('span', { class: 'tour-track' }, `${i + 1}. ${tr.title} · ${getGenre(tr.parentGenre).name}`)),
                ),
              ],
              () => {
                this.closeTourPicker();
                this.handlers.onTour?.(t.id);
              },
              'tour-card',
              { style: `--tour-accent:${t.accentColor}` },
            ),
          ),
        ),
        h('div', { class: 'modal-actions' }, close),
      ),
    );
    this.tourPicker = picker;
    this.el.appendChild(picker);
    picker.querySelector<HTMLButtonElement>('.tour-card')?.focus({ preventScroll: true });
  }

  private closeTourPicker(): void {
    if (!this.tourPicker) return;
    this.tourPicker.remove();
    this.tourPicker = null;
    this.tourOpener?.focus({ preventScroll: true });
    this.tourOpener = null;
  }
}
