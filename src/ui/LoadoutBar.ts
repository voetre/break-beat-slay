import { CHARACTER_LIST } from '../data/characters';
import { MUTATORS, computeMutatorMultipliers, type MutatorId } from '../data/mutators';
import { clear, h } from './dom';
import { swatch } from './ShopModal';

export interface LoadoutOptions {
  unlockedCharacters: readonly string[];
  selectedCharacter: string;
  mutators: readonly string[];
  onCharacter(id: string): void;
  onMutators(ids: MutatorId[]): void;
  /** Opens the shop to unlock locked classes. */
  onShop?(): void;
}

/**
 * Compact pre-run loadout: DJ Class picker strip (6 classes) + toggleable
 * Remix Mutator chips with the combined score / credit multiplier.
 */
export class LoadoutBar {
  readonly el: HTMLElement;
  private readonly classRow: HTMLElement;
  private readonly mutRow: HTMLElement;
  private readonly multEl: HTMLElement;
  private selected: string;
  private mutators: MutatorId[];

  constructor(private readonly opts: LoadoutOptions) {
    this.selected = opts.selectedCharacter;
    this.mutators = MUTATORS.filter((m) => opts.mutators.includes(m.id)).map((m) => m.id);
    this.classRow = h('div', { class: 'loadout-classes', attrs: { role: 'radiogroup', 'aria-label': 'DJ Class' } });
    this.mutRow = h('div', { class: 'chip-row loadout-mutators', attrs: { role: 'group', 'aria-label': 'Remix Mutators' } });
    this.multEl = h('span', { class: 'mutator-mult', attrs: { 'aria-live': 'polite' } });
    this.el = h(
      'div',
      { class: 'loadout ps1-win' },
      h('div', { class: 'loadout-row' }, h('span', { class: 'loadout-label' }, 'DJ CLASS'), this.classRow),
      h('div', { class: 'loadout-row' }, h('span', { class: 'loadout-label' }, 'REMIX MUTATORS'), this.mutRow, this.multEl),
    );
    this.render();
  }

  getCharacter(): string {
    return this.selected;
  }

  getMutators(): MutatorId[] {
    return [...this.mutators];
  }

  private render(): void {
    clear(this.classRow);
    for (const c of CHARACTER_LIST) {
      const unlocked = this.opts.unlockedCharacters.includes(c.id);
      const on = c.id === this.selected;
      this.classRow.appendChild(
        h(
          'button',
          {
            class: `loadout-class${on ? ' is-on' : ''}${unlocked ? '' : ' is-locked'}`,
            style: { '--cls-primary': c.primaryColor, '--cls-accent': c.accentColor },
            attrs: {
              type: 'button',
              role: 'radio',
              'aria-checked': on ? 'true' : 'false',
              title: unlocked ? `${c.name} — ${c.passiveDesc}` : `${c.name} — unlock in the Beat Shop (¢${c.unlockCost})`,
            },
            on: {
              click: () => {
                if (!unlocked) {
                  this.opts.onShop?.();
                  return;
                }
                if (this.selected === c.id) return;
                this.selected = c.id;
                this.opts.onCharacter(c.id);
                this.render();
              },
            },
          },
          swatch(c),
          h('span', { class: 'loadout-class-name' }, unlocked ? c.name : `🔒 ${c.name}`),
        ),
      );
    }

    clear(this.mutRow);
    for (const m of MUTATORS) {
      const on = this.mutators.includes(m.id);
      this.mutRow.appendChild(
        h(
          'button',
          {
            class: `chip mutator-chip${on ? ' is-on' : ''}`,
            style: { '--chip-color': m.color },
            attrs: { type: 'button', 'aria-pressed': on ? 'true' : 'false', title: `${m.description} (+${m.bonusPct}% score & ¢)` },
            on: { click: () => this.toggle(m.id) },
          },
          `${m.icon} ${m.name} +${m.bonusPct}%`,
        ),
      );
    }
    const mult = computeMutatorMultipliers(this.mutators);
    this.multEl.textContent = `x${mult.scoreMult.toFixed(2)} SCORE · x${mult.creditMult.toFixed(2)} ¢`;
    this.multEl.classList.toggle('is-hot', mult.totalBonusPct > 0);
  }

  private toggle(id: MutatorId): void {
    this.mutators = this.mutators.includes(id) ? this.mutators.filter((x) => x !== id) : [...this.mutators, id];
    this.opts.onMutators(this.getMutators());
    this.render();
  }
}
