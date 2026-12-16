import { ACHIEVEMENTS, type AchievementProgress } from '../core/systems/achievements';

const storageKey = 'nightMeadow.achievements.1';
const knownIds = new Set(ACHIEVEMENTS.map(({ id }) => id));

export function parseAchievementProgress(raw: string | null): AchievementProgress {
  const progress: AchievementProgress = { counts: {}, unlocked: [] };
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<AchievementProgress> | null;
    for (const { metric } of ACHIEVEMENTS) {
      const count = saved?.counts?.[metric];
      if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) {
        progress.counts[metric] = count;
      }
    }
    const unlocked = saved?.unlocked;
    if (Array.isArray(unlocked)) {
      progress.unlocked = [...new Set(unlocked.filter(id => typeof id === 'string' && knownIds.has(id)))];
    }
  } catch { /* Повреждённое сохранение заменяется пустым прогрессом. */ }
  return progress;
}

export function loadAchievementProgress(): AchievementProgress {
  try { return parseAchievementProgress(localStorage.getItem(storageKey)); }
  catch { return parseAchievementProgress(null); }
}

export function saveAchievementProgress(progress: AchievementProgress): void {
  try { localStorage.setItem(storageKey, JSON.stringify(progress)); }
  catch { /* Прогресс остаётся доступен в текущей сессии. */ }
}
