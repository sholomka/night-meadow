import { RUN_LENGTH } from '../config';
import type { GameEvent, GameState } from '../types';

/** Цель забега: дожил до рассвета — победа. Время не уходит дальше RUN_LENGTH. */
export function updateDawn(state: GameState, events: GameEvent[]): void {
  if (state.phase !== 'playing' || state.time < RUN_LENGTH) return;
  state.time = RUN_LENGTH;
  state.phase = 'won';
  events.push({ type: 'victory' });
}

/** Сколько секунд осталось до рассвета. */
export const timeToDawn = (state: GameState): number => Math.max(0, RUN_LENGTH - state.time);
