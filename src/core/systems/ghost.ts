import { GHOST_MOVEMENT } from '../config';
import type { Enemy } from '../types';

/** Добавляет боковое движение призрака поперёк направления к герою. */
export function updateGhostMovement(
  enemy: Enemy,
  time: number,
  dt: number,
  directionX: number,
  directionY: number,
): void {
  if (enemy.kind !== 'ghost') return;

  const lateral = GHOST_MOVEMENT.lateralSpeed * dt
    * Math.sin(time * GHOST_MOVEMENT.angularFrequency + enemy.phase);
  enemy.x -= directionY * lateral;
  enemy.y += directionX * lateral;
}
