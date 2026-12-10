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
    const magnetRadius = p.level === 1 ? BALANCE.firstLevelMagnetRadius : state.stats.magnet;
    if (d > 0 && d < magnetRadius) {
      const step = Math.min(d, BALANCE.gemMagnetSpeed * dt);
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
