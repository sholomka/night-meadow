import { expect, it } from 'vitest';
import { BOSS_BY_CHAPTER, BOSS_NAMES, ENCOUNTERS, ENEMIES } from '../src/core/config';
import { route } from '../src/core/adventure';
import { createGame } from '../src/core/game';
import { BASE_LEVELS as LEVELS } from '../src/core/levels';
import { arrival, expeditionEnemy, sentinel } from '../src/core/systems/encounters';

it.each(LEVELS)('$id: состав зависит от региона и воспроизводится по seed', ({ id }) => {
  const state = createGame({ levelId: id, seed: 42 });
  const replay = createGame({ levelId: id, seed: 42 });
  const { pool, reinforcements } = ENCOUNTERS[id];
  for (let index = 0; index <= 4; index++) {
    const choices = [...pool, ...reinforcements.slice(0, index)];
    const rolls = Array.from({ length: 128 }, () => expeditionEnemy(state, index));
    expect(rolls).toEqual(rolls.map(() => replay.rng.pick(choices)));
    expect(new Set(rolls)).toEqual(new Set(choices));
    expect(rolls).not.toContain('boss');
  }
});

it('старт и финал не создают отряд и не расходуют случайные числа', () => {
  const state = createGame({ seed: 97 });
  arrival(state, 0);
  arrival(state, route(state.levelId).length - 1);
  expect(state.enemies).toHaveLength(0);
  expect(state.rng.next()).toBe(createGame({ seed: 97 }).rng.next());
});

it.each(LEVELS)('$id: отряд появляется с одной стороны на безопасном расстоянии', ({ id }) => {
  for (let index = 1; index < route(id).length - 1; index++) {
    const state = createGame({ levelId: id, seed: index });
    const p = state.player;
    p.x = -1250;
    p.y = 830;
    arrival(state, index);
    const squad = state.enemies;
    expect(squad.length).toBeGreaterThanOrEqual(2);
    expect(squad.length).toBeLessThanOrEqual(4);
    const first = squad[0]!;
    for (const enemy of squad) {
      expect(enemy.elite).toBeFalsy();
      expect(enemy.kind).not.toBe('boss');
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      expect(Math.hypot(dx, dy)).toBeGreaterThan(290);
      expect(dx * (first.x - p.x) + dy * (first.y - p.y)).toBeGreaterThan(0);
      for (const other of squad) {
        if (enemy === other) continue;
        expect(Math.hypot(enemy.x - other.x, enemy.y - other.y))
          .toBeGreaterThan(ENEMIES[enemy.kind].radius + ENEMIES[other.kind].radius);
      }
    }
  }
});

it('у каждого этапа свой состав, строй и залп, здоровье стражей растёт', () => {
  const pools = new Set<string>();
  const formations = new Set<string>();
  const volleys = new Set<string>();
  let hp = 0;
  for (const { id, stage, chapterId } of LEVELS) {
    const { pool, reinforcements, squad } = ENCOUNTERS[id];
    pools.add([...pool, ...reinforcements].sort().join());
    formations.add(JSON.stringify(squad.map(([, row, col]) => [row, col]).sort()));
    const boss = sentinel(id);
    volleys.add(boss.angles.join());
    expect(boss.hp).toBeGreaterThan(hp);
    hp = boss.hp;
    if (stage === 3) {
      expect(boss).toEqual({ name: BOSS_NAMES[chapterId], ...BOSS_BY_CHAPTER[chapterId] });
    }
  }
  for (const variants of [pools, formations, volleys]) expect(variants.size).toBe(LEVELS.length);
});
