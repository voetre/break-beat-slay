import { CHARACTERS, CHARACTER_LIST, type PlayableCharacter, type PlayableCharacterId } from '../data/characters';
import { GENRES, GENRE_LIST } from '../data/genres';
import { META_UPGRADES, computeMetaBonuses, getMetaCost } from '../data/metaShop';
import { TROPHIES, type TrophyTier } from '../data/trophies';
import type { SaveManager } from '../game/SaveManager';
import { awardTrophies } from '../game/TrophyChecker';
import type { RunSummary, StyleRank } from '../types/game';
import { button, clear, fmtNum, h, kbd } from './dom';

export type ShopTab = 'upgrades' | 'classes' | 'trophies' | 'history';

const TABS: { id: ShopTab; label: string }[] = [
  { id: 'upgrades', label: 'Permanent Upgrades' },
  { id: 'classes', label: 'DJ Classes' },
  { id: 'trophies', label: 'Trophies' },
  { id: 'history', label: 'Run Log' },
];

const MAX_DISPLAYED_RUNS = 20;

const RANK_COLOR: Record<StyleRank, string> = {
  D: '#a9a6cf',
  C: '#4d7bff',
  B: '#3ef2ff',
  A: '#4dff8a',
  S: '#ffe14d',
  SS: '#ff9a2e',
  SSS: '#ff4df0',
};

const TIER_COLOR: Record<TrophyTier, string> = {
  BRONZE: '#cd7f32',
  SILVER: '#c0c0c0',
  GOLD: '#facc15',
  PLATINUM: '#e5e7eb',
};

export interface ShopHandlers {
  onClose(): void;
  /** Fired after any purchase/selection so other screens can refresh credits. */
  onChange?(): void;
  /** Feedback line (e.g. toast). */
  onNotice?(message: string): void;
}

/** "¢ 1,234" credit label. */
export function fmtCredits(n: number): string {
  return `¢ ${fmtNum(n)}`;
}

/**
 * PS1 Memory-Card Beat Shop & Trophy Room: spend Beat Credits on permanent
 * upgrades, unlock / select DJ Classes, and browse trophies.
 */
export class ShopModal {
  readonly el: HTMLElement;
  private tab: ShopTab;
  private readonly tabBar: HTMLElement;
  private readonly body: HTMLElement;
  private readonly creditsEl: HTMLElement;
  /** DJ Class currently shown in the inspector. */
  private inspect: string;

