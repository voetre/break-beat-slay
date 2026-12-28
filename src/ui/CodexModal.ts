import type { EnemyDefinition, GenreDefinition, ParentGenreId, SaveData } from '../types/game';
import { bossesForGenre, enemiesForGenre, enemyCounts, genreList, getGenre, paintEnemyPreview, subgenreList } from './adapters';
import { button, clear, h, kbd } from './dom';

type Page = { kind: 'overview' } | { kind: 'genre'; id: ParentGenreId } | { kind: 'bosses' } | { kind: 'subgenres' };

export class CodexModal {
  readonly el: HTMLElement;
  private readonly nav: HTMLElement;
  private readonly main: HTMLElement;
  private page: Page = { kind: 'overview' };
  private readonly seenEnemies: Set<string>;
  private readonly seenSubs: Set<string>;
  private readonly seenGenres: Set<string>;
  /** Sprites on the current page, re-painted for the 2-frame idle animation. */
  private sprites: { cv: HTMLCanvasElement; def: EnemyDefinition }[] = [];
  private frame = 0;
  private readonly animTimer: number;

  constructor(save: Readonly<SaveData>, private readonly onClose: () => void) {
    this.animTimer = window.setInterval(() => {
      this.frame ^= 1;
      for (const s of this.sprites) paintEnemyPreview(s.cv, s.def, this.frame);
    }, 420);
    this.seenEnemies = new Set(save.discoveredEnemies);
    this.seenSubs = new Set(save.discoveredSubgenres);
    this.seenGenres = new Set(save.discoveredGenres);
    this.nav = h('nav', { class: 'codex-nav', attrs: { 'aria-label': 'Codex sections' } });
    this.main = h('div', { class: 'codex-main', attrs: { tabindex: 0 } });
    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bestiary Codex' } },
      h(
        'div',
        { class: 'ps1-win', style: 'width:min(100%,1040px)' },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', { class: 'ps1-title', style: 'font-size:15px' }, '☠ BESTIARY CODEX'),
          button(['Close ', kbd('ESC')], () => onClose(), 'ps1-btn--small'),
        ),
        h('div', { class: 'codex-layout' }, this.nav, this.main),
      ),
    );
    this.render();
  }

  destroy(): void {
    window.clearInterval(this.animTimer);
    this.sprites = [];
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.onClose();
      return true;
    }
    return false;
  }

  private go(p: Page): void {
    this.page = p;
    this.render();
    this.main.scrollTop = 0;
  }

  private render(): void {
    this.renderNav();
    clear(this.main);
    this.sprites = [];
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
        this.renderSubgenres();
        break;
    }
  }

  private renderNav(): void {
    clear(this.nav);
    const item = (label: string, p: Page, active: boolean, swatch?: string): HTMLElement =>
      h(
        'button',
        { class: `nav-item${active ? ' is-active' : ''}`, attrs: { type: 'button', 'aria-current': active ? 'page' : undefined }, on: { click: () => this.go(p) } },
        swatch ? h('span', { class: 'sw', style: { '--sw': swatch } }) : null,
        label,
      );
    this.nav.appendChild(item('Overview', { kind: 'overview' }, this.page.kind === 'overview'));
    for (const g of genreList()) {
      const active = this.page.kind === 'genre' && this.page.id === g.id;
      this.nav.appendChild(item(g.name, { kind: 'genre', id: g.id }, active, g.palette.accent));
    }
    this.nav.appendChild(item('All Bosses', { kind: 'bosses' }, this.page.kind === 'bosses', '#ff3b5c'));
    this.nav.appendChild(item('Subgenre Mods', { kind: 'subgenres' }, this.page.kind === 'subgenres', '#ff4df0'));
  }

  private renderOverview(): void {
    const { enemies, bosses } = enemyCounts();
    const subs = subgenreList().length;
    const seenE = [...this.seenEnemies].length;
    this.main.append(
      h('p', { class: 'ps1-sub' }, 'Every genre spawns its own horde. Subgenre modifiers mutate them with new stats, tints and behaviours. Defeat a creature to log it.'),
      h(
        'div',
        { class: 'stat-grid' },
        stat('GENRES', `${this.seenGenres.size} / ${genreList().length}`),
        stat('CREATURES', `${enemies}`),
        stat('BOSSES', `${bosses}`),
        stat('MODIFIERS', `${this.seenSubs.size} / ${subs}`),
        stat('LOGGED', `${seenE} / ${enemies + bosses}`),
      ),
      h('div', { class: 'codex-section-title' }, 'GENRE REALMS'),
      h(
        'div',
        { class: 'genre-grid' },
        genreList().map((g) =>
          h(
            'button',
            {
              class: 'genre-tile',
              style: { '--g-accent': g.palette.accent, '--g-bg': g.palette.bg },
              attrs: { type: 'button' },
              on: { click: () => this.go({ kind: 'genre', id: g.id }) },
            },
            h('span', { class: 'g-name', style: { color: g.palette.highlight } }, g.name),
            h('span', { class: 'g-bpm' }, `${enemiesForGenre(g.id).length} foes · ${bossesForGenre(g.id).length} bosses`),
          ),
        ),
      ),
    );
  }

  private renderGenre(g: GenreDefinition): void {
    const p = g.palette;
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
      h('div', { class: 'codex-section-title' }, `CREATURES (${enemiesForGenre(g.id).length})`),
      h('div', { class: 'codex-grid' }, enemiesForGenre(g.id).map((e) => this.enemyCard(e, g))),
      h('div', { class: 'codex-section-title', style: { color: 'var(--c-red)' } }, `BOSSES (${bossesForGenre(g.id).length})`),
      h('div', { class: 'codex-grid' }, bossesForGenre(g.id).map((e) => this.enemyCard(e, g))),
    );
  }

  private renderAllBosses(): void {
    for (const g of genreList()) {
      const bosses = bossesForGenre(g.id);
      if (bosses.length === 0) continue;
      this.main.append(
        h('div', { class: 'codex-section-title', style: { color: g.palette.highlight } }, g.name.toUpperCase()),
        h('div', { class: 'codex-grid' }, bosses.map((e) => this.enemyCard(e, g))),
      );
    }
  }

  private renderSubgenres(): void {
    this.main.append(
      h('p', { class: 'ps1-sub' }, 'Modifiers stack onto any genre. Up to 3 can be active per track.'),
      h(
        'div',
        { class: 'sub-grid' },
        subgenreList().map((s) => {
          const m = s.statMultipliers;
          return h(
            'div',
            { class: 'sub-card', style: { '--tint': s.colorTint } },
            h('div', { class: 'n', style: { color: s.colorTint } }, `${s.badgeIcon ?? ''} ${s.name}`.trim(), this.seenSubs.has(s.id) ? null : h('span', { class: 'pill', style: { 'margin-left': '6px', '--pill-color': '#6c6994' } }, 'UNSEEN')),
            h('div', { class: 'd' }, s.description),
            h('div', { class: 'mult' }, `HP ×${fmtMul(m.hp)}  SPD ×${fmtMul(m.speed)}  DMG ×${fmtMul(m.damage)}  SIZE ×${fmtMul(m.size)}`),
            h('div', { class: 'chip-row', style: 'margin-top:4px' }, h('span', { class: 'pill', style: { '--pill-color': s.colorTint } }, s.behaviorTag.replace(/_/g, ' ')), s.parentHints.map((p) => h('span', { class: 'pill', style: { '--pill-color': getGenre(p).palette.accent } }, getGenre(p).name))),
          );
        }),
      ),
    );
  }

  private enemyCard(e: EnemyDefinition, g: GenreDefinition): HTMLElement {
    const size = e.isBoss ? 88 : 64;
    const cv = h('canvas', { class: 'sprite', attrs: { width: size, height: size, 'aria-hidden': 'true' } });
    paintEnemyPreview(cv, e, this.frame);
    this.sprites.push({ cv, def: e });
    const seen = this.seenEnemies.has(e.id);
    return h(
      'div',
      { class: `codex-card${e.isBoss ? ' is-boss' : ''}`, attrs: { title: e.attackPattern } },
      cv,
      h('div', { class: 'n', style: { color: e.isBoss ? 'var(--c-red)' : g.palette.highlight } }, e.name),
      h(
        'div',
        { class: 'chip-row', style: 'justify-content:center' },
        h('span', { class: 'pill', style: { '--pill-color': g.palette.accent } }, e.archetype),
        h('span', { class: 'pill', style: { '--pill-color': '#c9d1e6' } }, `T${e.tier}`),
        seen ? null : h('span', { class: 'pill', style: { '--pill-color': '#6c6994' } }, 'UNSEEN'),
      ),
      h('div', { class: 'stats' }, `HP ${e.hp} · SPD ${e.speed} · DMG ${e.damage}`, h('br'), `XP ${e.xpValue} · every ${e.beatCadence} beat${e.beatCadence === 1 ? '' : 's'}`),
      h('div', { class: 'lore' }, e.lore),
    );
  }
}

function stat(k: string, v: string): HTMLElement {
  return h('div', { class: 'stat ps1-inset' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v));
}

function fmtMul(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}
