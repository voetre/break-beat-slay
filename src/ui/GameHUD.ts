import { findActiveSynergies, SYNERGIES, type SynergyDefinition } from '../data/synergies';
import { UPGRADES } from '../data/upgrades';
import type {
  BeatJudgment,
  GameStateSnapshot,
  SongPhase,
  SongTimelineMarker,
  SongTimelineView,
  SongTrack,
  UpgradeDefinition,
  UpgradeRarity,
} from '../types/game';
import { getGenre, getSubgenre } from './adapters';
import { button, fmtNum, h, kbd } from './dom';

export interface HUDHandlers {
  onPause(): void;
  onTapBpm(): void;
  onOffset(deltaMs: number): void;
  onToggleMute(): void;
  onVolume(v: number): void;
}

const PHASE_LABEL: Record<SongPhase, string> = {
  INTRO: 'INTRO',
  VERSE: 'VERSE',
  CHORUS: 'CHORUS',
  MINIBOSS: 'MINI-BOSS',
  BRIDGE: 'BRIDGE',
  FINAL_BOSS: 'FINAL BOSS',
  ENCORE: 'ENCORE',
};

const JUDGE_TEXT: Record<BeatJudgment, string> = { PERFECT: 'PERFECT!', GOOD: 'GOOD', OFF: 'OFF BEAT' };
const JUDGE_CLASS: Record<BeatJudgment, string> = { PERFECT: 'j-perfect', GOOD: 'j-good', OFF: 'j-off' };

const UPGRADE_MAP = new Map<string, UpgradeDefinition>(UPGRADES.map((u) => [u.id, u]));
const RARITY_ORDER: Record<UpgradeRarity, number> = { LEGENDARY: 0, RARE: 1, COMMON: 2 };
const RARITY_CLASS: Record<UpgradeRarity, string> = {
  COMMON: 'r-common',
  RARE: 'r-rare',
  LEGENDARY: 'r-legendary',
};

/** How many beats are visible on each side of the center diamond. */
const BEATS_VISIBLE = 2;

export class GameHUD {
  readonly el: HTMLElement;

  private readonly hpCell: HTMLElement;
  private readonly hpBlocks: HTMLElement;
  private readonly levelVal: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly grooveCell: HTMLElement;
  private readonly grooveFill: HTMLElement;
  private readonly scoreVal: HTMLElement;
  private readonly killsVal: HTMLElement;
  private readonly comboVal: HTMLElement;
  private readonly phaseVal: HTMLElement;
  private readonly judgeEl: HTMLElement;
  private readonly beatbar: HTMLElement;
  private readonly diamond: HTMLElement;
  private readonly ticks: HTMLElement[] = [];
  private readonly deck: HTMLElement;
  private readonly bpmVal: HTMLElement;
  private readonly offsetVal: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly volSlider: HTMLInputElement;
  private readonly deckDisc: HTMLElement;
  private readonly styleCell: HTMLElement;
  private readonly styleBadge: HTMLElement;
  private readonly feverTag: HTMLElement;
  private readonly synergyCell: HTMLElement;
  private readonly synergyPill: HTMLButtonElement;
  private readonly drawer: HTMLElement;
  private readonly drawerSummary: HTMLElement;
  private readonly drawerBody: HTMLElement;
  private readonly timelineEl: HTMLElement;
  private readonly timelineTime: HTMLElement;
  private readonly timelinePhase: HTMLElement;
  private readonly timelineBar: HTMLElement;
  private readonly timelineFill: HTMLElement;
  private readonly timelinePlayhead: HTMLElement;
  private timelineMarkers: Array<{ el: HTMLElement; timeSec: number }> = [];
  private timelineSignature = '';
  private lastTimelineText = '';
  private lastTimelinePhase = '';

  private drawerOpen = false;
  private lastStatus: GameStateSnapshot['status'] = 'PLAYING';
  private judgeStreak = 0;
  private lastJudge: BeatJudgment | null = null;
  private readonly onKeyDown: (e: KeyboardEvent) => void;

  private last = {
    hp: -1,
    maxHp: -1,
    level: -1,
    score: -1,
    kills: -1,
    combo: -1,
    phase: '',
    rank: '',
    fever: false,
    synergies: -1,
    relicStacks: -1,
    buildKey: '',
  };

