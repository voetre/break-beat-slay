import type { EnemyDefinition, ParentGenreId } from '../types/game';
import { BATCH1_ENEMIES } from './enemies/batch1';
import { BATCH2_ENEMIES } from './enemies/batch2';
import { BATCH3_ENEMIES } from './enemies/batch3';
import { BATCH4_ENEMIES } from './enemies/batch4';
import { BATCH5_ENEMIES } from './enemies/batch5';
import { BATCH6_ENEMIES } from './enemies/batch6';
import { BATCH7_ENEMIES } from './enemies/batch7';
import { BATCH8_ENEMIES } from './enemies/batch8';
import { BATCH9_ENEMIES } from './enemies/batch9';
import { BATCH10_ENEMIES } from './enemies/batch10';

export const ENEMIES: EnemyDefinition[] = [
  ...BATCH1_ENEMIES,
  ...BATCH2_ENEMIES,
  ...BATCH3_ENEMIES,
  ...BATCH4_ENEMIES,
  ...BATCH5_ENEMIES,
  ...BATCH6_ENEMIES,
  ...BATCH7_ENEMIES,
  ...BATCH8_ENEMIES,
  ...BATCH9_ENEMIES,
  ...BATCH10_ENEMIES,
];

const GENRE_IDS: ParentGenreId[] = [
  'electronic',
  'rock',
  'metal',
  'hiphop',
  'pop',
  'jazz',
  'classical',
  'funk',
  'reggae',
  'punk',
  'folk',
  'ambient',
  'rnb',
  'blues',
  'country',
  'latin',
  'afrobeat',
  'jpop',
  'kpop',
  'synthwave',
  'lofi',
  'industrial',
  'goth',
  'grunge',
  'prog',
  'ska',
  'disco',
  'house',
  'techno',
  'dnb',
  'dubstep',
  'trance',
  'chiptune',
  'celtic',
  'bossa',
  'world',
  'soul',
  'gospel',
  'opera',
  'swing',
  'surf',
  'emo',
  'shoegaze',
  'vaporwave',
  'hyperpop',
  'hardcore',
  'flamenco',
  'enka',
  'psychedelic',
  'postpunk',
  'numetal',
  'trap',
  'phonk',
  'breakbeat',
  'garage',
  'hardstyle',
  'dungeon',
  'soundtrack',
  'tango',
  'polka',
  'bluegrass',
  'dub',
  'grime',
  'eurobeat',
  'citypop',
  'baroque',
  'deathmetal',
  'blackmetal',
  'doommetal',
  'drill',
  'ambient_dnb',
  'klezmer',
  'glam',
  'krautrock',
  'mathrock',
  'postrock',
  'stoner',
  'idm',
  'boogie',
  'calypso',
  'salsa',
  'mariachi',
  'ragtime',
  'gregorian',
  'dreampop',
  'chillwave',
  'darksynth',
  'french_house',
  'deep_house',
  'psytrance',
  'neurofunk',
  'footwork',
  'electroswing',
  'neoclassical',
  'acid_jazz',
  'reggaeton',
  'dancehall',
  'gamelan',
  'tuareg',
  'choral',
];

function groupByGenre(isBoss: boolean): Record<ParentGenreId, EnemyDefinition[]> {
  const result = {} as Record<ParentGenreId, EnemyDefinition[]>;
  for (const g of GENRE_IDS) {
    result[g] = ENEMIES.filter((e) => e.genreId === g && e.isBoss === isBoss);
  }
  return result;
}

export const ENEMIES_BY_GENRE: Record<ParentGenreId, EnemyDefinition[]> = groupByGenre(false);

export const BOSSES_BY_GENRE: Record<ParentGenreId, EnemyDefinition[]> = groupByGenre(true);

export const ENEMY_MAP: Record<string, EnemyDefinition> = ENEMIES.reduce(
  (acc, enemy) => {
    acc[enemy.id] = enemy;
    return acc;
  },
  {} as Record<string, EnemyDefinition>,
);
