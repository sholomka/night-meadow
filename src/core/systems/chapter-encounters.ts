import { BALANCE, CHAPTER_WAVES, RUN_LENGTH } from '../config';
import type { GameEvent, GameState } from '../types';
import { spawnEnemy } from './spawning';
import { updateSwarm } from './swarm';

export function updateChapterEncounters(state: GameState, previousTime: number, events: GameEvent[]): void {
  if (state.chapterId === 'meadow') return updateSwarm(state, events);
  // Своих волн у Frost Peaks пока нет: их добавит задача уровней.
  if (state.chapterId === 'peaks') return;
  const { interval } = CHAPTER_WAVES[state.chapterId];
  if (state.time >= RUN_LENGTH || Math.floor(previousTime / interval) === Math.floor(state.time / interval)) return;

  const { x, y } = state.player;
  if (state.chapterId === 'marsh') {
    const radius = Math.hypot(state.view.w, state.view.h) / 2 + BALANCE.enemySpawnPadding;
    const rotation = state.rng.range(0, 2 * Math.PI);
    const { ghosts } = CHAPTER_WAVES.marsh;
    for (let i = 0; i < ghosts; i++) {
      const angle = rotation + i * 2 * Math.PI / ghosts;
      spawnEnemy(state, 'ghost', { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) });
    }
    return;
  }

  const { golemsPerSide, spacing } = CHAPTER_WAVES.ruins;
  const horizontal = Math.floor(state.time / interval) % 2 === 1;
  const distance = (horizontal ? state.view.w : state.view.h) / 2 + BALANCE.enemySpawnPadding;
  for (const side of [-1, 1]) {
    for (let i = 0; i < golemsPerSide; i++) {
      const offset = (i - (golemsPerSide - 1) / 2) * spacing;
      spawnEnemy(state, 'golem', {
        x: x + (horizontal ? side * distance : offset),
        y: y + (horizontal ? offset : side * distance),
      });
    }
  }
}
