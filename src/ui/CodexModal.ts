import type { EnemyDefinition, GenreDefinition, ParentGenreId, SaveData, SubgenreModifier } from '../types/game';
import { bossesForGenre, enemiesForGenre, enemyCounts, genreList, getGenre, paintEnemyPreview, subgenreList } from './adapters';
import { button, clear, h, kbd } from './dom';

type Page = { kind: 'overview' } | { kind: 'genre'; id: ParentGenreId } | { kind: 'bosses' } | { kind: 'subgenres' };

/** Creature cards rendered per search "page"; more load on demand. */
const SEARCH_PAGE = 60;
const ANIM_MS = 420;

interface SpriteSlot {
  cv: HTMLCanvasElement;
  def: EnemyDefinition;
  visible: boolean;
  paintedFrame: number;
}

interface CreatureIndex {
  def: EnemyDefinition;
  hay: string;
}

interface ModIndex {
  mod: SubgenreModifier;
  hay: string;
}

export class CodexModal {
  readonly el: HTMLElement;
  private readonly sections: HTMLElement;
  private readonly genreStrip: HTMLElement;
  private readonly main: HTMLElement;
  private readonly search: HTMLInputElement;
  private readonly searchCount: HTMLElement;
  private page: Page = { kind: 'overview' };
  private query = '';
  private searchLimit = SEARCH_PAGE;
  private searchTimer = 0;
  private readonly seenEnemies: Set<string>;
  private readonly seenSubs: Set<string>;
  private readonly seenGenres: Set<string>;
  /** Sprites on the current page. Only on-screen ones are painted / animated. */
  private sprites: SpriteSlot[] = [];
  private readonly slotByCanvas = new WeakMap<Element, SpriteSlot>();
  private readonly observer: IntersectionObserver | null;
  private frame = 0;
  private readonly animTimer: number;
  private readonly creatureIndex: CreatureIndex[];
  private readonly modIndex: ModIndex[];
  private readonly genreButtons = new Map<ParentGenreId, HTMLButtonElement>();

