/**
 * Все числа баланса живут здесь. Меняете сложность — меняйте этот файл,
 * а не системы.
 */
import type { ChapterId } from './campaign';
import type { EnemyKind, Stats } from './types';

export const ULTIMATE_CHARGE = { initial: 0.4, seconds: 25, perKill: 0.005 } as const;

export const SOVEREIGN = {
  robotOffset: 21, hoverHeight: 13, bob: 2, frequency: 3,
  cooldown: 1.4, stagger: 0.7, damageMultiplier: 0.6,
  lightningFalloff: 1,
} as const;

export const ULTIMATE_POWER = {
  mage: { radius: 280, damage: 36 },
  warden: { radius: 220, damage: 16, repel: 120 },
  seer: { radius: 240, damage: 12, heal: 25 },
  sovereign: { radius: 290, damage: 24, pull: 145, innerRadius: 60 },
  knight: { radius: 260, damage: 18, frostDuration: 4 },
} as const;

export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  xp: number;
  color: string;
  ignoresCrowd?: boolean;
  persistsOffscreen?: boolean;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  slime: { name: 'Slimeling', hp: 3, speed: 55, radius: 13, damage: 8, xp: 1, color: '#7bd35b' },
  bat: { name: 'Night Bat', hp: 2, speed: 105, radius: 10, damage: 6, xp: 1, color: '#a77be0' },
  golem: { name: 'Grave Golem', hp: 22, speed: 38, radius: 22, damage: 18, xp: 6, color: '#8d9aa3' },
  ghost: {
    name: 'Faceless', hp: 5, speed: 80, radius: 12, damage: 10, xp: 3, color: '#c9e8ff',
    ignoresCrowd: true,
  },
  boss: {
    name: 'Meadow Warden', hp: 220, speed: 128, radius: 32, damage: 22, xp: 30, color: '#caa23e',
    ignoresCrowd: true,
    persistsOffscreen: true,
  },
  // Враги своих локаций. Обходятся общими правилами движения: отличаются только характеристиками.
  /** Поляна: ходячая поганка, чуть быстрее слизня. */
  rotcap: { name: 'Rotcap', hp: 4, speed: 64, radius: 12, damage: 8, xp: 2, color: '#c0604a' },
  /** Топь: приземистый болотный хищник, крепкий и медленный. */
  lurker: { name: 'Bog Lurker', hp: 10, speed: 46, radius: 16, damage: 12, xp: 3, color: '#4f8a62' },
  /** Руины: каменная горгулья, крепкая и быстрая. */
  gargoyle: { name: 'Stone Gargoyle', hp: 12, speed: 82, radius: 14, damage: 12, xp: 4, color: '#a89c84' },
  /** Горы: ледяной дух, проходит сквозь толпу, как призрак. */
  wraith: {
    name: 'Frost Wraith', hp: 6, speed: 94, radius: 12, damage: 10, xp: 3, color: '#a8e0ff',
    ignoresCrowd: true,
  },
  /** Горы: ледяной голем, самый крепкий из обычных врагов. */
  iceGolem: { name: 'Ice Golem', hp: 30, speed: 34, radius: 24, damage: 20, xp: 8, color: '#8fc4e0' },
};

/** Имя босса на баннере появления и в итогах: у каждой локации свой хозяин. */
export const BOSS_NAMES: Record<ChapterId, string> = {
  meadow: 'Meadow Warden',
  marsh: 'Mother of the Bog',
  ruins: 'The Stone King',
  peaks: 'Heart of Winter',
};

// Повторы задают вес. После старта к основному составу добавляются подкрепления.
type Regular = Exclude<EnemyKind, 'boss'>;
type Encounter = {
  pool: readonly Regular[];
  reinforcements: readonly Regular[];
  // Координаты в строю относительно героя: вперёд и вбок, в шагах строя.
  squad: readonly [Regular, number, number][];
};

export const FORMATION = { distance: 300, spacing: 56 } as const;

export const ENCOUNTERS: Record<import('./levels').BaseLevelId, Encounter> = {
  'meadow-1': {
    pool: ['slime', 'slime', 'slime', 'rotcap', 'bat'],
    reinforcements: ['rotcap', 'bat'],
    squad: [['slime', 0, -1], ['rotcap', 0, 1]],
  },
  'meadow-2': {
    pool: ['bat', 'bat', 'bat', 'slime', 'rotcap'],
    reinforcements: ['bat', 'ghost'],
    squad: [['bat', 1, -1], ['bat', 0, 0], ['bat', 1, 1]],
  },
  'meadow-3': {
    pool: ['rotcap', 'rotcap', 'slime', 'bat', 'ghost'],
    reinforcements: ['golem', 'slime'],
    squad: [['rotcap', 0, -1], ['golem', 1, 0], ['rotcap', 0, 1]],
  },
  'marsh-1': {
    pool: ['slime', 'slime', 'lurker', 'lurker', 'bat'],
    reinforcements: ['ghost', 'slime'],
    squad: [['lurker', 0, 0], ['slime', 1, 1], ['slime', 2, 2]],
  },
  'marsh-2': {
    pool: ['ghost', 'ghost', 'bat', 'slime', 'lurker'],
    reinforcements: ['ghost', 'lurker'],
    squad: [['ghost', 0, -2], ['lurker', 1, 0], ['ghost', 2, 2]],
  },
  'marsh-3': {
    pool: ['lurker', 'lurker', 'ghost', 'slime', 'bat', 'bat'],
    reinforcements: ['golem', 'ghost'],
    squad: [['lurker', 0, -1], ['lurker', 0, 1], ['ghost', 1, -2], ['ghost', 1, 2]],
  },
  'ruins-1': {
    pool: ['slime', 'slime', 'gargoyle', 'bat', 'bat', 'golem'],
    reinforcements: ['gargoyle', 'slime'],
    squad: [['gargoyle', 0, -2], ['golem', 0, 0], ['gargoyle', 0, 2]],
  },
  'ruins-2': {
    pool: ['gargoyle', 'ghost', 'ghost', 'slime', 'bat', 'bat'],
    reinforcements: ['gargoyle', 'golem'],
    squad: [['gargoyle', 0, -1], ['ghost', 1, -1], ['gargoyle', 0, 1], ['ghost', 1, 1]],
  },
  'ruins-3': {
    pool: ['gargoyle', 'gargoyle', 'golem', 'slime', 'bat', 'bat', 'ghost'],
    reinforcements: ['golem', 'slime', 'ghost'],
    squad: [['golem', 0, 0], ['gargoyle', 1, -1], ['gargoyle', 1, 1], ['ghost', 2, 0]],
  },
  'peaks-1': {
    pool: ['wraith', 'bat', 'slime', 'slime', 'bat', 'iceGolem'],
    reinforcements: ['wraith', 'ghost'],
    squad: [['iceGolem', 0, -2], ['wraith', 1, 1], ['wraith', 1, 2]],
  },
  'peaks-2': {
    pool: ['wraith', 'wraith', 'bat', 'ghost', 'ghost', 'slime'],
    reinforcements: ['iceGolem', 'wraith'],
    squad: [['bat', 0, -2], ['wraith', 1, -1], ['wraith', 2, 1], ['bat', 0, 2]],
  },
  'peaks-3': {
    pool: ['iceGolem', 'wraith', 'wraith', 'bat', 'bat', 'slime', 'ghost'],
    reinforcements: ['iceGolem', 'wraith', 'bat'],
    squad: [['wraith', 0, -2], ['iceGolem', 1, 0], ['wraith', 0, 2], ['ghost', 2, 0]],
  },
};

