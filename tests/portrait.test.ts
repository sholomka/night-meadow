import { afterEach, expect, it, vi } from 'vitest';
import { createGame } from '../src/core/game';
import * as adornments from '../src/render/adornments';
import * as hero from '../src/render/hero';
import { HeroPortrait } from '../src/render/portrait';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('reuses the fallback and refreshes the portrait on gear, hero and tier changes', () => {
  const gradient = () => ({ addColorStop() {} });
  const brush = new Proxy({ createRadialGradient: gradient, createLinearGradient: gradient }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  const context = vi.fn((type: string) => type === '2d' ? brush : null);
  vi.stubGlobal('document', { createElement: () => ({ getContext: context }) });
  const draw = vi.spyOn(hero, 'drawHero');
  const gear = vi.spyOn(adornments, 'drawAdornments');
  const portrait = new HeroPortrait();
  const state = createGame();
  portrait.show(state, 0);
  portrait.show(state, 0);
  expect(draw).toHaveBeenCalledTimes(1);
  state.equipment = [{
    id: 'ring', name: 'Ring', description: '', rarity: 'legendary', slot: 'relic', color: '#ffc477',
  }];
  for (const heroId of ['mage', 'warden', 'seer', 'knight'] as const) {
    state.heroId = heroId;
    for (let tier = 0; tier < 5; tier++) {
      portrait.show(state, tier);
      expect(draw.mock.lastCall?.[4]).toBe(heroId);
      expect(draw.mock.lastCall?.[5]?.tier).toBe(tier);
      expect(gear.mock.lastCall?.[1]).toBe(state.equipment);
    }
  }
  portrait.stop();
  portrait.show(state, 4);
  expect(draw).toHaveBeenCalledTimes(22);
  expect(context.mock.calls.filter(([type]) => type === 'webgl2')).toHaveLength(1);
});
