import { describe, expect, it } from 'vitest';
import { ENEMIES, enemyPool, PLAYER_START } from '../src/core/config';
import { createGame } from '../src/core/game';
import { updateEnemies } from '../src/core/systems/enemies';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameEvent } from '../src/core/types';

describe('Призрак', () => {
  it('появляется после 90 секунд и встречается чаще к третьей минуте', () => {
    const ghostChance = (time: number) => {
      const pool = enemyPool(time);
      return pool.filter((kind) => kind === 'ghost').length / pool.length;
    };

    expect(ghostChance(89)).toBe(0);
    expect(ghostChance(90)).toBe(0);
    expect(ghostChance(91)).toBeGreaterThan(0);
    expect(ghostChance(180)).toBeGreaterThan(ghostChance(91));
  });

  it('приближается к герою и меняет направление бокового движения', () => {
    const state = createGame({ seed: 1 });
    const ghost = spawnEnemy(state, 'ghost', { x: 200, y: 0 });
    ghost.phase = 0;
    const dt = 1 / 60;
    let minY = ghost.y;

    for (let i = 0; i < 60; i++) {
      state.time += dt;
      updateEnemies(state, dt, []);
      minY = Math.min(minY, ghost.y);
    }

    expect(Math.hypot(ghost.x, ghost.y)).toBeLessThan(150);
    expect(minY).toBeLessThan(-1);
    expect(ghost.y).toBeGreaterThan(minY + 1);
  });

  it.each([true, false])('призрак и слизень не расталкиваются (призрак первый: %s)', (ghostFirst) => {
    const state = createGame({ seed: 1 });
    const first = spawnEnemy(state, ghostFirst ? 'ghost' : 'slime', { x: 100, y: 0 });
    const second = spawnEnemy(state, ghostFirst ? 'slime' : 'ghost', { x: 101, y: 0 });

    updateEnemies(state, 0, []);

    expect(first).toMatchObject({ x: 100, y: 0 });
    expect(second).toMatchObject({ x: 101, y: 0 });
  });

  it('слизень движется к герою по прямой', () => {
    const state = createGame({ seed: 1 });
    const slime = spawnEnemy(state, 'slime', { x: 120, y: 160 });
    const dt = 0.05;
    state.time += dt;
    updateEnemies(state, dt, []);

    const remaining = 200 - ENEMIES.slime.speed * dt;
    expect(slime.x).toBeCloseTo(remaining * 0.6);
    expect(slime.y).toBeCloseTo(remaining * 0.8);
  });

  it.each([
    { ghosts: 10, expectedDistance: 2 * ENEMIES.slime.radius },
    { ghosts: 11, expectedDistance: 1 },
  ])('призраки занимают позиции в окне поиска соседей (призраков: $ghosts)', ({ ghosts, expectedDistance }) => {
    const state = createGame({ seed: 1 });
    const first = spawnEnemy(state, 'slime', { x: 100, y: 0 });
    for (let i = 0; i < ghosts; i++) {
      spawnEnemy(state, 'ghost', { x: 100, y: 0 });
    }
    const second = spawnEnemy(state, 'slime', { x: 101, y: 0 });

    updateEnemies(state, 0, []);

    expect(second.x - first.x).toBeCloseTo(expectedDistance);
  });

  it.each(['ghost', 'slime'] as const)('первым наносит урон %s, если он стоит первым в списке', (kind) => {
    const state = createGame({ seed: 1 });
    spawnEnemy(state, kind, { x: 1, y: 0 });
    spawnEnemy(state, kind === 'ghost' ? 'slime' : 'ghost', { x: -1, y: 0 });
    const events: GameEvent[] = [];

    updateEnemies(state, 1 / 60, events);

    expect(events).toEqual([{ type: 'playerHit', amount: ENEMIES[kind].damage }]);
  });

  it('призрак наносит контактный урон по дистанции до движения', () => {
    const state = createGame({ seed: 1 });
    const contactRadius = ENEMIES.ghost.radius + PLAYER_START.radius;
    const ghost = spawnEnemy(state, 'ghost', { x: contactRadius + 1, y: 0 });
    const events: GameEvent[] = [];

    updateEnemies(state, 1 / 20, events);

    expect(Math.hypot(ghost.x, ghost.y)).toBeLessThan(contactRadius);
    expect(events).toEqual([]);

    updateEnemies(state, 0, events);

    expect(events).toEqual([{ type: 'playerHit', amount: ENEMIES.ghost.damage }]);
  });
});
