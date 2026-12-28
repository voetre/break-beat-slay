export type PlayableCharacterId =
  | 'vinyl_knight'
  | 'bass_crusher'
  | 'tempo_assassin'
  | 'synth_mage'
  | 'scratch_necro'
  | 'bomber_808';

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
};

export const CHARACTER_LIST: PlayableCharacter[] = Object.values(CHARACTERS);