  constructor(
    private readonly save: SaveManager,
    private readonly handlers: ShopHandlers,
    initialTab: ShopTab = 'upgrades',
  ) {
    this.tab = initialTab;
    this.inspect = save.getSelectedCharacter();
    this.tabBar = h('div', { class: 'tabs', attrs: { role: 'tablist' } });
    this.body = h('div', { class: 'tab-panel shop-panel', attrs: { role: 'tabpanel' } });
    this.creditsEl = h('span', { class: 'credit-pill', attrs: { 'aria-live': 'polite' } });

    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Beat Shop and Trophy Room' } },
      h(
        'div',
        { class: 'ps1-win shop-win' },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', { class: 'ps1-title', style: 'font-size:15px' }, '💾 BEAT SHOP & TROPHY ROOM'),
          this.creditsEl,
          button(['Close ', kbd('ESC')], () => handlers.onClose(), 'ps1-btn--small'),
        ),
        h('p', { class: 'ps1-sub' }, 'Spend Beat Credits earned from every run. Keys ', kbd('1'), ' ', kbd('2'), ' ', kbd('3'), ' ', kbd('4'), ' switch tabs.'),
        this.tabBar,
        h('div', { class: 'ps1-inset shop-body' }, this.body),
      ),
    );
    this.render();
  }

  private render(): void {
    this.creditsEl.textContent = fmtCredits(this.save.getCredits());
    clear(this.tabBar);
    TABS.forEach((t, i) => {
      const on = t.id === this.tab;
      this.tabBar.appendChild(
        h(
          'button',
          {
            class: `tab${on ? ' is-active' : ''}`,
            attrs: { type: 'button', role: 'tab', 'aria-selected': on ? 'true' : 'false' },
            on: { click: () => this.setTab(t.id) },
          },
          h('span', { class: 'tab-num' }, `${i + 1}`),
          t.label,
        ),
      );
    });
    clear(this.body);
    if (this.tab === 'upgrades') this.body.appendChild(this.upgradesTab());
    else if (this.tab === 'classes') this.body.appendChild(this.classesTab());
    else if (this.tab === 'trophies') this.body.appendChild(this.trophiesTab());
    else this.body.appendChild(this.runLogTab());
  }

  private setTab(t: ShopTab): void {
    if (t === this.tab) return;
    this.tab = t;
    this.render();
  }

  /** Re-render after a mutation, award progression trophies, and notify. */
  private changed(message?: string): void {
    const trophies = awardTrophies(this.save);
    for (const t of trophies) this.handlers.onNotice?.(`🏆 TROPHY: ${t.name} (+¢${t.creditReward})`);
    if (message && trophies.length === 0) this.handlers.onNotice?.(message);
    this.render();
    this.handlers.onChange?.();
  }

  // ------------------------------------------------------------------ tabs

  private upgradesTab(): HTMLElement {
    const credits = this.save.getCredits();
    const bonuses = computeMetaBonuses(this.save.getMetaLevels());
    const cards = META_UPGRADES.map((def) => {
      const level = this.save.getMetaLevel(def.id);
      const cost = getMetaCost(def, level);
      const maxed = !Number.isFinite(cost);
      const afford = !maxed && credits >= cost;
      const pips = Array.from({ length: def.maxLevel }, (_, i) => h('span', { class: `meta-pip${i < level ? ' is-on' : ''}` }));
      return h(
        'div',
        { class: `meta-card${maxed ? ' is-maxed' : ''}`, style: { '--meta-color': def.color } },
        h('div', { class: 'meta-head' }, h('span', { class: 'meta-icon', attrs: { 'aria-hidden': 'true' } }, def.icon), h('span', { class: 'meta-name' }, def.name)),
        h('div', { class: 'meta-desc' }, def.description),
        h('div', { class: 'meta-per' }, def.perLevelLabel, ' / RANK'),
        h('div', { class: 'meta-pips', attrs: { 'aria-label': `Rank ${level} of ${def.maxLevel}` } }, pips),
        button(
          maxed ? 'MAXED' : `BUY ${fmtCredits(cost)}`,
          () => {
            const r = this.save.buyMetaUpgrade(def.id);
            if (r.ok) this.changed(`${def.icon} ${def.name} → RANK ${r.level}`);
            else this.handlers.onNotice?.(r.reason === 'insufficient' ? 'NOT ENOUGH BEAT CREDITS' : 'ALREADY MAXED');
          },
          `ps1-btn--small ${afford ? 'ps1-btn--go' : ''}`,
          { disabled: !afford, 'aria-label': maxed ? `${def.name} maxed` : `Buy ${def.name} rank ${level + 1} for ${cost} credits` },
        ),
      );
    });
    const summary = h(
      'div',
      { class: 'chip-row meta-summary' },
      pill(`+${bonuses.maxHpBonus} HP`, '#38bdf8'),
      pill(`x${bonuses.damageMult.toFixed(2)} DMG`, '#f43f5e'),
      pill(`+${bonuses.startingGroove} GROOVE`, '#a855f7'),
      pill(`${1 + bonuses.relicRerolls} REROLLS`, '#facc15'),
      pill(`x${bonuses.magnetMult.toFixed(2)} MAGNET`, '#2dd4bf'),
      pill(`+${Math.round(bonuses.critPerfectBonus * 100)}% CRIT`, '#fb923c'),
      pill(`+${bonuses.beatWindowMs}ms WINDOW`, '#22d3ee'),
      pill(`x${bonuses.creditMult.toFixed(2)} ¢`, '#fbbf24'),
      bonuses.parryRadiusMult > 1 ? pill(`+${Math.round((bonuses.parryRadiusMult - 1) * 100)}% PARRY`, '#ff3b5c') : null,
      bonuses.relicBanishes > 0 ? pill(`+${bonuses.relicBanishes} BANISH`, '#f43f5e') : null,
    );
    return h('div', null, h('div', { class: 'shop-label' }, 'ACTIVE BONUSES'), summary, h('div', { class: 'meta-grid' }, cards));
  }

  private classesTab(): HTMLElement {
    const selected = this.save.getSelectedCharacter();
    const strip = h(
      'div',
      { class: 'class-grid' },
      CHARACTER_LIST.map((c) => {
        const unlocked = this.save.isCharacterUnlocked(c.id);
        return h(
          'button',
          {
            class: `class-card${c.id === this.inspect ? ' is-inspect' : ''}${c.id === selected ? ' is-selected' : ''}${unlocked ? '' : ' is-locked'}`,
            style: { '--cls-primary': c.primaryColor, '--cls-accent': c.accentColor },
            attrs: { type: 'button', 'aria-pressed': c.id === this.inspect ? 'true' : 'false', 'aria-label': `${c.name}${unlocked ? '' : ' (locked)'}` },
            on: {
              click: () => {
                this.inspect = c.id;
                this.render();
              },
            },
          },
          swatch(c),
          h('span', { class: 'class-name' }, c.name),
          h('span', { class: 'class-state' }, c.id === selected ? '★ EQUIPPED' : unlocked ? 'UNLOCKED' : `🔒 ${fmtCredits(c.unlockCost)}`),
        );
      }),
    );
    const c = CHARACTER_LIST.find((x) => x.id === this.inspect) ?? CHARACTER_LIST[0];
    return h('div', null, strip, this.classInspector(c, selected));
  }

  private classInspector(c: PlayableCharacter, selected: string): HTMLElement {
    const unlocked = this.save.isCharacterUnlocked(c.id);
    const credits = this.save.getCredits();
    const action = !unlocked
      ? button(
          `UNLOCK ${fmtCredits(c.unlockCost)}`,
          () => {
            const r = this.save.unlockCharacter(c.id);
            if (r.ok) {
              this.save.setSelectedCharacter(c.id);
              this.changed(`${c.icon} ${c.name} UNLOCKED & EQUIPPED`);
            } else this.handlers.onNotice?.('NOT ENOUGH BEAT CREDITS');
          },
          credits >= c.unlockCost ? 'ps1-btn--go' : '',
          { disabled: credits < c.unlockCost },
        )
      : c.id === selected
        ? button('★ EQUIPPED', () => undefined, '', { disabled: true })
        : button(
            'EQUIP',
            () => {
              if (this.save.setSelectedCharacter(c.id)) this.changed(`${c.icon} ${c.name} EQUIPPED`);
            },
            'ps1-btn--primary',
          );
    const deg = (rad: number): string => `${Math.round((rad * 180) / Math.PI)}°`;
    return h(
      'div',
      { class: 'class-inspect ps1-win', style: { '--cls-primary': c.primaryColor, '--cls-accent': c.accentColor } },
      h(
        'div',
        { class: 'class-inspect-head' },
        swatch(c, true),
        h(
          'div',
          null,
          h('div', { class: 'class-title' }, `${c.icon} ${c.name}`),
          h('div', { class: 'class-sub' }, `${c.title} · ${c.weaponName}`),
        ),
      ),
      h('p', { class: 'class-passive' }, c.passiveDesc),
      h(
        'div',
        { class: 'class-stats' },
        statBar('HP', c.baseHp, 160),
        statBar('SPEED', c.moveSpeed, 300),
        statBar('DAMAGE', Math.round(c.damageMult * 100), 140, '%'),
        statBar('RANGE', c.attackRange, 160),
        statBar('GROOVE', Math.round(c.grooveGainMult * 100), 140, '%'),
        statBar('CRIT', Math.round(c.critPerfectBonus * 100), 120, '%'),
      ),
      h('div', { class: 'chip-row', style: 'margin:8px 0' }, pill(`ARC ${deg(c.attackArc)}`, c.accentColor), c.startingOrbitals > 0 ? pill(`+${c.startingOrbitals} ORBITAL`, c.accentColor) : null, pill(c.weaponStyle, c.primaryColor)),
      h('div', { class: 'modal-actions', style: 'margin-top:4px' }, action),
    );
  }

  private trophiesTab(): HTMLElement {
    const owned = new Set(this.save.getData().unlockedTrophies);
    const count = TROPHIES.filter((t) => owned.has(t.id)).length;
    return h(
      'div',
      null,
      h('div', { class: 'shop-label' }, `MEMORY CARD: ${count} / ${TROPHIES.length} TROPHIES`),
      h(
        'div',
        { class: 'trophy-grid' },
        TROPHIES.map((t) => {
          const got = owned.has(t.id);
          return h(
            'div',
            { class: `trophy-card${got ? ' is-unlocked' : ' is-locked'}`, style: { '--tier-color': TIER_COLOR[t.tier], '--trophy-color': t.color }, attrs: { 'aria-label': `${t.name}, ${t.tier}, ${got ? 'unlocked' : 'locked'}` } },
            h('span', { class: 'trophy-icon', attrs: { 'aria-hidden': 'true' } }, got ? t.icon : '🔒'),
            h(
              'div',
              { class: 'trophy-meta' },
              h('div', { class: 'trophy-name' }, t.name),
              h('div', { class: 'trophy-desc' }, t.description),
              h('div', { class: 'chip-row' }, h('span', { class: 'tier-badge' }, t.tier), pill(t.category, '#6c6994'), pill(`+¢${t.creditReward}`, '#fbbf24')),
            ),
          );
        }),
      ),
    );
  }

  private runLogTab(): HTMLElement {
    const data = this.save.getData();
    const career = this.save.getCareerStats();
    const totalGenres = GENRE_LIST.length || 100;
    const bestScore = Math.max(data.highScore, this.save.getHighScore());

    const summaryGrid = h(
      'div',
      {
        attrs: { 'aria-label': 'Career summary' },
        style:
          'display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin-bottom:12px;',
      },
      careerStatCard('RUNS', fmtNum(career.runs), 'var(--c-cyan)'),
      careerStatCard('WINS', fmtNum(career.victories), 'var(--c-green)'),
      careerStatCard('KILLS', fmtNum(career.kills), 'var(--c-red)'),
      careerStatCard('BOSSES', fmtNum(career.bossesDefeated), 'var(--c-orange)'),
      careerStatCard('GENRES CLEARED', `${career.genresCleared.length} / ${totalGenres}`, 'var(--c-magenta)'),
      careerStatCard('BEST SCORE', fmtNum(bestScore), 'var(--c-yellow)'),
    );

    const recentRuns = [...data.runHistory]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_DISPLAYED_RUNS);

    const listEl =
      recentRuns.length === 0
        ? h(
            'div',
            {
              class: 'ps1-win',
              style:
                'padding:20px 16px;text-align:center;background:#120f3a;display:flex;flex-direction:column;gap:8px;align-items:center;',
            },
            h('div', { style: 'font-size:20px;', attrs: { 'aria-hidden': 'true' } }, '💾'),
            h(
              'div',
              { style: 'font-family:var(--font-pixel);font-size:10px;letter-spacing:1px;color:var(--c-cyan);' },
              'NO RUN DATA RECORDED',
            ),
            h(
              'div',
              { style: 'font-family:var(--font-term);font-size:17px;color:var(--ink-dim);' },
              'Finish a run to write your first entry to the Memory Card.',
            ),
          )
        : h(
            'div',
            {
              attrs: { role: 'list', 'aria-label': 'Recent runs' },
              style:
                'display:flex;flex-direction:column;gap:8px;max-height:330px;overflow-y:auto;padding-right:4px;',
            },
            recentRuns.map((run) => this.runRow(run)),
          );

    return h(
      'div',
      null,
      h('div', { class: 'shop-label' }, 'CAREER SUMMARY'),
      summaryGrid,
      h(
        'div',
        { class: 'shop-label' },
        `MEMORY CARD LOG: ${recentRuns.length} / ${Math.min(data.runHistory.length || 0, MAX_DISPLAYED_RUNS)} SHOWN${data.runHistory.length > MAX_DISPLAYED_RUNS ? ` (${data.runHistory.length} SAVED)` : ''}`,
      ),
      listEl,
    );
  }

  private runRow(run: RunSummary): HTMLElement {
    const genre = GENRES[run.parentGenre];
    const genreLabel = genre ? genre.name : run.parentGenre;
    const genreColor = genre ? genre.palette.accent : '#3ef2ff';
    const djChar = run.characterId ? CHARACTERS[run.characterId as PlayableCharacterId] : undefined;
    const djLabel = djChar ? `${djChar.icon} ${djChar.name}` : run.characterId;
    const outcomeColor = run.victory ? 'var(--c-green)' : 'var(--c-red)';
    const outcomeBg = run.victory ? 'rgba(77, 255, 138, 0.14)' : 'rgba(255, 59, 92, 0.14)';

    return h(
      'div',
      {
        attrs: { role: 'listitem' },
        style:
          `display:flex;flex-direction:column;gap:6px;padding:8px 10px;background:#120f3a;border:2px solid var(--win-edge-lo);border-left:4px solid ${outcomeColor};box-shadow:2px 2px 0 #000;`,
      },
      h(
        'div',
        { style: 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;' },
        h(
          'div',
          { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;' },
          h(
            'span',
            {
              style: `font-family:var(--font-pixel);font-size:7px;letter-spacing:0.5px;padding:3px 6px;color:${outcomeColor};background:${outcomeBg};border:1px solid ${outcomeColor};`,
            },
            run.victory ? 'VICTORY' : 'DEFEAT',
          ),
          h(
            'span',
            {
              style:
                'font-family:var(--font-pixel);font-size:9px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:280px;',
            },
            run.trackTitle || 'UNTITLED TRACK',
          ),
          pill(genreLabel, genreColor),
          djLabel ? pill(djLabel, djChar?.accentColor ?? '#a9a6cf') : null,
        ),
        run.peakStyleRank
          ? h(
              'span',
              {
                attrs: { 'aria-label': `Peak style rank ${run.peakStyleRank}` },
                style: `font-family:var(--font-pixel);font-size:8px;padding:2px 6px;color:${RANK_COLOR[run.peakStyleRank]};border:1px solid ${RANK_COLOR[run.peakStyleRank]};background:#0b0a33;`,
              },
              `RANK ${run.peakStyleRank}`,
            )
          : null,
      ),
      h(
        'div',
        { class: 'chip-row', style: 'gap:6px;' },
        runMetric('SCORE', fmtNum(run.score), 'var(--c-yellow)'),
        runMetric('ACC', `${Math.round(run.accuracyPct)}%`, 'var(--c-cyan)'),
        runMetric('COMBO', `${fmtNum(run.maxCombo)}x`, 'var(--c-magenta)'),
        run.creditsEarned !== undefined ? pill(`+¢${fmtNum(run.creditsEarned)}`, '#fbbf24') : null,
      ),
    );
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.handlers.onClose();
      return true;
    }
    const n = Number(e.key);
    if (n >= 1 && n <= TABS.length) {
      this.setTab(TABS[n - 1].id);
      return true;
    }
    return false;
  }
}

