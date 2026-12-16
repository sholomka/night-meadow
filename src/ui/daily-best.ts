interface DailyResult {
  time: number;
  kills: number;
}

/** Один ключ на все дни: журнал нужен только для текущей даты и не копится в хранилище. */
const REPLAY_KEY = 'night-meadow-daily-replay';

interface DailyReplay {
  date: string;
  log: string;
}

let sessionReplay: DailyReplay | undefined;
const sessionBests = new Map<string, DailyResult>();

function isBetter(result: DailyResult, best: DailyResult): boolean {
  return result.time > best.time || (result.time === best.time && result.kills > best.kills);
}

/** Журнал лучшего забега за дату. Пригодность самого журнала проверяет ядро. */
export function loadDailyReplay(date: string): string | null {
  if (sessionReplay?.date === date) return sessionReplay.log;
  try {
    const saved = JSON.parse(localStorage.getItem(REPLAY_KEY) ?? 'null');
    if (saved?.date === date && typeof saved.log === 'string') return saved.log;
  } catch { /* Нет пригодной записи. */ }
  return null;
}

function saveDailyReplay(date: string, log: string | null): void {
  sessionReplay = log ? { date, log } : undefined;
  try {
    // Сначала убираем прежний журнал: если новый не поместится, старый не выдаст себя за лучший.
    localStorage.removeItem(REPLAY_KEY);
    if (sessionReplay) localStorage.setItem(REPLAY_KEY, JSON.stringify(sessionReplay));
  } catch { /* Доступна только текущая сессия. */ }
}

/** Сохраняет лучший результат дня, а вместе с ним — журнал этого забега, если он передан. */
export function recordDailyBest(date: string, result: DailyResult, log?: string | null): DailyResult {
  const best = keepBest(date, result);
  if (log !== undefined && best.time === result.time && best.kills === result.kills) saveDailyReplay(date, log);
  return best;
}

function keepBest(date: string, result: DailyResult): DailyResult {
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
