import type { GameState } from '../types';
import { UPGRADES } from '../upgrades';

export const LUNAR_EVOLUTION_NAME = 'Lunar Crescent';
export const LUNAR_MAGNET_LEVEL = UPGRADES.magnet.maxLevel ?? Infinity;

/** Лунные клинки усиливаются, когда Магнит достигает максимума. */
export function hasLunarEvolution(state: GameState): boolean {
  return (state.upgradeLevels.orbit ?? 0) > 0
    && (state.upgradeLevels.magnet ?? 0) >= LUNAR_MAGNET_LEVEL;
}
