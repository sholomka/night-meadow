interface DailyResult {
  time: number;
  kills: number;
}

const sessionBests = new Map<string, DailyResult>();

function isBetter(result: DailyResult, best: DailyResult): boolean {
  return result.time > best.time || (result.time === best.time && result.kills > best.kills);
}

export function recordDailyBest(date: string, result: DailyResult): DailyResult {
  const key = `night-meadow-daily-best.${date}`;
  let best = sessionBests.get(date) ?? result;
  if (isBetter(result, best)) best = result;
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Number.isFinite(saved?.time) && saved.time >= 0
      && Number.isSafeInteger(saved.kills) && saved.kills >= 0 && !isBetter(best, saved)) {
      best = { time: saved.time, kills: saved.kills };
      sessionBests.set(date, best);
      return best;
    }
  } catch { /* Нет сохранённого результата. */ }
  try { localStorage.setItem(key, JSON.stringify(best)); } catch { /* Доступна только текущая сессия. */ }
  sessionBests.set(date, best);
  return best;
}
