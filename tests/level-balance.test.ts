import { expect, it } from 'vitest';
import { BALANCE, ENEMIES } from '../src/core/config';
import { createGame, step, chooseUpgrade } from '../src/core/game';
import { LEVELS, starsFor } from '../src/core/levels';
import type { GameEvent, GameState, Input } from '../src/core/types';
import type { UpgradeId } from '../src/core/upgrades';

const order: UpgradeId[] = [
  'fireRing', 'pierce', 'multishot', 'damage', 'fireRate', 'orbit',
  'lightning', 'regen', 'heart', 'magnet', 'speed',
];

// Маг подбирает ближайший опыт или приближается к боссу, обходя толпу и летящие снаряды.
function steer(state: GameState): Input {
  const p = state.player;
  const distance = (point: { x: number; y: number }) => Math.hypot(point.x - p.x, point.y - p.y);
  const target = state.enemies.find(enemy => enemy.kind === 'boss') ??
    state.gems.reduce<(typeof state.gems)[number] | undefined>(
      (best, gem) => !best || distance(gem) < distance(best) ? gem : best, undefined,
    ) ?? { x: 0, y: 0 };
  let bestScore = -Infinity;
  let input = { moveX: 0, moveY: 0 };
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const moveX = Math.cos(angle);
    const moveY = Math.sin(angle);
    const x = p.x + 68 * moveX;
    const y = p.y + 68 * moveY;
    let score = -Math.hypot(x - target.x, y - target.y) * 0.065;
    for (const enemy of state.enemies) {
      const gap = Math.max(0, Math.hypot(x - enemy.x, y - enemy.y) - ENEMIES[enemy.kind].radius);
      score -= 200 / (1 + (gap / 40) ** 3);
    }
    for (const shot of state.bossProjectiles) {
      score -= Math.max(0, 60 - Math.hypot(x - shot.x - shot.vx * 0.4, y - shot.y - shot.vy * 0.4));
    }
    if (score > bestScore) {
      bestScore = score;
      input = { moveX, moveY };
    }
  }
  return input;
}

it.each(LEVELS)('маг проходит $id за две–четыре минуты', level => {
  const completed = LEVELS.slice(0, LEVELS.indexOf(level)).filter(l => l.stage === 3).map(l => l.chapterId);
  const state = createGame({ levelId: level.id, seed: 42, campaign: { completed } });
  let events: GameEvent[] = [];
  while (state.time < 240 && state.phase === 'playing') {
    events = step(state, steer(state), BALANCE.maxDt);
    while (state.upgradeChoices.length > 0) {
      chooseUpgrade(state, order.find(id => state.upgradeChoices.includes(id))!);
    }
  }
  expect(state.phase).toBe('won');
  expect(state.time).toBeGreaterThanOrEqual(120);
  expect(state.time).toBeLessThanOrEqual(240);
  expect(state.objective.current).toBe(state.objective.target);
  expect(events).toContainEqual({ type: 'victory' });
  expect(events).toContainEqual({
    type: 'levelComplete', levelId: level.id, stars: starsFor(state.player.hp, state.player.maxHp),
  });
});

it('в начале позднего этапа враги появляются плотнее', () => {
  const counts = (['meadow-1', 'peaks-3'] as const).map(levelId => {
    const state = createGame({ levelId, seed: 42 });
    for (let frame = 0; frame < 60; frame++) step(state, { moveX: 0, moveY: 0 }, 1 / 60);
    return state.enemies.length;
  });
  expect(counts[1]!).toBeGreaterThan(counts[0]!);
});
