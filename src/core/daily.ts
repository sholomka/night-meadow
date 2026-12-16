import { createGame } from './game';
import { createGhost, createReplayLog, decodeReplay } from './systems/replay';
import type { GameState } from './types';

/** Кодируем локальную календарную дату числом YYYYMMDD для генератора. */
export function dailyChallenge(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return { date: `${year}-${month}-${day}`, seed: Number(year + month + day) };
}

/**
 * Забег Daily: пишет журнал ввода и, если передан пригодный журнал, ведёт рядом призрака.
 * Размеры игровой области — по умолчанию, чтобы спавны совпадали на всех экранах.
 */
export function createDailyGame(seed: number, replay?: string | null): GameState {
  const options = { seed, levelId: 'meadow-1', heroId: 'mage' } as const;
  const state = createGame(options);
  state.recording = createReplayLog();
  const log = decodeReplay(replay);
  if (log) state.ghost = createGhost(createGame(options), log);
  return state;
}
