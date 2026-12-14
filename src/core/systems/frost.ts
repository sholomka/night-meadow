import { FROST_PULSE } from '../config';
import type { Enemy, GameEvent, GameState } from '../types';

/** Заряженный импульс ждёт, пока в радиус войдёт хотя бы один враг. */
export function updateFrostPulse(state: GameState, dt: number, events: GameEvent[]): void {
  if (!state.stats.frostDuration) return;
  state.frostTimer = Math.max(0, state.frostTimer - dt);
  if (state.frostTimer > 0) return;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    const dx = enemy.x - state.player.x;
    const dy = enemy.y - state.player.y;
    if (dx * dx + dy * dy > FROST_PULSE.radius ** 2) continue;
    enemy.frostTime = state.stats.frostDuration;
    if (!state.frostTimer) {
      state.frostTimer = FROST_PULSE.interval;
      events.push({ type: 'frostPulse', x: state.player.x, y: state.player.y, radius: FROST_PULSE.radius });
    }
  }
}

/** Мороз влияет только на движение врага, включая часть шага до оттаивания. */
export function frostMovementDt(enemy: Enemy, dt: number): number {
  if (!enemy.frostTime) return dt;
  const slowed = Math.min(dt, enemy.frostTime);
  enemy.frostTime -= slowed;
  return dt - slowed * (1 - FROST_PULSE.speedMultiplier);
}
