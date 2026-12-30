import { route } from '../src/core/adventure';
import { expect, it } from 'vitest';
import { BALANCE, ENEMIES, wavePace } from '../src/core/config';
import { spawnEnemy } from '../src/core/systems/spawning';
import { createGame, step, chooseUpgrade } from '../src/core/game';
import { BASE_LEVELS, LEVELS, starsFor } from '../src/core/levels';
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
  const site = state.adventure && route(state.levelId)[state.adventure.index];
  const target = state.enemies.find(enemy => enemy.kind === 'boss') ?? (site && distance(site) > site.radius * .62 ? site :
    state.gems.reduce<(typeof state.gems)[number] | undefined>(
      (best, gem) => !best || distance(gem) < distance(best) ? gem : best, undefined,
    ) ?? site ?? { x: 0, y: 0 });
  let bestScore = -Infinity;
  let input = { moveX: 0, moveY: 0 };
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const moveX = Math.cos(angle);
    const moveY = Math.sin(angle);
    const x = p.x + 68 * moveX;
    const y = p.y + 68 * moveY;
    let score = -Math.hypot(x - target.x, y - target.y) * (site ? .24 : .065);
    for (const enemy of state.enemies) {
      if (site && (Math.abs(x - enemy.x) > 160 || Math.abs(y - enemy.y) > 160)) continue;
      const gap = Math.max(0, Math.hypot(x - enemy.x, y - enemy.y) - ENEMIES[enemy.kind].radius);
      score -= 200 / (1 + (gap / 40) ** 3);
    }
    for (const shot of state.bossProjectiles) {
      score -= Math.max(0, 60 - Math.hypot(x - shot.x - shot.vx * 0.4, y - shot.y - shot.vy * 0.4));
    }
    // Телеграфы метеоритов — та же опасность, что и снаряды босса: маг обходит и их.
    for (const meteor of state.weather?.meteors ?? []) {
      const gap = Math.max(0, Math.hypot(x - meteor.x, y - meteor.y) - meteor.radius);
      score -= 200 / (1 + (gap / 40) ** 3);
    }
    if (score > bestScore) {
      bestScore = score;
      input = { moveX, moveY };
    }
  }
  return state.adventure ? { ...input, ultimate: true } : input;
}

it.each(BASE_LEVELS)('поход за мага без талантов: $id', level => {
  const completed = LEVELS.slice(0, LEVELS.indexOf(level)).filter(l => l.stage === 3).map(l => l.chapterId);
  const state = createGame({ levelId: level.id, seed: 42, campaign: { completed }, adventure: true });
  const sequence: string[] = [];
  while (state.time < 540 && state.phase === 'playing') {
    for (const event of step(state, steer(state), BALANCE.maxDt)) {
      if (['waypoint', 'bossSpawn', 'victory'].includes(event.type)) sequence.push(event.type);
    }
    while (state.upgradeChoices.length > 0) {
      chooseUpgrade(state, order.find(id => state.upgradeChoices.includes(id)) ?? state.upgradeChoices[0]!);
    }
  }
  expect(state.time).toBeGreaterThan(120);
  expect(state.phase).toBe('won');
  expect(sequence).toEqual([...route(level.id).slice(1).map(() => 'waypoint'), 'bossSpawn', 'victory']);
}, 15000);

it.each(LEVELS)('маг без талантов проходит $id за 4–9 минут', async level => {
  await new Promise(resolve => setTimeout(resolve, 0));
  const completed = LEVELS.slice(0, LEVELS.indexOf(level)).filter(l => l.stage === 3).map(l => l.chapterId);
  const state = createGame({ levelId: level.id, seed: 42, campaign: { completed } });
  let events: GameEvent[] = [];
  while (state.time < 540 && state.phase === 'playing') {
    events = step(state, steer(state), BALANCE.maxDt);
    while (state.upgradeChoices.length > 0) {
      chooseUpgrade(state, order.find(id => state.upgradeChoices.includes(id))!);
    }
  }
  expect(state.phase).toBe('won');
  expect(state.time).toBeGreaterThanOrEqual(240);
  expect(state.time).toBeLessThanOrEqual(540);
  expect(state.objective.current).toBe(state.objective.target);
  expect(events).toContainEqual({ type: 'victory' });
  expect(events).toContainEqual({
    type: 'levelComplete', levelId: level.id, stars: starsFor(state.player.hp, state.player.maxHp),
  });
}, 15000);

it('натиск усиливается, после него враги замедляются и реже появляются', () => {
  expect(wavePace(0).phase).toBe('normal');
  expect(wavePace(35)).toMatchObject({ phase: 'warning', seconds: 5, speed: 1 });
  expect(wavePace(230).speed).toBeGreaterThan(wavePace(50).speed);
  expect(wavePace(290).speed).toBe(wavePace(230).speed);
  const sample = (time: number) => {
    const state = createGame({ seed: 42 });
    state.time = time;
    const slime = spawnEnemy(state, 'slime', { x: 200, y: 0 });
    step(state, { moveX: 0, moveY: 0 }, BALANCE.maxDt);
    return { distance: 200 - slime.x, delay: state.spawnTimer };
  };
  const rush = sample(230);
  const recovery = sample(240);
  const normal = sample(255);
  expect(rush.distance).toBeGreaterThan(normal.distance);
  expect(recovery.distance).toBeCloseTo(normal.distance);
  expect(rush.delay).toBeLessThan(normal.delay);
  expect(recovery.delay).toBeGreaterThan(normal.delay);
});

it('в начале позднего этапа враги появляются плотнее', () => {
  const counts = (['meadow-1', 'peaks-3'] as const).map(levelId => {
    const state = createGame({ levelId, seed: 42 });
    for (let frame = 0; frame < 60; frame++) step(state, { moveX: 0, moveY: 0 }, 1 / 60);
    return state.enemies.length;
  });
  expect(counts[1]!).toBeGreaterThan(counts[0]!);
});
