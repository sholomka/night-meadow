import { describe, expect, it } from 'vitest';
import { ENEMIES, enemyPool } from '../src/core/config';
import { createGame } from '../src/core/game';
import { updateEnemies } from '../src/core/systems/enemies';
import { spawnEnemy } from '../src/core/systems/spawning';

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
});
