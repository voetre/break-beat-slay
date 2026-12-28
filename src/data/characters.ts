export type PlayableCharacterId =
  | 'vinyl_knight'
  | 'bass_crusher'
  | 'tempo_assassin'
  | 'synth_mage'
  | 'scratch_necro'
  | 'bomber_808'
  | 'turntable_monk'
  | 'cyber_shredder'
  | 'dub_alchemist'
  | 'clockwork_maestro';

export type WeaponStyle = 'blade' | 'hammer' | 'daggers' | 'laser' | 'orbital' | 'bomb';

export interface PlayableCharacter {
  id: PlayableCharacterId;
  name: string;
  title: string;
  icon: string;
  primaryColor: string;
  accentColor: string;
  visorColor: string;
  weaponName: string;
  weaponStyle: WeaponStyle;
  baseHp: number;
  moveSpeed: number;
  damageMult: number;
  attackRange: number;
  attackArc: number;
  grooveGainMult: number;
  critPerfectBonus: number;
  startingOrbitals: number;
  passiveDesc: string;
  unlockCost: number;
}

export const CHARACTERS: Record<PlayableCharacterId, PlayableCharacter> = {
  vinyl_knight: {
    id: 'vinyl_knight',
    name: 'Vinyl Knight',
    title: 'Turntable Paladin',
    icon: '⚔️',
    primaryColor: '#38bdf8',
    accentColor: '#facc15',
    visorColor: '#e0f2fe',
    weaponName: 'Beat-Blade Mk.II',
    weaponStyle: 'blade',
    baseHp: 110,
    moveSpeed: 230,
    damageMult: 1.0,
    attackRange: 96,
    attackArc: Math.PI * 0.68,
    grooveGainMult: 1.0,
    critPerfectBonus: 0.5,
    startingOrbitals: 0,
    passiveDesc: 'Balanced groove scaling with reliable wide beat-slashes.',
    unlockCost: 0,
  },
  bass_crusher: {
    id: 'bass_crusher',
    name: 'Bass Crusher',
    title: 'Subwoofer Juggernaut',
    icon: '🔨',
    primaryColor: '#a855f7',
    accentColor: '#f97316',
    visorColor: '#fde047',
    weaponName: 'Subwoofer Hammer',
    weaponStyle: 'hammer',
    baseHp: 150,
    moveSpeed: 195,
    damageMult: 1.32,
    attackRange: 108,
    attackArc: Math.PI * 0.85,
    grooveGainMult: 0.95,
    critPerfectBonus: 0.6,
    startingOrbitals: 0,
    passiveDesc: 'High HP and crushing AoE shockwaves with heavy knockback.',
    unlockCost: 0,
  },
  tempo_assassin: {
    id: 'tempo_assassin',
    name: 'Tempo Assassin',
    title: 'BPM Shadowblade',
    icon: '🗡️',
    primaryColor: '#f43f5e',
    accentColor: '#2dd4bf',
    visorColor: '#fecdd3',
    weaponName: 'Twin Break-Daggers',
    weaponStyle: 'daggers',
    baseHp: 82,
    moveSpeed: 285,
    damageMult: 1.08,
    attackRange: 84,
    attackArc: Math.PI * 0.58,
    grooveGainMult: 1.2,
    critPerfectBonus: 1.15,
    startingOrbitals: 0,
    passiveDesc: 'Blistering speed and massive PERFECT crit multipliers.',
    unlockCost: 150,
  },
  synth_mage: {
    id: 'synth_mage',
    name: 'Synth Mage',
    title: 'Neon Arpeggiator',
    icon: '🎹',
    primaryColor: '#22d3ee',
    accentColor: '#e879f9',
    visorColor: '#a5f3fc',
    weaponName: 'Laser Keytar',
    weaponStyle: 'laser',
    baseHp: 94,
    moveSpeed: 225,
    damageMult: 1.12,
    attackRange: 152,
    attackArc: Math.PI * 0.92,
    grooveGainMult: 1.1,
    critPerfectBonus: 0.65,
    startingOrbitals: 0,
    passiveDesc: 'Long-range piercing beams sweep a huge neon arc.',
    unlockCost: 220,
  },
  scratch_necro: {
    id: 'scratch_necro',
    name: 'Scratch Necro',
    title: 'Phantom Selector',
    icon: '💿',
    primaryColor: '#10b981',
    accentColor: '#c084fc',
    visorColor: '#6ee7b7',
    weaponName: 'Spectral Disc-Array',
    weaponStyle: 'orbital',
    baseHp: 98,
    moveSpeed: 235,
    damageMult: 0.96,
    attackRange: 98,
    attackArc: Math.PI * 0.72,
    grooveGainMult: 1.35,
    critPerfectBonus: 0.55,
    startingOrbitals: 1,
    passiveDesc: 'Starts with an extra orbiting vinyl disc and surges Groove gain.',
    unlockCost: 300,
  },
  bomber_808: {
    id: 'bomber_808',
    name: '808 Bomber',
    title: 'Downbeat Demolitionist',
    icon: '💣',
    primaryColor: '#f59e0b',
    accentColor: '#ef4444',
    visorColor: '#fef08a',
    weaponName: 'Downbeat Bass-Bombs',
    weaponStyle: 'bomb',
    baseHp: 118,
    moveSpeed: 215,
    damageMult: 1.24,
    attackRange: 122,
    attackArc: Math.PI * 1.05,
    grooveGainMult: 1.05,
    critPerfectBonus: 0.75,
    startingOrbitals: 0,
    passiveDesc: 'Detonates wide explosive bass blasts on PERFECT downbeats.',
    unlockCost: 360,
  },
  turntable_monk: {
    id: 'turntable_monk',
    name: 'Turntable Monk',
    title: 'Zen Disc Ascetic',
    icon: '🪷',
    primaryColor: '#14b8a6',
    accentColor: '#fde68a',
    visorColor: '#99f6e4',
    weaponName: 'Samsara Slipmat Ring',
    weaponStyle: 'orbital',
    baseHp: 102,
    moveSpeed: 265,
    damageMult: 1.02,
    attackRange: 108,
    attackArc: Math.PI * 0.78,
    grooveGainMult: 1.4,
    critPerfectBonus: 0.65,
    startingOrbitals: 1,
    passiveDesc: 'Swift zen footwork, soaring Groove gain, and starts with 1 orbiting disc.',
    unlockCost: 420,
  },
  cyber_shredder: {
    id: 'cyber_shredder',
    name: 'Cyber Shredder',
    title: 'Overdrive Ronin',
    icon: '⚡',
    primaryColor: '#ec4899',
    accentColor: '#38bdf8',
    visorColor: '#ff00ff',
    weaponName: 'Neon Arc-Katana',
    weaponStyle: 'blade',
    baseHp: 92,
    moveSpeed: 255,
    damageMult: 1.18,
    attackRange: 116,
    attackArc: Math.PI * 0.96,
    grooveGainMult: 1.15,
    critPerfectBonus: 1.1,
    startingOrbitals: 0,
    passiveDesc: 'Wide neon blade arcs with ferocious PERFECT critical strikes.',
    unlockCost: 480,
  },
  dub_alchemist: {
    id: 'dub_alchemist',
    name: 'Dub Alchemist',
    title: 'Acid Bass Transmuter',
    icon: '🧪',
    primaryColor: '#22c55e',
    accentColor: '#84cc16',
    visorColor: '#a3e635',
    weaponName: 'Echo-Flask Mortars',
    weaponStyle: 'bomb',
    baseHp: 142,
    moveSpeed: 205,
    damageMult: 1.26,
    attackRange: 146,
    attackArc: Math.PI * 1.18,
    grooveGainMult: 1.05,
    critPerfectBonus: 0.7,
    startingOrbitals: 0,
    passiveDesc: 'Sturdy alchemist frame with massive acid-dub blast radius.',
    unlockCost: 540,
  },
  clockwork_maestro: {
    id: 'clockwork_maestro',
    name: 'Clockwork Maestro',
    title: 'Brass Chronoconductor',
    icon: '🕰️',
    primaryColor: '#d97706',
    accentColor: '#fbbf24',
    visorColor: '#fef3c7',
    weaponName: 'Chrono-Baton Beam',
    weaponStyle: 'laser',
    baseHp: 108,
    moveSpeed: 235,
    damageMult: 1.15,
    attackRange: 168,
    attackArc: Math.PI * 0.88,
    grooveGainMult: 1.12,
    critPerfectBonus: 0.7,
    startingOrbitals: 0,
    passiveDesc: 'Long-reach brass laser beams with finely tuned all-around stats.',
    unlockCost: 600,
  },
};

export const CHARACTER_LIST: PlayableCharacter[] = Object.values(CHARACTERS);
