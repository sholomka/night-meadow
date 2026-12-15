import { afterEach, expect, it, vi } from 'vitest';
import { equip, parseInventory } from '../src/core/equipment';
import { damageBonus, materials, maxRank, parseForge, transact, upgradeCost } from '../src/core/forge';
import { createGame } from '../src/core/game';
import type { GameEvent } from '../src/core/types';
import { applyForge, gather } from '../src/ui/forge';

function workshop() {
  const inventory = parseInventory(JSON.stringify({ owned: ['thorn', 'mail'] }));
  return { inventory, gold: 1000, forge: parseForge(null) };
}

afterEach(() => vi.unstubAllGlobals());

it('protects every hero’s gear and pays only once after the last unequip', () => {
  const start = workshop();
  const both = equip(equip(start.inventory, 'mage', 'mail'), 'knight', 'mail');
  const knight = equip(both, 'mage', 'mail');
  expect(transact({ ...start, inventory: knight }, 'sell', 'mail')).toBeUndefined();
  const sold = transact({ ...start, inventory: equip(knight, 'knight', 'mail') }, 'sell', 'mail')!;
  expect(sold.gold).toBe(start.gold + 1);
  expect(sold.inventory.owned).toEqual(['thorn']);
  expect(transact(sold, 'sell', 'mail')).toBeUndefined();
  expect(transact(sold, 'sell', 'unknown')).toBeUndefined();
  expect(start.inventory.owned).toEqual(['thorn', 'mail']);
});

it('charges both materials, rejects duplicates and cannot recycle sales into more crafts', () => {
  const start = workshop();
  start.forge.ore = 8;
  expect(transact(start, 'craft', 'dawn')).toBeUndefined();
  start.forge.embers = 2;
  const crafted = transact(start, 'craft', 'dawn')!;
  expect(crafted.forge).toEqual(parseForge(null));
  expect(crafted.inventory.owned).toContain('dawn');
  expect(transact({ ...start, inventory: crafted.inventory }, 'craft', 'dawn')).toBeUndefined();
  const sold = transact(crafted, 'sell', 'dawn')!;
  expect(transact(sold, 'craft', 'dawn')).toBeUndefined();
  expect(start.forge).toMatchObject({ ore: 8, embers: 2 });
});

it('limits upgrades to affordable owned weapons and clears ranks on sale', () => {
  let state = workshop();
  expect(transact(state, 'upgrade', 'mail')).toBeUndefined();
  expect(transact(state, 'upgrade', 'rapier')).toBeUndefined();
  expect(transact({ ...state, gold: NaN }, 'upgrade', 'thorn')).toBeUndefined();
  for (let rank = 0; rank < maxRank; rank++) {
    const gold = state.gold;
    expect(transact({ ...state, gold: upgradeCost(rank) - 1 }, 'upgrade', 'thorn')).toBeUndefined();
    state = transact(state, 'upgrade', 'thorn')!;
    expect(state.gold).toBe(gold - upgradeCost(rank));
    expect(state.forge.ranks.thorn).toBe(rank + 1);
  }
  expect(transact(state, 'upgrade', 'thorn')).toBeUndefined();
  expect(transact(state, 'sell', 'thorn')!.forge.ranks).toEqual({});
});

it('ignores malformed balances and invalid ranks', () => {
  expect(parseForge('{')).toEqual(parseForge(null));
  expect(parseForge(JSON.stringify({
    ore: -3, embers: 2.5, ranks: { mail: 1, dawn: maxRank + 1, thorn: 1, rapier: '1' },
  }))).toEqual({ ore: 0, embers: 0, ranks: { thorn: 1 } });
});

it('applies saved ranks once and only to a matching loadout', () => {
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ ranks: { thorn: 2 } }) });
  const inventory = equip(workshop().inventory, 'mage', 'thorn');
  const mage = createGame({ inventory });
  const other = createGame({ inventory, heroId: 'warden' });
  const before = mage.stats.damage, base = other.stats.damage;
  applyForge(mage);
  applyForge(mage);
  applyForge(other);
  expect(mage.stats.damage).toBeCloseTo(before * (1 + damageBonus(2)));
  expect(other.stats.damage).toBe(base);
});

it('counts chest, boss and level rewards once and keeps them through storage failure', () => {
  const s = createGame();
  const events: GameEvent[] = [
    { type: 'chestOpened', reward: 'heal', x: 0, y: 0 },
    { type: 'enemyKilled', kind: 'boss', x: 0, y: 0 },
    { type: 'victory' }, { type: 'levelComplete', levelId: s.levelId, stars: 2 },
  ];
  expect(materials(events)).toEqual({ ore: 2, embers: 2 });
  vi.stubGlobal('localStorage', undefined);
  expect(gather(s, events)).toContain('2 ore');
  expect(gather(s, [...events])).toBeUndefined();
  const setItem = vi.fn();
  vi.stubGlobal('localStorage', { setItem });
  gather(s, [{ type: 'chestOpened', reward: 'upgrade', x: 0, y: 0 }]);
  expect(setItem).toHaveBeenCalledWith('night-meadow-forge-v1',
    JSON.stringify({ ore: 3, embers: 2, ranks: {} }));
});
