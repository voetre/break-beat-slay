export type MutatorId =
  | 'double_time'
  | 'glass_cannon'
  | 'boss_rush'
  | 'chaos_mods'
  | 'iron_beat'
  | 'encore_horde';

export interface MutatorDef {
  id: MutatorId;
  name: string;
  icon: string;
  color: string;
  description: string;
  bonusPct: number;
  bpmMult?: number;
  enemySpeedMult?: number;
  playerHpMult?: number;
  playerDamageMult?: number;
  bossTimerMult?: number;
  spawnDensityMult?: number;
  xpMult?: number;
  strictBeatWindow?: boolean;
  extraChaosMods?: boolean;
}

export interface MutatorMultipliers {
  scoreMult: number;
  creditMult: number;
  bpmMult: number;
  enemySpeedMult: number;
  playerHpMult: number;
  playerDamageMult: number;
  bossTimerMult: number;
  spawnDensityMult: number;
  xpMult: number;
  strictBeatWindow: boolean;
  extraChaosMods: boolean;
  totalBonusPct: number;
}

export const MUTATORS: MutatorDef[] = [
  {
    id: 'double_time',
    name: 'Double Time',
    icon: '⏩',
    color: '#38bdf8',
    description: '1.25x BPM tempo and enemy movement speed across the entire set.',
    bonusPct: 40,
    bpmMult: 1.25,
    enemySpeedMult: 1.25,
  },
  {
    id: 'glass_cannon',
    name: 'Glass Cannon',
    icon: '🧨',
    color: '#f43f5e',
    description: '0.5x Player Max HP, but 1.75x Player Damage on every strike.',
    bonusPct: 35,
    playerHpMult: 0.5,
    playerDamageMult: 1.75,
  },
  {
    id: 'boss_rush',
    name: 'Boss Rush',
    icon: '👹',
    color: '#ef4444',
    description: 'Mini-Boss and Final Boss arrive twice as fast with zero breathing room.',
    bonusPct: 50,
    bossTimerMult: 0.5,
  },
  {
    id: 'chaos_mods',
    name: 'Chaos Mods',
    icon: '🎲',
    color: '#a855f7',
    description: 'Randomly rolls extra subgenre chaos modifiers at the start of each phase.',
    bonusPct: 45,
    extraChaosMods: true,
  },
  {
    id: 'iron_beat',
    name: 'Iron Beat',
    icon: '⛓️',
    color: '#f59e0b',
    description: 'Strict beat timing enforced with heavier penalties for off-beat misses.',
    bonusPct: 60,
    strictBeatWindow: true,
  },
  {
    id: 'encore_horde',
    name: 'Encore Horde',
    icon: '🌊',
    color: '#10b981',
    description: '2x enemy spawn density paired with accelerated XP shard drops.',
    bonusPct: 30,
    spawnDensityMult: 2.0,
    xpMult: 1.35,
  },
];

export const MUTATOR_MAP: Record<MutatorId, MutatorDef> = MUTATORS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<MutatorId, MutatorDef>,
);

/**
 * Computes combined gameplay and reward multipliers for the active Remix Mutators.
 */
export function computeMutatorMultipliers(ids: MutatorId[]): MutatorMultipliers {
  const uniqueIds = Array.from(new Set(ids)).filter((id): id is MutatorId => id in MUTATOR_MAP);

  let totalBonusPct = 0;
  let bpmMult = 1;
  let enemySpeedMult = 1;
  let playerHpMult = 1;
  let playerDamageMult = 1;
  let bossTimerMult = 1;
  let spawnDensityMult = 1;
  let xpMult = 1;
  let strictBeatWindow = false;
  let extraChaosMods = false;

  for (const id of uniqueIds) {
    const def = MUTATOR_MAP[id];
    totalBonusPct += def.bonusPct;
    if (def.bpmMult !== undefined) bpmMult *= def.bpmMult;
    if (def.enemySpeedMult !== undefined) enemySpeedMult *= def.enemySpeedMult;
    if (def.playerHpMult !== undefined) playerHpMult *= def.playerHpMult;
    if (def.playerDamageMult !== undefined) playerDamageMult *= def.playerDamageMult;
    if (def.bossTimerMult !== undefined) bossTimerMult *= def.bossTimerMult;
    if (def.spawnDensityMult !== undefined) spawnDensityMult *= def.spawnDensityMult;
    if (def.xpMult !== undefined) xpMult *= def.xpMult;
    if (def.strictBeatWindow) strictBeatWindow = true;
    if (def.extraChaosMods) extraChaosMods = true;
  }

  const rewardMult = 1 + totalBonusPct / 100;

  return {
    scoreMult: rewardMult,
    creditMult: rewardMult,
    bpmMult,
    enemySpeedMult,
    playerHpMult,
    playerDamageMult,
    bossTimerMult,
    spawnDensityMult,
    xpMult,
    strictBeatWindow,
    extraChaosMods,
    totalBonusPct,
  };
}