function pill(label: string, color: string): HTMLElement {
  return h('span', { class: 'pill', style: { '--pill-color': color } }, label);
}

function careerStatCard(label: string, value: string, color: string): HTMLElement {
  return h(
    'div',
    {
      style:
        `display:flex;flex-direction:column;gap:4px;padding:8px 10px;background:#120f3a;border:2px solid var(--win-edge-lo);border-top:2px solid ${color};box-shadow:2px 2px 0 #000;`,
    },
    h(
      'span',
      { style: 'font-family:var(--font-pixel);font-size:6px;letter-spacing:0.6px;color:var(--ink-dim);' },
      label,
    ),
    h('span', { style: `font-family:var(--font-pixel);font-size:10px;color:${color};` }, value),
  );
}

function runMetric(label: string, value: string, color: string): HTMLElement {
  return h(
    'span',
    {
      style:
        'display:inline-flex;align-items:baseline;gap:4px;padding:2px 6px;background:#0b0a33;border:1px solid var(--win-edge-lo);font-family:var(--font-pixel);font-size:7px;',
    },
    h('span', { style: 'color:var(--ink-mute);' }, label),
    h('span', { style: `color:${color};` }, value),
  );
}

/** Two-tone class color swatch (primary body + accent stripe + visor dot). */
export function swatch(c: PlayableCharacter, large = false): HTMLElement {
  return h(
    'span',
    {
      class: `class-swatch${large ? ' class-swatch--lg' : ''}`,
      style: { '--cls-primary': c.primaryColor, '--cls-accent': c.accentColor, '--cls-visor': c.visorColor },
      attrs: { 'aria-hidden': 'true' },
    },
    h('span', { class: 'class-swatch-icon' }, c.icon),
  );
}

function statBar(label: string, value: number, max: number, suffix = ''): HTMLElement {
  const w = Math.max(4, Math.min(100, (value / max) * 100));
  return h(
    'div',
    { class: 'class-stat' },
    h('span', { class: 'k' }, label),
    h('span', { class: 'class-stat-bar' }, h('span', { class: 'fill', style: { width: `${w}%` } })),
    h('span', { class: 'v' }, `${value}${suffix}`),
  );
}
