/** Подписи уровней для карты, заставки, HUD и итогов. Чистые функции без DOM. */
import { CHAPTERS, type ChapterId } from '../core/campaign';
import { LEVELS, getLevel, type LevelGoal, type LevelId } from '../core/levels';

export const fmtTime = (s: number): string =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Цель уровня одной строкой: «Survive 2:30», «Defeat 250 enemies», «Defeat the boss». */
export function goalLabel(goal: LevelGoal): string {
  if (goal.type === 'survive') return `Survive ${fmtTime(goal.seconds)}`;
  if (goal.type === 'kills') return `Defeat ${goal.count} enemies`;
  return 'Defeat the boss';
}

export function chapterName(id: ChapterId): string {
  return CHAPTERS.find(c => c.id === id)!.name;
}

/** Номер локации с единицы: Meadow — 1, Frost Peaks — 4. */
export function chapterNumber(id: ChapterId): number {
  return CHAPTERS.findIndex(c => c.id === id) + 1;
}

export const stageNumber = (id: LevelId) => LEVELS.findIndex(level => level.id === id) + 1;
export const stageLabel = (id: LevelId) => `Stage ${stageNumber(id)} of ${LEVELS.length}`;

export function levelPlace(id: LevelId): string {
  const level = getLevel(id);
  return `${chapterName(level.chapterId)} · ${stageLabel(id)}`;
}

/** Строка звёзд: ★★☆ для двух из трёх. */
export function starString(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}
