import type { ParentGenreId, SongTrack, SubgenreId } from '../types/game';
import {
  analyzeLocalAudioBpm,
  classify,
  curatedTracks,
  fetchYouTubeMeta,
  genreList,
  getGenre,
  getSubgenre,
  parseYtId,
  subgenreList,
  ytThumb,
  type TrackMeta,
} from './adapters';
import { button, clamp, clear, h } from './dom';

export type SongSelectorTab = 'youtube' | 'jukebox' | 'synth' | 'local';

export interface SongSelectorHandlers {
  onLaunch(track: SongTrack, localUrl?: string): void;
  onBack(): void;
}

const TABS: { id: SongSelectorTab; label: string }[] = [
  { id: 'youtube', label: 'YouTube Music / URL' },
  { id: 'jukebox', label: 'Curated Jukebox' },
  { id: 'synth', label: 'Built-In PS1 Synth' },
  { id: 'local', label: 'Local Audio File' },
];

/* ---------------------------- shared widgets ---------------------------- */

function genreSelect(value: ParentGenreId, onChange: (g: ParentGenreId) => void): HTMLSelectElement {
  const sel = h(
    'select',
    { class: 'ps1-select', on: { change: () => onChange(sel.value as ParentGenreId) } },
    genreList().map((g) => h('option', { attrs: { value: g.id, selected: g.id === value } }, g.name)),
  );
  sel.value = value;
  return sel;
}

/** Multi-select chip group capped at `max`. */
class SubgenreChips {
  readonly el: HTMLElement;
  private selected: SubgenreId[];

  constructor(initial: SubgenreId[], private readonly max: number, private readonly onChange: (s: SubgenreId[]) => void) {
    this.selected = initial.slice(0, max);
    this.el = h('div', { class: 'chip-row', attrs: { role: 'group' } });
    this.render();
  }

  set(list: SubgenreId[]): void {
    this.selected = list.slice(0, this.max);
    this.render();
  }

  get(): SubgenreId[] {
    return [...this.selected];
  }

  private toggle(id: SubgenreId): void {
    if (this.selected.includes(id)) this.selected = this.selected.filter((s) => s !== id);
    else if (this.selected.length < this.max) this.selected = [...this.selected, id];
    else return;
    this.render();
    this.onChange(this.get());
  }

  private render(): void {
    clear(this.el);
    const full = this.selected.length >= this.max;
    for (const s of subgenreList()) {
      const on = this.selected.includes(s.id);
      this.el.appendChild(
        h(
          'button',
          {
            class: `chip${on ? ' is-on' : ''}`,
            style: { '--chip-color': s.colorTint },
            attrs: {
              type: 'button',
              'aria-pressed': on ? 'true' : 'false',
              'aria-disabled': !on && full ? 'true' : undefined,
              title: s.description,
            },
            on: { click: () => this.toggle(s.id) },
          },
          `${s.badgeIcon ?? ''} ${s.name}`.trim(),
        ),
      );
    }
  }
}

function bpmInput(value: number, onChange: (v: number) => void): HTMLInputElement {
  const inp = h('input', {
    class: 'ps1-input',
    attrs: { type: 'number', min: 40, max: 260, step: 0.5, value, inputmode: 'decimal' },
    on: {
      change: () => {
        const v = clamp(Number(inp.value) || 120, 40, 260);
        inp.value = String(v);
        onChange(v);
      },
    },
  });
  return inp;
}

function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  return h(
    'label',
    { class: 'ps1-field' },
    h('span', { class: 'ps1-label' }, label),
    control,
    hint ? h('span', { class: 'status-line' }, hint) : null,
  );
}

