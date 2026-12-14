import { describe, expect, it } from 'vitest';
import type { HeroId } from '../src/core/campaign';
import { ULTIMATE_CHARGE } from '../src/core/config';
import { createGame, step } from '../src/core/game';
import { updateEnemyKnockback } from '../src/core/systems/knockback';
import { spawnEnemy } from '../src/core/systems/spawning';
import { ULTIMATES } from '../src/core/systems/ultimate';

const idle = { moveX: 0, moveY: 0 };
const cast = { ...idle, ultimate: true };

function arena(heroId: HeroId) {
  const state = createGame({ heroId, seed: 1 });
  state.spawnTimer = state.fireTimer = state.lightningTimer = state.frostTimer = Infinity;
  return state;
}

describe('hero ultimates', () => {
  it('charges only in play, ignores early presses and waits at full charge', () => {
    const state = arena('mage');
    expect(state.charge).toBeGreaterThan(0);
    expect(state.charge).toBeLessThan(1);
    expect(step(state, cast, 0)).toEqual([]);
    state.charge = 0;
    for (let i = 0; i < 501; i++) step(state, idle, 0.05);
    expect(state.charge).toBe(1);
    state.phase = 'paused';
    expect(step(state, cast, 0.05)).toEqual([]);
    expect(state.charge).toBe(1);
    state.phase = 'playing';
    expect(step(state, cast, 0)).toContainEqual(expect.objectContaining({ type: 'ultimate' }));
    expect(state.charge).toBe(0);
    expect(step(state, cast, 0)).toEqual([]);
  });

  it('adds charge for ordinary kills', () => {
    const state = arena('seer');
    state.lightningTimer = 0;
    spawnEnemy(state, 'bat', { x: 100, y: 0 }).hp = 1;
    step(state, idle, 0);
    expect(state.kills).toBe(1);
    expect(state.charge).toBeCloseTo(ULTIMATE_CHARGE.initial + ULTIMATE_CHARGE.perKill);
  });

  it.each(['mage', 'warden', 'seer', 'knight'] as const)('%s hits only inside its circle', hero => {
    const state = arena(hero);
    state.charge = 1;
    state.player.hp -= 10;
    state.player.x = 40;
    const { radius, damage } = ULTIMATES[hero];
    const target = spawnEnemy(state, 'boss', { x: 40, y: -radius });
    const outside = spawnEnemy(state, 'bat', { x: 41 + radius, y: 0 });
    const victim = spawnEnemy(state, 'slime', { x: -100, y: 0 });
    const hp = target.hp;
    const events = step(state, cast, 0);
    expect(events).toContainEqual({ type: 'ultimate', hero, x: 40, y: 0, radius });
    expect(target.hp).toBe(hp - damage);
    expect(outside.dead).toBe(false);
    expect(victim.dead).toBe(true);
    expect(state.kills).toBe(1);
    expect(state.gems).toHaveLength(1);
    expect(state.charge).toBe(0);
    expect(target.y).toBe(-radius);
    if (hero === 'warden') {
      updateEnemyKnockback(target, 1/60);
      expect(target.y).toBeLessThan(-radius);
      updateEnemyKnockback(target, 1);
      expect(target.y).toBeCloseTo(-radius - ULTIMATES.warden.repel);
    }
    expect(target.frostTime ?? 0).toBe(hero === 'knight' ? ULTIMATES.knight.frostDuration : 0);
    expect(state.player.hp).toBe(state.player.maxHp - (hero === 'seer' ? 0 : 10));
  });
});
