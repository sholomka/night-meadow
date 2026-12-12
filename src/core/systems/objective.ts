import { starsFor, type LevelGoal } from '../levels';
import type { GameEvent, GameState } from '../types';

export function createObjective(goal: LevelGoal): GameState['objective'] {
  const target = goal.type === 'survive' ? goal.seconds : goal.type === 'kills' ? goal.count : 1;
  return { type: goal.type, target, current: 0 };
}

export function updateObjective(state: GameState, events: GameEvent[]): void {
  const goal = state.objective;
  switch (goal.type) {
    case 'survive': goal.current = Math.min(state.time, goal.target); break;
    case 'kills': goal.current = Math.min(state.kills, goal.target); break;
    case 'boss':
      if (events.some(event => event.type === 'enemyKilled' && event.kind === 'boss')) goal.current = 1;
      break;
  }
  if (goal.current < goal.target) return;
  state.phase = 'won';
  events.push({ type: 'victory' }, {
    type: 'levelComplete', levelId: state.levelId, stars: starsFor(state.player.hp, state.player.maxHp),
  });
}
