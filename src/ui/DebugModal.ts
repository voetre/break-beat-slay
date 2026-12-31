import type { DebugBiomeOverride, DebugMapOverride } from '../game/GameEngine';
import { WORLD_BIOME_IDS, WORLD_BIOMES } from '../game/WorldBiomes';
import { button, h, kbd } from './dom';

export interface DebugModalState {
  disableEnemySpawns: boolean;
  mapOverride: DebugMapOverride;
  biomeOverride: DebugBiomeOverride;
  inRun: boolean;
  activeSongTitle?: string;
}

export interface DebugModalHandlers {
  onToggleSpawns(disabled: boolean): void;
  onChangeMap(override: DebugMapOverride): void;
  onChangeBiome(override: DebugBiomeOverride): void;
  onClearEnemies(): void;
  onTeleportSpawn(): void;
  onPickSong(): void;
  onClose(): void;
}

export const DEBUG_BIOME_OPTIONS: { value: DebugBiomeOverride; label: string }[] = [
  { value: 'auto', label: 'Auto (By Song Genre)' },
  ...WORLD_BIOME_IDS.map((id) => ({ value: id, label: WORLD_BIOMES[id].name })),
];

export const DEBUG_MAP_OPTIONS: { value: DebugMapOverride; label: string }[] = [
  { value: 'auto', label: 'Auto (By Stage / Seed)' },
  { value: 'battlefield', label: 'Stage 1 — Exterior / Approach' },
  { value: 'castle_hall', label: 'Stage 2 — Interior / Midpoint' },
  { value: 'castle_dungeon', label: 'Stage 3 — Climax / Core (Auto)' },
  { value: 'dungeon_citadel', label: 'Climax: Citadel' },
  { value: 'dungeon_lava_cross', label: 'Climax: Cross-Keep' },
  { value: 'dungeon_twin_bastions', label: 'Climax: Twin Bastions' },
  { value: 'dungeon_amphitheater', label: 'Climax: Amphitheater' },
  { value: 'flat_arena', label: 'Flat Arena (Legacy)' },
];

export class DebugModal {
  readonly el: HTMLElement;

  constructor(
    state: DebugModalState,
    private readonly handlers: DebugModalHandlers,
  ) {
    const spawnInput = h('input', {
      attrs: { type: 'checkbox', checked: state.disableEnemySpawns },
      on: { change: () => handlers.onToggleSpawns(spawnInput.checked) },
    });
    const spawnSwitch = h('span', { class: 'switch', attrs: { 'aria-hidden': 'true' } });
    const syncSwitch = (): void => {
      spawnSwitch.textContent = spawnInput.checked ? 'ON' : 'OFF';
    };
    spawnInput.addEventListener('change', syncSwitch);
    syncSwitch();

    const biomeSelect = h(
      'select',
      {
        class: 'ps1-select',
        attrs: { 'aria-label': 'World Biome Override' },
        on: {
          change: () => handlers.onChangeBiome(biomeSelect.value as DebugBiomeOverride),
        },
      },
      DEBUG_BIOME_OPTIONS.map((opt) =>
        h('option', { attrs: { value: opt.value, selected: state.biomeOverride === opt.value } }, opt.label),
      ),
    );

    const mapSelect = h(
      'select',
      {
        class: 'ps1-select',
        attrs: { 'aria-label': 'Map Set Override' },
        on: {
          change: () => handlers.onChangeMap(mapSelect.value as DebugMapOverride),
        },
      },
      DEBUG_MAP_OPTIONS.map((opt) =>
        h('option', { attrs: { value: opt.value, selected: state.mapOverride === opt.value } }, opt.label),
      ),
    );

    this.el = h(
      'div',
      { class: 'modal-backdrop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Debug Menu' } },
      h(
        'div',
        { class: 'ps1-win', style: 'width:min(100%,540px)' },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', { class: 'ps1-title', style: 'font-size:16px' }, '🛠 DEBUG / MAP TESTER'),
          h('span', { class: 'ps1-sub', style: 'margin:0;font-size:14px' }, ['Shortcut: ', kbd('F9'), ' / ', kbd('`')]),
        ),
        state.inRun && state.activeSongTitle
          ? h('p', { class: 'ps1-sub', style: 'margin-bottom:10px' }, `Active Song: ${state.activeSongTitle}`)
          : h('p', { class: 'ps1-sub', style: 'margin-bottom:10px' }, 'Overrides apply to your current run and any next song you pick.'),
        h(
          'div',
          { class: 'settings-list' },
          h(
            'label',
            { class: 'ps1-toggle' },
            h(
              'span',
              { style: 'min-width:0' },
              h('span', { class: 'ps1-label', style: 'display:block' }, 'Disable Enemy Spawns'),
              h('span', { class: 'ps1-sub', style: 'margin:0;font-size:16px' }, 'Stops all wave & boss spawns so you can explore freely'),
            ),
            spawnInput,
            spawnSwitch,
          ),
          h(
            'div',
            { class: 'ps1-field' },
            h('span', { class: 'ps1-label' }, 'World Biome Override'),
            biomeSelect,
          ),
          h(
            'div',
            { class: 'ps1-field' },
            h('span', { class: 'ps1-label' }, 'Map Set Override'),
            mapSelect,
          ),
        ),
        state.inRun
          ? h(
              'div',
              { class: 'modal-actions', style: 'margin-top:12px;justify-content:flex-start' },
              button('Clear Enemies', () => handlers.onClearEnemies(), 'ps1-btn--danger'),
              button('Teleport to Spawn', () => handlers.onTeleportSpawn()),
              button('Change Song', () => handlers.onPickSong()),
            )
          : null,
        h(
          'div',
          { class: 'modal-actions', style: 'margin-top:12px' },
          button(['Close ', kbd('ESC')], () => handlers.onClose(), 'ps1-btn--go'),
        ),
      ),
    );
    window.setTimeout(() => this.el.querySelector<HTMLButtonElement>('.ps1-btn--go')?.focus({ preventScroll: true }), 30);
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape' || e.key === 'F9' || e.code === 'Backquote') {
      this.handlers.onClose();
      return true;
    }
    return false;
  }
}
