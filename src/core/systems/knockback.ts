import { KNOCKBACK } from '../config';
import type { Enemy, GameState } from '../types';

/**
 * Импульс отбрасывания от попадания: всегда от героя, одинаково для всех видов оружия.
 * Складывается с уже идущим импульсом и ограничивается потолком скорости, чтобы серия
 * попаданий не разгоняла врага бесконечно.
 */
export function applyKnockback(state: GameState, enemy: Enemy, damage = 0): void {
  const p = state.player;
  const dx = enemy.x - p.x;
  const dy = enemy.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const current = enemy.knockback;
  const bonus = Math.min(KNOCKBACK.maxBonus, Math.max(0, damage - KNOCKBACK.heavyThreshold) * KNOCKBACK.bonusPerDamage);
  const response = enemy.kind === 'boss' ? KNOCKBACK.bossResponse : enemy.elite ? KNOCKBACK.eliteResponse : 1;
  const impulse = (KNOCKBACK.impulse + bonus) * response;
  let vx = (current?.vx ?? 0) + nx * impulse;
  let vy = (current?.vy ?? 0) + ny * impulse;
  const speed = Math.hypot(vx, vy);
  if (speed > KNOCKBACK.maxSpeed) {
    const scale = KNOCKBACK.maxSpeed / speed;
    vx *= scale;
    vy *= scale;
  }
  enemy.knockback = { vx, vy };
}

/**
 * Двигает врага импульсом отбрасывания и гасит его экспоненциально.
 * Путь за шаг — точный интеграл затухания (∫v0·e^-kt dt), а не v·dt: так общий
 * пройденный путь не зависит от частоты кадров. Если скорость падает ниже порога
 * внутри шага, путь считается только до этого момента и эффект завершается сразу,
 * а не ждёт следующего шага.
 */
export function updateEnemyKnockback(enemy: Enemy, dt: number): void {
  const kb = enemy.knockback;
  if (!kb) return;
  const k = KNOCKBACK.decayRate;
  const speed = Math.hypot(kb.vx, kb.vy);
  if (speed <= KNOCKBACK.stopSpeed) {
    enemy.knockback = undefined;
    return;
  }
  const speedAfter = speed * Math.exp(-k * dt);
  if (speedAfter < KNOCKBACK.stopSpeed) {
    const factor = (1 - KNOCKBACK.stopSpeed / speed) / k;
    enemy.x += kb.vx * factor;
    enemy.y += kb.vy * factor;
    enemy.knockback = undefined;
    return;
  }
  const factor = (1 - Math.exp(-k * dt)) / k;
  enemy.x += kb.vx * factor;
  enemy.y += kb.vy * factor;
  const decay = Math.exp(-k * dt);
  enemy.knockback = { vx: kb.vx * decay, vy: kb.vy * decay };
}
