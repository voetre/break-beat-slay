export type MetaUpgradeId =
  | 'max_hp'
  | 'damage'
  | 'groove_start'
  | 'rerolls'
  | 'magnet'
  | 'crit_perfect'
  | 'beat_window'
  | 'credit_bonus'
  | 'parry_mastery'
  | 'banish_seal';

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  icon: string;
  color: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  perLevelLabel: string;
}

export interface MetaBonuses {
  maxHpBonus: number;
  damageMult: number;
  startingGroove: number;
  relicRerolls: number;
  magnetMult: number;
  critPerfectBonus: number;
  beatWindowMs: number;
  creditMult: number;
  parryRadiusMult: number;
  parryGrooveBonus: number;
  relicBanishes: number;
}

export const META_UPGRADES: MetaUpgradeDef[] = [
  {
    id: 'max_hp',
    name: 'Armor Chassis',
    icon: '🛡️',
    color: '#38bdf8',
    description: 'Reinforce your PS1 deck frame for extra durability across every set.',
    maxLevel: 5,
    baseCost: 40,
    costStep: 35,
    perLevelLabel: '+10 Max HP',
  },
  {
    id: 'damage',
    name: 'Master Amp',
    icon: '🔊',
    color: '#f43f5e',
    description: 'Push output gain higher so every slash and shockwave hits harder.',
    maxLevel: 5,
    baseCost: 50,
    costStep: 45,
    perLevelLabel: '+8% Damage',
  },
  {
    id: 'groove_start',
    name: 'Warm-Up Deck',
    icon: '🎚️',
    color: '#a855f7',
    description: 'Pre-spin the platter to drop into every run with Groove ready.',
    maxLevel: 4,
    baseCost: 45,
    costStep: 40,
    perLevelLabel: '+15 Starting Groove',
  },
  {
    id: 'rerolls',
    name: 'Crate Digging',
    icon: '📦',
    color: '#facc15',
    description: 'Flip deeper through the vinyl bins for extra relic rerolls per run.',
    maxLevel: 4,
    baseCost: 60,
    costStep: 55,
    perLevelLabel: '+1 Relic Reroll',
  },
  {
    id: 'magnet',
    name: 'Subwoofer Pull',
    icon: '🧲',
    color: '#2dd4bf',
    description: 'Low-end resonance pulls dropped XP shards and pickups from further away.',
    maxLevel: 5,
    baseCost: 35,
    costStep: 30,
    perLevelLabel: '+18% XP Magnet',
  },
  {
    id: 'crit_perfect',
    name: 'Gold Stylus',
    icon: '💎',
    color: '#fb923c',
    description: 'Diamond-tipped tracking amplifies critical strikes on PERFECT beats.',
    maxLevel: 5,
    baseCost: 55,
    costStep: 50,
    perLevelLabel: '+10% PERFECT Crit',
  },
  {
    id: 'beat_window',
    name: 'Tight Sync',
    icon: '⏱️',
    color: '#22d3ee',
    description: 'Quartz-locked clock drift gives slightly more forgiving beat timing.',
    maxLevel: 4,
    baseCost: 65,
    costStep: 60,
    perLevelLabel: '+8ms Beat Window',
  },
  {
    id: 'credit_bonus',
    name: 'Royalty Check',
    icon: '🪙',
    color: '#fbbf24',
    description: 'Higher publishing cut boosts Beat-Credit (¢) earnings after every run.',
    maxLevel: 5,
    baseCost: 50,
    costStep: 45,
    perLevelLabel: '+15% Beat Credits',
  },
  {
    id: 'parry_mastery',
    name: 'Scratch Deflector',
    icon: '🛡️',
    color: '#38bdf8',
    description: 'Widen on-beat dash parry range and amplify reflected Groove gain.',
    maxLevel: 4,
    baseCost: 60,
    costStep: 55,
    perLevelLabel: '+20% Parry Radius & +4 Groove',
  },
  {
    id: 'banish_seal',
    name: 'Dust Sleeve',
    icon: '🚫',
    color: '#f43f5e',
    description: 'Seal unwanted relics out of the drop pool for the rest of each run.',
    maxLevel: 3,
    baseCost: 70,
    costStep: 65,
    perLevelLabel: '+1 Relic Banish',
  },
];

export const META_UPGRADE_MAP: Record<MetaUpgradeId, MetaUpgradeDef> = META_UPGRADES.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<MetaUpgradeId, MetaUpgradeDef>,
);

/**
 * Returns the Beat-Credit (¢) cost to purchase the next rank from `level` to `level + 1`.
 * Returns `Infinity` once the upgrade is already at max level.
 */
export function getMetaCost(def: MetaUpgradeDef, level: number): number {
  const clamped = Math.max(0, Math.floor(level));
  if (clamped >= def.maxLevel) return Infinity;
  return def.baseCost + clamped * def.costStep;
}

/**
 * Aggregates permanent meta-shop stat bonuses from saved upgrade levels.
 */
export function computeMetaBonuses(levels: Record<string, number>): MetaBonuses {
  const rank = (id: MetaUpgradeId): number => {
    const def = META_UPGRADE_MAP[id];
    const raw = Math.floor(levels[id] ?? 0);
    return Math.max(0, Math.min(def.maxLevel, raw));
  };

  return {
    maxHpBonus: rank('max_hp') * 10,
    damageMult: 1 + rank('damage') * 0.08,
    startingGroove: rank('groove_start') * 15,
    relicRerolls: rank('rerolls'),
    magnetMult: 1 + rank('magnet') * 0.18,
    critPerfectBonus: rank('crit_perfect') * 0.1,
    beatWindowMs: rank('beat_window') * 8,
    creditMult: 1 + rank('credit_bonus') * 0.15,
    parryRadiusMult: 1 + rank('parry_mastery') * 0.2,
    parryGrooveBonus: rank('parry_mastery') * 4,
    relicBanishes: rank('banish_seal'),
  };
}
