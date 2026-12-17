import { terrain } from '../areas';
import { clearPath } from '../navigation';
import { BALANCE, ELITE, ENEMIES, LUNAR_EVOLUTION, SOVEREIGN } from '../config';
import type { Enemy, GameEvent, GameState, Input, RobotIndex, Vec } from '../types';
import { damageEnemy } from './combat';
import { hasLunarEvolution } from './evolution';
import { enemyRadius } from './elites';
import { createEnemyGrid } from './enemy-grid';

const MAX_ENEMY_RADIUS = Math.max(...Object.values(ENEMIES).map((enemy) => enemy.radius)) * ELITE.radiusMultiplier;
const GRID_MIN_ENEMIES = 500;
const GRID_MIN_QUERIES = 6;

/** Враг хотя бы частично попадает в кадр: камера держит мага в центре поля. */
export function isOnScreen(state: GameState, e: Enemy): boolean {
  const r = enemyRadius(e);
  return Math.abs(e.x - state.player.x) <= state.view.w / 2 + r
    && Math.abs(e.y - state.player.y) <= state.view.h / 2 + r;
}

/** Ближайший к стрелку враг среди видимых на экране. */
export function nearestEnemy(state: GameState, p: Vec = state.player): Enemy | undefined {
  let best: Enemy | undefined;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < bestD && isOnScreen(state, e) && (!state.story || clearPath(terrain(state.story),p,e))) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function robotPosition(state: GameState, index: RobotIndex): Vec {
  const side = index === 0 ? -1 : 1;
  return {
    x: state.player.x + side * SOVEREIGN.robotOffset,
    y: state.player.y - SOVEREIGN.hoverHeight + side * SOVEREIGN.bob * Math.sin(state.time * SOVEREIGN.frequency),
  };
}

function shoot(state: GameState, origin: Vec, angle: number, robot?: RobotIndex): void {
  state.projectiles.push({
    x: origin.x, y: origin.y, robot,
    vx: Math.cos(angle) * BALANCE.projectileSpeed,
    vy: Math.sin(angle) * BALANCE.projectileSpeed,
    life: BALANCE.projectileLife,
    pierce: state.stats.pierce,
    hit: new Set(),
  });
}

function updateRobots(state: GameState, dt: number): void {
  const timers = state.robotTimers;
  if (!timers) return;
  for (const index of [0, 1] as const) {
    timers[index] = Math.max(0, timers[index] - dt);
    if (timers[index] > 0) continue;
    const origin = robotPosition(state, index);
    const target = nearestEnemy(state, origin);
    if (!target) continue;
    shoot(state, origin, Math.atan2(target.y - origin.y, target.x - origin.x), index);
    timers[index] = SOVEREIGN.cooldown;
  }
}

export function orbitBladePosition(state: GameState, index: number): { x: number; y: number; angle: number } {
  const angle = state.time * BALANCE.orbitSpeed + (index * Math.PI * 2) / state.stats.orbitBlades;
  return {
    x: state.player.x + Math.cos(angle) * BALANCE.orbitRadius,
    y: state.player.y + Math.sin(angle) * BALANCE.orbitRadius,
    angle,
  };
}

/** Автострельба по ближайшему видимому врагу, полёт снарядов и вращающиеся клинки. */
export function updateWeapons(state: GameState, dt: number, events: GameEvent[], attack?: Input['attack'], autoFire = false): void {
  const p = state.player;
  const st = state.stats;

  state.fireTimer = Math.max(0, state.fireTimer - dt);
  const command = state.story ? attack ?? (autoFire ? true : undefined) : true;
  const target = command === true ? nearestEnemy(state) : undefined;
  const aim = command === true
    ? target ? {x:target.x-p.x, y:target.y-p.y} : state.story && attack === true ? {x:p.facing,y:0} : undefined
    : command;
  if (state.story) {
    state.story.aim = aim;
    if (aim?.x) p.facing = aim.x > 0 ? 1 : -1;
  }
  if (state.fireTimer === 0 && aim) {
    state.fireTimer = st.cooldown;
    const base = Math.atan2(aim.y, aim.x);
    for (let i = 0; i < st.projectiles; i++) {
      const a = base + (i - (st.projectiles - 1) / 2) * BALANCE.projectileSpread;
      shoot(state, p, a);
    }
  }

  updateRobots(state, dt);

  // При небольшой толпе дешевле пройти по всему списку.
  const grid = state.enemies.length >= GRID_MIN_ENEMIES
    && state.projectiles.length + st.orbitBlades >= GRID_MIN_QUERIES
    ? createEnemyGrid(state.enemies)
    : undefined;

  for (const b of state.projectiles) {
    if (state.story && !clearPath(terrain(state.story),b,{x:b.x+b.vx*dt,y:b.y+b.vy*dt})) {
      b.life = 0;
      continue;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    const nearby = grid?.nearby(b.x, b.y, BALANCE.projectileRadius + MAX_ENEMY_RADIUS) ?? state.enemies;
    for (const e of nearby) {
      if (e.dead || b.hit.has(e.id)) continue;
      const r = enemyRadius(e) + BALANCE.projectileRadius;
      if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 >= r * r) continue;
      b.hit.add(e.id);
      damageEnemy(state, e, b.robot === undefined ? st.damage : st.damage * SOVEREIGN.damageMultiplier, events);
      if (b.pierce <= 0) {
        b.life = 0;
        break;
      }
      b.pierce -= 1;
    }
  }
  state.projectiles = state.projectiles.filter((b) => b.life > 0);

  const evolved = hasLunarEvolution(state);
  const bladeRadius = BALANCE.orbitBladeRadius * (evolved ? LUNAR_EVOLUTION.bladeRadiusMultiplier : 1);
  const bladeDamage = st.damage * BALANCE.orbitDamageMul * (evolved ? LUNAR_EVOLUTION.damageMultiplier : 1);
  for (let i = 0; i < st.orbitBlades; i++) {
    const o = orbitBladePosition(state, i);
    const nearby = grid?.nearby(o.x, o.y, bladeRadius + MAX_ENEMY_RADIUS) ?? state.enemies;
    for (const e of nearby) {
      if (e.dead || e.bladeCooldown > 0) continue;
      const r = enemyRadius(e) + bladeRadius;
      if ((e.x - o.x) ** 2 + (e.y - o.y) ** 2 >= r * r) continue;
      damageEnemy(state, e, bladeDamage, events);
      e.bladeCooldown = BALANCE.orbitHitCooldown;
    }
  }
}
