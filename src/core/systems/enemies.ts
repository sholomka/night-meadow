import { bearing } from '../navigation';
import { terrain, constrain } from '../areas';
import { patrolTarget } from './patrol';
import { BALANCE, ELITE, ENEMIES, PLAYER_START, wavePace, WEATHER } from '../config';
import type { GameEvent, GameState } from '../types';
import { enemyRadius } from './elites';
import { updateGhostMovement } from './ghost';
import { frostMovementDt } from './frost';
import { stunMovementShare } from './synergy';

import { updateEnemyKnockback } from './knockback';

/** Враги идут к герою, бьют при касании и расталкивают друг друга. */
export function updateEnemies(state: GameState, dt: number, events: GameEvent[]): void {
  const p = state.player;
  const pace = wavePace(state.story ? 0 : state.time);
  const bloodMoonSpeed = state.weather?.active?.kind === 'bloodMoon' ? WEATHER.bloodMoon.speedMultiplier : 1;
  const zone = state.story && terrain(state.story);
  const before = zone && state.enemies.map(({x,y}) => ({x,y}));
  for (const e of state.enemies) {
    if (e.dead) continue;
    const def = ENEMIES[e.kind];
    e.flash = Math.max(0, e.flash - dt);
    e.bladeCooldown = Math.max(0, e.bladeCooldown - dt);

    const aim = state.story && e.kind !== 'boss' && e.id !== state.story.guard
      ? patrolTarget(state.story.patrol, e, p) : p;
    const step = zone && aim === p ? bearing(zone,e,p,enemyRadius(e)) : aim;
    const dx = step.x - e.x;
    const dy = step.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const contact = step === p ? d : Math.hypot(p.x - e.x, p.y - e.y);
    const directionX = dx / d;
    const directionY = dy / d;
    const moveDt = frostMovementDt(e, dt) * stunMovementShare(e, dt) * (e.kind === 'boss' ? 1 : bloodMoonSpeed);
    if (e.swarm) {
      // Мышь роя летит по прямой и не преследует героя.
      e.x += e.swarm.vx * moveDt;
      e.y += e.swarm.vy * moveDt;
    } else {
      const speed = def.speed * (e.elite ? ELITE.speedMultiplier : 1) * (e.kind === 'boss' ? 1 : pace.speed);
      e.x += directionX * speed * moveDt;
      e.y += directionY * speed * moveDt;
    }

    updateGhostMovement(e, state.time, moveDt, directionX, directionY);

    if (contact < enemyRadius(e) + PLAYER_START.radius && p.invuln <= 0) {
      p.hp -= def.damage;
      p.invuln = BALANCE.contactInvuln;
      events.push({ type: 'playerHit', amount: def.damage });
      if (p.hp <= 0) {
        p.hp = 0;
        state.phase = 'dead';
        events.push({ type: 'gameOver' });
        return;
      }
    }

    updateEnemyKnockback(e, dt);
  }

  separate(state);
  if (zone && before) {
    state.enemies.forEach((e, i) => {
      const pos = constrain(zone, before[i]!, e, enemyRadius(e));
      e.x = pos.x;
      e.y = pos.y;
    });
    state.enemies = state.enemies.filter(e => !e.dead);
    return;
  }

  // Убираем мёртвых и обычных врагов, которые остались далеко позади.
  const maxX = state.view.w * BALANCE.enemyDespawnViewScale;
  const maxY = state.view.h * BALANCE.enemyDespawnViewScale + BALANCE.enemyDespawnExtraY;
  state.enemies = state.enemies.filter(
    (e) => !e.dead && (
      (Math.abs(e.x - p.x) < maxX && Math.abs(e.y - p.y) < maxY) || ENEMIES[e.kind].persistsOffscreen || e.elite
    ),
  );
}

/** Грубое расталкивание: каждый враг сравнивается с несколькими соседями по списку. */
function separate(state: GameState): void {
  const list = state.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    const aDef = ENEMIES[a.kind];
    if (aDef.ignoresCrowd || a.swarm || a.elite) continue;
    for (let j = i + 1; j < Math.min(list.length, i + 12); j++) {
      const b = list[j]!;
      const bDef = ENEMIES[b.kind];
      if (bDef.ignoresCrowd || b.swarm || b.elite) continue;
      const r = enemyRadius(a) + enemyRadius(b);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r || d2 < 0.01) continue;
      const d = Math.sqrt(d2);
      const push = (r - d) / 2 / d;
      a.x -= dx * push;
      a.y -= dy * push;
      b.x += dx * push;
      b.y += dy * push;
    }
  }
}
