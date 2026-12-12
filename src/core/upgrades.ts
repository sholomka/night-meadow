import { FIRE_RING } from './config';
import type { GameState } from './types';

export type UpgradeId =
  | 'damage'
  | 'fireRate'
  | 'multishot'
  | 'pierce'
  | 'orbit'
  | 'speed'
  | 'heart'
  | 'magnet'
  | 'regen'
  | 'lightning'
  | 'fireRing';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  /** Сколько раз можно взять. Без ограничения, если не указано. */
  maxLevel?: number;
  apply(state: GameState): void;
}

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  damage: {
    id: 'damage',
    name: 'Searing Spark',
    description: 'Projectile damage +30%',
    apply: (s) => { s.stats.damage *= 1.3; },
  },
  fireRate: {
    id: 'fireRate',
    name: 'Quick Hands',
    description: 'Fire 20% faster',
    maxLevel: 8,
    apply: (s) => { s.stats.cooldown *= 0.8; },
  },
  multishot: {
    id: 'multishot',
    name: 'Double Cast',
    description: '+1 projectile per shot',
    maxLevel: 5,
    apply: (s) => { s.stats.projectiles += 1; },
  },
  pierce: {
    id: 'pierce',
    name: 'Piercing Ray',
    description: 'Projectiles pierce one more enemy',
    maxLevel: 4,
    apply: (s) => { s.stats.pierce += 1; },
  },
  orbit: {
    id: 'orbit',
    name: 'Lunar Blades',
    description: '+1 blade orbits around you',
    maxLevel: 6,
    apply: (s) => { s.stats.orbitBlades += 1; },
  },
  speed: {
    id: 'speed',
    name: 'Light Boots',
    description: 'Move speed +12%',
    maxLevel: 5,
    apply: (s) => { s.player.speed *= 1.12; },
  },
  heart: {
    id: 'heart',
    name: 'Stout Heart',
    description: 'Max health +25 and heal 25',
    apply: (s) => {
      s.player.maxHp += 25;
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + 25);
    },
  },
  magnet: {
    id: 'magnet',
    name: 'Magnet',
    description: 'Pull crystals from farther away',
    maxLevel: 4,
    apply: (s) => { s.stats.magnet *= 1.6; },
  },
  regen: {
    id: 'regen',
    name: 'Dew',
    description: 'Regenerate 1 health per second',
    maxLevel: 5,
    apply: (s) => { s.stats.regen += 1; },
  },
  lightning: {
    id: 'lightning',
    name: 'Chain Lightning',
    description: 'A bolt jumps between enemies. Each level adds targets and damage',
    maxLevel: 5,
    apply: (s) => { s.stats.lightningLevel += 1; },
  },
  fireRing: {
    id: 'fireRing',
    name: 'Fire Ring',
    description: 'A wave of fire knocks enemies back. Levels raise damage, radius and wave rate.',
    maxLevel: FIRE_RING.levels.length,
    apply: (s) => { s.stats.fireRingLevel += 1; },
  },
};

export const ALL_UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

/** Улучшения, которые ещё не достигли своего предела. */
export function availableUpgrades(state: GameState): UpgradeId[] {
  return ALL_UPGRADE_IDS.filter((id) => {
    const max = UPGRADES[id].maxLevel;
    return max === undefined || (state.upgradeLevels[id] ?? 0) < max;
  });
}

/** Случайный набор разных улучшений для выбора. */
export function rollUpgradeChoices(state: GameState, count = 3): UpgradeId[] {
  return state.rng.shuffle(availableUpgrades(state)).slice(0, count);
}
