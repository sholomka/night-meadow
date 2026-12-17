import type { Rng } from './rng';
import type { Item } from './equipment';
import type { ChapterId, HeroId } from './campaign';
import type { LevelGoal, LevelId, Stars } from './levels';
import type { UpgradeId } from './upgrades';

export interface Vec {
  x: number;
  y: number;
}

export type EnemyKind =
  | 'slime' | 'bat' | 'golem' | 'ghost' | 'boss'
  // Враги своих локаций: см. CHAPTER_ENEMIES в config.ts.
  | 'rotcap' | 'lurker' | 'gargoyle' | 'wraith' | 'iceGolem';

/** Вид погодного события ночи: туман, кровавая луна, метеоритный дождь. См. systems/weather.ts. */
export type WeatherEventKind = 'fog' | 'bloodMoon' | 'meteorShower';

/** Зона предстоящего удара метеора. */
export interface WeatherMeteor extends Vec {
  radius: number;
  /** Время удара, секунды от старта забега. */
  landsAt: number;
}

export interface ScheduledWeather {
  kind: WeatherEventKind;
  startsAt: number;
  endsAt: number;
}

/** Состояние погодных событий забега; заведено только в несюжетных режимах. */
export interface WeatherState {
  /** Оставшиеся события в порядке начала. */
  upcoming: ScheduledWeather[];
  /** Текущее событие; null — ночь ясна. */
  active: ScheduledWeather | null;
  /** Время следующего предупреждения во время дождя. */
  nextWarningAt: number;
  chestPending: boolean;
  /** Активные телеграфируемые зоны метеоритов. */
  meteors: WeatherMeteor[];
}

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
  frostDuration: number;
  fireRingLevel: number;
  /** Шанс критического удара (двойной урон), 0..1. */
  critChance: number;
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
  /** Оставшееся время замедления от мороза в секундах. */
  frostTime?: number;
  /** Оставшееся время оглушения связкой Storm Lock в секундах. */
  stunTime?: number;
  /** Сдвиг анимации, чтобы враги двигались не синхронно. */
  phase: number;
  dead: boolean;
  /** Импульс отбрасывания от попадания; нет поля — эффекта нет. */
  knockback?: { vx: number; vy: number };
  /** Пауза перед следующим выстрелом; есть только у босса. */
  shotTimer?: number;
  bossPhase?: 1 | 2 | 3;
  hazardTimer?: number;
  hazards?: Array<{ x: number; y: number; radius: number; remaining: number; duration: number }>;
  /** Элитный враг: крупнее, крепче, роняет сундук. */
  elite?: boolean;
  /** Летучая мышь роя: летит по прямой с этой скоростью и не преследует героя. */
  swarm?: { vx: number; vy: number };
}

/** Сундук, который роняет элитный враг; касание даёт бесплатный выбор улучшения. */
export interface Chest extends Vec {
  collected: boolean;
}

export type SwarmSide = 'left' | 'right' | 'top' | 'bottom';

/** Расписание роя летучих мышей. */
export interface SwarmState {
  /** Номер следующего роя. */
  index: number;
  /** Время вылета следующего роя, секунды забега. */
  nextAt: number;
  /** Предупреждение уже показано, рой вылетит в `nextAt`. */
  pending: { side: SwarmSide; /** Смещение полосы от героя поперёк полёта. */ offset: number } | null;
}

/** Чем именно ударили героя: нужно для разбора смерти. */
export type AttackKind =
  | 'contact' | 'swarm' | 'bolt' | 'volley' | 'ring' | 'arrow'
  | 'eruption' | 'curse' | 'pounce' | 'slam' | 'trap' | 'meteor';

/** Удар по герою: кто или что ударило и какой атакой. */
export interface Blow {
  attack: AttackKind;
  /** Имя источника для игрока. */
  source: string;
}

