import type { GameState, Input } from '../types';

/** Движение героя, регенерация и таймер неуязвимости. */
export function updatePlayer(state: GameState, input: Input, dt: number): void {
  const p = state.player;
  const len = Math.hypot(input.moveX, input.moveY);
  if (len > 0) {
    // По диагонали не быстрее, чем по прямой; аналоговый ввод (<1) замедляет.
    const k = Math.min(1, len) / len;
    p.x += input.moveX * k * p.speed * dt;
    p.y += input.moveY * k * p.speed * dt;
    if (input.moveX !== 0) p.facing = input.moveX > 0 ? 1 : -1;
  }
  p.hp = Math.min(p.maxHp, p.hp + state.stats.regen * dt);
  p.invuln = Math.max(0, p.invuln - dt);
}