export const SENTINELS = {
  'meadow-1': { name: 'Thorn Stag', hp: 120, cooldown: 3.4, angles: [-0.38, 0.38], speed: 115 },
  'meadow-2': { name: 'Nightwing', hp: 150, cooldown: 3.1, angles: [-0.5, 0, 0.5], speed: 125 },
  'marsh-1': { name: 'Mire Colossus', hp: 190, cooldown: 3.8, angles: [-0.65, 0, 0.65], speed: 110 },
  'marsh-2': { name: 'Lantern Witch', hp: 205, cooldown: 3.6, angles: [-0.55, -0.2, 0.2, 0.55], speed: 120 },
  'ruins-1': { name: 'Gate Sentinel', hp: 230, cooldown: 3.5, angles: [-0.45, -0.12, 0.12, 0.45], speed: 135 },
  'ruins-2': { name: 'Sphinx', hp: 245, cooldown: 3.9, angles: [-0.75, -0.28, 0, 0.28, 0.75], speed: 130 },
  'peaks-1': { name: 'Glacier Wolf', hp: 275, cooldown: 3, angles: [-0.22, 0, 0.22], speed: 155 },
  'peaks-2': { name: 'Storm Raven', hp: 295, cooldown: 3.6, angles: [-0.6, -0.3, 0, 0.3, 0.6], speed: 160 },
} as const;

export const BOSS = {
  spawnOffset: 80,
  /** Задержка перед первым выстрелом после появления. */
  firstShotDelay: 1.2,
  projectileLife: 4,
  projectileRadius: 8,
  projectileDamage: 12,
  enrageHpFraction: 0.5,
  enrageCooldownMultiplier: 0.65,
  reinforcementRate: 0.55,
} as const;

export const BOSS_BY_CHAPTER = {
  meadow: { hp: 180, cooldown: 2.6, angles: [0], speed: 150 },
  marsh: { hp: 220, cooldown: 3.2, angles: [-0.18, 0.18], speed: 135 },
  ruins: { hp: 260, cooldown: 3.8, angles: [-0.35, 0, 0.35], speed: 125 },
  peaks: { hp: 320, cooldown: 3.4, angles: [-0.24, -0.08, 0.08, 0.24], speed: 175 },
} as const;

export const GHOST_MOVEMENT = {
  lateralSpeed: 50,
  angularFrequency: 5,
} as const;

export const PLAYER_START = {
  hp: 100,
  speed: 150,
  xpToNext: 5,
  radius: 12,
} as const;

export const FROST_PULSE = {
  radius: 180,
  interval: 4,
  duration: 1.5,
  extraSeconds: 0.5,
  speedMultiplier: 0.5,
} as const;

export const MAGIC = { mana:100, perRank:2, regen:5, crit:.08 };
export const SPELLS = [
  { name:'Ember Lance', cost:16, cooldown:2, radius:22, range:420, power:3 },
  { name:'Frost Nova', cost:24, cooldown:6, radius:165, slow:3, power:1.6 },
  { name:'Chain Storm', cost:32, cooldown:5, radius:270, jump:155, targets:6, power:2.4 },
  { name:'Lifebloom', cost:38, cooldown:14, radius:60, heal:.25 },
] as const;

export const STATS_START: Readonly<Stats> = {
  // Слизень первой минуты умирает с двух попаданий, а не с трёх: иначе толпа растёт быстрее, чем маг убивает.
  damage: 3,
  cooldown: 0.7,
  projectiles: 1,
  pierce: 0,
  orbitBlades: 0,
  // Радиус притяжения кристаллов: на бегу от толпы герой должен собирать опыт без возвратов.
  magnet: 140,
  regen: 0,
  lightningLevel: 0,
  frostDuration: 0,
  fireRingLevel: 0,
  critChance: 0,
};

export const BALANCE = {
  projectileSpeed: 420,
  projectileLife: 1.4,
  projectileRadius: 5,
  /** Угол между снарядами одного залпа, радианы. */
  projectileSpread: 0.18,
  orbitRadius: 62,
  /** Радиан в секунду. */
  orbitSpeed: 3,
  orbitBladeRadius: 9,
  orbitHitCooldown: 0.3,
  orbitDamageMul: 0.8,
  contactInvuln: 0.5,
  gemPickupRadius: 16,
  gemMagnetSpeed: 360,
  /** Наибольший шаг симуляции: защищает от «телепортов» после зависания вкладки. */
  maxDt: 0.05,
  firstSpawnDelay: 0.5,
  enemySpawnPadding: 40,
  enemyDespawnViewScale: 1.5,
  enemyDespawnExtraY: 200,
} as const;

/** Общий шаг симуляции ежедневного испытания для любой частоты кадров. */
export const DAILY_STEP = 1 / 60;

