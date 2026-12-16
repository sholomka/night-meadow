import { BALANCE } from '../config';
import type { GameEvent, GameState } from '../types';
import { addXp } from './progression';

/** Притяжение и сбор кристаллов опыта. */
export function updatePickups(state: GameState, dt: number, events: GameEvent[]): void {
  const p = state.player;
  for (const g of state.gems) {
    const dx = p.x - g.x;
    const dy = p.y - g.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < state.stats.magnet) {
      const step = Math.min(d, BALANCE.gemMagnetSpeed * (1 + (state.talents?.pullSpeed ?? 0)) * dt);
      g.x += (dx / d) * step;
      g.y += (dy / d) * step;
    }
    if (Math.hypot(p.x - g.x, p.y - g.y) < BALANCE.gemPickupRadius) {
      g.collected = true;
      addXp(state, g.value, events);
    }
  }
  state.gems = state.gems.filter((g) => !g.collected);
}
