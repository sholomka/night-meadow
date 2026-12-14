import { describe, expect, it, vi } from 'vitest';
import { HEROES } from '../src/core/campaign';
import { EQUIPMENT_GOLD } from '../src/core/config';
import { applyEquipment, awardItem, equip, ITEMS, loadout, parseInventory } from '../src/core/equipment';
import { createGame } from '../src/core/game';

function collection() {
  return parseInventory(JSON.stringify({ owned: ITEMS.map(item => item.id) }));
}

describe('equipment', () => {
  it('covers every slot at every rarity with unique ids and names', () => {
    expect(new Set(ITEMS.map(item => item.id)).size).toBe(ITEMS.length);
    expect(new Set(ITEMS.map(item => item.name)).size).toBe(ITEMS.length);
    for (const rarity of ['common', 'rare', 'epic', 'legendary']) {
      const slots = ITEMS.filter(item => item.rarity === rarity).map(item => item.slot);
      expect(slots).toEqual(expect.arrayContaining(['crown', 'mantle', 'relic']));
    }
    for (const item of ITEMS) {
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(item.description).toMatch(/^[+-].*, [+-]/);
    }
  });

  it('starts empty and recovers only owned items in matching slots', () => {
    for (const raw of [null, '{', 'null', '[]', '{"owned":42}']) {
      const inv = parseInventory(raw);
      expect(inv.owned).toEqual([]);
      for (const hero of HEROES) expect(loadout(inv, hero.id)).toEqual([]);
      expect(equip(inv, 'mage', 'briar')).toBe(inv);
    }
    const inv = parseInventory(JSON.stringify({
      owned: ['briar', 1, null, 'briar', 'unknown', '__proto__'],
      equipped: { mage: { crown: 'briar', mantle: 'briar', relic: 'bell' }, ghost: { crown: 'briar' } },
    }));
    expect(inv.owned).toEqual(['briar']);
    expect(inv.equipped).toEqual({ mage: { crown: 'briar' }, seer: {}, warden: {}, knight: {} });
  });

  it('replaces and toggles per hero without mutating earlier inventories', () => {
    const original = equip(equip(collection(), 'mage', 'bell'), 'mage', 'briar');
    const changed = equip(equip(original, 'seer', 'briar'), 'mage', 'halo');
    expect(loadout(original, 'mage').map(item => item.id)).toEqual(['briar', 'bell']);
    expect(loadout(original, 'seer')).toEqual([]);
    expect(parseInventory(JSON.stringify(changed))).toEqual(changed);
    const removed = equip(changed, 'mage', 'halo');
    expect(removed.equipped.mage).toEqual({ relic: 'bell' });
    expect(removed.equipped.seer).toEqual({ crown: 'briar' });
    expect(changed.equipped.mage.crown).toBe('halo');
  });

  it('applies bonuses and penalties on top of existing stats', () => {
    const state = createGame();
    state.stats.critChance = 0.1;
    const before = { ...state.stats };
    const inv = equip(equip(equip(collection(), 'mage', 'eclipse'), 'mage', 'stole'), 'mage', 'eye');
    const speed = state.player.speed;
    const hp = state.player.maxHp;
    applyEquipment(state, loadout(inv, 'mage'));
    expect(state.stats.damage).toBeCloseTo(before.damage * 1.16);
    expect(state.player.speed).toBeCloseTo(speed * 0.96);
    expect(state.stats.regen).toBeCloseTo(before.regen + 0.25);
    expect(state.stats.cooldown).toBeCloseTo(before.cooldown * 1.04);
    expect(state.stats.critChance).toBeCloseTo(0.25);
    expect(state.player.maxHp).toBe(hp - 8);
    expect(state.player.hp).toBe(hp - 8);
  });

  it.each(['chest', 'clear', 'boss'] as const)('awards a first item and pays only for repeats from %s', source => {
    const empty = parseInventory(null);
    const first = awardItem(empty, createGame({ seed: 42 }), source);
    expect(empty.owned).toEqual([]);
    expect(first.inventory.owned).toEqual([first.item.id]);
    expect(first.gold).toBe(0);
    const repeat = awardItem(first.inventory, createGame({ seed: 42 }), source);
    expect(repeat.item).toEqual(first.item);
    expect(repeat.inventory).toEqual(first.inventory);
    expect(repeat.gold).toBe(EQUIPMENT_GOLD[first.item.rarity]);
    expect(repeat.gold).toBeGreaterThan(0);
  });

  it('gives bosses the largest epic and legendary ranges', () => {
    const state = createGame();
    const next = vi.spyOn(state.rng, 'next');
    const tiers = (roll: number) => (['chest', 'clear', 'boss'] as const).map(source => {
      next.mockReturnValueOnce(roll);
      return awardItem(parseInventory(null), state, source).item.rarity;
    });
    expect(tiers(0.5)).toEqual(['common', 'rare', 'epic']);
    expect(tiers(0.85)).toEqual(['rare', 'epic', 'legendary']);
    expect(tiers(0.99)).toEqual(['legendary', 'legendary', 'legendary']);
  });
});
