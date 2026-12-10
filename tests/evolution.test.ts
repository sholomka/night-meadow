import { describe, expect, it } from 'vitest';
import { BALANCE, ENEMIES, LUNAR_EVOLUTION } from '../src/core/config';
import { chooseUpgrade, createGame } from '../src/core/game';
import { hasLunarEvolution, LUNAR_MAGNET_LEVEL } from '../src/core/systems/evolution';
import { spawnEnemy } from '../src/core/systems/spawning';
import { updateWeapons } from '../src/core/systems/weapons';
import type { GameEvent, GameState } from '../src/core/types';
import type { UpgradeId } from '../src/core/upgrades';

function choose(state: GameState, id: UpgradeId): void {
  state.phase = 'levelUp';
  state.upgradeChoices = [id];
  chooseUpgrade(state, id);
}

describe('Серп Луны', () => {
  it.each(['orbit', 'magnet'] as const)('нужны оба улучшения, последнее — %s', (last) => {
    const state = createGame({ seed: 1 });
    if (last === 'magnet') choose(state, 'orbit');
    for (let level = 1; level < LUNAR_MAGNET_LEVEL; level++) choose(state, 'magnet');
    expect(hasLunarEvolution(state)).toBe(false);
    choose(state, 'magnet');
    if (last === 'orbit') {
      expect(hasLunarEvolution(state)).toBe(false);
      choose(state, 'orbit');
    }
    expect(hasLunarEvolution(state)).toBe(true);
    expect(hasLunarEvolution(createGame({ seed: 1 }))).toBe(false);
  });

  it('клинок после эволюции достаёт дальше и наносит больше урона', () => {
    const state = createGame({ seed: 1 });
    state.fireTimer = 1;
    choose(state, 'orbit');
    const x = BALANCE.orbitRadius + ENEMIES.golem.radius + BALANCE.orbitBladeRadius + 1;
    const target = spawnEnemy(state, 'golem', { x, y: 0 });
    const events: GameEvent[] = [];

    updateWeapons(state, 0, events);
    expect(events).toHaveLength(0);

    for (let level = 0; level < LUNAR_MAGNET_LEVEL; level++) choose(state, 'magnet');
    updateWeapons(state, 0, events);

    const damage = state.stats.damage * BALANCE.orbitDamageMul * LUNAR_EVOLUTION.damageMultiplier;
    expect(events).toContainEqual({ type: 'enemyHit', x, y: 0, amount: damage });
    expect(target.hp).toBeCloseTo(target.maxHp - damage);
  });
});
