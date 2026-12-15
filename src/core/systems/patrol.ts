import { ENEMIES, PATROL } from '../config';
import type { Enemy, EnemyKind, GameEvent, GameState, Vec } from '../types';
import { spawnEnemy } from './spawning';

import type { Area, Zone } from '../areas';

interface Scout {
  enemy: Enemy;
  pack: number;
  next: Vec;
  back: Vec;
}

export interface Patrol {
  zone?: Zone;
  discovered: Set<number>;
  ambushed: Set<number>;
  idle: Map<number, Scout>;
}

export function createPatrol(): Patrol {
  return { discovered: new Set(), ambushed: new Set(), idle: new Map() };
}

export function patrolTarget(p: Patrol, e: Enemy, player: Vec): Vec {
  return p.idle.get(e.id)?.next ?? player;
}

function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Дозор ходит параллельно осям. Проверяем весь коридор с запасом на радиус врага.
function clear(a: Area, r: number, from: Vec, to = from): boolean {
  const left = Math.min(from.x, to.x) - r;
  const right = Math.max(from.x, to.x) + r;
  const top = Math.min(from.y, to.y) - r;
  const bottom = Math.max(from.y, to.y) + r;
  return left >= 0 && right <= a.width && top >= 0 && bottom <= a.height &&
    !a.blocks.some(b => left < b.x + b.w / 2 && right > b.x - b.w / 2 &&
      top < b.y + b.h / 2 && bottom > b.y - b.h / 2);
}

function waypoint(a: Area, home: Vec, r: number, vertical: boolean): Vec {
  const d = PATROL.stride;
  const horizontal = [{ x: home.x + d, y: home.y }, { x: home.x - d, y: home.y }];
  const upright = [{ x: home.x, y: home.y + d }, { x: home.x, y: home.y - d }];
  const ends = vertical ? upright.concat(horizontal) : horizontal.concat(upright);
  return ends.find(end => clear(a, r, home, end)) ?? home;
}

/** Ищем свободное место от центра лагеря к краям. В тесноте пропускаем бойца. */
function deploy(s: GameState, a: Area, center: Vec, kind: EnemyKind): Enemy | undefined {
  const r = ENEMIES[kind].radius;
  for (let ring = 0; ring <= PATROL.rings; ring++) {
    for (let x = -ring; x <= ring; x++) {
      for (let y = -ring; y <= ring; y++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== ring) continue;
        const at = { x: center.x + x * PATROL.spacing, y: center.y + y * PATROL.spacing };
        if (distance(at, s.player) < PATROL.safeDistance || !clear(a, r, at)) continue;
        if (s.enemies.some(e => !e.dead && distance(e, at) < r + ENEMIES[e.kind].radius)) continue;
        return spawnEnemy(s, kind, at);
      }
    }
  }
}

export function updatePatrol(s: GameState, p: Patrol, a: Area, _dt: number, _events: GameEvent[]): void {
  if (p.zone !== a.zone) {
    Object.assign(p, createPatrol(), { zone: a.zone });
  }
  const squad = PATROL.squads[a.zone];
  const alerted = new Set<number>();
  a.packs.forEach((center, i) => {
    const d = distance(s.player, center);
    if (d > PATROL.reveal) return;
    if (!p.discovered.has(i)) {
      const kinds = p.discovered.size ? [...squad.scouts, squad.guard] : squad.scouts;
      p.discovered.add(i);
      kinds.forEach((kind, j) => {
        const enemy = deploy(s, a, center, kind);
        if (!enemy) return;
        const back = { x: enemy.x, y: enemy.y };
        const next = waypoint(a, back, ENEMIES[kind].radius, j % 2 === 0);
        p.idle.set(enemy.id, { enemy, pack: i, next, back });
      });
    }
    if (d <= PATROL.ambush && !p.ambushed.has(i)) {
      p.ambushed.add(i);
      alerted.add(i);
      for (const kind of squad.ambush) deploy(s, a, center, kind);
    }
  });

  // Даже если первый выстрел убил разведчика, весь его отряд начинает погоню.
  for (const { enemy, pack } of p.idle.values()) {
    if (enemy.dead || enemy.hp < enemy.maxHp || distance(enemy, s.player) <= PATROL.sight) {
      alerted.add(pack);
    }
  }
  for (const [id, scout] of p.idle) {
    if (alerted.has(scout.pack)) p.idle.delete(id);
    else if (distance(scout.enemy, scout.next) <= PATROL.arrival) {
      [scout.next, scout.back] = [scout.back, scout.next];
    }
  }
}
