import { describe, expect, it } from 'vitest';
import { FIRE_RING } from '../src/core/config';
import { chooseUpgrade, createGame, step } from '../src/core/game';
import { hasSolarEvolution, updateFireRing } from '../src/core/systems/fire-ring';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameEvent, GameState } from '../src/core/types';
import { availableUpgrades, UPGRADES, type UpgradeId } from '../src/core/upgrades';

function choose(state: GameState, id: UpgradeId) {
  state.phase = 'levelUp';
  state.upgradeChoices = [id];
  chooseUpgrade(state, id);
}

function advance(state: GameState, frames: number) {
  const events: GameEvent[] = [];
  for (let i = 0; i < frames; i++) updateFireRing(state, 1 / 60, events);
  return events;
}

describe('Огненный круг', () => {
  it('появляется после выбора и усиливается до пятого уровня', () => {
    const state = createGame({ seed: 1 });
    expect(advance(state, 60)).toEqual([]);
    for (const [index, level] of FIRE_RING.levels.entries()) {
      choose(state, 'fireRing');
      expect(state.stats.fireRingLevel).toBe(index + 1);
      state.fireRingTimer = 0;
      const events = step(state, { moveX: 0, moveY: 0 }, 1 / 60);
      expect(events).toContainEqual({ type: 'fireRing', x: 0, y: 0, maxRadius: level.radius, evolved: false });
      expect(state.fireRing?.damage).toBe(level.damage);
      expect(state.fireRingTimer).toBe(level.cooldown);
    }
    expect(availableUpgrades(state)).not.toContain('fireRing');
  });

  it('накрывает каждого врага на пути один раз и остаётся в точке запуска', () => {
    const state = createGame({ seed: 1 });
    choose(state, 'fireRing');
    const { radius, damage } = FIRE_RING.levels[0];
    const enemies = [16, -16, radius, radius + 1].map(x => spawnEnemy(state, 'golem', { x, y: 0 }));
    const hp = enemies[0]!.hp;
    advance(state, 1);
    expect(enemies.every(e => e.hp === hp)).toBe(true);
    state.player.y = 100;
    const events = advance(state, 60);
    expect(events.filter(e => e.type === 'enemyHit')).toHaveLength(3);
    expect(enemies.map(e => e.hp)).toEqual([hp - damage, hp - damage, hp - damage, hp]);
    expect(enemies[0]!.knockback).toBeDefined();
    expect(state.fireRing).toBeUndefined();
    expect(advance(state, 300).filter(e => e.type === 'fireRing')).toEqual([
      { type: 'fireRing', x: 0, y: 100, maxRadius: radius, evolved: false },
    ]);
  });

  it('при обоих максимумах оставляет горящую кромку на две секунды', () => {
    const state = createGame({ seed: 1 });
    const max = FIRE_RING.levels.length;
    for (let i = 1; i < max; i++) choose(state, 'fireRing');
    for (let i = 1; i < UPGRADES.fireRate.maxLevel!; i++) choose(state, 'fireRate');
    const handsFirst = createGame({ seed: 1 });
    for (let i = 0; i < UPGRADES.fireRate.maxLevel!; i++) choose(handsFirst, 'fireRate');
    for (let i = 1; i < max; i++) choose(handsFirst, 'fireRing');
    expect(hasSolarEvolution(handsFirst)).toBe(false);
    choose(state, 'fireRing');
    expect(hasSolarEvolution(state)).toBe(false);
    choose(state, 'fireRate');
    expect(hasSolarEvolution(state)).toBe(true);

    expect(advance(state, 31)).toContainEqual(expect.objectContaining({ type: 'fireRing', evolved: true }));
    const edge = spawnEnemy(state, 'golem', { x: state.fireRing!.maxRadius, y: 0 });
    const center = spawnEnemy(state, 'golem', { x: 0, y: 0 });
    const hp = edge.hp;
    advance(state, 121);
    expect(edge.hp).toBe(hp - FIRE_RING.burnDamage * FIRE_RING.burnDuration / FIRE_RING.burnInterval);
    expect(center.hp).toBe(hp);
    expect(state.fireRing).toBeUndefined();
  });
});