  constructor(save: Readonly<SaveData>, private readonly onClose: () => void) {
    this.seenEnemies = new Set(save.discoveredEnemies);
    this.seenSubs = new Set(save.discoveredSubgenres);
    this.seenGenres = new Set(save.discoveredGenres);
    this.creatureIndex = buildCreatureIndex();
    this.modIndex = subgenreList().map((mod) => ({
      mod,
      hay: norm(
        [mod.name, mod.id, mod.prefix, mod.description, mod.behaviorTag.replace(/_/g, ' '), ...mod.keywords, ...mod.parentHints.map((p) => getGenre(p)?.name ?? p)].join(' '),
      ),
    }));

    this.main = h('div', { class: 'codex-main', attrs: { tabindex: 0 } });
    this.observer =
      typeof IntersectionObserver === 'function'
        ? // Viewport root: clips through whichever ancestor scrolls (codex-main on desktop, the backdrop on mobile).
          new IntersectionObserver((entries) => this.onIntersect(entries), { root: null, rootMargin: '120px 0px' })
        : null;
    this.animTimer = window.setInterval(() => this.tick(), ANIM_MS);

    this.search = h('input', {
      class: 'ps1-input ps1-search',
      attrs: {
        type: 'search',
        placeholder: 'Search creatures, genres, archetypes, shapes, lore, modifiers…',
        'aria-label': 'Search the codex',
        spellcheck: 'false',
        autocomplete: 'off',
        enterkeyhint: 'search',
      },
      on: {
        input: () => {
          window.clearTimeout(this.searchTimer);
          this.searchTimer = window.setTimeout(() => this.setQuery(this.search.value), 110);
        },
        keydown: (e) => {
          if (e.key === 'Enter') {
            window.clearTimeout(this.searchTimer);
            this.setQuery(this.search.value);
          }
        },
      },
    });
    this.searchCount = h('span', { class: 'search-count', attrs: { 'aria-live': 'polite' } });

    this.sections = h('div', { class: 'codex-sections', attrs: { role: 'group', 'aria-label': 'Codex sections' } });
    this.genreStrip = h('div', { class: 'genre-pill-grid codex-genre-strip', attrs: { role: 'group', 'aria-label': 'Genres' } });
    this.buildGenreStrip();

    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bestiary Codex' } },
      h(
        'div',
        { class: 'ps1-win codex-win' },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', { class: 'ps1-title', style: 'font-size:15px' }, '☠ BESTIARY CODEX'),
          button(['Close ', kbd('ESC')], () => onClose(), 'ps1-btn--small'),
        ),
        h('div', { class: 'search-bar' }, h('span', { class: 'search-ico', attrs: { 'aria-hidden': 'true' } }, '⌕'), this.search, this.searchCount),
        h('div', { class: 'codex-layout' }, h('nav', { class: 'codex-nav', attrs: { 'aria-label': 'Codex navigation' } }, this.sections, this.genreStrip), this.main),
      ),
    );
    this.render();
  }

  destroy(): void {
    window.clearInterval(this.animTimer);
    window.clearTimeout(this.searchTimer);
    this.observer?.disconnect();
    this.sprites = [];
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      if (this.query || this.search.value) {
        this.search.value = '';
        this.setQuery('');
        return true;
      }
      this.onClose();
      return true;
    }
    if (e.key === '/' && document.activeElement !== this.search) {
      this.search.focus();
      return true;
    }
    return false;
  }

  /* ------------------------------ navigation ------------------------------ */

  private go(p: Page): void {
    this.page = p;
    if (this.query) {
      this.query = '';
      this.search.value = '';
    }
    this.render();
    this.main.scrollTop = 0;
  }

  private setQuery(raw: string): void {
    const q = norm(raw.trim());
    if (q === this.query) return;
    this.query = q;
    this.searchLimit = SEARCH_PAGE;
    this.render();
    this.main.scrollTop = 0;
  }

  private render(): void {
    this.renderSections();
    this.syncGenreStrip();
    this.resetSprites();
    clear(this.main);
    if (this.query) {
      this.renderSearch();
      return;
    }
    this.searchCount.textContent = '';
    switch (this.page.kind) {
      case 'overview':
        this.renderOverview();
        break;
      case 'genre':
        this.renderGenre(getGenre(this.page.id));
        break;
      case 'bosses':
        this.renderAllBosses();
        break;
      case 'subgenres':
        this.renderSubgenres(subgenreList());
        break;
    }
  }

  private renderSections(): void {
    clear(this.sections);
    const active = this.query ? null : this.page.kind;
    const item = (label: string, p: Page, swatch: string): HTMLElement => {
      const on = active === p.kind;
      return h(
        'button',
        {
          class: `nav-item${on ? ' is-active' : ''}`,
          attrs: { type: 'button', 'aria-current': on ? 'page' : undefined },
          on: { click: () => this.go(p) },
        },
        h('span', { class: 'sw', style: { '--sw': swatch } }),
        label,
      );
    };
    this.sections.append(
      item('Overview', { kind: 'overview' }, '#3ef2ff'),
      item('All Bosses', { kind: 'bosses' }, '#ff3b5c'),
      item(`Mods (${subgenreList().length})`, { kind: 'subgenres' }, '#ff4df0'),
    );
  }

  /** Built once; only the active state toggles afterwards. */
  private buildGenreStrip(): void {
    for (const g of genreList()) {
      const btn = this.genrePill(g);
      this.genreButtons.set(g.id, btn);
      this.genreStrip.appendChild(btn);
    }
  }

  /** Compact genre button with "N base · M bosses" and a logged-progress underline. */
  private genrePill(g: GenreDefinition, extra = ''): HTMLButtonElement {
    const base = enemiesForGenre(g.id);
    const bosses = bossesForGenre(g.id);
    const total = base.length + bosses.length;
    const logged = base.filter((e) => this.seenEnemies.has(e.id)).length + bosses.filter((e) => this.seenEnemies.has(e.id)).length;
    const discovered = this.seenGenres.has(g.id);
    return h(
      'button',
      {
        class: `gpill${discovered ? '' : ' is-undiscovered'}`,
        style: { '--g-accent': g.palette.accent, '--g-hi': g.palette.highlight, '--g-pct': `${total ? Math.round((logged / total) * 100) : 0}%` },
        attrs: { type: 'button', title: `${g.name} — ${logged}/${total} logged${discovered ? '' : ' · realm undiscovered'}` },
        on: { click: () => this.go({ kind: 'genre', id: g.id }) },
      },
      h('span', { class: 'gpill-name' }, g.name),
      h('span', { class: 'gpill-meta' }, `${base.length} base · ${bosses.length} bosses${extra}`),
    );
  }

  private syncGenreStrip(): void {
    const activeId = !this.query && this.page.kind === 'genre' ? this.page.id : null;
    for (const [id, btn] of this.genreButtons) {
      const on = id === activeId;
      btn.classList.toggle('is-on', on);
      if (on) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    }
  }

  /* -------------------------------- pages -------------------------------- */

  private renderOverview(): void {
    const { enemies, bosses } = enemyCounts();
    const subs = subgenreList().length;
    const logged = this.creatureIndex.filter((c) => this.seenEnemies.has(c.def.id)).length;
    this.main.append(
      h('p', { class: 'ps1-sub' }, 'Every genre spawns its own horde. Subgenre modifiers mutate them with new stats, tints and behaviours. Defeat a creature to log it. Press ', kbd('/'), ' to search.'),
      h(
        'div',
        { class: 'stat-grid' },
        stat('GENRES', `${this.seenGenres.size} / ${genreList().length}`),
        stat('CREATURES', `${enemies}`),
        stat('BOSSES', `${bosses}`),
        stat('MODIFIERS', `${this.seenSubs.size} / ${subs}`),
        stat('LOGGED', `${logged} / ${enemies + bosses}`),
      ),
      h('div', { class: 'codex-section-title' }, `GENRE REALMS (${genreList().length})`),
      h(
        'div',
        { class: 'genre-pill-grid genre-pill-grid--wide' },
        genreList().map((g) => this.genrePill(g, ` · ${g.bpmRange[0]}–${g.bpmRange[1]}`)),
      ),
    );
  }

  private renderGenre(g: GenreDefinition): void {
    const p = g.palette;
    const base = enemiesForGenre(g.id);
    const bosses = bossesForGenre(g.id);
    this.main.append(
      h(
        'div',
        { class: 'codex-genre-head' },
        h(
          'div',
          { style: 'flex:1 1 240px;min-width:0' },
          h('div', { class: 'ps1-title', style: { color: p.highlight, margin: '0 0 6px' } }, g.name),
          h('div', { class: 'ps1-sub' }, g.description),
          h(
            'div',
            { class: 'chip-row' },
            h('span', { class: 'pill', style: { '--pill-color': p.accent } }, `${g.bpmRange[0]}–${g.bpmRange[1]} BPM`),
            h('span', { class: 'pill', style: { '--pill-color': p.highlight } }, `${g.floorPattern} floor`),
            h('span', { class: 'pill', style: { '--pill-color': '#c9d1e6' } }, `synth: ${g.synthStyle}`),
          ),
        ),
        h('div', { class: 'swatches', attrs: { 'aria-label': 'Palette' } }, [p.bg, p.floorA, p.floorB, p.accent, p.highlight, p.outline].map((c) => h('span', { style: { background: c } }))),
      ),
      h('div', { class: 'codex-section-title' }, `CREATURES (${base.length})`),
      h('div', { class: 'codex-grid' }, base.map((e) => this.enemyCard(e))),
      h('div', { class: 'codex-section-title', style: { color: 'var(--c-red)' } }, `BOSSES (${bosses.length})`),
      h('div', { class: 'codex-grid' }, bosses.map((e) => this.enemyCard(e))),
    );
  }

  private renderAllBosses(): void {
    for (const g of genreList()) {
      const bosses = bossesForGenre(g.id);
      if (bosses.length === 0) continue;
      this.main.append(
        h('div', { class: 'codex-section-title', style: { color: g.palette.highlight } }, g.name.toUpperCase()),
        h('div', { class: 'codex-grid' }, bosses.map((e) => this.enemyCard(e))),
      );
    }
  }

  private renderSubgenres(list: readonly SubgenreModifier[]): void {
    if (!this.query) this.main.append(h('p', { class: 'ps1-sub' }, `${list.length} modifiers stack onto any genre. Up to 3 can be active per track.`));
    this.main.append(h('div', { class: 'sub-grid' }, list.map((s) => this.subCard(s))));
  }

  private renderSearch(): void {
    const terms = this.query.split(/\s+/).filter(Boolean);
    const match = (hay: string): boolean => terms.every((t) => hay.includes(t));
    const creatures = this.creatureIndex.filter((c) => match(c.hay)).map((c) => c.def);
    const mods = this.modIndex.filter((m) => match(m.hay)).map((m) => m.mod);
    this.searchCount.textContent = `${creatures.length} creature${creatures.length === 1 ? '' : 's'} · ${mods.length} mod${mods.length === 1 ? '' : 's'}`;

    if (creatures.length === 0 && mods.length === 0) {
      this.main.appendChild(h('div', { class: 'empty-state' }, 'NO MATCHES IN THE CODEX.', h('br'), 'TRY A GENRE, ARCHETYPE OR SHAPE.'));
      return;
    }
    if (mods.length) {
      this.main.appendChild(h('div', { class: 'codex-section-title', style: { color: 'var(--c-magenta)' } }, `SUBGENRE MODIFIERS (${mods.length})`));
      this.renderSubgenres(mods);
    }
    if (creatures.length) {
      const shown = creatures.slice(0, this.searchLimit);
      const grid = h('div', { class: 'codex-grid' }, shown.map((e) => this.enemyCard(e, true)));
      this.main.append(h('div', { class: 'codex-section-title' }, `CREATURES (${creatures.length})`), grid);
      if (creatures.length > shown.length) {
        const more = button(
          `Show more (${creatures.length - shown.length} left)`,
          () => {
            const next = creatures.slice(this.searchLimit, this.searchLimit + SEARCH_PAGE);
            this.searchLimit += SEARCH_PAGE;
            for (const e of next) grid.appendChild(this.enemyCard(e, true));
            const left = creatures.length - this.searchLimit;
            if (left > 0) more.textContent = `Show more (${left} left)`;
            else more.remove();
          },
          'ps1-btn--small codex-more',
        );
        this.main.appendChild(more);
      }
    }
  }

  /* -------------------------------- cards -------------------------------- */

  private enemyCard(e: EnemyDefinition, showGenre = false): HTMLElement {
    const g = getGenre(e.genreId);
    const size = e.isBoss ? 88 : 64;
    const cv = h('canvas', { class: 'sprite', attrs: { width: size, height: size, 'aria-hidden': 'true' } });
    this.registerSprite(cv, e);
    const seen = this.seenEnemies.has(e.id);
    return h(
      'div',
      { class: `codex-card${e.isBoss ? ' is-boss' : ''}`, attrs: { title: e.attackPattern } },
      cv,
      h('div', { class: 'n', style: { color: e.isBoss ? 'var(--c-red)' : g.palette.highlight } }, e.name),
      h(
        'div',
        { class: 'chip-row', style: 'justify-content:center' },
        showGenre ? h('span', { class: 'pill', style: { '--pill-color': g.palette.highlight } }, g.name) : null,
        h('span', { class: 'pill', style: { '--pill-color': g.palette.accent } }, e.archetype),
        h('span', { class: 'pill', style: { '--pill-color': '#9fb4ff' } }, e.spriteShape),
        h('span', { class: 'pill', style: { '--pill-color': '#c9d1e6' } }, `T${e.tier}`),
        seen ? null : h('span', { class: 'pill', style: { '--pill-color': '#6c6994' } }, 'UNSEEN'),
      ),
      h('div', { class: 'stats' }, `HP ${e.hp} · SPD ${e.speed} · DMG ${e.damage}`, h('br'), `XP ${e.xpValue} · every ${e.beatCadence} beat${e.beatCadence === 1 ? '' : 's'}`),
      h('div', { class: 'lore' }, e.lore),
    );
  }

  private subCard(s: SubgenreModifier): HTMLElement {
    const m = s.statMultipliers;
    return h(
      'div',
      { class: 'sub-card', style: { '--tint': s.colorTint } },
      h(
        'div',
        { class: 'n', style: { color: s.colorTint } },
        `${s.badgeIcon ?? ''} ${s.name}`.trim(),
        this.seenSubs.has(s.id) ? null : h('span', { class: 'pill', style: { 'margin-left': '6px', '--pill-color': '#6c6994' } }, 'UNSEEN'),
      ),
      h('div', { class: 'd' }, s.description),
      h('div', { class: 'mult' }, `HP ×${fmtMul(m.hp)}  SPD ×${fmtMul(m.speed)}  DMG ×${fmtMul(m.damage)}  SIZE ×${fmtMul(m.size)}`),
      h(
        'div',
        { class: 'chip-row', style: 'margin-top:4px' },
        h('span', { class: 'pill', style: { '--pill-color': s.colorTint } }, s.behaviorTag.replace(/_/g, ' ')),
        s.parentHints.map((p) => {
          const pg = getGenre(p);
          return pg ? h('span', { class: 'pill', style: { '--pill-color': pg.palette.accent } }, pg.name) : null;
        }),
      ),
    );
  }

  /* ---------------------------- lazy sprites ---------------------------- */

  private registerSprite(cv: HTMLCanvasElement, def: EnemyDefinition): void {
    const slot: SpriteSlot = { cv, def, visible: false, paintedFrame: -1 };
    this.sprites.push(slot);
    if (this.observer) {
      this.slotByCanvas.set(cv, slot);
      this.observer.observe(cv);
    } else {
      // No IntersectionObserver: paint eagerly and treat as always visible.
      slot.visible = true;
      this.paint(slot);
    }
  }

  private resetSprites(): void {
    this.observer?.disconnect();
    this.sprites = [];
  }

  private onIntersect(entries: IntersectionObserverEntry[]): void {
    for (const en of entries) {
      const slot = this.slotByCanvas.get(en.target);
      if (!slot) continue;
      slot.visible = en.isIntersecting;
      if (slot.visible && slot.paintedFrame !== this.frame) this.paint(slot);
    }
  }

  private tick(): void {
    if (!this.el.isConnected) return;
    this.frame ^= 1;
    for (const s of this.sprites) if (s.visible) this.paint(s);
  }

  private paint(slot: SpriteSlot): void {
    paintEnemyPreview(slot.cv, slot.def, this.frame);
    slot.paintedFrame = this.frame;
  }
}

function buildCreatureIndex(): CreatureIndex[] {
  const out: CreatureIndex[] = [];
  for (const g of genreList()) {
    for (const def of [...enemiesForGenre(g.id), ...bossesForGenre(g.id)]) {
      out.push({
        def,
        hay: norm([def.name, def.id, g.name, g.id, def.archetype, def.spriteShape, def.attackPattern, def.lore, def.isBoss ? 'boss' : 'base enemy', `t${def.tier}`].join(' ')),
      });
    }
  }
  return out;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[_\-]+/g, ' ');
}

function stat(k: string, v: string): HTMLElement {
  return h('div', { class: 'stat ps1-inset' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v));
}

function fmtMul(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}