  constructor(track: SongTrack, volume: number, handlers: HUDHandlers) {
    /* --- top bar --- */
    this.hpBlocks = h('div', { class: 'hp-blocks', attrs: { role: 'img', 'aria-label': 'Health' } });
    this.hpCell = cell('HP', this.hpBlocks);
    this.levelVal = h('span', { class: 'hud-value' }, 'LV 1');
    this.xpFill = h('div', { class: 'fill' });
    this.grooveFill = h('div', { class: 'fill' });
    this.grooveCell = cell('GROOVE', h('div', { class: 'bar bar--groove' }, this.grooveFill), h('span', { class: 'break-hint' }, 'SPACE: BREAK!'));
    this.grooveCell.classList.add('groove-cell');
    this.scoreVal = h('span', { class: 'hud-value' }, '0');
    this.killsVal = h('span', { class: 'hud-value' }, '0');
    this.comboVal = h('span', { class: 'hud-value' }, '0');
    this.phaseVal = h('span', { class: 'hud-value phase-tag' }, 'INTRO');
    this.styleBadge = h('span', { class: 'style-rank rank-D', attrs: { 'aria-label': 'Style rank D' } }, 'D');
    this.feverTag = h('span', { class: 'fever-tag' }, 'FEVER!');
    this.styleCell = cell('STYLE', h('span', { class: 'style-wrap' }, this.styleBadge, this.feverTag));
    this.styleCell.classList.add('style-cell');
    this.synergyPill = h(
      'button',
      {
        class: 'synergy-pill interactive',
        attrs: {
          type: 'button',
          title: 'Inspect Build & Synergies (TAB)',
          'aria-expanded': 'false',
          'aria-controls': 'hud-build-drawer',
        },
        on: { click: () => this.toggleDrawer() },
      },
      '🧬 0',
    );
    this.synergyCell = cell('SYNERGY', this.synergyPill);
    this.synergyCell.classList.add('synergy-cell', 'interactive');
    this.synergyCell.addEventListener('click', (e) => {
      if (e.target !== this.synergyPill && !this.synergyPill.contains(e.target as Node)) {
        this.toggleDrawer();
      }
    });

    /* --- song timeline tracker --- */
    this.timelineTime = h('span', { class: 'timeline-time' }, `0:00 / ${fmtTime(track.durationSec)} · -${fmtTime(track.durationSec)} LEFT`);
    this.timelinePhase = h('span', { class: 'timeline-phase' }, 'INTRO');
    this.timelineFill = h('div', { class: 'timeline-fill' });
    this.timelinePlayhead = h('div', { class: 'timeline-playhead' });
    this.timelineBar = h(
      'div',
      { class: 'timeline-bar', attrs: { role: 'progressbar', 'aria-label': 'Song timeline', 'aria-valuemin': '0', 'aria-valuemax': String(Math.round(track.durationSec || 1)), 'aria-valuenow': '0' } },
      this.timelineFill,
      this.timelinePlayhead,
    );
    this.timelineEl = h(
      'div',
      { class: 'song-timeline', attrs: { 'aria-label': 'Song progress' } },
      h('div', { class: 'timeline-meta' }, this.timelineTime, this.timelinePhase),
      this.timelineBar,
    );

    const top = h(
      'div',
      { class: 'hud-top' },
      this.hpCell,
      cell(null, this.levelVal, h('div', { class: 'bar bar--xp' }, this.xpFill)),
      this.grooveCell,
      cell('SCORE', this.scoreVal),
      cell('KILLS', this.killsVal),
      cell('COMBO', this.comboVal),
      cell('PHASE', this.phaseVal),
      this.styleCell,
      this.synergyCell,
      h('div', { class: 'hud-spacer' }),
      button(['❚❚ ', kbd('ESC')], () => handlers.onPause(), 'hud-pause ps1-btn--small', { 'aria-label': 'Pause' }),
      this.timelineEl,
    );

    /* --- build & synergy inspector drawer --- */
    this.drawerSummary = h('span', { class: 'bd-summary' }, '0 SYN · 0 REL');
    this.drawerBody = h('div', { class: 'bd-body' });
    this.drawer = h(
      'aside',
      {
        class: 'build-drawer ps1-win interactive',
        attrs: {
          id: 'hud-build-drawer',
          'aria-label': 'Build and synergy inspector',
          'aria-hidden': 'true',
        },
      },
      h(
        'div',
        { class: 'bd-head' },
        h('div', { class: 'bd-title-wrap' }, h('h2', { class: 'bd-title' }, 'BUILD & SYNERGIES'), this.drawerSummary),
        button('×', () => this.toggleDrawer(false), 'ps1-btn--small bd-close', { 'aria-label': 'Close build inspector' }),
      ),
      this.drawerBody,
      h('div', { class: 'bd-foot' }, kbd('TAB'), ' TOGGLE  ·  CLICK ', kbd('SYNERGY')),
    );
    this.renderDrawer({}, []);

    /* --- beat bar --- */
    this.judgeEl = h('div', { class: 'judgment', attrs: { 'aria-live': 'polite' } });
    this.diamond = h('div', { class: 'diamond' });
    this.beatbar = h('div', { class: 'beatbar' }, h('div', { class: 'window' }));
    for (let i = 0; i < BEATS_VISIBLE * 2 + 2; i++) {
      const t = h('div', { class: 'tick' });
      this.ticks.push(t);
      this.beatbar.appendChild(t);
    }
    this.beatbar.appendChild(this.diamond);
    const beatWrap = h(
      'div',
      { class: 'beatbar-wrap' },
      this.judgeEl,
      this.beatbar,
      h('div', { class: 'beat-legend' }, kbd('CLICK'), ' ON THE DIAMOND  ', kbd('SHIFT'), ' DASH  ', kbd('SPACE'), ' BREAK  ', kbd('TAB'), ' BUILD'),
    );

    /* --- mini deck --- */
    const g = getGenre(track.parentGenre);
    this.deckDisc = h('div', { class: `disc disc--small${track.source === 'synth' ? '' : ' disc--vinyl'}`, style: { '--disc-label': g.palette.accent } });
    this.bpmVal = h('span', { class: 'val' }, `${Math.round(track.bpm)}`);
    this.offsetVal = h('span', { class: 'val' }, `${track.beatOffsetMs}ms`);
    this.muteBtn = button('🔊', () => handlers.onToggleMute(), 'ps1-btn--small', { 'aria-label': 'Mute' });
    this.volSlider = h('input', {
      class: 'ps1-range',
      attrs: { type: 'range', min: 0, max: 100, value: Math.round(volume * 100), 'aria-label': 'Music volume' },
      on: { input: () => handlers.onVolume(Number(this.volSlider.value) / 100) },
    });
    const collapseBtn = button('▾', () => this.toggleDeck(), 'ps1-btn--small', { 'aria-label': 'Collapse deck', 'aria-expanded': 'true' });
    this.deck = h(
      'aside',
      { class: 'minideck ps1-win interactive', attrs: { 'aria-label': 'Music deck' } },
      h(
        'div',
        { class: 'minideck-head' },
        this.deckDisc,
        h(
          'div',
          { class: 'now' },
          h('div', { class: 't', attrs: { title: track.title } }, track.title),
          h('div', { class: 'a' }, track.source === 'synth' ? sourceLabel(track.source) : `${track.artist} · ${sourceLabel(track.source)}`),
        ),
        collapseBtn,
      ),
      h(
        'div',
        { class: 'minideck-body' },
        deckBadges(track),
        h('div', { class: 'deck-row' }, h('span', { class: 'lbl' }, 'BPM'), this.bpmVal, button(['TAP ', kbd('T')], () => handlers.onTapBpm(), 'ps1-btn--small')),
        h(
          'div',
          { class: 'deck-row' },
          h('span', { class: 'lbl' }, 'OFFSET'),
          button('−', () => handlers.onOffset(-10), 'ps1-btn--small', { 'aria-label': 'Beat offset minus 10ms', title: '[ key' }),
          this.offsetVal,
          button('+', () => handlers.onOffset(10), 'ps1-btn--small', { 'aria-label': 'Beat offset plus 10ms', title: '] key' }),
        ),
        h('div', { class: 'deck-row' }, h('span', { class: 'lbl' }, 'VOL'), this.muteBtn, this.volSlider),
      ),
    );
    if (window.matchMedia('(max-width: 720px)').matches) this.toggleDeck();

    this.el = h('div', { class: 'hud' }, top, this.drawer, beatWrap, this.deck);

    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.el.isConnected) {
        window.removeEventListener('keydown', this.onKeyDown);
        return;
      }
      if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (this.lastStatus !== 'PLAYING') return;
      const cs = window.getComputedStyle(this.el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      e.preventDefault();
      this.toggleDrawer();
    };
    window.addEventListener('keydown', this.onKeyDown);
  }

  private toggleDrawer(force?: boolean): void {
    const next = force ?? !this.drawerOpen;
    if (next === this.drawerOpen) return;
    this.drawerOpen = next;
    this.drawer.classList.toggle('is-open', next);
    this.drawer.setAttribute('aria-hidden', next ? 'false' : 'true');
    this.synergyPill.classList.toggle('is-open', next);
    this.synergyPill.setAttribute('aria-expanded', next ? 'true' : 'false');
    this.synergyCell.classList.toggle('is-open', next);
  }

  private toggleDeck(): void {
    const collapsed = this.deck.classList.toggle('is-collapsed');
    const btn = this.deck.querySelector('.minideck-head .ps1-btn');
    if (btn) {
      btn.textContent = collapsed ? '▸' : '▾';
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
  }

  setBpm(bpm: number): void {
    this.bpmVal.textContent = `${Math.round(bpm)}`;
  }

  setOffset(ms: number): void {
    this.offsetVal.textContent = `${ms > 0 ? '+' : ''}${Math.round(ms)}ms`;
  }

  setMuted(m: boolean): void {
    this.muteBtn.textContent = m ? '🔇' : '🔊';
    this.muteBtn.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
  }

  setPlaying(playing: boolean): void {
    this.deckDisc.classList.toggle('is-paused', !playing);
  }

  /** Called every frame. Uses dirty checks to keep DOM writes minimal. */
  update(s: GameStateSnapshot): void {
    this.lastStatus = s.status;
    const p = s.player;
    const hp = Math.max(0, Math.ceil(p.hp));
    if (hp !== this.last.hp || p.maxHp !== this.last.maxHp) {
      if (this.last.hp > hp) {
        this.hpCell.classList.remove('is-hurt');
        void this.hpCell.offsetWidth; // restart animation
        this.hpCell.classList.add('is-hurt');
      }
      this.renderHp(p.hp, p.maxHp);
      this.last.hp = hp;
      this.last.maxHp = p.maxHp;
    }
    if (p.level !== this.last.level) {
      this.levelVal.textContent = `LV ${p.level}`;
      this.last.level = p.level;
    }
    this.xpFill.style.width = `${pct(p.xp, p.xpToNext)}%`;
    this.grooveFill.style.width = `${pct(p.groove, 100)}%`;
    this.grooveCell.classList.toggle('is-full', p.groove >= 100);

    if (s.score !== this.last.score) {
      this.scoreVal.textContent = fmtNum(s.score);
      this.last.score = s.score;
    }
    if (s.kills !== this.last.kills) {
      this.killsVal.textContent = fmtNum(s.kills);
      this.last.kills = s.kills;
    }
    if (s.combo !== this.last.combo) {
      this.comboVal.textContent = s.combo > 0 ? `x${s.combo}` : '0';
      this.comboVal.style.color = s.combo >= 50 ? 'var(--c-yellow)' : s.combo >= 20 ? 'var(--c-magenta)' : '';
      this.last.combo = s.combo;
    }
    if (s.phase !== this.last.phase) {
      this.phaseVal.textContent = PHASE_LABEL[s.phase] ?? s.phase;
      this.phaseVal.classList.toggle('is-boss', s.phase === 'MINIBOSS' || s.phase === 'FINAL_BOSS');
      this.last.phase = s.phase;
    }

    this.renderStyle(s);
    this.renderTimeline(s);
    this.renderBeat(s.beatIndex, s.beatProgress);
  }

  /** Sleek PS1 song progress strip with cached phase segments & boss/spike markers. */
  private renderTimeline(s: GameStateSnapshot): void {
    const tl: SongTimelineView = s.songTimeline ?? fallbackTimeline(s.track.durationSec);
    const dur = Math.max(1, tl.durationSec || 1);
    const elapsed = Math.max(0, s.elapsedSec || 0);
    const remaining = Math.max(0, dur - elapsed);
    const progressPct = pct(elapsed, dur);

    const sig = `${Math.round(dur)}|${Math.round(tl.finalBossSec)}|${tl.markers.length}`;
    if (sig !== this.timelineSignature) {
      this.rebuildTimelineBar(tl, dur);
      this.timelineSignature = sig;
    }

    const timeText = `${fmtTime(elapsed)} / ${fmtTime(dur)} · -${fmtTime(remaining)} LEFT`;
    if (timeText !== this.lastTimelineText) {
      this.timelineTime.textContent = timeText;
      this.timelineBar.setAttribute('aria-valuenow', String(Math.round(Math.min(elapsed, dur))));
      this.lastTimelineText = timeText;
    }

    if (s.phase !== this.lastTimelinePhase) {
      this.timelinePhase.textContent = PHASE_LABEL[s.phase] ?? s.phase;
      this.timelinePhase.classList.toggle('is-boss', s.phase === 'MINIBOSS' || s.phase === 'FINAL_BOSS');
      this.timelinePhase.classList.toggle('is-encore', s.phase === 'ENCORE');
      this.lastTimelinePhase = s.phase;
    }

    const w = `${progressPct.toFixed(2)}%`;
    this.timelineFill.style.width = w;
    this.timelinePlayhead.style.left = w;

    for (const m of this.timelineMarkers) {
      m.el.classList.toggle('is-passed', elapsed >= m.timeSec);
    }
  }

  private rebuildTimelineBar(tl: SongTimelineView, dur: number): void {
    this.timelineBar.textContent = '';
    this.timelineMarkers = [];
    this.timelineBar.setAttribute('aria-valuemax', String(Math.round(dur)));

    const segs: Array<{ cls: string; start: number; end: number; label: string }> = [
      { cls: 'seg-intro', start: 0, end: tl.verseSec, label: 'INTRO' },
      { cls: 'seg-verse', start: tl.verseSec, end: tl.chorusSec, label: 'VERSE' },
      { cls: 'seg-chorus', start: tl.chorusSec, end: tl.minibossSec, label: 'CHORUS' },
      { cls: 'seg-bridge', start: tl.minibossSec, end: tl.finalBossSec, label: 'BRIDGE' },
      { cls: 'seg-final', start: tl.finalBossSec, end: dur, label: 'FINAL BOSS' },
    ];

    for (const seg of segs) {
      const start = Math.max(0, Math.min(dur, seg.start));
      const end = Math.max(start, Math.min(dur, seg.end));
      if (end <= start) continue;
      this.timelineBar.appendChild(
        h('div', {
          class: `timeline-seg ${seg.cls}`,
          style: {
            left: `${pct(start, dur).toFixed(2)}%`,
            width: `${pct(end - start, dur).toFixed(2)}%`,
          },
          attrs: { title: `${seg.label} · ${fmtTime(start)}` },
        }),
      );
    }

    this.timelineBar.appendChild(this.timelineFill);
    this.timelineBar.appendChild(this.timelinePlayhead);

    for (const marker of tl.markers) {
      const icon = markerIcon(marker.kind);
      const kindCls = marker.kind === 'final_boss' ? 'is-final' : marker.kind === 'miniboss' ? 'is-miniboss' : 'is-spike';
      const el = h(
        'span',
        {
          class: `timeline-marker ${kindCls}`,
          style: { left: `${pct(marker.timeSec, dur).toFixed(2)}%` },
          attrs: { title: `${marker.label} · ${fmtTime(marker.timeSec)}` },
        },
        icon,
      );
      this.timelineMarkers.push({ el, timeSec: marker.timeSec });
      this.timelineBar.appendChild(el);
    }
  }

  /** Style Rank badge (pulses on rank change) + FEVER glow + synergy count + build drawer. */
  private renderStyle(s: GameStateSnapshot): void {
    const rank = s.styleRank ?? 'D';
    if (rank !== this.last.rank) {
      this.styleBadge.textContent = rank;
      this.styleBadge.className = `style-rank rank-${rank}`;
      void this.styleBadge.offsetWidth; // restart pulse animation
      this.styleBadge.classList.add('is-pulse');
      this.styleBadge.setAttribute('aria-label', `Style rank ${rank}`);
      this.last.rank = rank;
    }
    const fever = !!s.feverActive;
    if (fever !== this.last.fever) {
      this.styleCell.classList.toggle('is-fever', fever);
      this.el.classList.toggle('hud--fever', fever);
      this.last.fever = fever;
    }

    const activeUpgrades = s.activeUpgrades ?? {};
    const synIds = s.activeSynergies;
    const activeSyns = synIds
      ? SYNERGIES.filter((def) => synIds.includes(def.id))
      : findActiveSynergies(activeUpgrades);
    const synCount = activeSyns.length;

    let relicStacks = 0;
    const parts: string[] = [];
    for (const id of Object.keys(activeUpgrades).sort()) {
      const cnt = activeUpgrades[id] ?? 0;
      if (cnt > 0) {
        relicStacks += cnt;
        parts.push(`${id}:${cnt}`);
      }
    }
    const buildKey = `${activeSyns.map((x) => x.id).join(',')}|${parts.join(',')}`;

    if (synCount !== this.last.synergies || relicStacks !== this.last.relicStacks) {
      this.synergyPill.textContent = synCount > 0 ? `🧬 ${synCount}` : relicStacks > 0 ? `🧬 0 · ${relicStacks}` : '🧬 0';
      this.synergyPill.classList.toggle('is-on', synCount > 0);
      this.synergyPill.classList.toggle('has-relics', relicStacks > 0);
      if (synCount > this.last.synergies && this.last.synergies >= 0) {
        this.synergyPill.classList.remove('is-pop');
        void this.synergyPill.offsetWidth;
        this.synergyPill.classList.add('is-pop');
      }
      this.last.synergies = synCount;
      this.last.relicStacks = relicStacks;
    }

    if (buildKey !== this.last.buildKey) {
      this.renderDrawer(activeUpgrades, activeSyns);
      this.last.buildKey = buildKey;
    }
  }

  /** Renders Active Overclocked Synergies, 1 RELIC AWAY! hints, and Active Relics. */
  private renderDrawer(activeUpgrades: Record<string, number>, activeSyns: SynergyDefinition[]): void {
    const ownedEntries: Array<{ def: UpgradeDefinition; count: number }> = [];
    let totalStacks = 0;
    for (const [id, rawCount] of Object.entries(activeUpgrades)) {
      const count = rawCount ?? 0;
      if (count <= 0) continue;
      totalStacks += count;
      const def = UPGRADE_MAP.get(id);
      if (def) ownedEntries.push({ def, count });
    }
    ownedEntries.sort((a, b) => RARITY_ORDER[a.def.rarity] - RARITY_ORDER[b.def.rarity] || a.def.name.localeCompare(b.def.name));

    const nearMisses: Array<{ syn: SynergyDefinition; owned: UpgradeDefinition | null; missing: UpgradeDefinition | null; missingId: string }> = [];
    for (const syn of SYNERGIES) {
      const [first, second] = syn.requiredUpgrades;
      const hasFirst = (activeUpgrades[first] ?? 0) > 0;
      const hasSecond = (activeUpgrades[second] ?? 0) > 0;
      if (hasFirst !== hasSecond) {
        const ownedId = hasFirst ? first : second;
        const missingId = hasFirst ? second : first;
        nearMisses.push({
          syn,
          owned: UPGRADE_MAP.get(ownedId) ?? null,
          missing: UPGRADE_MAP.get(missingId) ?? null,
          missingId,
        });
      }
    }

    this.drawerSummary.textContent = `${activeSyns.length} SYN · ${totalStacks} REL`;

    const body = this.drawerBody;
    body.textContent = '';

    /* Section 1: Active Overclocked Synergies */
    const activeSec = h(
      'section',
      { class: 'bd-section' },
      h('div', { class: 'bd-sec-head bd-sec-head--gold' }, `⚡ OVERCLOCKED SYNERGIES (${activeSyns.length})`),
      activeSyns.length > 0
        ? h(
            'div',
            { class: 'bd-syn-list' },
            activeSyns.map((syn) =>
              h(
                'div',
                { class: 'bd-syn-card is-active', style: { '--syn-color': syn.color } },
                h(
                  'div',
                  { class: 'bd-syn-top' },
                  h('span', { class: 'bd-syn-icon' }, syn.icon),
                  h('span', { class: 'bd-syn-name' }, syn.name),
                  h('span', { class: 'bd-syn-tag' }, syn.effectTag),
                ),
                h('div', { class: 'bd-syn-desc' }, syn.bonusDescription),
              ),
            ),
          )
        : h('div', { class: 'bd-empty' }, 'No overclocked synergies yet.'),
    );
    body.appendChild(activeSec);

    /* Section 2: 1 RELIC AWAY! near-miss hints */
    const nearSec = h(
      'section',
      { class: 'bd-section' },
      h('div', { class: 'bd-sec-head bd-sec-head--near' }, `🎯 1 RELIC AWAY! (${nearMisses.length})`),
      nearMisses.length > 0
        ? h(
            'div',
            { class: 'bd-syn-list' },
            nearMisses.map(({ syn, owned, missing, missingId }) =>
              h(
                'div',
                { class: 'bd-syn-card is-near', style: { '--syn-color': syn.color } },
                h(
                  'div',
                  { class: 'bd-syn-top' },
                  h('span', { class: 'bd-syn-icon' }, syn.icon),
                  h('span', { class: 'bd-syn-name' }, syn.name),
                  h('span', { class: 'bd-syn-tag bd-syn-tag--near' }, '1 AWAY'),
                ),
                h(
                  'div',
                  { class: 'bd-near-row' },
                  h('span', { class: 'bd-near-lbl' }, 'NEED'),
                  h('span', { class: 'bd-near-chip' }, `${missing ? `${missing.icon} ${missing.name}` : missingId}`),
                ),
                owned ? h('div', { class: 'bd-near-have' }, `HAVE: ${owned.icon} ${owned.name}`) : null,
              ),
            ),
          )
        : h('div', { class: 'bd-empty' }, 'Draft matching relics to unlock synergy hints.'),
    );
    body.appendChild(nearSec);

    /* Section 3: Active Relics */
    const relicSec = h(
      'section',
      { class: 'bd-section' },
      h('div', { class: 'bd-sec-head' }, `🎒 ACTIVE RELICS (${ownedEntries.length})`),
      ownedEntries.length > 0
        ? h(
            'div',
            { class: 'bd-relic-grid' },
            ownedEntries.map(({ def, count }) =>
              h(
                'div',
                {
                  class: `bd-relic ${RARITY_CLASS[def.rarity]}`,
                  attrs: { title: `${def.name} (${def.rarity}) — ${def.description}` },
                },
                h('span', { class: 'bd-relic-icon' }, def.icon),
                h('span', { class: 'bd-relic-name' }, def.name),
                h('span', { class: `bd-relic-stack${count > 1 ? ' is-multi' : ''}` }, `x${count}`),
              ),
            ),
          )
        : h('div', { class: 'bd-empty' }, 'No relics drafted yet.'),
    );
    body.appendChild(relicSec);
  }

  /** Driven by the engine's `judgment` events so every hit flashes, even repeats. */
  flashJudgment(j: BeatJudgment): void {
    if (j === 'OFF') {
      this.judgeStreak = 0;
    } else if (j === this.lastJudge) {
      this.judgeStreak += 1;
    } else {
      this.judgeStreak = 1;
    }
    this.lastJudge = j;

    const streakCls = j === 'PERFECT' && this.judgeStreak >= 3 ? ' is-streak' : j === 'GOOD' && this.judgeStreak >= 5 ? ' is-streak' : '';
    const hotCls = j === 'PERFECT' && this.judgeStreak >= 8 ? ' is-hot' : '';
    this.judgeEl.textContent = JUDGE_TEXT[j];
    this.judgeEl.className = `judgment ${JUDGE_CLASS[j]}${streakCls}${hotCls}`;
    void this.judgeEl.offsetWidth;
    this.judgeEl.classList.add('is-show');
    this.beatbar.classList.remove('j-perfect', 'j-good', 'j-off');
    this.beatbar.classList.add(JUDGE_CLASS[j]);
  }

  private renderHp(hp: number, maxHp: number): void {
    // Each block is ≥10 HP; capped at 30 blocks so the cell never overflows.
    const per = Math.max(10, Math.ceil(maxHp / 30));
    const blocks = Math.max(1, Math.ceil(maxHp / per));
    while (this.hpBlocks.children.length < blocks) this.hpBlocks.appendChild(h('div', { class: 'hp-block' }));
    while (this.hpBlocks.children.length > blocks) this.hpBlocks.lastElementChild?.remove();
    for (let i = 0; i < blocks; i++) {
      const fillAmt = (hp - i * per) / per;
      const b = this.hpBlocks.children[i];
      b.classList.toggle('is-empty', fillAmt <= 0);
      b.classList.toggle('is-half', fillAmt > 0 && fillAmt < 0.75);
    }
    this.hpBlocks.setAttribute('aria-label', `Health ${Math.ceil(hp)} of ${maxHp}`);
  }

  /** Ticks slide in from both edges and converge on the center diamond. */
  private renderBeat(beatIndex: number, progress: number): void {
    let k = 0;
    for (let n = 0; n <= BEATS_VISIBLE; n++) {
      const dist = (n - progress) / BEATS_VISIBLE; // 0 at center … 1 at edge
      if (dist < 0 || dist > 1) continue;
      const down = (((beatIndex + n) % 4) + 4) % 4 === 0;
      for (const side of [-1, 1]) {
        const t = this.ticks[k++];
        if (!t) break;
        t.style.display = '';
        t.style.left = `${50 + side * dist * 50}%`;
        t.style.opacity = String(Math.min(1, (1 - dist) * 1.6));
        t.classList.toggle('is-down', down);
      }
    }
    for (; k < this.ticks.length; k++) this.ticks[k].style.display = 'none';
    // Diamond pulses right on the beat and relaxes over the measure.
    const pulse = 1 + 0.45 * Math.pow(1 - Math.min(progress, 1 - progress) * 2, 6);
    this.diamond.style.setProperty('--pulse', pulse.toFixed(3));
  }
}

