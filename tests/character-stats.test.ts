import { describe, expect, it } from 'vitest';
import { equip, parseInventory } from '../src/core/equipment';
import { createGame } from '../src/core/game';
import { createHeroProgress } from '../src/core/hero-progress';
import { createMetaProgress } from '../src/core/systems/meta';
import { characterStats } from '../src/ui/character-stats';

describe('characterStats', () => {
  it('reads the combined campaign, meta, talent and gear bonuses from a new run', () => {
    const meta = createMetaProgress();
    meta.levels.heart = meta.levels.speed = 1;
    const heroProgress = createHeroProgress();
    Object.assign(heroProgress.mage.talents, {
      vigor: 1, stride: 1, might: 1, quickcast: 1, precision: 1, gatherer: 1, mending: 1,
    });
    const inventory = parseInventory(JSON.stringify({
      owned: ['veil', 'stole', 'fang'],
      equipped: { mage: { crown: 'veil', mantle: 'stole', relic: 'fang' } },
    }));
    const state = createGame({ campaign: { completed: ['meadow'] }, meta, heroProgress, inventory });
    const lines = characterStats(state);
    expect(Object.fromEntries(lines.map(l => [l.id, l.value]))).toEqual({
      maxHp: '125', damage: '3.629', cooldown: '0.699s', speed: '162.225',
      critChance: '11%', magnet: '145', regen: '0.45 HP/s', pierce: '0',
    });
    for (const line of lines) {
      expect(line).toMatchObject({ next: line.value, delta: '', better: null });
    }
  });

  it('reverses bonuses and costs on removal without changing either state', () => {
    const inventory = parseInventory(null);
    inventory.owned.push('bell');
    const equipped = equip(inventory, 'warden', 'bell');
    const state = createGame({ heroId: 'warden', inventory: equipped });
    const preview = createGame({ heroId: 'warden', inventory: equip(equipped, 'warden', 'bell') });
    const before = structuredClone([state, preview]);
    const lines = characterStats(state, preview);
    expect(lines.find(l => l.id === 'cooldown')).toMatchObject({
      value: '0.714s', next: '0.7s', delta: '-0.014s', better: true,
    });
    expect(lines.find(l => l.id === 'magnet')).toMatchObject({ delta: '-20', better: false });
    expect(lines.find(l => l.id === 'damage')).toMatchObject({ delta: '', better: null });
    expect(characterStats(preview, state).find(l => l.id === 'cooldown'))
      .toMatchObject({ delta: '+0.014s', better: false });
    expect([state, preview]).toEqual(before);
  });

  it.each([
    ['mage', 'pierce', '0', '1'],
    ['warden', 'orbitBlades', '1', '2'],
    ['seer', 'lightningLevel', '1', '2'],
    ['knight', 'frostDuration', '1.5s', '2s'],
  ] as const)('shows the signature talent for %s', (heroId, id, value, next) => {
    const heroProgress = createHeroProgress();
    heroProgress[heroId].talents.signature = 1;
    const lines = characterStats(createGame({ heroId }), createGame({ heroId, heroProgress }));
    expect(lines.find(l => l.id === id)).toMatchObject({ value, next, better: true });
  });
});
