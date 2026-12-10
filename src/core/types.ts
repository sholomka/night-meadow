import type { Rng } from './rng';
import type { UpgradeId } from './upgrades';

export interface Vec {
  x: number;
  y: number;
}

export type EnemyKind = 'slime' | 'bat' | 'golem' | 'ghost' | 'boss';

export interface Player extends Vec {
  hp: number;
  maxHp: number;
  /** Скорость бега, пикселей в секунду. */
  speed: number;
  level: number;
  xp: number;
  xpToNext: number;
  /** Секунды неуязвимости после удара. */
  invuln: number;
  facing: 1 | -1;
}

/** Характеристики оружия и героя, которые меняют улучшения. */
export interface Stats {
  damage: number;
  /** Пауза между выстрелами, секунды. */
  cooldown: number;
  projectiles: number;
  pierce: number;
  orbitBlades: number;
  /** Радиус притяжения кристаллов, пиксели. */
  magnet: number;
  /** Восстановление здоровья в секунду. */
  regen: number;
  /** Уровень цепной молнии; 0 — оружия нет. */
  lightningLevel: number;
  fireRingLevel: number;
}

export interface Enemy extends Vec {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  /** Сколько ещё секунд враг подсвечен после попадания. */
  flash: number;
  /** Пауза перед следующим ударом клинка по этому врагу. */
  bladeCooldown: number;
  /** Сдвиг анимации, чтобы враги двигались не синхронно. */
  phase: number;
  dead: boolean;
  /** Импульс отбрасывания от попадания; нет поля — эффекта нет. */
  knockback?: { vx: number; vy: number };
  /** Пауза перед следующим выстрелом; есть только у босса. */
  shotTimer?: number;
}

/** Медленный вражеский снаряд босса, летящий по прямой к точке выстрела. */
export interface BossProjectile extends Vec {
  vx: number;
  vy: number;
  life: number;
}

export interface Projectile extends Vec {
  vx: number;
  vy: number;
  life: number;
  pierce: number;
  hit: Set<number>;
}

export interface Gem extends Vec {
  value: number;
  collected: boolean;
}

export type Phase = 'playing' | 'levelUp' | 'paused' | 'dead' | 'won';

export interface GameState {
  time: number;
  phase: Phase;
  player: Player;
  stats: Stats;
  enemies: Enemy[];
  projectiles: Projectile[];
  bossProjectiles: BossProjectile[];
  gems: Gem[];
  kills: number;
  /** Сколько стражей поляны уже появилось: индекс следующей отметки времени. */
  bossSpawnIndex: number;
  spawnTimer: number;
  fireTimer: number;
  /** Сколько секунд до следующего удара цепной молнии. */
  lightningTimer: number;
  nextId: number;
  rng: Rng;
  upgradeChoices: UpgradeId[];
  upgradeLevels: Partial<Record<UpgradeId, number>>;
  /** Размер видимой области: нужен, чтобы враги появлялись за краем экрана. */
  view: { w: number; h: number };
  fireRingTimer: number;
  fireRing?: FireRingWave;
}

/** Направление движения от -1 до 1 по каждой оси. */
export interface Input {
  moveX: number;
  moveY: number;
}

/** События одного шага: их читают отрисовка и звук, логика от них не зависит. */
export type GameEvent =
  | { type: 'enemyHit'; x: number; y: number; amount: number }
  | { type: 'enemyKilled'; x: number; y: number; kind: EnemyKind }
  | { type: 'playerHit'; amount: number }
  | { type: 'levelUp' }
  | { type: 'gameOver' }
  /** Цепочка разряда: от героя до последней цели. */
  | { type: 'lightning'; points: { x: number; y: number }[] }
  /** Герой дожил до рассвета. */
  | { type: 'victory' }
  /** Страж поляны появился на поляне. */
  | { type: 'bossSpawn'; x: number; y: number }
  /** Страж поляны выстрелил медленным снарядом. */
  | { type: 'bossShot'; x: number; y: number }
  | { type: 'fireRing'; x: number; y: number; maxRadius: number; evolved: boolean };

export interface FireRingWave extends Vec {
  radius: number;
  maxRadius: number;
  damage: number;
  hit: Set<number>;
  burnRemaining: number;
  burnTimer: number;
}
