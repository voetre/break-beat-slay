import { CHARACTER_LIST } from '../data/characters';
import { META_UPGRADES } from '../data/metaShop';
import { TROPHIES, TROPHY_MAP, type TrophyDef } from '../data/trophies';
import type { RunSummary, SaveData } from '../types/game';
import { createDefaultCareerStats, type SaveManager } from './SaveManager';

type TrophyTest = (data: Readonly<SaveData>, run: RunSummary | null) => boolean;

const won = (run: RunSummary | null): run is RunSummary => !!run && run.victory;
const hasMut = (run: RunSummary | null, id: string): boolean => !!run?.mutators?.includes(id);

/** Unlock condition for each of the 48 trophies. */
const TESTS: Record<string, TrophyTest> = {
  first_blood: (d) => career(d).kills >= 1,
  crowd_control: (d) => career(d).kills >= 500,
  perfect_chain_25: (_d, r) => (r?.maxPerfectChain ?? 0) >= 25,
  perfect_chain_100: (_d, r) => (r?.maxPerfectChain ?? 0) >= 100,
  acid_survivor: (_d, r) => won(r) && r.subgenres.includes('acid'),
  genre_explorer_12: (d) => d.discoveredEnemies.length >= 12,
  genre_explorer_36: (d) => d.discoveredEnemies.length >= 36,
  boss_slayer_10: (d) => career(d).bossesDefeated >= 10,
  boss_slayer_50: (d) => career(d).bossesDefeated >= 50,
  sss_style_rank: (_d, r) => r?.peakStyleRank === 'SSS',
  fever_addict: (d) => career(d).fevers >= 15,
  synergy_alchemist: (_d, r) => (r?.synergies?.length ?? 0) >= 1,
  full_setlist: (d) => career(d).genresCleared.length >= 12,
  glass_victor: (_d, r) => won(r) && hasMut(r, 'glass_cannon'),
  mutator_maniac: (_d, r) => won(r) && (r.mutators?.length ?? 0) >= 3,
  deck_collector: (d) => (d.unlockedCharacters ?? []).filter((id) => CHARACTER_LIST.some((c) => c.id === id)).length >= CHARACTER_LIST.length,
  max_amp: (d) => META_UPGRADES.some((m) => (d.metaLevels?.[m.id] ?? 0) >= m.maxLevel),
  iron_metronome: (_d, r) => won(r) && hasMut(r, 'boss_rush') && hasMut(r, 'iron_beat') && r.score > 0,
  genres_explored_24: (d) => (d.discoveredGenres ?? []).length >= 24,
  genres_explored_48: (d) => (d.discoveredGenres ?? []).length >= 48,
  genres_explored_72: (d) => (d.discoveredGenres ?? []).length >= 72,
  bestiary_100: (d) => (d.discoveredEnemies ?? []).length >= 100,
  bestiary_250: (d) => (d.discoveredEnemies ?? []).length >= 250,
  bestiary_500: (d) => (d.discoveredEnemies ?? []).length >= 500,
  mosh_veteran_1000: (d) => career(d).kills >= 1000,
  boss_slayer_100: (d) => career(d).bossesDefeated >= 100,
  synergy_overdrive_5: (_d, r) => (r?.synergies?.length ?? 0) >= 5,
  sss_rank_victory: (_d, r) => won(r) && r.peakStyleRank === 'SSS',
  flawless_accuracy: (_d, r) => won(r) && r.accuracyPct >= 100,
  combo_king_200: (_d, r) => (r?.maxCombo ?? 0) >= 200,
  genres_explored_100: (d) => (d.discoveredGenres ?? []).length >= 100,
  bestiary_750: (d) => (d.discoveredEnemies ?? []).length >= 750,
  bestiary_1000: (d) => (d.discoveredEnemies ?? []).length >= 1000,
  mosh_god_2500: (d) => career(d).kills >= 2500,
  boss_emperor_250: (d) => career(d).bossesDefeated >= 250,
  century_legend: (d, r) => won(r) && ((d.unlockedTrophies ?? []).length >= 30 || r.score >= 100000),
  genres_explored_120: (d) => (d.discoveredGenres ?? []).length >= 120,
  bestiary_1200: (d) => (d.discoveredEnemies ?? []).length >= 1200,
  bestiary_1400: (d) => (d.discoveredEnemies ?? []).length >= 1400,
  class_collector_16: (d) => (d.unlockedCharacters ?? []).filter((id) => CHARACTER_LIST.some((c) => c.id === id)).length >= 16,
  boss_titan_500: (d) => career(d).bossesDefeated >= 500,
  sound_deity: (d, r) => won(r) && ((d.discoveredGenres ?? []).length >= 120 || (d.discoveredEnemies ?? []).length >= 1200),
  parry_first: (_d, r) => (r?.parries ?? 0) >= 1,
  parry_master: (_d, r) => (r?.parries ?? 0) >= 5,
  genres_explored_140: (d) => (d.discoveredGenres ?? []).length >= 140,
  bestiary_1600: (d) => (d.discoveredEnemies ?? []).length >= 1600,
  tour_champion_20: (d) => career(d).victories >= 20,
  immortal_rhythm: (_d, r) => (r?.maxCombo ?? 0) >= 250,
};

function career(d: Readonly<SaveData>) {
  return d.careerStats ?? createDefaultCareerStats();
}

/** Returns the ids of trophies whose conditions are met but which aren't unlocked yet. */
export function evaluateTrophies(data: Readonly<SaveData>, run: RunSummary | null = null): string[] {
  const owned = new Set(data.unlockedTrophies ?? []);
  return TROPHIES.filter((t) => !owned.has(t.id) && TESTS[t.id]?.(data, run)).map((t) => t.id);
}

/** Evaluates and unlocks newly-earned trophies (granting their credit rewards). */
export function awardTrophies(save: SaveManager, run: RunSummary | null = null): TrophyDef[] {
  const earned: TrophyDef[] = [];
  for (const id of evaluateTrophies(save.getData(), run)) {
    if (save.unlockTrophy(id)) earned.push(TROPHY_MAP[id]);
  }
  return earned;
}
