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
    name: 'Жгучая искра',
    description: 'Урон снарядов +30%',
    apply: (s) => { s.stats.damage *= 1.3; },
  },
  fireRate: {
    id: 'fireRate',
    name: 'Быстрые руки',
    description: 'Стрельба чаще на 20%',
    maxLevel: 8,
    apply: (s) => { s.stats.cooldown *= 0.8; },
  },
  multishot: {
    id: 'multishot',
    name: 'Двойное заклинание',
    description: '+1 снаряд за выстрел',
    maxLevel: 5,
    apply: (s) => { s.stats.projectiles += 1; },
  },
  pierce: {
    id: 'pierce',
    name: 'Пронзающий луч',
    description: 'Снаряд пробивает ещё одного врага',
    maxLevel: 4,
    apply: (s) => { s.stats.pierce += 1; },
  },
  orbit: {
    id: 'orbit',
    name: 'Лунные клинки',
    description: '+1 клинок кружит вокруг вас',
    maxLevel: 6,
    apply: (s) => { s.stats.orbitBlades += 1; },
  },
  speed: {
    id: 'speed',
    name: 'Лёгкие сапоги',
    description: 'Скорость бега +12%',
    maxLevel: 5,
    apply: (s) => { s.player.speed *= 1.12; },
  },
  heart: {
    id: 'heart',
    name: 'Крепкое сердце',
    description: 'Макс. здоровье +25 и лечение на 25',
    apply: (s) => {
      s.player.maxHp += 25;
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + 25);
    },
  },
  magnet: {
    id: 'magnet',
    name: 'Магнит',
    description: 'Кристаллы притягиваются издалека',
    maxLevel: 4,
    apply: (s) => { s.stats.magnet *= 1.6; },
  },
  regen: {
    id: 'regen',
    name: 'Роса',
    description: 'Восстановление 1 здоровья в секунду',
    maxLevel: 5,
    apply: (s) => { s.stats.regen += 1; },
  },
  lightning: {
    id: 'lightning',
    name: 'Цепная молния',
    description: 'Разряд перескакивает между врагами. Каждый уровень — больше целей и урона',
    maxLevel: 5,
    apply: (s) => { s.stats.lightningLevel += 1; },
  },
  fireRing: {
    id: 'fireRing',
    name: 'Огненный круг',
    description: 'Волна огня отбрасывает врагов. С уровнем растут урон, радиус и частота волн.',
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
