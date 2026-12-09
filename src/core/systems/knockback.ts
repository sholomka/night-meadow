import { KNOCKBACK } from '../config';
import type { Enemy, GameState } from '../types';

/**
 * Импульс отбрасывания от попадания: всегда от героя, одинаково для всех видов оружия.
 * Складывается с уже идущим импульсом и ограничивается потолком скорости, чтобы серия
 * попаданий не разгоняла врага бесконечно.
 */
export function applyKnockback(state: GameState, enemy: Enemy): void {
  const p = state.player;
  const dx = enemy.x - p.x;
  const dy = enemy.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const current = state.knockback.get(enemy.id);
  let vx = (current?.vx ?? 0) + nx * KNOCKBACK.impulse;
  let vy = (current?.vy ?? 0) + ny * KNOCKBACK.impulse;
  const speed = Math.hypot(vx, vy);
  if (speed > KNOCKBACK.maxSpeed) {
    const scale = KNOCKBACK.maxSpeed / speed;
    vx *= scale;
    vy *= scale;
  }
  state.knockback.set(enemy.id, { vx, vy });
}

/** Двигает отброшенных врагов и гасит импульс; убирает записи умерших и исчезнувших врагов. */
export function updateKnockback(state: GameState, dt: number): void {
  if (state.knockback.size === 0) return;
  const decay = Math.exp(-KNOCKBACK.decayRate * dt);
  const alive = new Map(state.enemies.map((e) => [e.id, e] as const));
  for (const [id, k] of state.knockback) {
    const enemy = alive.get(id);
    if (!enemy) {
      state.knockback.delete(id);
      continue;
    }
    enemy.x += k.vx * dt;
    enemy.y += k.vy * dt;
    const vx = k.vx * decay;
    const vy = k.vy * decay;
    if (Math.hypot(vx, vy) < KNOCKBACK.stopSpeed) {
      state.knockback.delete(id);
    } else {
      state.knockback.set(id, { vx, vy });
    }
  }
}