/**
 * Журнал ввода Daily. Поднимайте version при любой правке, которая меняет ход симуляции
 * (баланс, порядок систем, расход случайных чисел): старые записи тогда просто не загрузятся.
 */
export const REPLAY = {
  // Погодные события меняют расход случайных чисел и ход симуляции Daily.
  version: 2,
  /** Делений на единицу оси движения. */
  axisSteps: 100,
  /** Предел журнала: 30 минут забега. */
  maxSteps: 30 * 60 * 60,
} as const;

/** Усиление Лунных клинков после эволюции. */
export const LUNAR_EVOLUTION = {
  bladeRadiusMultiplier: 1.5,
  damageMultiplier: 1.5,
} as const;

/**
 * Связки «оружие + улучшение»: см. systems/synergy.ts. Второй уровень пассивного улучшения
 * собирается к середине забега; максимум остаётся условием эволюций.
 */
export const SYNERGY = {
  moonTrail: {
    passiveLevel: 2,
    /** Как часто каждый клинок оставляет образ, секунды. */
    interval: 0.2,
    life: 0.6,
    radius: 12,
    /** Доля обычного урона клинка. */
    damageShare: 0.4,
  },
  stormLock: { passiveLevel: 2, /** Секунды. */ stun: 0.6, eliteStun: 0.3 },
  emberDew: { passiveLevel: 2, healPerHit: 1, /** Предел лечения за одну волну. */ maxPerWave: 6 },
} as const;

/** Пауза между появлениями врагов: со временем короче. */
export const spawnInterval = (t: number): number => Math.max(0.25, 0.85 - t / 500);

const WAVE = { period: 60, rushAt: 40, warning: 5, ramp: 5, recovery: 12, fullPowerAt: 210 };

/** Последние 20 секунд минуты — натиск, затем передышка для сбора кристаллов. */
export function wavePace(time: number) {
  const second = time % WAVE.period;
  if (time >= WAVE.period && second < WAVE.recovery) {
    return { phase: 'recovery', spawnRate: 0.45, speed: 1, seconds: Math.ceil(WAVE.recovery - second) };
  }
  const untilRush = WAVE.rushAt - second;
  if (untilRush > 0) {
    return { phase: untilRush <= WAVE.warning ? 'warning' : 'normal', spawnRate: 1, speed: 1, seconds: Math.ceil(untilRush) };
  }
  const strength = Math.min(1, -untilRush / WAVE.ramp) * Math.min(1, (time + 30) / (WAVE.fullPowerAt + 30));
  return { phase: 'rush', spawnRate: 1 + 0.5 * strength, speed: 1 + 0.5 * strength, seconds: Math.ceil(WAVE.period - second) };
}

/** Вероятность, что вместе с врагом появится ещё один. */
export const extraSpawnChance = (t: number): number => (t > 30 ? 0.3 : 0);

/** Враги со временем становятся крепче. */
export const enemyHpMultiplier = (t: number): number => 1 + t / 900;

/** Кто может появиться в момент t. Повтор в массиве увеличивает шанс. */
export function enemyPool(t: number): EnemyKind[] {
  const pool: EnemyKind[] = ['slime', 'slime', 'bat'];
  if (t > 40) pool.push('bat', 'bat');
  if (t > 60) pool.push('golem');
  if (t > 90) pool.push('ghost');
  if (t > 120) pool.push('golem', 'golem');
  if (t >= 180) pool.push('ghost', 'ghost');
  return pool;
}

export const nextXpRequirement = (current: number): number => Math.round(current * 1.35 + 3);

/**
 * Цепная молния. Массивы по уровню оружия: индекс 0 — оружия нет.
 */
export const LIGHTNING = {
  /** Пауза между ударами, секунды. */
  cooldown: [0, 2.2, 2.0, 1.8, 1.6, 1.4],
  /** Сколько врагов задевает одна молния. */
  targets: [0, 3, 4, 5, 6, 7],
  /** Урон по первой цели. */
  damage: [0, 4, 5, 6, 7, 8],
  /** Каждый следующий перескок наносит такую долю урона предыдущего. */
  damageFalloff: 0.8,
  /** Как далеко от героя может быть первая цель, пиксели. */
  radius: 260,
  /** Как далеко молния перескакивает от предыдущей цели, пиксели. */
  jumpRadius: 140,
} as const;

/** Награды за забег и постоянные улучшения в лавке. */
export const META_BALANCE = {
  secondsPerGold: 60,
  upgrades: {
    heart: { name: 'Fortitude', maxLevel: 4, baseCost: 12, hpPerLevel: 10 },
    speed: { name: 'Agility', maxLevel: 3, baseCost: 18, speedPerLevel: 0.05 },
  },
} as const;

/**
 * Дерево мета-талантов за золото забегов (systems/meta.ts). Уровней у таланта столько,
 * сколько цен в `costs`; `requires` — какие таланты и каких уровней нужны для покупки.
 * Полный забег приносит 400–2000 монет: первая покупка доступна сразу, всё дерево — не сразу.
 */
export const META_TALENTS = {
  branches: { arsenal: 'Arsenal', insight: 'Insight', fortune: 'Fortune' },
  talents: {
    whetstone: { branch: 'arsenal', name: 'Whetstone', description: '+5% damage per level',
      costs: [300, 600, 900], requires: {} },
    kindled: { branch: 'arsenal', name: 'Kindled Weapon',
      description: 'Start with a bonus weapon level: Mage pierce, Warden blade, Seer lightning, Knight damage',
      costs: [1500], requires: { whetstone: 2 } },
    lodestone: { branch: 'insight', name: 'Lodestone', description: 'Crystals fly 30% faster and from 10% farther per level',
      costs: [250, 500], requires: {} },
    foresight: { branch: 'insight', name: 'Foresight', description: 'Start every run with one free upgrade choice',
      costs: [1200], requires: { lodestone: 1 } },
    lore: { branch: 'insight', name: 'Moonlit Lore', description: 'Weapon synergies need one less passive level',
      costs: [2000], requires: { foresight: 1, kindled: 1 } },
    scavenger: { branch: 'fortune', name: 'Scavenger', description: '+10% gold from runs per level',
      costs: [400, 800, 1200], requires: {} },
    secondWind: { branch: 'fortune', name: 'Second Wind', description: '25% chance per level to rise once after a fatal hit',
      costs: [1200, 2400], requires: { scavenger: 1 } },
  },
  effects: {
    damagePerLevel: 0.05,
    magnetPerLevel: 0.1,
    pullSpeedPerLevel: 0.3,
    /** Проценты: целые числа, чтобы золото считалось без погрешностей. */
    goldPercentPerLevel: 10,
    reviveChancePerLevel: 0.25,
    /** Доля максимального здоровья и секунды неуязвимости после воскрешения. */
    reviveHpShare: 0.4,
    reviveInvuln: 2.5,
    synergyDiscount: 1,
    startingWeapon: { mage: 'pierce', warden: 'orbit', seer: 'lightning', knight: 'damage', sovereign: 'lightning' },
  },
} as const;

