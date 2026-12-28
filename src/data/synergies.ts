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
  {
    id: 'cobalt_eclipse',
    name: 'Cobalt Eclipse',
    icon: '🌑',
    color: '#60a5fa',
    requiredUpgrades: ['cobalt_needle', 'obsidian_tip'],
    effectTag: 'OVERCLOCK',
    bonusDescription: '+30% damage and +35% PERFECT crit multiplier on eclipse-grade cuts.',
    statBonuses: {
      damagePct: 0.3,
      critMult: 0.35,
    },
  },
  {
    id: 'maglev_storm',
    name: 'Maglev Storm',
    icon: '⛈️',
    color: '#22d3ee',
    requiredUpgrades: ['maglev_crossfader', 'storm_crossfade'],
    effectTag: 'EVOLUTION',
    bonusDescription: '+25% damage and +30% Groove gain from frictionless lightning dashes.',
    statBonuses: {
      damagePct: 0.25,
      grooveGainPct: 0.3,
    },
  },
  {
    id: 'crown_feedback',
    name: 'Crown Feedback Loop',
    icon: '👑',
    color: '#facc15',
    requiredUpgrades: ['crown_turntable', 'feedback_loop'],
    effectTag: 'SYMPHONY',
    bonusDescription: 'Summons +2 orbiting golden plates and extends attack reach by +20%.',
    statBonuses: {
      extraOrbitals: 2,
      rangePct: 0.2,
    },
  },
  {
    id: 'tectonic_velvet',
    name: 'Tectonic Velvet',
    icon: '🩸',
    color: '#fb7185',
    requiredUpgrades: ['tectonic_woofer', 'velvet_preamp'],
    effectTag: 'SUSTAIN',
    bonusDescription: '+8% lifesteal and +25% damage riding the warm sub-bass wave.',
    statBonuses: {
      lifestealPct: 0.08,
      damagePct: 0.25,
    },
  },
  {
    id: 'quartz_tempo_lock',
    name: 'Quartz Tempo Lock',
    icon: '⏱️',
    color: '#a78bfa',
    requiredUpgrades: ['quartz_metronome', 'airhorn_sample'],
    effectTag: 'RHYTHM',
    bonusDescription: '+30% Fever duration and +25% Groove gain while locked in the pocket.',
    statBonuses: {
      feverDurationPct: 0.3,
      grooveGainPct: 0.25,
    },
  },
  {
    id: 'boomerang_reach',
    name: 'Boomerang Reach',
    icon: '🪃',
    color: '#34d399',
    requiredUpgrades: ['boomerang_sweep', 'telescopic_arm'],
    effectTag: 'MOMENTUM',
    bonusDescription: '+30% attack reach and +15% damage across sweeping stage arcs.',
    statBonuses: {
      rangePct: 0.3,
      damagePct: 0.15,
    },
  },
  {
    id: 'flight_case_afterparty',
    name: 'Afterparty Bunker',
    icon: '🧳',
    color: '#f472b6',
    requiredUpgrades: ['flight_case_shell', 'energy_mint'],
    effectTag: 'RESILIENCE',
    bonusDescription: '+6% lifesteal and +20% Fever duration to outlast the encore.',
    statBonuses: {
      lifestealPct: 0.06,
      feverDurationPct: 0.2,
    },
  },
  {
    id: 'neodymium_air_step',
    name: 'Neodymium Air-Step',
    icon: '🧲',
    color: '#fb923c',
    requiredUpgrades: ['neodymium_horn', 'air_cushion_soles'],
    effectTag: 'OVERCLOCK',
    bonusDescription: '+20% Groove gain, +20% attack reach, and +15% damage in full stride.',
    statBonuses: {
      grooveGainPct: 0.2,
      rangePct: 0.2,
      damagePct: 0.15,
    },
  },
  {
    id: 'acetate_sapphire_cut',
    name: 'Acetate Sapphire Cut',
    icon: '🔹',
    color: '#f59e0b',
    requiredUpgrades: ['amber_needle', 'sapphire_stylus'],
    effectTag: 'OVERCLOCK',
    bonusDescription: '+30% damage and +40% PERFECT crit multiplier on fresh-cut masters.',
    statBonuses: {
      damagePct: 0.3,
      critMult: 0.4,
    },
  },
  {
    id: 'crescent_patchbay_arc',
    name: 'Crescent Patchbay',
    icon: '🌗',
    color: '#38bdf8',
    requiredUpgrades: ['crescent_arm', 'patchbay_whip'],
    effectTag: 'REACH',
    bonusDescription: '+32% attack reach and +18% damage sweeping across the stage.',
    statBonuses: {
      rangePct: 0.32,
      damagePct: 0.18,
    },
  },
  {
    id: 'optical_capacitor_surge',
    name: 'Optical Surge',
    icon: '🔦',
    color: '#22d3ee',
    requiredUpgrades: ['optical_fader', 'capacitor_slide'],
    effectTag: 'VELOCITY',
    bonusDescription: '+25% damage and +35% Groove gain on high-speed static dashes.',
    statBonuses: {
      damagePct: 0.25,
      grooveGainPct: 0.35,
    },
  },
  {
    id: 'minidisc_dub_echo',
    name: 'MiniDisc Dub Matrix',
    icon: '💽',
    color: '#a855f7',
    requiredUpgrades: ['mini_disc_ring', 'dub_siren_echo'],
    effectTag: 'EVOLUTION',
    bonusDescription: 'Summons +2 orbiting MiniDisc blades and boosts attack reach by +22%.',
    statBonuses: {
      extraOrbitals: 2,
      rangePct: 0.22,
    },
  },
  {
    id: 'gold_master_chorus',
    name: 'Gold Master Chorus',
    icon: '💿',
    color: '#facc15',
    requiredUpgrades: ['gold_cd_crown', 'analog_tape_chorus'],
    effectTag: 'ASCENDED',
    bonusDescription: 'Adds +2 golden orbital discs and +30% total attack damage.',
    statBonuses: {
      extraOrbitals: 2,
      damagePct: 0.3,
    },
  },
  {
    id: 'abyssal_overclock_drop',
    name: 'Abyssal Overclock',
    icon: '🥁',
    color: '#ef4444',
    requiredUpgrades: ['abyssal_kick_drum', 'overclock_stompbox'],
    effectTag: 'CATACLYSM',
    bonusDescription: '+42% damage, +32% Groove gain, and +30% longer Fever duration.',
    statBonuses: {
      damagePct: 0.42,
      grooveGainPct: 0.32,
      feverDurationPct: 0.3,
    },
  },
  {
    id: 'shock_tube_sanctuary',
    name: 'Shock-Tube Sanctuary',
    icon: '🕯️',
    color: '#10b981',
    requiredUpgrades: ['shock_mount_frame', 'tube_bleed_amp'],
    effectTag: 'SUSTAIN',
    bonusDescription: '+14% lifesteal and +28% Fever duration riding warm rack harmonics.',
    statBonuses: {
      lifestealPct: 0.14,
      feverDurationPct: 0.28,
    },
  },
  {
    id: 'crystal_clap_pocket',
    name: '33MHz Pocket Lock',
    icon: '💠',
    color: '#2dd4bf',
    requiredUpgrades: ['ps1_clock_crystal', 'crowd_clap_loop'],
    effectTag: 'CHRONO',
    bonusDescription: '+40% PERFECT crit mult, +30% Groove gain, and +25% Fever duration.',
    statBonuses: {
      critMult: 0.4,
      grooveGainPct: 0.3,
      feverDurationPct: 0.25,
    },
  },
];

export function findActiveSynergies(activeUpgrades: Record<string, number>): SynergyDefinition[] {
  return SYNERGIES.filter(
    ({ requiredUpgrades: [first, second] }) =>
      (activeUpgrades[first] ?? 0) > 0 && (activeUpgrades[second] ?? 0) > 0,
  );
}
