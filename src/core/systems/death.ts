import { BOSS_NAMES, ENEMIES } from '../config';
import { secretName } from '../legacy';
import type { AttackKind, Blow, Enemy, GameState } from '../types';
import { sentinel } from './encounters';

/** Имя врага так, как его видел игрок: у стражей и тайных боссов оно своё. */
export function attackerName(state: GameState, enemy: Enemy): string {
  const secret = secretName(enemy);
  if (secret) return secret;
  if (enemy.kind === 'boss') {
    return state.story || state.adventure ? sentinel(state.levelId).name : BOSS_NAMES[state.chapterId];
  }
  if (state.story && state.story.guard === enemy.id) {
    return state.chapterId === 'meadow' ? 'Toll Keeper' : 'Gate Guardian';
  }
  return (enemy.elite ? 'Elite ' : '') + ENEMIES[enemy.kind].name;
}

/** Описание удара. Имя запоминаем сразу: стрелок может погибнуть раньше, чем долетит снаряд. */
export function blowFrom(state: GameState, enemy: Enemy, attack: AttackKind): Blow {
  return { attack, source: attackerName(state, enemy) };
}