/** Длина забега, секунды: продержался столько — наступает рассвет и победа. */
export const RUN_LENGTH = 600;

export const ENDLESS = {
  spawnIntervalStart: 0.22,
  spawnIntervalMin: 0.11,
  hpBonus: 1.8,
  eliteChanceStart: 0.025,
  eliteChanceMax: 0.10,
  waveInterval: 30,
  waveSize: 10,
  maxEnemies: 240,
  firstBossAt: 60,
  bossIntervalStart: 90,
  bossIntervalMin: 45,
  bossHpMultiplier: 3,
} as const;

export function endlessDifficulty(elapsed: number) {
  // Половина прироста достигается на шестой минуте, затем рост замедляется.
  const ramp = elapsed / (elapsed + 360);
  return {
    spawnInterval: ENDLESS.spawnIntervalStart - (ENDLESS.spawnIntervalStart - ENDLESS.spawnIntervalMin) * ramp,
    hpMultiplier: 1 + ENDLESS.hpBonus * ramp,
    eliteChance: ENDLESS.eliteChanceStart + (ENDLESS.eliteChanceMax - ENDLESS.eliteChanceStart) * ramp,
    bossInterval: ENDLESS.bossIntervalStart - (ENDLESS.bossIntervalStart - ENDLESS.bossIntervalMin) * ramp,
  };
}

export const CAMPAIGN_HP_PER_CHAPTER = 5;

/**
 * Враги, которые встречаются только в своей локации: подмешиваются к общему пулу.
 * Задача графики локаций добавляет сюда новых врагов, задача уровней — подмешивает их в спавн.
 */
export const CHAPTER_ENEMIES: Record<ChapterId, readonly EnemyKind[]> = {
  meadow: ['rotcap'],
  marsh: ['lurker'],
  ruins: ['gargoyle'],
  peaks: ['wraith', 'iceGolem'],
};

export const CHAPTER_WAVES = {
  peaks: { interval: 32, count: 8, spacing: 48 },
  marsh: { interval: 35, ghosts: 8 },
  ruins: { interval: 45, golemsPerSide: 3, spacing: 55 },
} as const;

/**
 * Отбрасывание выжившего врага от попадания: одинаково для снаряда, клинка и молнии.
 */
export const KNOCKBACK = {
  heavyThreshold: 4,
  bonusPerDamage: 14,
  maxBonus: 105,
  bossResponse: .36,
  eliteResponse: .75,
  /** Импульс от одного попадания, пикселей в секунду. */
  impulse: 260,
  /** Потолок скорости отбрасывания: серия попаданий не разгоняет врага бесконечно. */
  maxSpeed: 420,
  /** Скорость затухания импульса, 1/секунда (экспоненциальное затухание). */
  decayRate: 9,
  /** Порог скорости, после которого эффект считается завершённым. */
  stopSpeed: 4,
} as const;

export const FIRE_RING = {
  levels: [
    { damage: 3, radius: 78, cooldown: 5.2 },
    { damage: 4, radius: 88, cooldown: 4.9 },
    { damage: 5, radius: 98, cooldown: 4.6 },
    { damage: 6, radius: 108, cooldown: 4.3 },
    { damage: 8, radius: 120, cooldown: 4.0 },
  ],
  speed: 240,
  width: 10,
  burnDuration: 2,
  burnInterval: 0.5,
  burnDamage: 2,
  burnHalfWidth: 10,
} as const;

/** Элитные враги: изредка обычный враг появляется усиленным и роняет сундук. */
export const ELITE = {
  /** С какой секунды возможны элиты. */
  startTime: 90,
  /** Шанс элиты на каждое появление врага (их около 5–10 в секунду, поэтому шанс мал): старт и рост в секунду. */
  baseChance: 0.002,
  chancePerSecond: 0.000006,
  maxChance: 0.005,
  hpMultiplier: 4,
  radiusMultiplier: 1.5,
  /** Элита быстрее своего вида, не теряется в толпе и не исчезает за экраном: сундук должен доходить до игрока. */
  speedMultiplier: 1.3,
  xpMultiplier: 5,
  chestPickupRadius: 26,
  /** С какого расстояния сундук сам летит к герою и с какой скоростью. */
  chestMagnetRadius: 320,
  chestMagnetSpeed: 300,
  /** Лечение, если все улучшения на максимуме, доля максимального здоровья. */
  chestHealFraction: 0.4,
} as const;

/** Роевые налёты летучих мышей. */
export const SWARM = {
  firstAt: 60,
  interval: 60,
  /** Случайный сдвиг времени вылета, секунды в обе стороны. */
  jitter: 6,
  /** За сколько секунд до вылета показывается предупреждение. */
  warningLead: 3,
  count: 22,
  speed: 230,
  /** Ширина полосы, поперёк которой выстроены мыши, пиксели. */
  bandWidth: 220,
  /** Растяжка стаи вдоль полёта, пиксели. */
  depth: 180,
  /** Насколько полоса может сместиться от героя, доля половины экрана. */
  maxOffsetFraction: 0.35,
  xpMultiplier: 3,
  /** После этой секунды новые рои не вылетают: в конце забега не мешают рассвету. */
  lastAt: 560,
} as const;

