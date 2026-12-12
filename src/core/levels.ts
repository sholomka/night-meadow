/**
 * Уровни кампании: четыре локации по три этапа. Это общий контракт раунда «полноценная кампания».
 * Данные и чистые функции прогресса; правила целей живут в systems/objective.ts.
 * Числа целей уровней задаются здесь, как числа улучшений в upgrades.ts.
 */
import { CHAPTERS, type CampaignProgress, type ChapterId } from './campaign';

export type Stage = 1 | 2 | 3;
export type LevelId = `${ChapterId}-${Stage}`;
export type Stars = 1 | 2 | 3;

/**
 * Цель уровня.
 * - survive: продержаться `seconds` секунд;
 * - kills: победить `count` врагов (без ограничения по времени);
 * - boss: босс локации появляется на `spawnAt` секунде, уровень пройден, когда он повержен.
 */
export type LevelGoal =
  | { type: 'survive'; seconds: number }
  | { type: 'kills'; count: number }
  | { type: 'boss'; spawnAt: number };

export interface LevelDef {
  id: LevelId;
  chapterId: ChapterId;
  stage: Stage;
  /** Название этапа для карты и заставки, на английском. */
  name: string;
  goal: LevelGoal;
  /**
   * Сложность этапа: со скольких секунд «по кривой сложности» начинается уровень.
   * Позволяет поздним уровням стартовать сразу с плотной толпы, не растягивая забег.
   */
  startDifficulty: number;
}

const level = (chapterId: ChapterId, stage: Stage, name: string, goal: LevelGoal, startDifficulty: number): LevelDef =>
  ({ id: `${chapterId}-${stage}`, chapterId, stage, name, goal, startDifficulty });

export const LEVELS: readonly LevelDef[] = [
  level('meadow', 1, 'First Night', { type: 'survive', seconds: 150 }, 0),
  level('meadow', 2, 'Bat Hunt', { type: 'kills', count: 250 }, 40),
  level('meadow', 3, 'The Meadow Warden', { type: 'boss', spawnAt: 126 }, 80),
  level('marsh', 1, 'Into the Fog', { type: 'survive', seconds: 180 }, 90),
  level('marsh', 2, 'Drowned Lights', { type: 'kills', count: 185 }, 120),
  level('marsh', 3, 'Mother of the Bog', { type: 'boss', spawnAt: 132 }, 150),
  level('ruins', 1, 'Fallen Gate', { type: 'survive', seconds: 180 }, 160),
  level('ruins', 2, 'Hall of Statues', { type: 'kills', count: 165 }, 190),
  level('ruins', 3, 'The Stone King', { type: 'boss', spawnAt: 138 }, 220),
  level('peaks', 1, 'High Pass', { type: 'survive', seconds: 210 }, 230),
  level('peaks', 2, 'Whiteout', { type: 'kills', count: 220 }, 260),
  level('peaks', 3, 'Heart of Winter', { type: 'boss', spawnAt: 144 }, 290),
];

export function getLevel(id: LevelId): LevelDef {
  const found = LEVELS.find(l => l.id === id);
  if (!found) throw new Error(`Unknown level ${id}`);
  return found;
}

export function difficultyTime(state: { levelId: LevelId; time: number }): number {
  return state.time + getLevel(state.levelId).startDifficulty;
}

export function levelsOf(chapterId: ChapterId): LevelDef[] {
  return LEVELS.filter(l => l.chapterId === chapterId);
}

export function nextLevel(id: LevelId): LevelId | null {
  return LEVELS[LEVELS.findIndex(l => l.id === id) + 1]?.id ?? null;
}

/** Прогресс кампании: лучшие звёзды за каждый пройденный уровень. Пройден = есть звёзды. */
export interface LevelProgress {
  stars: Partial<Record<LevelId, Stars>>;
}

export const LEVEL_PROGRESS_KEY = 'night-meadow-levels';

export function isLevelUnlocked(progress: LevelProgress, id: LevelId): boolean {
  const index = LEVELS.findIndex(l => l.id === id);
  return index === 0 || (index > 0 && progress.stars[LEVELS[index - 1]!.id] !== undefined);
}

/** Запоминает результат: звёзды не убывают, закрытый уровень не засчитывается. */
export function recordLevel(progress: LevelProgress, id: LevelId, stars: Stars): LevelProgress {
  if (!isLevelUnlocked(progress, id) || (progress.stars[id] ?? 0) >= stars) return progress;
  return { stars: { ...progress.stars, [id]: stars } };
}

export function totalStars(progress: LevelProgress): number {
  return Object.values(progress.stars).reduce<number>((sum, s) => sum + (s ?? 0), 0);
}

export function isChapterCleared(progress: LevelProgress, chapterId: ChapterId): boolean {
  return levelsOf(chapterId).every(l => progress.stars[l.id] !== undefined);
}

/** Совместимость с прежним прогрессом по главам: открытие героев и награды за главы. */
export function toCampaign(progress: LevelProgress): CampaignProgress {
  const completed: ChapterId[] = [];
  for (const { id } of CHAPTERS) {
    if (!isChapterCleared(progress, id)) break;
    completed.push(id);
  }
  return { completed };
}

/** Первый открытый, но ещё не пройденный уровень; если всё пройдено — последний. */
export function currentLevel(progress: LevelProgress): LevelId {
  return LEVELS.find(l => progress.stars[l.id] === undefined)?.id ?? LEVELS[LEVELS.length - 1]!.id;
}

/**
 * Читает сохранение. Повреждённые и неизвестные записи отбрасываются, прогресс идёт подряд без дыр.
 * Главы, пройденные в прежней версии (`legacy`), засчитываются целиком с одной звездой.
 */
export function parseLevelProgress(raw: string | null, legacy: CampaignProgress = { completed: [] }): LevelProgress {
  let saved: unknown;
  try {
    saved = JSON.parse(raw ?? 'null')?.stars;
  } catch {
    // Повреждённое сохранение: остаётся только перенос прежних глав.
  }
  const source = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const progress: LevelProgress = { stars: {} };
  for (const l of LEVELS) {
    const value = source[l.id];
    const stars = value === 1 || value === 2 || value === 3 ? value
      : legacy.completed.includes(l.chapterId) ? 1 : undefined;
    if (stars === undefined) break;
    progress.stars[l.id] = stars;
  }
  return progress;
}

/** Звёзды за пройденный уровень по оставшемуся здоровью героя. */
export function starsFor(hp: number, maxHp: number): Stars {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  return ratio >= 2 / 3 ? 3 : ratio >= 1 / 3 ? 2 : 1;
}
