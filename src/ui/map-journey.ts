/**
 * Путь по карте мира: чистые функции без DOM.
 * Какой регион скрыт туманом, какой открыт и какой освобождён; какую анимацию показать
 * при следующем появлении карты; что уже показано (сохранение устойчиво к мусору).
 */
import { CHAPTERS, type ChapterId } from '../core/campaign';
import { BASE_LEVELS, LEVELS, type LevelProgress } from '../core/levels';

export type RegionState = 'hidden' | 'open' | 'freed';
export type NodeBadge = 'flag' | 'campfire' | 'trophy';

export const MAP_SEEN_KEY = 'night-meadow-map-seen';
/** Уровней в локации. */
const PER_REGION = 3;

/** Сколько уровней пройдено подряд с начала кампании. */
export function clearedCount(progress: LevelProgress): number {
  let n = 0;
  while (n < LEVELS.length && progress.stars[LEVELS[n]!.id] !== undefined) n++;
  return n;
}

const regionIndex = (id: ChapterId): number => CHAPTERS.findIndex(c => c.id === id);

/** Скрыт (туман), открыт или освобождён (босс повержен). */
export function regionState(progress: LevelProgress, id: ChapterId): RegionState {
  const cleared = clearedCount(progress);
  const i = regionIndex(id);
  if (cleared >= (i + 1) * PER_REGION) return 'freed';
  return cleared >= i * PER_REGION ? 'open' : 'hidden';
}

/** Вся кампания пройдена: над землями рассвет. */
export const isDawn = (progress: LevelProgress): boolean => clearedCount(progress) >= LEVELS.length;

/** Знак над узлом: трофей на месте босса, костёр у последнего пройденного, флаг у остальных. */
export function nodeBadge(progress: LevelProgress, index: number): NodeBadge | null {
  const level = LEVELS[index];
  if (!level || progress.stars[level.id] === undefined) return null;
  if (level.goal.type === 'boss') return 'trophy';
  return index === clearedCount(progress) - 1 ? 'campfire' : 'flag';
}

/** Что уже показано на карте: сколько пройденных уровней она отразила и играл ли рассвет. */
export interface JourneySeen { walked: number; dawn: boolean }

/** Состояние «всё показано» для текущего прогресса. */
export function seenFor(progress: LevelProgress): JourneySeen {
  const cleared = clearedCount(progress);
  return { walked: cleared, dawn: cleared >= LEVELS.length };
}

/**
 * Читает сохранение. Нет записи или она повреждена — считаем, что игрок всё уже видел:
 * лучше пропустить анимацию, чем проиграть весь путь заново.
 */
export function parseJourneySeen(raw: string | null, progress: LevelProgress): JourneySeen {
  const fallback = seenFor(progress);
  let data: unknown;
  try {
    data = JSON.parse(raw ?? 'null');
  } catch {
    return fallback;
  }
  if (!data || typeof data !== 'object') return fallback;
  const { walked, dawn } = data as Record<string, unknown>;
  if (typeof walked !== 'number' || !Number.isInteger(walked) || walked < 0 || walked > LEVELS.length) return fallback;
  return { walked, dawn: walked >= LEVELS.length && dawn !== false };
}

export const serializeJourneySeen = (seen: JourneySeen): string => JSON.stringify(seen);

export interface JourneyPlan {
  /** Индекс узла, откуда идёт герой, и куда приходит. */
  from: number;
  to: number;
  /** Герой идёт по тропе (to > from). */
  walk: boolean;
  /** Регионы, над которыми рассеивается туман. */
  revealed: ChapterId[];
  /** Регионы, освобождённые только что. */
  freed: ChapterId[];
  /** Сыграть рассвет. */
  dawn: boolean;
}

/** Анимация для следующего показа карты или null, если показывать нечего. */
export function journeyPlan(progress: LevelProgress, seen: JourneySeen): JourneyPlan | null {
  const cleared = clearedCount(progress);
  const last = LEVELS.length - 1;
  const before = Math.min(Math.max(seen.walked, 0), cleared);
  const offset = cleared >= BASE_LEVELS.length ? BASE_LEVELS.length : 0;
  const crossed = (at: number) => before < offset + at && offset + at <= cleared;
  const revealed = CHAPTERS.filter((_, i) => i > 0 && crossed(i * PER_REGION)).map(c => c.id);
  const freed = CHAPTERS.filter((_, i) => crossed((i + 1) * PER_REGION)).map(c => c.id);
  const dawn = cleared >= LEVELS.length && !seen.dawn;
  const from = Math.min(before, last);
  const to = Math.min(cleared, last);
  const walk = to > from;
  if (!walk && !revealed.length && !freed.length && !dawn) return null;
  return { from, to, walk, revealed, freed, dawn };
}
