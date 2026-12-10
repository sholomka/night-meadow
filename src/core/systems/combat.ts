import type { Enemy, GameEvent, GameState } from '../types';
import { dropChest, enemyXp } from './elites';
import { applyKnockback } from './knockback';

/**
 * Наносит урон врагу; при смерти засчитывает убийство и роняет кристалл.
 * Выживший враг получает отбрасывание от героя — общее для снаряда, клинка и молнии.
 */
export function damageEnemy(state: GameState, enemy: Enemy, amount: number, events: GameEvent[]): void {
  if (enemy.dead) return;
  enemy.hp -= amount;
  enemy.flash = 0.08;
  events.push({ type: 'enemyHit', x: enemy.x, y: enemy.y, amount });
  if (enemy.hp > 0) {
    applyKnockback(state, enemy);
    return;
  }
  enemy.dead = true;
  state.kills += 1;
  state.gems.push({ x: enemy.x, y: enemy.y, value: enemyXp(enemy), collected: false });
  events.push({ type: 'enemyKilled', x: enemy.x, y: enemy.y, kind: enemy.kind });
  if (enemy.elite) dropChest(state, enemy, events);
}