/** Погодные события ночи: туман, кровавая луна, метеоритный дождь. См. systems/weather.ts. */
export const WEATHER = {
  /** Первое событие возможно не раньше этой секунды. */
  firstAt: 45,
  /** Средняя пауза после окончания события, секунды. */
  clearInterval: 110,
  /** Случайный сдвиг промежутка в обе стороны, секунды. */
  jitter: 20,
  /** Длительность события: минимум и максимум, секунды. */
  durationMin: 30,
  durationMax: 60,
  /** Позже этой секунды новые события не начинаются: к рассвету ночь уже ясна. */
  lastAt: 480,
  /** Туман: сниженная видимость — плотность пелены и виньетки, 0..1. */
  fog: {
    tintAlpha: 0.34,
    vignetteAlpha: 0.55,
    /** Насколько туман сжимает круг света героя, доля. */
    lightShrink: 0.35,
  },
  /** Кровавая луна: враги быстрее, кристаллы дают больше опыта. */
  bloodMoon: {
    /** Множитель скорости врагов. */
    speedMultiplier: 1.35,
    /** Множитель ценности выпавших кристаллов опыта. */
    gemMultiplier: 1.5,
  },
  /** Метеоритный дождь: опасные зоны и сундук на месте первого удара. */
  meteor: {
    /** Интервал между ударами во время дождя, секунды. */
    strikeInterval: 4,
    /** Случайный сдвиг интервала в обе стороны, секунды. */
    strikeJitter: 1.5,
    /** Время от телеграфа до удара, секунды. */
    telegraph: 1.6,
    /** Радиус круга удара, пиксели. */
    radius: 70,
    /** Максимальное удаление точки удара от героя, пиксели. */
    maxOffset: 260,
    /** Урон при попадании по герою. */
    damage: 18,
  },
} as const;

/** Шанс, что враг, выбранный из пула в момент t, окажется элитным. */
export const eliteChance = (t: number): number =>
  t < ELITE.startTime
    ? 0
    : Math.min(ELITE.maxChance, ELITE.baseChance + (t - ELITE.startTime) * ELITE.chancePerSecond);

/** Прокачка героев между уровнями: опыт героя, очки талантов и дерево талантов. */
export const STORY = {
  reach: 94, guardRange: 180, arena: 305, dashDuration: .16, dashSpeed: 645, dashCooldown: 2.4,
  trapPeriod: 3.6, trapWarning: 1.4, trapRadius: 62, trapDamage: 14,
  bridgeHp: 140, heal: .35, bossScale: 2.8,
  alert: 335, sentryHp: 5, campHp: 1.65,
  sight: 345, windup: 1.1, reload: 2.4, lifetime: 3, bolt: 148, fan: [-.39,0,.39],
  watch: {
    village: ['golem','bat','slime'], forest: ['rotcap','lurker','bat'],
    bridge: ['lurker','rotcap','bat'], crypt: ['ghost','golem','ghost'],
    temple: ['gargoyle','ghost','bat'], lair: ['golem','gargoyle','wraith'],
  },
} as const;

export const WAYPOINT_XP = 12;
export const ARENA_DISTANCE = 165;

export const HERO_PROGRESS = {
  maxLevel: 12,
  /** Опыт, нужный для перехода с уровня `level` на следующий. */
  xpBase: 80,
  xpPerLevel: 40,
  /** Опыт за пройденный уровень: основа, за каждую звезду и за каждые `killsPerXp` убийств. */
  clearXp: 50,
  starXp: 25,
  killsPerXp: 8,
  /** Повторное прохождение даёт эту долю опыта. */
  repeatMultiplier: 0.35,
  /** Шанс критического удара умножает урон на это число. */
  critMultiplier: 2,
  /** Прирост за один уровень таланта. */
  perLevel: {
    damage: 0.08,
    crit: 0.04,
    cooldown: 0.04,
    hp: 10,
    speed: 0.03,
    regen: 0.2,
    magnet: 30,
  },
  branches: {
    power: 'Power',
    vitality: 'Vitality',
    arcana: 'Arcana',
  },
  talents: [
    { id: 'might', branch: 'power', name: 'Might', maxLevel: 5, description: '+8% damage per level' },
    { id: 'precision', branch: 'power', name: 'Precision', maxLevel: 5, description: '+4% chance to deal double damage per level' },
    { id: 'quickcast', branch: 'power', name: 'Quick Cast', maxLevel: 3, description: '-4% pause between shots per level' },
    { id: 'vigor', branch: 'vitality', name: 'Vigor', maxLevel: 5, description: '+10 health per level' },
    { id: 'stride', branch: 'vitality', name: 'Stride', maxLevel: 4, description: '+3% speed per level' },
    { id: 'mending', branch: 'vitality', name: 'Mending', maxLevel: 3, description: '+0.2 health regenerated per second per level' },
    { id: 'gatherer', branch: 'arcana', name: 'Gatherer', maxLevel: 3, description: '+30 crystal pull radius per level' },
    { id: 'signature', branch: 'arcana', name: 'Signature', maxLevel: 2, description: '' },
    // Сначала загружаются обычные таланты, затем проверяются требования вершин.
    { id: 'deadeye', branch: 'power', name: 'Deadeye', maxLevel: 1, capstone: true, description: '+8% critical chance and 4% shorter pauses between shots' },
    { id: 'evergreen', branch: 'vitality', name: 'Evergreen', maxLevel: 1, capstone: true, description: '+15 health and +0.25 health per second' },
    { id: 'mastery', branch: 'arcana', name: 'Mastery', maxLevel: 1, capstone: true, description: '' },
  ],
  capstoneRequirement: 4,
  deadeye: { crit: 0.08, cooldown: 0.04 },
  evergreen: { hp: 15, regen: 0.25 },
  mastery: {
    mage: { name: 'Star Lance', description: 'Sparks pierce 1 more enemy. +4% critical chance', pierce: 1, crit: 0.04 },
    warden: { name: 'Moon Dance', description: '+1 lunar blade and +3% speed', blades: 1, speed: 0.03 },
    seer: { name: 'Storm Call', description: '+1 chain lightning level and +30 crystal pull radius', lightning: 1, magnet: 30 },
    sovereign: { name: 'Overclock', description: '+1 chain lightning level and +5% critical chance', lightning: 1, crit: 0.05 },
    knight: { name: 'Permafrost', description: 'Frost slows for 0.5s longer. +0.2 health per second', duration: 0.5, regen: 0.2 },
  },
  /** Усиление фирменного оружия героя: талант `signature`. */
  signature: {
    mage: { name: 'Piercing Sparks', description: 'Sparks pierce +1 enemy per level' },
    warden: { name: 'Lunar Blades', description: '+1 lunar blade per level' },
    seer: { name: 'Storm Conduit', description: '+1 chain lightning level per level' },
    sovereign: { name: 'High Voltage', description: '+1 chain lightning level per level' },
    knight: { name: 'Deep Chill', description: `Frost slows enemies for ${FROST_PULSE.extraSeconds}s longer per level` },
  },
} as const;

