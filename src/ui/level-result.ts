/**
 * Итоги пройденного уровня: звёзды, награды, куда ведёт Next.
 * Чистые функции без DOM; экран собирает их в main.ts.
 */
import { CAMPAIGN_HP_PER_CHAPTER } from '../core/config';
import { CHAPTERS, HEROES, isHeroUnlocked } from '../core/campaign';
import {
  LEVELS, getLevel, isChapterCleared, isLevelUnlocked, nextLevel, starsFor, toCampaign, totalStars,
  type LevelId, type LevelProgress, type Stars,
} from '../core/levels';
import type { GameEvent } from '../core/types';
import { newlyUnlocked } from './campaign-ui';
import { chapterName } from './level-text';

type LevelComplete = Extract<GameEvent, { type: 'levelComplete' }>;

/**
 * Звёзды за победу: из события levelComplete, если оно пришло за этот уровень.
 * Иначе (победа по прежнему рассвету) — по оставшемуся здоровью, как считает starsFor.
 */
export function outcomeStars(event: LevelComplete | null, levelId: LevelId, hp: number, maxHp: number): Stars {
  return event && event.levelId === levelId ? event.stars : starsFor(hp, maxHp);
}

export interface LevelResult {
  levelId: LevelId;
  stars: Stars;
  /** Звёзды до этого забега (0 — уровень проходится впервые). */
  previousBest: number;
  newBest: boolean;
  /** Строки наград для экрана итогов. */
  rewards: string[];
  next: LevelId | null;
  /** Next ведёт в другую локацию. */
  nextIsNewChapter: boolean;
  /** Пройден последний уровень кампании. */
  campaignComplete: boolean;
  totalStars: number;
  maxStars: number;
}

export function levelResult(before: LevelProgress, after: LevelProgress, levelId: LevelId, stars: Stars, gold: number): LevelResult {
  const level = getLevel(levelId);
  const previousBest = before.stars[levelId] ?? 0;
  const rewards: string[] = [];
  if (gold > 0) rewards.push(`+${gold} gold`);
  if (previousBest && stars > previousBest) rewards.push(`New best: ${stars} stars`);
  const chapterNow = !isChapterCleared(before, level.chapterId) && isChapterCleared(after, level.chapterId);
  if (chapterNow) rewards.push(`${chapterName(level.chapterId)} cleared: +${CAMPAIGN_HP_PER_CHAPTER} health forever`);
  const oldCampaign = toCampaign(before);
  const newCampaign = toCampaign(after);
  for (const hero of newlyUnlocked(HEROES, id => isHeroUnlocked(oldCampaign, id), id => isHeroUnlocked(newCampaign, id))) {
    rewards.push(`New hero: ${hero.name}`);
  }
  for (const chapter of CHAPTERS) {
    const first = LEVELS.find(l => l.chapterId === chapter.id)!.id;
    if (!isLevelUnlocked(before, first) && isLevelUnlocked(after, first)) rewards.push(`New location: ${chapter.name}`);
  }
  if (levelId === 'peaks-3' && !previousBest) rewards.push('New map: Eclipse · 12 stages unlocked in sequence');
  const next = nextLevel(levelId);
  return {
    levelId,
    stars,
    previousBest,
    newBest: stars > previousBest,
    rewards,
    next,
    nextIsNewChapter: next !== null && getLevel(next).chapterId !== level.chapterId,
    campaignComplete: next === null,
    totalStars: totalStars(after),
    maxStars: LEVELS.length * 3,
  };
}

/** Подпись кнопки Next на экране итогов. */
export function nextLabel(result: LevelResult): string {
  if (!result.next) return 'Epilogue';
  if (result.next === 'meadow-4') return 'Next · Eclipse';
  return result.nextIsNewChapter ? `Next · ${chapterName(getLevel(result.next).chapterId)}` : 'Next level';
}