function genrePills(parent: ParentGenreId, subs: SubgenreId[]): HTMLElement {
  const g = getGenre(parent);
  return h(
    'div',
    { class: 'chip-row' },
    h('span', { class: 'pill', style: { '--pill-color': g.palette.accent } }, g.name),
    subs.map((s) => {
      const m = getSubgenre(s);
      return m ? h('span', { class: 'pill', style: { '--pill-color': m.colorTint } }, `${m.badgeIcon ?? ''} ${m.name}`.trim()) : null;
    }),
  );
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ------------------------------ component ------------------------------ */

export class SongSelector {
  readonly el: HTMLElement;
  private readonly tabBar: HTMLElement;
  private readonly body: HTMLElement;
  private tab: SongSelectorTab;
  private localUrl: string | null = null;

  constructor(
    initialTab: SongSelectorTab,
    private readonly savedTracks: SongTrack[],
    private readonly handlers: SongSelectorHandlers,
  ) {
    this.tab = initialTab;
    this.tabBar = h('div', { class: 'tabs', attrs: { role: 'tablist' } });
    this.body = h('div', { class: 'tab-panel', attrs: { role: 'tabpanel' } });
    this.el = h(
      'section',
      { class: 'screen song-screen', attrs: { 'aria-label': 'Song select' } },
      h(
        'div',
        { class: 'screen-inner' },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', { class: 'ps1-title', style: 'font-size:16px' }, '◆ SELECT TRACK'),
          button('◀ Back', () => handlers.onBack(), 'ps1-btn--small'),
        ),
        this.tabBar,
        h('div', { class: 'ps1-win' }, this.body),
      ),
    );
    this.renderTabs();
    this.renderBody();
  }

  destroy(): void {
    // Object URL is handed to the deck on launch; only revoke if never used.
    if (this.localUrl && !this.launched) URL.revokeObjectURL(this.localUrl);
  }

  private launched = false;

  private launch(track: SongTrack, localUrl?: string): void {
    this.launched = true;
    this.handlers.onLaunch(track, localUrl);
  }

  private setTab(t: SongSelectorTab): void {
    if (t === this.tab) return;
    this.tab = t;
    this.renderTabs();
    this.renderBody();
  }

  private renderTabs(): void {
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
  }

  private renderBody(): void {
    clear(this.body);
    switch (this.tab) {
      case 'youtube':
        this.body.appendChild(this.youtubeTab());
        break;
      case 'jukebox':
        this.body.appendChild(this.jukeboxTab());
        break;
      case 'synth':
        this.body.appendChild(this.synthTab());
        break;
      case 'local':
        this.body.appendChild(this.localTab());
        break;
    }
  }

  /* ------------------------------ Tab 1 ------------------------------ */
  private youtubeTab(): HTMLElement {
    const st = {
      ytId: null as string | null,
      title: '',
      artist: '',
      art: '',
      parent: 'electronic' as ParentGenreId,
      subs: [] as SubgenreId[],
      bpm: 128,
    };

    const url = h('input', {
      class: 'ps1-input',
      attrs: {
        type: 'url',
        placeholder: 'https://music.youtube.com/watch?v=…',
        'aria-label': 'YouTube or YouTube Music URL',
        spellcheck: 'false',
        autocomplete: 'off',
      },
    });
    const status = h('div', { class: 'status-line', attrs: { 'aria-live': 'polite' } }, 'Paste any YouTube / YouTube Music link.');
    const titleIn = h('input', { class: 'ps1-input', attrs: { type: 'text', placeholder: 'Track title' } });
    const artistIn = h('input', { class: 'ps1-input', attrs: { type: 'text', placeholder: 'Artist' } });
    const art = h('div', { class: 'art' });
    let genreSel = genreSelect(st.parent, (g) => {
      st.parent = g;
    });
    const genreSlot = h('div', null, genreSel);
    const chips = new SubgenreChips([], 3, (s) => {
      st.subs = s;
    });
    const bpm = bpmInput(st.bpm, (v) => {
      st.bpm = v;
    });
    const dropBtn = button('▶ DROP THE BEAT', () => go(), 'ps1-btn--go drop-beat', { disabled: true });

    const details = h(
      'div',
      { class: 'tab-panel', style: 'display:none' },
      h('div', { class: 'track-preview ps1-inset' }, art, h('div', { class: 'meta form-grid' }, field('Title', titleIn), field('Artist', artistIn))),
      h('div', { class: 'form-grid' }, field('Parent Genre', genreSlot), field('BPM', bpm, 'Tap T in-game to fine-tune.')),
      field('Subgenre Modifiers (max 3)', chips.el),
      h('div', { class: 'launch-row' }, dropBtn),
    );

    const setStatus = (msg: string, kind: '' | 'is-error' | 'is-ok' | 'is-busy'): void => {
      status.textContent = msg;
      status.className = `status-line ${kind}`;
    };

    const analyze = async (): Promise<void> => {
      const id = parseYtId(url.value);
      if (!id) {
        setStatus('Could not find a video ID in that URL.', 'is-error');
        return;
      }
      st.ytId = id;
      analyzeBtn.disabled = true;
      setStatus('Analyzing track', 'is-busy');
      let meta: TrackMeta = { title: 'Unknown Track', artist: 'Unknown Artist', thumbnailUrl: ytThumb(id), genreGuess: null };
      try {
        meta = await fetchYouTubeMeta(url.value);
        setStatus('Track detected. Adjust genre & BPM, then drop it.', 'is-ok');
      } catch {
        setStatus('Metadata lookup failed — fill in details manually.', 'is-error');
      }
      const { title, artist } = meta;
      const thumb = meta.thumbnailUrl ?? ytThumb(id);
      const c = classify(title, artist, meta.genreGuess, meta.genreName);
      st.title = title;
      st.artist = artist;
      st.art = thumb;
      st.parent = c.parentGenre;
      st.subs = c.subgenres;
      st.bpm = c.bpm ?? getGenre(c.parentGenre).defaultBpm;
      titleIn.value = title;
      artistIn.value = artist;
      art.style.backgroundImage = `url("${thumb.replace(/"/g, '%22')}")`;
      const next = genreSelect(st.parent, (g) => {
        st.parent = g;
      });
      genreSel.replaceWith(next);
      genreSel = next;
      chips.set(st.subs);
      bpm.value = String(st.bpm);
      details.style.display = '';
      dropBtn.disabled = false;
      analyzeBtn.disabled = false;
    };

    const go = (): void => {
      if (!st.ytId) return;
      this.launch({
        id: `yt-${st.ytId}`,
        title: titleIn.value.trim() || st.title || 'Unknown Track',
        artist: artistIn.value.trim() || st.artist || 'Unknown Artist',
        source: 'youtube',
        youtubeId: st.ytId,
        bpm: st.bpm,
        beatOffsetMs: 0,
        durationSec: 240,
        parentGenre: st.parent,
        subgenres: chips.get(),
        artworkUrl: st.art || undefined,
      });
    };

    const analyzeBtn = button('Analyze Track', () => void analyze(), 'ps1-btn--primary');
    url.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void analyze();
      }
    });
    url.addEventListener('paste', () => window.setTimeout(() => void analyze(), 0));

    return h(
      'div',
      { class: 'tab-panel' },
      h('p', { class: 'ps1-sub' }, 'Music plays through the embedded YouTube player. Enemies, arena and bosses morph to the detected genre.'),
      h('div', { class: 'url-row' }, url, analyzeBtn),
      status,
      details,
    );
  }

  /* ------------------------------ Tab 2 ------------------------------ */
  private jukeboxTab(): HTMLElement {
    const saved = this.savedTracks.filter((t) => t.source === 'youtube');
    const all: (SongTrack & { saved?: boolean })[] = [
      ...saved.map((t) => ({ ...t, saved: true })),
      ...curatedTracks().filter((c) => !saved.some((s) => s.id === c.id)),
    ];
    let filter: ParentGenreId | 'all' = 'all';
    let selected: SongTrack | null = null;

    const filters = h('div', { class: 'jukebox-filters', attrs: { role: 'group', 'aria-label': 'Genre filter' } });
    const list = h('div', { class: 'jukebox-list' });
    const playBtn = button('▶ DROP THE BEAT', () => selected && this.launch(selected), 'ps1-btn--go drop-beat', { disabled: true });
    const selLabel = h('div', { class: 'status-line' }, 'Pick a disc.');

    const renderFilters = (): void => {
      clear(filters);
      const mk = (id: ParentGenreId | 'all', label: string, color: string): HTMLElement => {
        const count = id === 'all' ? all.length : all.filter((t) => t.parentGenre === id).length;
        return h(
          'button',
          {
            class: `chip${filter === id ? ' is-on' : ''}`,
            style: { '--chip-color': color },
            attrs: { type: 'button', 'aria-pressed': filter === id ? 'true' : 'false' },
            on: {
              click: () => {
                filter = id;
                renderFilters();
                renderList();
              },
            },
          },
          `${label} (${count})`,
        );
      };
      filters.appendChild(mk('all', 'All', '#ffe14d'));
      for (const g of genreList()) filters.appendChild(mk(g.id, g.name, g.palette.accent));
    };

    const renderList = (): void => {
      clear(list);
      const shown = all.filter((t) => filter === 'all' || t.parentGenre === filter);
      if (shown.length === 0) {
        list.appendChild(h('div', { class: 'empty-state' }, 'NO DISCS IN THIS CRATE YET.', h('br'), 'TRY ANOTHER GENRE OR PASTE A URL.'));
        return;
      }
      for (const t of shown) {
        const g = getGenre(t.parentGenre);
        const card = h(
          'button',
          {
            class: `jewel${selected?.id === t.id ? ' is-selected' : ''}`,
            attrs: { type: 'button', title: `${t.title} — ${t.artist}` },
            on: {
              click: () => {
                selected = t;
                list.querySelectorAll('.jewel.is-selected').forEach((n) => n.classList.remove('is-selected'));
                card.classList.add('is-selected');
                playBtn.disabled = false;
                selLabel.textContent = `Selected: ${t.title} — ${t.artist}`;
              },
              dblclick: () => this.launch(t),
            },
          },
          h('div', { class: 'disc', style: { '--disc-label': g.palette.accent }, attrs: { 'aria-hidden': 'true' } }),
          h(
            'div',
            { class: 'info' },
            h('div', { class: 't' }, t.title),
            h('div', { class: 'a' }, t.artist),
            h(
              'div',
              { class: 'chip-row' },
              h('span', { class: 'pill', style: { '--pill-color': '#ffe14d' } }, `${Math.round(t.bpm)} BPM`),
              genrePills(t.parentGenre, t.subgenres),
              t.saved ? h('span', { class: 'pill', style: { '--pill-color': '#4dff8a' } }, 'SAVED') : null,
            ),
          ),
        );
        list.appendChild(card);
      }
    };

    renderFilters();
    renderList();
    return h(
      'div',
      { class: 'tab-panel' },
      filters,
      list,
      h('div', { class: 'launch-row', style: 'align-items:center;justify-content:space-between' }, selLabel, playBtn),
    );
  }

  /* ------------------------------ Tab 3 ------------------------------ */
  private synthTab(): HTMLElement {
    let parent: ParentGenreId = 'electronic';
    let bpm = getGenre(parent).defaultBpm;
    const grid = h('div', { class: 'genre-grid', attrs: { role: 'radiogroup', 'aria-label': 'Genre' } });
    const bpmOut = h('span', { class: 'bpm-readout' }, `${bpm}`);
    const slider = h('input', {
      class: 'ps1-range',
      attrs: { type: 'range', min: 60, max: 200, step: 1, value: bpm, 'aria-label': 'BPM' },
      on: {
        input: () => {
          bpm = Number(slider.value);
          bpmOut.textContent = String(bpm);
        },
      },
    });
    const chips = new SubgenreChips([], 2, () => undefined);

    const renderGrid = (): void => {
      clear(grid);
      for (const g of genreList()) {
        const on = g.id === parent;
        grid.appendChild(
          h(
            'button',
            {
              class: `genre-tile${on ? ' is-on' : ''}`,
              style: { '--g-accent': g.palette.accent, '--g-bg': g.palette.bg },
              attrs: { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', title: g.description },
              on: {
                click: () => {
                  parent = g.id;
                  bpm = g.defaultBpm;
                  slider.value = String(bpm);
                  bpmOut.textContent = String(bpm);
                  renderGrid();
                },
              },
            },
            h('span', { class: 'g-name', style: { color: g.palette.highlight } }, g.name),
            h('span', { class: 'g-bpm' }, `${g.bpmRange[0]}–${g.bpmRange[1]} BPM`),
          ),
        );
      }
    };
    renderGrid();

    const go = (): void => {
      const g = getGenre(parent);
      const subs = chips.get();
      const prefix = subs.map((s) => getSubgenre(s)?.name ?? s).join(' ');
      this.launch({
        id: uid('synth'),
        title: `${prefix ? `${prefix} ` : ''}${g.name} Jam`,
        artist: 'PS1 Synth',
        source: 'synth',
        bpm,
        beatOffsetMs: 0,
        durationSec: 210,
        parentGenre: parent,
        subgenres: subs,
      });
    };

    return h(
      'div',
      { class: 'tab-panel' },
      h('p', { class: 'ps1-sub' }, 'Zero-dependency procedural soundtrack. Works offline.'),
      field('Parent Genre', grid),
      field('Subgenre Modifiers (max 2)', chips.el),
      h(
        'div',
        { class: 'ps1-field' },
        h('span', { class: 'ps1-label' }, 'Tempo'),
        h('div', { style: 'display:flex;align-items:center;gap:12px' }, slider, bpmOut),
      ),
      h('div', { class: 'launch-row' }, button('▶ DROP THE BEAT', go, 'ps1-btn--go drop-beat')),
    );
  }

  /* ------------------------------ Tab 4 ------------------------------ */
  private localTab(): HTMLElement {
    const st = { parent: 'electronic' as ParentGenreId, bpm: 120, offsetMs: 0, duration: 180, title: '' };
    const fileIn = h('input', {
      class: 'sr-only',
      attrs: { type: 'file', accept: '.mp3,.wav,.ogg,.oga,audio/mpeg,audio/wav,audio/ogg' },
    });
    const status = h('div', { class: 'status-line', attrs: { 'aria-live': 'polite' } });
    const titleIn = h('input', { class: 'ps1-input', attrs: { type: 'text' } });
    const genreSlot = h('div');
    const chips = new SubgenreChips([], 3, () => undefined);
    const bpm = bpmInput(st.bpm, (v) => {
      st.bpm = v;
    });
    const dropBtn = button('▶ DROP THE BEAT', () => go(), 'ps1-btn--go drop-beat');
    const details = h(
      'div',
      { class: 'tab-panel', style: 'display:none' },
      h('div', { class: 'form-grid' }, field('Title', titleIn), field('Parent Genre', genreSlot), field('BPM (auto-detected)', bpm)),
      field('Subgenre Modifiers (max 3)', chips.el),
      h('div', { class: 'launch-row' }, dropBtn),
    );

    const zone = h(
      'div',
      { class: 'dropzone', attrs: { role: 'button', tabindex: 0, 'aria-label': 'Choose or drop an audio file' } },
      h('div', { class: 'disc disc--small', attrs: { 'aria-hidden': 'true' } }),
      h('div', { class: 'dz-title' }, 'DROP MP3 / WAV / OGG HERE'),
      h('div', { class: 'ps1-sub', style: 'margin:0' }, 'or click to browse — audio never leaves your machine'),
    );

    const handleFile = async (file: File): Promise<void> => {
      if (!/\.(mp3|wav|ogg|oga)$/i.test(file.name) && !file.type.startsWith('audio/')) {
        status.textContent = 'Unsupported file. Use MP3, WAV or OGG.';
        status.className = 'status-line is-error';
        return;
      }
      if (this.localUrl) URL.revokeObjectURL(this.localUrl);
      this.localUrl = URL.createObjectURL(file);
      const name = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
      const [maybeArtist, maybeTitle] = name.includes(' - ') ? name.split(' - ', 2) : ['', name];
      st.title = maybeTitle.trim();
      titleIn.value = st.title;
      const c = classify(st.title, maybeArtist.trim());
      st.parent = c.parentGenre;
      clear(genreSlot);
      genreSlot.appendChild(genreSelect(st.parent, (g) => (st.parent = g)));
      chips.set(c.subgenres);
      details.style.display = '';
      dropBtn.disabled = true;
      status.textContent = 'Detecting BPM';
      status.className = 'status-line is-busy';
      try {
        const r = await analyzeLocalAudioBpm(file);
        st.bpm = r.bpm;
        st.offsetMs = r.offsetMs;
        st.duration = r.durationSec;
        bpm.value = String(r.bpm);
        status.textContent = `Detected ${r.bpm} BPM (${Math.round(r.confidence * 100)}% confidence). Press T in-game to correct.`;
        status.className = 'status-line is-ok';
      } catch {
        st.bpm = c.bpm ?? getGenre(st.parent).defaultBpm;
        bpm.value = String(st.bpm);
        status.textContent = 'Could not decode audio for BPM — set it manually.';
        status.className = 'status-line is-error';
      }
      dropBtn.disabled = false;
    };

    const go = (): void => {
      if (!this.localUrl) return;
      this.launch(
        {
          id: uid('local'),
          title: titleIn.value.trim() || st.title || 'Local Track',
          artist: 'Local File',
          source: 'local',
          bpm: st.bpm,
          beatOffsetMs: st.offsetMs,
          durationSec: st.duration,
          parentGenre: st.parent,
          subgenres: chips.get(),
        },
        this.localUrl,
      );
    };

    fileIn.addEventListener('change', () => {
      const f = fileIn.files?.[0];
      if (f) void handleFile(f);
    });
    zone.addEventListener('click', () => fileIn.click());
    zone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileIn.click();
      }
    });
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('is-over');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('is-over');
      const f = e.dataTransfer?.files[0];
      if (f) void handleFile(f);
    });

    return h('div', { class: 'tab-panel' }, zone, fileIn, status, details);
  }
}