export const BOSS_HAZARDS = {
  secondPhaseHp: 2 / 3,
  thirdPhaseHp: 1 / 3,
  damage: 12,
  duration: { 2: 1.4, 3: 1.15 },
  cooldown: { 2: 5, 3: 3.6 },
  // Смещения от цели вдоль линии прицела и поперёк неё. Третья фаза расширяет рисунок.
  patterns: {
    meadow: { radius: 40, extra: [], final: [[0, -82], [0, 82]] },
    marsh: { radius: 34, extra: [[64, 46], [64, -46]], final: [[-64, 46], [-64, -46]] },
    ruins: { radius: 32, extra: [[-70, 0], [70, 0]], final: [[0, -70], [0, 70]] },
    peaks: { radius: 28, extra: [[0, -78], [68, 39], [-68, 39]], final: [[0, 78], [68, -39], [-68, -39]] },
  },
} as const;

export const EQUIPMENT_WEIGHTS = {
  chest: { common: 65, rare: 26, epic: 8, legendary: 1 },
  clear: { common: 35, rare: 40, epic: 20, legendary: 5 },
  boss: { common: 10, rare: 40, epic: 35, legendary: 15 },
} as const;

export const EQUIPMENT_GOLD = { common: 1, rare: 2, epic: 4, legendary: 8 } as const;

// Урон, скорость и пауза указаны в процентах, шанс крита — в процентных пунктах.
export const EQUIPMENT = [
  { id: 'briar', name: 'Briar Circlet', slot: 'crown', rarity: 'common', color: '#b5c486',
    bonus: ['damage', 5], cost: ['health', -3] },
  { id: 'shroud', name: 'Gravedigger’s Shroud', slot: 'mantle', rarity: 'common', color: '#a7b3bf',
    bonus: ['health', 8], cost: ['speed', -2] },
  { id: 'bell', name: 'Burial Bell', slot: 'relic', rarity: 'common', color: '#c4a582',
    bonus: ['magnet', 20], cost: ['cooldown', 2] },
  { id: 'veil', name: 'Widow’s Veil', slot: 'crown', rarity: 'rare', color: '#85b8ed',
    bonus: ['crit', 7], cost: ['magnet', -10] },
  { id: 'pelt', name: 'Warg Pelt', slot: 'mantle', rarity: 'rare', color: '#69cacc',
    bonus: ['speed', 6], cost: ['health', -5] },
  { id: 'hourglass', name: 'Ash Hourglass', slot: 'relic', rarity: 'rare', color: '#87a1ff',
    bonus: ['cooldown', -7], cost: ['speed', -2] },
  { id: 'halo', name: 'Hollow Halo', slot: 'crown', rarity: 'epic', color: '#dc91f7',
    bonus: ['cooldown', -10], cost: ['health', -6] },
  { id: 'stole', name: 'Revenant Stole', slot: 'mantle', rarity: 'epic', color: '#b897ed',
    bonus: ['regen', 0.25], cost: ['cooldown', 4] },
  { id: 'fang', name: 'Basilisk Fang', slot: 'relic', rarity: 'epic', color: '#d681bd',
    bonus: ['damage', 12], cost: ['magnet', -15] },
  { id: 'eclipse', name: 'Crown of Eclipse', slot: 'crown', rarity: 'legendary', color: '#ffd36e',
    bonus: ['damage', 16], cost: ['speed', -4] },
  { id: 'pall', name: 'Pall of the Last King', slot: 'mantle', rarity: 'legendary', color: '#ffac62',
    bonus: ['health', 24], cost: ['magnet', -15] },
  { id: 'eye', name: 'Eye of the Abyss', slot: 'relic', rarity: 'legendary', color: '#fa8466',
    bonus: ['crit', 15], cost: ['health', -8] },
] as const;

// Радиусы охоты учитывают дальность полёта снарядов от центра площадки.
export const ADVENTURE = {
  radius: { entry: 125, visit: 95, hold: 535, hunt: 680, boss: 230 },
  seconds: { seal: 20, brief: 45, standard: 60, long: 75, siege: 90 },
  kills: { small: 80, medium: 125, large: 175, horde: 230 },
} as const;

// Первый лагерь встречает только дозором, дальше к нему присоединяется страж.
export const PATROL = {
  reveal: 580,
  sight: 255,
  ambush: 165,
  safeDistance: 110,
  stride: 105,
  arrival: 10,
  spacing: 48,
  rings: 3,
  squads: {
    village: { scouts: ['slime', 'slime'], guard: 'slime', ambush: ['bat'] },
    forest: { scouts: ['rotcap', 'bat'], guard: 'rotcap', ambush: ['bat', 'bat'] },
    bridge: { scouts: ['lurker', 'slime'], guard: 'bat', ambush: ['rotcap', 'bat'] },
    crypt: { scouts: ['ghost', 'bat', 'bat'], guard: 'lurker', ambush: ['ghost', 'bat'] },
    temple: { scouts: ['gargoyle', 'rotcap'], guard: 'ghost', ambush: ['bat', 'gargoyle'] },
    lair: { scouts: ['golem', 'bat', 'ghost'], guard: 'gargoyle', ambush: ['wraith', 'bat'] },
  },
} as const;

