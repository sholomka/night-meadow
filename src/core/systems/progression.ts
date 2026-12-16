import { nextXpRequirement } from '../config';
import { UPGRADES, rollUpgradeChoices, type UpgradeId } from '../upgrades';
import type { GameEvent, GameState } from '../types';

export function addXp(state: GameState, amount: number, events: GameEvent[]): void {
  state.player.xp += amount;
  checkLevelUp(state, events);
}

/** Если опыта хватает на уровень, ставит игру на паузу выбора улучшения. */
export function checkLevelUp(state: GameState, events: GameEvent[]): void {
  const p = state.player;
  if (state.phase !== 'playing' || p.xp < p.xpToNext) return;
  p.xp -= p.xpToNext;
  p.level += 1;
  p.xpToNext = nextXpRequirement(p.xpToNext);
  state.upgradeChoices = rollUpgradeChoices(state);
  if (state.upgradeChoices.length === 0) return; // всё уже прокачано до предела
  state.phase = 'levelUp';
  events.push({ type: 'levelUp' });
}

/** Применяет выбранное улучшение и возвращает игру в режим игры. */
export function chooseUpgrade(state: GameState, id: UpgradeId): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'levelUp' || !state.upgradeChoices.includes(id)) return events;
  state.story?.skills.push(id);
  state.recording?.choices.push(state.upgradeChoices.indexOf(id));
  UPGRADES[id].apply(state);
  state.upgradeLevels[id] = (state.upgradeLevels[id] ?? 0) + 1;
  state.upgradeChoices = [];
  state.phase = 'playing';
  // Опыта могло накопиться сразу на несколько уровней.
  checkLevelUp(state, events);
  return events;
}
