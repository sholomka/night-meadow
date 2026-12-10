import { describe, expect, it } from 'vitest';
import { BALANCE, ENEMIES } from '../src/core/config';
import { createGame } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import { updateWeapons } from '../src/core/systems/weapons';
import type { GameEvent } from '../src/core/types';

describe('Сетка столкновений оружия', () => {
  it.each([2, 500])('снаряд выбирает первую цель по порядку списка при %s врагах', (count) => {
    const state = createGame({ seed: 1 });
    state.fireTimer = 1;
    const first = spawnEnemy(state, 'golem', { x: -63, y: 0 });
    const second = spawnEnemy(state, 'golem', { x: -65, y: 0 });
    for (let i = 2; i < count; i++) spawnEnemy(state, 'slime', { x: 200 + i, y: 100 });

    for (const x of [-64, -120, -130, -140, -150, -160]) {
      state.projectiles.push({ x, y: 0, vx: 0, vy: 0, life: 1, pierce: 0, hit: new Set() });
    }

    const events: GameEvent[] = [];
    updateWeapons(state, 0, events);

    expect(events).toEqual([{ type: 'enemyHit', x: first.x, y: first.y, amount: state.stats.damage }]);
    expect(first.hp).toBe(first.maxHp - state.stats.damage);
    expect(second.hp).toBe(second.maxHp);
  });

  it('крупная цель за границей соседней ячейки получает урон клинком', () => {
    const state = createGame({ seed: 1 });
    state.fireTimer = 1;
    state.stats.orbitBlades = 6;
    const boss = spawnEnemy(state, 'boss', { x: BALANCE.orbitRadius + ENEMIES.boss.radius, y: 0 });
    for (let i = 1; i < 500; i++) spawnEnemy(state, 'slime', { x: 250 + i, y: 100 });

    const events: GameEvent[] = [];
    updateWeapons(state, 0, events);

    expect(events).toContainEqual({ type: 'enemyHit', x: boss.x, y: boss.y, amount: state.stats.damage * BALANCE.orbitDamageMul });
  });
});
