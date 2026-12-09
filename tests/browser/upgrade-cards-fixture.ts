import { nextXpRequirement } from '../../src/core/config';
import { createGame as createRun, type CreateGameOptions } from '../../src/core/game';
import type { GameState } from '../../src/core/types';

export * from '../../src/core/game';

export let game: GameState;

export function createGame(options: CreateGameOptions): GameState {
  game = createRun({ ...options, seed: 42 });
  const { x, y, xpToNext } = game.player;
  // Одного кристалла хватает ровно на два повышения уровня.
  game.gems.push({ x, y, value: xpToNext + nextXpRequirement(xpToNext), collected: false });
  return game;
}