export const HAMLET = { gearPrice: 2, wares:['thorn','mail','band','seed'], tonicPrice: 1, temperPrice: 2, damage: 3, vitality: 10, seals: 2 } as const;

export const RAIDERS = {
  archer:     { range: 315, windup: .85, reload: 3, radius: 0, damage: 0 },
  necromancer:{ range: 280, windup: 1.15, reload: 4, radius: 48, damage: 6 },
  summoner:   { range: 300, windup: 1.3, reload: 6, radius: 22, damage: 0 },
  werewolf:   { range: 190, windup: .72, reload: 3, radius: 30, damage: 6 },
  miniboss:   { range: 250, windup: 1, reload: 4, radius: 58, damage: 8 },
  boss:       { range: 330, windup: 1.4, reload: 6, radius: 52, damage: 9 },
  arrowSpeed: 218, summonDistance: 66, summonLimit: 2, bossSpacing: 105,
  standoff: 210, retreat: 120, retreatFactor: 1.4,
} as const;

export const RUNE_RANKS = [1, 3, 5, 7] as const;
export const RUNE_POWER = 1.25;
export const RUNE_EFFICIENCY = 0.8;

export const GEAR = [
  ...EQUIPMENT,
  { id: 'thorn', name: 'Thorn Knife', slot: 'weapon', rarity: 'common', color: '#b2d881',
    bonus: ['damage', 5], cost: ['cooldown', 2] },
  { id: 'mail', name: 'Pilgrim Mail', slot: 'armor', rarity: 'common', color: '#cbad8b',
    bonus: ['health', 9], cost: ['speed', -2] },
  { id: 'band', name: 'Moss Band', slot: 'ring', rarity: 'common', color: '#a9db96',
    bonus: ['regen', 0.1], cost: ['magnet', -5] },
  { id: 'seed', name: 'Amber Seed', slot: 'amulet', rarity: 'common', color: '#ffc876',
    bonus: ['magnet', 15], cost: ['health', -2] },
  { id: 'rapier', name: 'Tide Rapier', slot: 'weapon', rarity: 'rare', color: '#72d4ed',
    bonus: ['crit', 6], cost: ['speed', -2] },
  { id: 'scale', name: 'River Scales', slot: 'armor', rarity: 'rare', color: '#73e1d3',
    bonus: ['speed', 5], cost: ['magnet', -8] },
  { id: 'coil', name: 'Serpent Coil', slot: 'ring', rarity: 'rare', color: '#84c6ff',
    bonus: ['cooldown', -5], cost: ['health', -3] },
  { id: 'floe', name: 'Frozen Tear', slot: 'amulet', rarity: 'rare', color: '#9ae7ff',
    bonus: ['health', 13], cost: ['cooldown', 2] },
  { id: 'scythe', name: 'Gloam Scythe', slot: 'weapon', rarity: 'epic', color: '#c699ff',
    bonus: ['damage', 11], cost: ['health', -4] },
  { id: 'bone', name: 'Ossuary Plate', slot: 'armor', rarity: 'epic', color: '#ceaff5',
    bonus: ['health', 19], cost: ['cooldown', 4] },
  { id: 'signet', name: 'Dusk Signet', slot: 'ring', rarity: 'epic', color: '#efa4d5',
    bonus: ['crit', 9], cost: ['speed', -3] },
  { id: 'moth', name: 'Moth Charm', slot: 'amulet', rarity: 'epic', color: '#e48bff',
    bonus: ['cooldown', -8], cost: ['magnet', -12] },
  { id: 'dawn', name: 'Dawn Splitter', slot: 'weapon', rarity: 'legendary', color: '#ffb758',
    bonus: ['damage', 12], cost: ['cooldown', 8] },
  { id: 'forge', name: 'Living Forge', slot: 'armor', rarity: 'legendary', color: '#ff805b',
    bonus: ['health', 21], cost: ['speed', -5] },
  { id: 'sun', name: 'Solar Seal', slot: 'ring', rarity: 'legendary', color: '#ffe47d',
    bonus: ['damage', 10], cost: ['health', -4] },
  { id: 'comet', name: 'Fallen Star', slot: 'amulet', rarity: 'legendary', color: '#ffa16d',
    bonus: ['speed', 8], cost: ['cooldown', 3] },
] as const;

export type GearId = typeof GEAR[number]['id'];
export type Modifier = readonly [
  typeof EQUIPMENT[number]['bonus' | 'cost'][0] | 'pierce' | 'orbitBlades' | 'lightningLevel' | 'projectiles',
  number,
];

export const SETS = [
  { name: 'Wildwood', pieces: ['briar','pelt','fang','thorn','scale','band','comet'],
    bonuses: [[3,['magnet',12]], [5,['speed',4]], [7,['regen',0.4]]] },
  { name: 'Stillwater', pieces: ['veil','pall','hourglass','rapier','mail','signet','floe'],
    bonuses: [[3,['speed',3]], [5,['cooldown',-5]], [7,['crit',8]]] },
  { name: 'Nightfall', pieces: ['halo','stole','eye','scythe','bone','coil','moth'],
    bonuses: [[3,['crit',3]], [5,['damage',6]], [7,['cooldown',-8]]] },
  { name: 'Sun Court', pieces: ['eclipse','shroud','bell','dawn','forge','sun','seed'],
    bonuses: [[3,['health',6]], [5,['regen',0.2]], [7,['damage',10]]] },
] as const satisfies readonly {
  name: string; pieces: readonly GearId[]; bonuses: readonly (readonly [number, Modifier])[];
}[];

type LegendaryId = Extract<typeof GEAR[number], { rarity:'legendary' }>['id'];
export const LEGENDARY = {
  eclipse: ['Shadow Lance', ['pierce',1]],
  pall: ['Royal Guard', ['orbitBlades',1]],
  eye: ['Storm Gaze', ['lightningLevel',1]],
  dawn: ['Twin Sparks', ['projectiles',1]],
  forge: ['Tempered Heart', ['regen',0.05], true],
  sun: ['Coronation', ['crit',1], true],
  comet: ['Gravity Well', ['magnet',5], true],
} as const satisfies Record<LegendaryId, readonly [string, Modifier, boolean?]>;

