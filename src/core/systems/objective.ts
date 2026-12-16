import { route, updateAdventure } from '../adventure';
import { rollUpgradeChoices } from '../upgrades';
import { arrival } from './encounters';
import { summonBoss } from './boss';
import { starsFor, type LevelGoal } from '../levels';
import type { GameEvent, GameState } from '../types';

export function createObjective(goal: LevelGoal): GameState['objective'] {
  const target = goal.type === 'survive' ? goal.seconds : goal.type === 'kills' ? goal.count : 1;
  return { type: goal.type, target, current: 0 };
}

export function updateObjective(state: GameState, events: GameEvent[], dt = 0): void {
  if (state.endless) return;
  const goal = state.objective;
  if (state.adventure) {
    const quest = state.adventure;
    const signal = updateAdventure(state, quest, dt, events);
    goal.current = quest.index;
    if (signal === 'advance') {
      events.push({ type: 'waypoint', index: quest.index });
      if (quest.index < goal.target - 1) arrival(state, quest.index);
      state.upgradeChoices = rollUpgradeChoices(state);
      if (state.upgradeChoices.length) state.phase = 'levelUp';
    }
    if (signal === 'summon') summonBoss(state, events, route(state.levelId)[quest.index]);
    if (signal !== 'win') return;
    goal.current = goal.target;
  } else switch (goal.type) {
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
