import { BALANCE, ENEMIES, GHOST_MOVEMENT, PLAYER_START } from '../config';
import type { GameEvent, GameState } from '../types';

import { updateEnemyKnockback } from './knockback';

/** Враги идут к герою, бьют при касании и расталкивают друг друга. */
export function updateEnemies(state: GameState, dt: number, events: GameEvent[]): void {
  const p = state.player;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const def = ENEMIES[e.kind];
    e.flash = Math.max(0, e.flash - dt);
    e.bladeCooldown = Math.max(0, e.bladeCooldown - dt);

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.x += (dx / d) * def.speed * dt;
    e.y += (dy / d) * def.speed * dt;

    if (e.kind === 'ghost') {
      const lateral = GHOST_MOVEMENT.lateralSpeed * dt
        * Math.sin(state.time * GHOST_MOVEMENT.angularFrequency + e.phase);
      e.x -= (dy / d) * lateral;
      e.y += (dx / d) * lateral;
    }

    if (d < def.radius + PLAYER_START.radius && p.invuln <= 0) {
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

  // Убираем мёртвых и тех, кто остался далеко позади.
  const maxX = state.view.w * 1.5;
  const maxY = state.view.h * 1.5 + 200;
  state.enemies = state.enemies.filter(
    (e) => !e.dead && Math.abs(e.x - p.x) < maxX && Math.abs(e.y - p.y) < maxY,
  );
}

/** Грубое расталкивание: каждый враг сравнивается с несколькими соседями по списку. */
function separate(state: GameState): void {
  const list = state.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    if (a.kind === 'ghost') continue;
    for (let j = i + 1; j < Math.min(list.length, i + 12); j++) {
      const b = list[j]!;
      if (b.kind === 'ghost') continue;
      const r = ENEMIES[a.kind].radius + ENEMIES[b.kind].radius;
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
