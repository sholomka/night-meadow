import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/core/campaign';
import { createGame } from '../src/core/game';
import {
  LEVELS, currentLevel, isLevelUnlocked, nextLevel, parseLevelProgress, recordLevel, starsFor, toCampaign, totalStars,
  type LevelProgress,
} from '../src/core/levels';

describe('Уровни кампании', () => {
  it('в каждой локации два набора по три этапа с боссом', () => {
    for (const { id } of CHAPTERS) {
      const stages = LEVELS.filter(l => l.chapterId === id);
      expect(stages.map(l => l.stage)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(stages[2]!.goal.type).toBe('boss');
      expect(stages[5]!.goal.type).toBe('boss');
    }
    expect(nextLevel(LEVELS[LEVELS.length - 1]!.id)).toBeNull();
  });

  it('открывает уровни по порядку и хранит лучшие звёзды', () => {
    let progress: LevelProgress = { stars: {} };
    expect(isLevelUnlocked(progress, 'meadow-2')).toBe(false);
    expect(recordLevel(progress, 'meadow-2', 3)).toBe(progress);
    progress = recordLevel(progress, 'meadow-1', 2);
    expect(isLevelUnlocked(progress, 'meadow-2')).toBe(true);
    expect(recordLevel(progress, 'meadow-1', 1)).toBe(progress);
    progress = recordLevel(progress, 'meadow-1', 3);
    expect(totalStars(progress)).toBe(3);
    expect(currentLevel(progress)).toBe('meadow-2');
    expect(parseLevelProgress(JSON.stringify(progress))).toEqual(progress);
  });

  it('переносит главы прежней версии и отбрасывает дыры в сохранении', () => {
    const migrated = parseLevelProgress(null, { completed: ['meadow'] });
    expect(Object.keys(migrated.stars)).toEqual(['meadow-1', 'meadow-2', 'meadow-3']);
    expect(toCampaign(migrated).completed).toEqual(['meadow']);
    expect(parseLevelProgress('{"stars":{"meadow-1":3,"meadow-3":2}}').stars).toEqual({ 'meadow-1': 3 });
    expect(parseLevelProgress('{').stars).toEqual({});
  });

  it('после старого финала открывается Eclipse без потери звёзд и повторных наград', () => {
    const legacy = { completed: CHAPTERS.map(c => c.id) };
    const stars = Object.fromEntries(LEVELS.slice(0, 12).map(l => [l.id, 3]));
    const saved = parseLevelProgress(JSON.stringify({ stars }), legacy);
    expect(saved.stars).toEqual(stars);
    expect(currentLevel(saved)).toBe('meadow-4');
    expect(currentLevel(parseLevelProgress(null, legacy))).toBe('meadow-4');
    expect(isLevelUnlocked(saved, 'meadow-5')).toBe(false);
    expect(toCampaign(recordLevel(saved, 'meadow-4', 2))).toEqual(legacy);
  });

  it('звёзды зависят от оставшегося здоровья', () => {
    expect([starsFor(100, 100), starsFor(50, 100), starsFor(10, 100)]).toEqual([3, 2, 1]);
  });

  it('createGame берёт локацию из уровня', () => {
    const state = createGame({ levelId: 'ruins-2', seed: 1 });
    expect(state.levelId).toBe('ruins-2');
    expect(state.chapterId).toBe('ruins');
    expect(createGame({ chapterId: 'marsh', seed: 1 }).levelId).toBe('marsh-1');
  });
});
