import type { Enemy, GameEvent, GameState } from '../types';
import { dropChest, enemyRadius, enemyXp } from './elites';
import { HERO_PROGRESS } from '../config';
import { applyKnockback } from './knockback';

/**
 * Наносит урон врагу; при смерти засчитывает убийство и роняет кристалл.
 * Выживший враг получает отбрасывание от героя — общее для снаряда, клинка и молнии.
 */
export function damageEnemy(state: GameState, enemy: Enemy, amount: number, events: GameEvent[]): void {
  if (enemy.dead) return;
  // Крит бросает кубик только когда шанс есть: старые забеги остаются детерминированными.
  const critical = state.stats.critChance > 0 && state.rng.next() < state.stats.critChance;
  if (critical) amount *= HERO_PROGRESS.critMultiplier;
  enemy.hp -= amount;
  enemy.flash = 0.08;
  events.push({ type: 'enemyHit', x: enemy.x, y: enemy.y, amount, ...(critical && { critical }) });
  if (enemy.hp > 0) {
    applyKnockback(state, enemy, amount);
    return;
  }
  enemy.dead = true;
  state.kills += 1;
  state.gems.push({ x: enemy.x, y: enemy.y, value: enemyXp(enemy), collected: false });
  events.push({ type: 'enemyKilled', x: enemy.x, y: enemy.y, kind: enemy.kind,
    radius: enemyRadius(enemy), phase: enemy.phase });
  if (enemy.elite) dropChest(state, enemy, events);
}
