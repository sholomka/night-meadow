import { RUN_LENGTH } from '../config';
import type { GameState } from '../types';

/** Сколько секунд осталось до рассвета. */
export const timeToDawn = (state: GameState): number => Math.max(0, RUN_LENGTH - state.time);
