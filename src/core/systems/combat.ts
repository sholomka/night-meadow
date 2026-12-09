import { ENEMIES } from '../config';
import type { Enemy, GameEvent, GameState } from '../types';

/** Наносит урон врагу; при смерти засчитывает убийство и роняет кристалл. */
export function damageEnemy(state: GameState, enemy: Enemy, amount: number, events: GameEvent[]): void {
  if (enemy.dead) return;
  enemy.hp -= amount;
  enemy.flash = 0.08;
  events.push({ type: 'enemyHit', x: enemy.x, y: enemy.y, amount });
  if (enemy.hp > 0) return;
  enemy.dead = true;
  state.kills += 1;
  state.gems.push({ x: enemy.x, y: enemy.y, value: ENEMIES[enemy.kind].xp, collected: false });
  events.push({ type: 'enemyKilled', x: enemy.x, y: enemy.y, kind: enemy.kind });
}
