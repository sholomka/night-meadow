import { BALANCE, ECLIPSE } from '../config';
import type { EnemyKind, GameEvent, GameState } from '../types';
import { makeElite } from './elites';
import { spawnEnemy } from './spawning';

interface Ambush {
  hint: string;
  first: number;
  interval: number;
  turn: number;
  pack: readonly (readonly [Exclude<EnemyKind, 'boss'>, number])[];
}

const stages = new Map<string, Ambush>(Object.entries(ECLIPSE.stages));

export function eclipseHint(id: string): string {
  return stages.get(id)?.hint ?? '';
}

export function eclipseWaves(state: GameState, dt: number, events: GameEvent[]): void {
  if (state.story || state.endless || state.adventure || state.bossSpawnIndex > 0 || dt <= 0) return;
  const stage = stages.get(state.levelId);
  if (!stage || state.time < stage.first) return;

  // Время уже обновлено. Левая граница шага принадлежит предыдущему кадру.
  const wave = Math.floor((state.time - stage.first) / stage.interval);
  if (state.time - dt >= stage.first + wave * stage.interval) return;

  const radius = Math.hypot(state.view.w, state.view.h) / 2 + BALANCE.enemySpawnPadding;
  for (const [index, [kind, degrees]] of stage.pack.entries()) {
    const angle = (degrees + wave * stage.turn) * Math.PI / 180;
    const enemy = spawnEnemy(state, kind, {
      x: state.player.x + Math.cos(angle) * radius,
      y: state.player.y + Math.sin(angle) * radius,
    });
    if (index === 0 && (wave + 1) % ECLIPSE.eliteEvery === 0) {
      makeElite(enemy);
      events.push({ type: 'eliteSpawn', x: enemy.x, y: enemy.y });
    }
  }
}