/** Медленный вражеский снаряд босса, летящий по прямой к точке выстрела. */
export interface BossProjectile extends Vec {
  vx: number;
  vy: number;
  life: number;
  /** Кто и чем выстрелил; сохраняется и после гибели стрелка. */
  blow?: Blow;
}

export type RobotIndex = 0 | 1;

export interface Projectile extends Vec {
  robot?: RobotIndex;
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

/** Ход цели уровня для HUD: current из target (секунды, победы или 0/1 за босса). */
export interface Objective {
  type: LevelGoal['type'];
  current: number;
  target: number;
}

export interface GameState {
  dawnRun?: true;
  endless?: EndlessRun;
  achievements?: import('./systems/achievements').AchievementRun;
  ownedGear?: readonly string[];
  magic?: { mana:number; maxMana:number; cooldowns:number[]; power?:number[]; efficiency?:number[] };
  story?: import('./story').Story;
  adventure?: import('./adventure').Adventure;
  equipment: readonly Item[];
  chapterId: ChapterId;
  /** Уровень кампании; chapterId всегда совпадает с локацией этого уровня. */
  levelId: LevelId;
  objective: Objective;
  heroId: HeroId;
  charge: number;
  time: number;
  phase: Phase;
  player: Player;
  stats: Stats;
  enemies: Enemy[];
  projectiles: Projectile[];
  bossProjectiles: BossProjectile[];
  gems: Gem[];
  chests: Chest[];
  swarm: SwarmState;
  kills: number;
  /** Сколько стражей поляны уже появилось: индекс следующей отметки времени. */
  bossSpawnIndex: number;
  spawnTimer: number;
  fireTimer: number;
  /** Сколько секунд до следующего удара цепной молнии. */
  lightningTimer: number;
  robotTimers?: [number, number];
  frostTimer: number;
  nextId: number;
  rng: Rng;
  upgradeChoices: UpgradeId[];
  upgradeLevels: Partial<Record<UpgradeId, number>>;
  /** Размер видимой области: нужен, чтобы враги появлялись за краем экрана. */
  view: { w: number; h: number };
  fireRingTimer: number;
  fireRing?: FireRingWave;
  /** Память связок; появляется вместе с первой активной связкой. */
  synergy?: SynergyState;
  /** Уровень героя из лагеря (1–12): по нему рендер выбирает ступень облика. Нет поля — значит 1. */
  heroRank?: number;
  /** Журнал ввода этого забега; есть только в Daily. */
  recording?: import('./systems/replay').ReplayLog;
  /** Призрак лучшего забега дня; есть только в Daily. */
  ghost?: import('./systems/replay').ReplayGhost;
  /** Эффекты мета-талантов, которые действуют во время забега; нет поля — талантов нет. */
  talents?: RunTalents;
  /** Последний смертельный удар; сбрасывается, если Second Wind поднял героя. */
  fatalBlow?: Blow & { damage: number };
  /** Погодные события ночи в несюжетных забегах. */
  weather?: WeatherState;
}

export interface EndlessRun {
  startedAt: number;
  spawnTimer: number;
  nextWaveAt: number;
  nextBossAt: number;
}

export interface RunTalents {
  /** Прибавка к скорости притяжения кристаллов, доля. */
  pullSpeed: number;
  /** Прибавка к золоту за забег, проценты. */
  goldPercent: number;
  /** Шанс воскрешения; после попытки обнуляется. */
  reviveChance: number;
  /** На сколько уровней пассивного улучшения раньше открываются связки. */
  synergyDiscount: number;
}

/** Направление движения от -1 до 1 по каждой оси. */
export interface Input {
  /** true — атака с выбором ближайшего противника, вектор — ручное направление. */
  attack?: true | Vec;
  autoFire?: boolean;
  interact?: boolean;
  dash?: boolean;
  spell?: number;
  ultimate?: boolean;
  moveX: number;
  moveY: number;
}

/** События одного шага: их читают отрисовка и звук, логика от них не зависит. */
export type GameEvent =
  | { type: 'achievementUnlocked'; id: string }
  | { type: 'ultimate'; hero: HeroId; x: number; y: number; radius: number }
  | { type: 'spell'; slot:number; x:number; y:number; radius:number; points:Vec[] }
  | { type: 'enemyHit'; x: number; y: number; amount: number; shatter?:boolean; critical?:boolean }
  | { type: 'enemyKilled'; x: number; y: number; kind: EnemyKind; radius?: number; phase?: number }
  | { type: 'playerHit'; amount: number }
  | { type: 'levelUp' }
  /** Погодное событие началось: рендер рисует оверлей, UI показывает баннер. */
  | { type: 'weatherStart'; kind: WeatherEventKind; endsAt: number }
  /** Погодное событие закончилось: ночь возвращается к обычной. */
  | { type: 'weatherEnd'; kind: WeatherEventKind }
  /** Метеорит телеграфируется: круг на земле, удар в landsAt. */
  | { type: 'meteorWarning'; x: number; y: number; radius: number; landsAt: number }
  /** Метеорит ударился: урон герою внутри круга. */
  | { type: 'meteorImpact'; x: number; y: number; radius: number }
  | { type: 'gameOver' }
  /** Талант Second Wind поднял героя после смертельного удара. */
  | { type: 'revived'; x: number; y: number }
  /** Цепочка разряда: от героя до последней цели. */
  | { type: 'lightning'; points: { x: number; y: number }[]; /** id задетых врагов по порядку. */ targets?: number[] }
  | { type: 'frostPulse'; x: number; y: number; radius: number }
  /** Герой дожил до рассвета. */
  | { type: 'victory' }
  /** Цель уровня выполнена; приходит вместе с victory. */
  | { type: 'passage' }
  | { type: 'purchase'; item: Item }
  | { type: 'dialogue'; text: string; speaker?: string }
  | { type: 'waypoint'; index: number }
  | { type: 'levelComplete'; levelId: LevelId; stars: Stars }
  /** Страж поляны появился на поляне. */
  | { type: 'bossSpawn'; x: number; y: number }
  | { type: 'bossPhase'; phase: 2 | 3 }
  | { type: 'bossImpact'; x: number; y: number; radius: number }
  /** Страж поляны выстрелил медленным снарядом. */
  | { type: 'bossShot'; x: number; y: number }
  | { type: 'fireRing'; x: number; y: number; maxRadius: number; evolved: boolean }
  /** Элитный враг появился. */
  | { type: 'eliteSpawn'; x: number; y: number }
  /** Элитный враг уронил сундук. */
  | { type: 'chestDropped'; x: number; y: number }
  /** Герой открыл сундук: выбор улучшения или лечение, если улучшать нечего. */
  | { type: 'chestOpened'; x: number; y: number; reward: 'upgrade' | 'heal' }
  /** Скоро налетит рой: с какой стороны и на каком смещении от героя. */
  | { type: 'swarmWarning'; side: SwarmSide; offset: number; delay: number }
  /** Рой вылетел. */
  | { type: 'swarmSpawn'; side: SwarmSide; count: number }
  /** Связка «оружие + улучшение» собрана. */
  | { type: 'synergyUnlocked'; id: SynergyId }
  /** Связка сработала: места новых образов, оглушённые враги или вылеченный герой. */
  | { type: 'synergy'; id: SynergyId; points: Vec[] };

export type SynergyId = 'moonTrail' | 'stormLock' | 'emberDew';

export interface SynergyState {
  active: SynergyId[];
  /** Сколько секунд до следующих образов клинков. */
  trailTimer: number;
  afterimages: Array<Vec & { life: number; hit: Set<number> }>;
  /** Волна огня, попадания которой сейчас лечат, и сколько она уже дала. */
  wave?: FireRingWave;
  healed: number;
}

export interface FireRingWave extends Vec {
  radius: number;
  maxRadius: number;
  damage: number;
  hit: Set<number>;
  burnRemaining: number;
  burnTimer: number;
}
