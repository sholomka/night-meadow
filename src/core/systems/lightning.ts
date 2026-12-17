import { LIGHTNING, SOVEREIGN } from '../config';
import type { Enemy, GameEvent, GameState, Vec } from '../types';
import { damageEnemy } from './combat';

/** Ближайший живой враг к точке from в пределах radius, кроме уже задетых. */
function nearestWithin(state: GameState, from: Vec, radius: number, skip: Set<number>): Enemy | undefined {
  let best: Enemy | undefined;
  let bestD = radius * radius;
  for (const e of state.enemies) {
    if (e.dead || skip.has(e.id)) continue;
    if (state.story?.aim && from === state.player) {
      const {x,y} = state.story.aim;
      if ((e.x-from.x)*x + (e.y-from.y)*y < 0) continue;
    }
    const d = (e.x - from.x) ** 2 + (e.y - from.y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/**
 * Цепная молния: раз в перезарядку бьёт ближайшего врага в радиусе, затем
 * перескакивает на ближайшего ещё не задетого врага рядом с предыдущей целью.
 * Урон на каждом перескоке падает.
 */
export function updateLightning(state: GameState, dt: number, events: GameEvent[]): void {
  const level = Math.min(state.stats.lightningLevel, LIGHTNING.targets.length - 1);
  if (level <= 0) return;

  state.lightningTimer = Math.max(0, state.lightningTimer - dt);
  if (state.lightningTimer > 0 || (state.story && !state.story.aim)) return;

  const p = state.player;
  const hit = new Set<number>();
  const first = nearestWithin(state, p, LIGHTNING.radius, hit);
  // Нет цели — молния ждёт заряженной, пока кто-нибудь не подойдёт.
  if (!first) return;

  state.lightningTimer = LIGHTNING.cooldown[level] ?? 0;
  const maxTargets = LIGHTNING.targets[level] ?? 0;
  const points: Vec[] = [{ x: p.x, y: p.y }];
  let damage = LIGHTNING.damage[level] ?? 0;
  let target: Enemy | undefined = first;
  while (target && hit.size < maxTargets) {
    hit.add(target.id);
    points.push({ x: target.x, y: target.y });
    damageEnemy(state, target, damage, events);
    damage *= state.heroId === 'sovereign' ? SOVEREIGN.lightningFalloff : LIGHTNING.damageFalloff;
    target = nearestWithin(state, target, LIGHTNING.jumpRadius, hit);
  }
  events.push({ type: 'lightning', points, targets: [...hit] });
}