export const CLASS_MAGIC = {
  resisted: .55,
  shatter: 1.8,
  resistances: {
    rotcap:'FIRE', gargoyle:'FIRE', iceGolem:'ICE', lurker:'ICE', ghost:'BOLT', wraith:'BOLT',
  },
  spells: {
    mage: SPELLS,
    warden: [
      { name:'Sun Cleave', cost:12, cooldown:1.6, radius:64, range:125, power:3.5 },
      { name:'Rime Guard', cost:25, cooldown:7, radius:115, slow:2, power:2, guard:1 },
      { name:'Thunder Ring', cost:26, cooldown:5, radius:160, targets:8, jump:160, power:2.6 },
      { name:'Moon Ward', cost:30, cooldown:12, radius:72, guard:3 },
    ],
    seer: [
      { name:'Prism Flare', cost:20, cooldown:3, radius:12, range:350, power:2.6, spread:.32 },
      { name:'Winter Star', cost:22, cooldown:5, radius:105, slow:3, power:1.8, range:300 },
      { name:'Sky Burst', cost:34, cooldown:6, radius:340, targets:7, jump:120, power:3.2 },
      { name:'Foresight', cost:35, cooldown:14, radius:55, heal:.14, guard:1.6 },
    ],
    sovereign: [
      { name:'Plasma Lance', cost:16, cooldown:2, radius:14, range:400, power:3 },
      { name:'Cryo Lock', cost:24, cooldown:6, radius:140, slow:3, power:1.6, guard:0.6 },
      { name:'Arc Relay', cost:30, cooldown:5, radius:300, targets:6, jump:170, power:2.8 },
      { name:'System Restore', cost:34, cooldown:13, radius:70, heal:.2, guard:1 },
    ],
    knight: [
      { name:'Forge Strike', cost:15, cooldown:2, radius:30, range:175, power:5, single:true },
      { name:'Glacial Fan', cost:20, cooldown:4, radius:215, slow:4, power:2.2, minCos:.5 },
      { name:'Judgment', cost:22, cooldown:4, radius:235, targets:1, jump:0, power:5.5 },
      { name:'Ice Bastion', cost:36, cooldown:15, radius:130, guard:2, slow:3 },
    ],
  },
} as const;

export const LEGACY = { hunt:20,surge:3,trail:1,cache:5,slayer:3,dawn:1,spokes:8,enraged:12 } as const;

export const ACHIEVEMENT_TARGETS = {
  enemyKills: {
    slime: [25, 250],
    bat: [25, 250],
    golem: [10, 100],
    ghost: [10, 100],
    boss: [1, 10],
    rotcap: [10, 100],
    lurker: [10, 100],
    gargoyle: [10, 100],
    wraith: [10, 100],
    iceGolem: [10, 100],
  } as const satisfies Record<EnemyKind, readonly number[]>,
  kills: [1, 100, 1_000, 5_000],
  survivalSeconds: [60, 180, 360, 600],
  level: [5, 10, 15, 20],
  synergy: 1,
  synergiesInRun: 3,
  ultimate: 1,
  ultimateKinds: 4,
  wins: [1, 10, 25],
  dailyWins: [1, 5],
  chests: [1, 10, 30],
} as const;

// Углы в градусах по часовой стрелке от востока. Первым идёт вожак.
export const ECLIPSE = {
  eliteEvery: 3,
  stages: {
    'meadow-4': {
      hint: 'Rotcaps rush in a tight fan!',
      first: 26, interval: 38, turn: 180,
      pack: [['rotcap', 0], ['rotcap', -16], ['rotcap', 16], ['rotcap', -32], ['rotcap', 32]],
    },
    'meadow-5': {
      hint: 'Bat pincers switch axes!',
      first: 33, interval: 42, turn: 90,
      pack: [['bat', -12], ['bat', 12], ['bat', 168], ['bat', 192]],
    },
    'meadow-6': {
      hint: 'Bats sweep behind the rotcaps!',
      first: 39, interval: 54, turn: 120,
      pack: [['rotcap', 90], ['rotcap', 65], ['rotcap', 115], ['bat', 270]],
    },
    'marsh-4': {
      hint: 'Lurkers close a half circle!',
      first: 25, interval: 36, turn: 90,
      pack: [['lurker', 180], ['slime', 135], ['slime', 225], ['lurker', 90], ['lurker', 270]],
    },
    'marsh-5': {
      hint: 'Ghost pairs spiral clockwise!',
      first: 28, interval: 24, turn: 45,
      pack: [['ghost', -15], ['ghost', 15]],
    },
    'marsh-6': {
      hint: 'A lurking triangle hides a ghost!',
      first: 44, interval: 52, turn: 60,
      pack: [['lurker', 0], ['lurker', 120], ['lurker', 240], ['ghost', 20]],
    },
    'ruins-4': {
      hint: 'Gargoyles dive from four corners!',
      first: 29, interval: 40, turn: 0,
      pack: [['gargoyle', 45], ['gargoyle', 135], ['gargoyle', 225], ['gargoyle', 315]],
    },
    'ruins-5': {
      hint: 'Golems guard a rotating bat lane!',
      first: 32, interval: 45, turn: 90,
      pack: [['bat', 270], ['bat', 285], ['golem', 235], ['golem', 320]],
    },
    'ruins-6': {
      hint: 'Gargoyles flank a lone golem!',
      first: 36, interval: 56, turn: 180,
      pack: [['gargoyle', 90], ['gargoyle', 270], ['golem', 0]],
    },
    'peaks-4': {
      hint: 'Wraiths chase bats down one flank!',
      first: 25, interval: 32, turn: 180,
      pack: [['wraith', 45], ['wraith', 75], ['bat', 30], ['bat', 60], ['bat', 90]],
    },
    'peaks-5': {
      hint: 'Wraiths leave one side open!',
      first: 40, interval: 32, turn: -90,
      pack: [['wraith', 0], ['wraith', 90], ['wraith', 180]],
    },
    'peaks-6': {
      hint: 'Twin wraiths drive you toward ice!',
      first: 42, interval: 64, turn: 135,
      pack: [['wraith', -22], ['wraith', 22], ['iceGolem', 180]],
    },
  },
} as const;