/** Max subgenre pills shown in the compact deck; extras collapse into "+N". */
const DECK_MAX_SUBS = 3;

/**
 * Genre pill on its own line, then up to 3 subgenre pills sharing a
 * wrapping row. Each pill ellipsizes its label so long names never push
 * the 280px deck wider.
 */
function deckBadges(track: SongTrack): HTMLElement {
  const g = getGenre(track.parentGenre);
  const subs = track.subgenres.slice(0, DECK_MAX_SUBS);
  const extra = track.subgenres.length - subs.length;
  const pill = (label: string, color: string, cls = ''): HTMLElement =>
    h('span', { class: `pill deck-pill ${cls}`.trim(), style: { '--pill-color': color }, attrs: { title: label } }, h('span', { class: 'pill-txt' }, label));
  return h(
    'div',
    { class: 'deck-badges', attrs: { 'aria-label': 'Genre and modifiers' } },
    pill(g?.name ?? track.parentGenre, g?.palette.accent ?? '#3ef2ff', 'deck-pill--genre'),
    subs.length
      ? h(
          'div',
          { class: `deck-subs deck-subs--${subs.length}` },
          subs.map((s) => {
            const m = getSubgenre(s);
            return pill(m ? `${m.badgeIcon ?? ''} ${m.name}`.trim() : s, m?.colorTint ?? '#ccc');
          }),
          extra > 0 ? pill(`+${extra}`, '#6c6994', 'deck-pill--more') : null,
        )
      : null,
  );
}

function cell(label: string | null, ...children: (HTMLElement | null)[]): HTMLElement {
  return h('div', { class: 'hud-cell' }, label ? h('span', { class: 'hud-label' }, label) : null, ...children);
}

function pct(v: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function markerIcon(kind: SongTimelineMarker['kind']): string {
  return kind === 'final_boss' ? '👑' : kind === 'miniboss' ? '☠' : '⚡';
}

function fallbackTimeline(durationSec: number): SongTimelineView {
  const dur = Math.max(1, durationSec || 180);
  return {
    durationSec: dur,
    verseSec: dur * 0.12,
    chorusSec: dur * 0.28,
    minibossSec: dur * 0.5,
    finalBossSec: dur * 0.8,
    markers: [],
  };
}

function sourceLabel(s: SongTrack['source']): string {
  return s === 'youtube' ? 'YT MUSIC' : s === 'local' ? 'LOCAL' : 'PS1 SYNTH';
}
