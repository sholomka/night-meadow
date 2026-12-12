import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { FIRE_RING } from '../src/core/config';
import { UPGRADES } from '../src/core/upgrades';
import { auraStrength, heroGear, heroTier, moteCount, tierReached } from '../src/render/hero-tiers';

describe('hero appearance', () => {
  it('maps every permanent rank and falls back for missing ranks', () => {
    expect(Array.from({ length: 12 }, (_, i) => heroTier(i + 1).index)).toEqual([0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4]);
    expect(heroTier(undefined).id).toBe('apprentice');
    expect(tierReached(6, 8)).toBeNull();
    expect(tierReached(2, 6)?.id).toBe('master');
  });

  it.each(['mage', 'warden', 'seer'] as const)('adds run power and evolution accents for %s', heroId => {
    const state = createGame({ heroId, seed: 1 });
    state.heroRank = 9;
    const start = heroGear(state);
    state.upgradeLevels.damage = 4;
    expect(heroGear(state).power).toBeGreaterThan(start.power);
    state.player.level = 30;
    const bright = heroGear(state);
    expect(bright).toEqual({ tier: 3, power: 1, lunar: false, solar: false });
    expect(auraStrength(bright)).toBeGreaterThan(auraStrength(start));
    expect(moteCount(bright)).toBeGreaterThan(moteCount(start));
    state.upgradeLevels.orbit = 1;
    state.upgradeLevels.magnet = UPGRADES.magnet.maxLevel;
    expect(heroGear(state)).toMatchObject({ lunar: true, solar: false });
    state.stats.fireRingLevel = FIRE_RING.levels.length;
    state.upgradeLevels.fireRate = UPGRADES.fireRate.maxLevel;
    expect(heroGear(state)).toMatchObject({ lunar: true, solar: true });
  });
});
