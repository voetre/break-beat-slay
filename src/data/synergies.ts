export interface SynergyStatBonuses {
  damagePct?: number;
  critMult?: number;
  grooveGainPct?: number;
  rangePct?: number;
  extraOrbitals?: number;
  lifestealPct?: number;
  feverDurationPct?: number;
}

export interface SynergyDefinition {
  id: string;
  name: string;
  icon: string;
  color: string;
  requiredUpgrades: [string, string];
  effectTag: string;
  bonusDescription: string;
  statBonuses: SynergyStatBonuses;
}

export const SYNERGIES: SynergyDefinition[] = [
  {
    id: 'superheated_master',
    name: 'Superheated Master',
    icon: '🔥',
    color: '#fb923c',
    requiredUpgrades: ['hot_stylus', 'gold_record'],
    effectTag: 'OVERCLOCK',
    bonusDescription: '+35% damage and +25% PERFECT crit multiplier on scorching vinyl strikes.',
    statBonuses: {
      damagePct: 0.35,
      critMult: 0.25,
    },
  },
  {
    id: 'disc_singularity',
    name: 'Disc Jockey Singularity',
    icon: '🌀',
    color: '#38bdf8',
    requiredUpgrades: ['orbit_cd', 'echo_chord'],
    effectTag: 'EVOLUTION',
    bonusDescription: 'Summons +2 orbiting echo discs and expands attack reach by +20%.',
    statBonuses: {
      extraOrbitals: 2,
      rangePct: 0.2,
    },
  },
  {
    id: 'blood_diamond_drop',
    name: 'Blood Diamond Drop',
    icon: '💎',
    color: '#f43f5e',
    requiredUpgrades: ['vampire_vinyl', 'diamond_stylus'],
    effectTag: 'SIPHON',
    bonusDescription: '+50% PERFECT crit multiplier and +15% lifesteal on beat crits.',
    statBonuses: {
      critMult: 0.5,
      lifestealPct: 0.15,
    },
  },
  {
    id: 'volt_slide_overdrive',
    name: 'Volt-Slide Overdrive',
    icon: '⚡',
    color: '#facc15',
    requiredUpgrades: ['spark_dash', 'turbo_deck'],
    effectTag: 'OVERDRIVE',
    bonusDescription: '+20% damage and +35% Groove gain while tearing across the stage.',
    statBonuses: {
      damagePct: 0.2,
      grooveGainPct: 0.35,
    },
  },
  {
    id: 'seismic_drop_protocol',
    name: 'Seismic Drop Protocol',
    icon: '🌋',
    color: '#a855f7',
    requiredUpgrades: ['sub_ring', 'dual_amp'],
    effectTag: 'QUAKE',
    bonusDescription: '+30% damage and +35% range for arena-shaking bass waves.',
    statBonuses: {
      damagePct: 0.3,
      rangePct: 0.35,
    },
  },
  {
    id: 'time_warp_metronome',
    name: 'Time-Warp Metronome',
    icon: '⏳',
    color: '#2dd4bf',
    requiredUpgrades: ['precision_quartz', 'golden_clock'],
    effectTag: 'CHRONO',
    bonusDescription: '+60% PERFECT crit multiplier and +40% longer Fever duration.',
    statBonuses: {
      critMult: 0.6,
      feverDurationPct: 0.4,
    },
  },
  {
    id: 'vinyl_god_halo',
    name: 'Halo of the Vinyl God',
    icon: '🪐',
    color: '#c084fc',
    requiredUpgrades: ['twin_turntables', 'wide_needle'],
    effectTag: 'ASCENDED',
    bonusDescription: '+2 extra orbital discs, +25% reach, and +20% total damage.',
    statBonuses: {
      extraOrbitals: 2,
      rangePct: 0.25,
      damagePct: 0.2,
    },
  },
  {
    id: 'worldbreaker_encore',
    name: 'Worldbreaker Encore',
    icon: '💥',
    color: '#ef4444',
    requiredUpgrades: ['cataclysm_bass', 'infinite_groove'],
    effectTag: 'CATACLYSM',
    bonusDescription: '+40% damage, +30% Groove gain, and +50% longer Fever duration.',
    statBonuses: {
      damagePct: 0.4,
      grooveGainPct: 0.3,
      feverDurationPct: 0.5,
    },
  },
  {
    id: 'analog_immortality',
    name: 'Analog Immortality',
    icon: '🩸',
    color: '#10b981',
    requiredUpgrades: ['siphon_tape', 'backup_memcard'],
    effectTag: 'SUSTAIN',
    bonusDescription: '+20% lifesteal and +25% Fever duration to keep the set alive.',
    statBonuses: {
      lifestealPct: 0.2,
      feverDurationPct: 0.25,
    },
  },
  {
    id: 'symphonic_artillery',
    name: 'Symphonic Artillery',
    icon: '🎼',
    color: '#22d3ee',
    requiredUpgrades: ['choir_echo', 'boom_pole'],
    effectTag: 'BARRAGE',
    bonusDescription: '+40% attack range and +30% damage on echoing shockwaves.',
    statBonuses: {
      rangePct: 0.4,
      damagePct: 0.3,
    },
  },
  {
    id: 'arc_fader_phantom',
    name: 'Arc-Fader Phantom',
    icon: '🌩️',
    color: '#818cf8',
    requiredUpgrades: ['tesla_slide', 'phase_cross'],
    effectTag: 'PHANTOM',
    bonusDescription: '+25% damage, +25% PERFECT crit mult, and +40% Groove gain.',
    statBonuses: {
      damagePct: 0.25,
      critMult: 0.25,
      grooveGainPct: 0.4,
    },
  },
  {
    id: 'multi_platinum_legend',
    name: 'Multi-Platinum Legend',
    icon: '🏆',
    color: '#fbbf24',
    requiredUpgrades: ['platinum_master', 'crowd_surf'],
    effectTag: 'LEGENDARY',
    bonusDescription: '+45% damage, +45% Groove gain, and +35% longer Fever duration.',
    statBonuses: {
      damagePct: 0.45,
      grooveGainPct: 0.45,
      feverDurationPct: 0.35,
    },
  },
  {
    id: 'zen_halo_resonance',
    name: 'Zen Halo Resonance',
    icon: '🪷',
    color: '#14b8a6',
    requiredUpgrades: ['halo_spindle', 'hype_horn'],
    effectTag: 'NIRVANA',
    bonusDescription: 'Summons +3 orbiting discs and surges Groove gain by +35%.',
    statBonuses: {
      extraOrbitals: 3,
      grooveGainPct: 0.35,
    },
  },
  {
    id: 'acid_alchemy_drop',
    name: 'Acid Alchemy Drop',
    icon: '🧪',
    color: '#84cc16',
    requiredUpgrades: ['sub_quake_core', 'reverb_wave'],
    effectTag: 'CAUSTIC',
    bonusDescription: '+45% attack range and +35% damage on reverberating shockwaves.',
    statBonuses: {
      rangePct: 0.45,
      damagePct: 0.35,
    },
  },
  {
    id: 'ruby_overclock_needle',
    name: 'Ruby Overclock Needle',
    icon: '♦️',
    color: '#ec4899',
    requiredUpgrades: ['ruby_cantilever', 'brass_needle'],
    effectTag: 'SHREDDER',
    bonusDescription: '+55% PERFECT crit multiplier and +25% total damage.',
    statBonuses: {
      critMult: 0.55,
      damagePct: 0.25,
    },
  },
  {
    id: 'railgun_crossfade',
    name: 'Railgun Crossfade',
    icon: '🚄',
    color: '#38bdf8',
    requiredUpgrades: ['rail_slide', 'feather_fader'],
    effectTag: 'VELOCITY',
    bonusDescription: '+30% damage, +30% Groove gain, and +20% reach on dashing arcs.',
    statBonuses: {
      damagePct: 0.3,
      grooveGainPct: 0.3,
      rangePct: 0.2,
    },
  },
  {
    id: 'tape_ghost_barrage',
    name: 'Tape Ghost Barrage',
    icon: '👻',
    color: '#a78bfa',
    requiredUpgrades: ['ghost_delay', 'echo_chord'],
    effectTag: 'HAUNTED',
    bonusDescription: '+35% damage, +40% attack reach, and +1 orbiting echo disc.',
    statBonuses: {
      damagePct: 0.35,
      rangePct: 0.4,
      extraOrbitals: 1,
    },
  },
  {
    id: 'tube_amp_immortal',
    name: 'Tube-Amp Immortal',
    icon: '🪫',
    color: '#34d399',
    requiredUpgrades: ['amp_drain', 'foam_case'],
    effectTag: 'WARMTH',
    bonusDescription: '+20% lifesteal and +30% longer Fever duration.',
    statBonuses: {
      lifestealPct: 0.2,
      feverDurationPct: 0.3,
    },
  },
  {
    id: 'brass_sync_maestro',
    name: 'Brass Sync Maestro',
    icon: '🕰️',
    color: '#d97706',
    requiredUpgrades: ['sync_beacon', 'ribbon_cable'],
    effectTag: 'MAESTRO',
    bonusDescription: '+45% PERFECT crit multiplier, +30% range, and +25% Fever duration.',
    statBonuses: {
      critMult: 0.45,
      rangePct: 0.3,
      feverDurationPct: 0.25,
    },
  },
  {
    id: 'slipmat_blitz',
    name: 'Slipmat Blitz',
    icon: '💨',
    color: '#f59e0b',
    requiredUpgrades: ['slipmat_wax', 'copper_coil'],
    effectTag: 'MOMENTUM',
    bonusDescription: '+25% Groove gain, +20% damage, and +15% attack reach.',
    statBonuses: {
      grooveGainPct: 0.25,
      damagePct: 0.2,
      rangePct: 0.15,
    },
  },
];

export function findActiveSynergies(activeUpgrades: Record<string, number>): SynergyDefinition[] {
  return SYNERGIES.filter(
    ({ requiredUpgrades: [first, second] }) =>
      (activeUpgrades[first] ?? 0) > 0 && (activeUpgrades[second] ?? 0) > 0,
  );
}
