import type { Blow, Enemy, GameEvent, GameState } from '../types';
import { dropChest, enemyRadius, enemyXp } from './elites';
import { BALANCE, HERO_PROGRESS, WEATHER } from '../config';
import { applyKnockback } from './knockback';

/** Урон герою с учётом неуязвимости и перехода к завершению забега. */
export function hitPlayer(state: GameState, amount: number, events: GameEvent[], blow: Blow): void {
  const p = state.player;
  if (p.invuln > 0) return;
  p.hp = Math.max(0, p.hp - amount);
  p.invuln = BALANCE.contactInvuln;
  events.push({ type: 'playerHit', amount });
  if (p.hp === 0) {
    state.phase = 'dead';
    state.fatalBlow = { ...blow, damage: amount };
    events.push({ type: 'gameOver' });
  }
}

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
  const gemValue = enemyXp(enemy) * (state.weather?.active?.kind === 'bloodMoon' ? WEATHER.bloodMoon.gemMultiplier : 1);
  state.gems.push({ x: enemy.x, y: enemy.y, value: gemValue, collected: false });
  events.push({ type: 'enemyKilled', x: enemy.x, y: enemy.y, kind: enemy.kind,
    radius: enemyRadius(enemy), phase: enemy.phase });
  if (enemy.elite) dropChest(state, enemy, events);
}
