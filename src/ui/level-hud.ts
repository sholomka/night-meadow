/** Цель уровня в HUD: строка и доля полоски прогресса. Чистая функция без DOM. */
import type { LevelGoal } from '../core/levels';
import type { Objective } from '../core/types';
import { fmtTime } from './level-text';

export interface ObjectiveHud {
  text: string;
  /** Заполнение полоски от 0 до 1. */
  fraction: number;
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/**
 * survive: «Survive 1:12» — сколько осталось; kills: «Enemies 140/250»;
 * boss: до появления «Boss in 0:20» (полоска — ожидание), потом «Defeat the boss».
 */
export function objectiveHud(o: Objective, goal: LevelGoal, time: number): ObjectiveHud {
  if (o.type === 'survive') {
    return { text: `Survive ${fmtTime(Math.ceil(Math.max(0, o.target - o.current)))}`, fraction: clamp01(o.current / o.target) };
  }
  if (o.type === 'kills') {
    return { text: `Enemies ${Math.min(o.current, o.target)}/${o.target}`, fraction: clamp01(o.current / o.target) };
  }
  if (o.current < o.target && goal.type === 'boss' && time < goal.spawnAt) {
    return { text: `Boss in ${fmtTime(Math.ceil(goal.spawnAt - time))}`, fraction: clamp01(time / goal.spawnAt) };
  }
  return { text: o.current >= o.target ? 'Boss defeated' : 'Defeat the boss', fraction: clamp01(o.current / o.target) };
}
