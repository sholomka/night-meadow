import { describe, expect, it, vi } from 'vitest';
import { HEROES } from '../src/core/campaign';
import { EQUIPMENT_GOLD } from '../src/core/config';
import { applyEquipment, awardItem, equip, gearSets, ITEMS, loadout, parseInventory, SLOTS } from '../src/core/equipment';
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
      expect(slots).toEqual([...SLOTS]);
    }
    for (const item of ITEMS) {
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(item.description).toMatch(/^[+-].*, [+-]/);
    }
  });

  it('round-trips the original twelve and extends a saved outfit one slot at a time', () => {
    const owned = ['briar','shroud','bell','veil','pelt','hourglass','halo','stole','fang','eclipse','pall','eye'];
    const mage = { crown:'veil', mantle:'stole', relic:'bell' };
    const saved = parseInventory(JSON.stringify({ owned, equipped:{ mage } }));
    expect(saved.owned).toEqual(owned);
    expect(saved.equipped.mage).toEqual(mage);
    saved.owned.push('thorn','mail','coil','moth','dawn');
    const outfit = ['thorn','mail','coil','moth'].reduce((inv,id) => equip(inv,'mage',id),saved);
    expect(loadout(parseInventory(JSON.stringify(outfit)),'mage').map(i => i.slot)).toEqual(SLOTS);
    const changed = equip(outfit,'mage','dawn');
    expect(changed.equipped.mage.weapon).toBe('dawn');
    expect(equip(changed,'mage','dawn').equipped.mage.weapon).toBeUndefined();
    expect(outfit.equipped.mage.weapon).toBe('thorn');
  });

  it('has four complete sets and awards each tier once at the stated threshold', () => {
    const sets = gearSets([]);
    expect(sets).toHaveLength(4);
    expect(sets.flatMap(s => s.pieces).sort()).toEqual(ITEMS.map(i => i.id).sort());
    for (const [index,set] of sets.entries()) {
      let inv = collection();
      for (const [i,id] of set.pieces.entries()) {
        inv = equip(inv,'mage',id);
        const worn = loadout(inv,'mage');
        const result = gearSets(worn)[index]!;
        expect(result.count).toBe(i+1);
        expect(result.bonuses.map(b => b.active)).toEqual([i>=2,i>=4,i>=6]);
      }
    }
    const inventory = ['briar','pelt','fang'].reduce((inv,id) => equip(inv,'mage',id),collection());
    const full = createGame({ inventory });
    const replaced = createGame({ inventory:equip(inventory,'mage','shroud') });
    expect(full.stats.magnet - replaced.stats.magnet).toBe(12);
  });

  it('activates all seven legendary powers and scales three with equipped pieces', () => {
    const inventory = ITEMS.filter(i => i.rarity==='legendary').reduce((inv,i) => equip(inv,'mage',i.id),collection());
    const before = createGame().stats;
    const { stats } = createGame({ inventory });
    for (const key of ['pierce','projectiles','orbitBlades','lightningLevel'] as const) {
      expect(stats[key]).toBe(before[key]+1);
    }
    expect(stats.regen).toBeCloseTo(before.regen+0.35);
    expect(stats.critChance).toBeCloseTo(before.critChance+0.15+0.07);
    expect(stats.magnet).toBe(before.magnet-15+35);
    const solo = createGame({ inventory:equip(collection(),'mage','forge') });
    expect(solo.stats.regen).toBeCloseTo(before.regen+0.05);
  });

  it('keeps every full outfit within starting stat budgets', () => {
    const base = createGame();
    const groups = SLOTS.map(slot => ITEMS.filter(i => i.slot===slot));
    for (let n=0; n<4**groups.length; n++) {
      const items = groups.map((group,i) => group[(n >> (2*i)) & 3]!);
      const player = { ...base.player }, stats = { ...base.stats };
      applyEquipment({ ...base, player, stats }, items);
      if (!(player.hp>=base.player.hp*0.7 && player.speed>=base.player.speed*0.8 &&
        stats.cooldown>=base.stats.cooldown*0.65 && stats.damage<=base.stats.damage*1.7 &&
        stats.magnet>=base.stats.magnet*0.5 && stats.critChance<=base.stats.critChance+0.45 &&
        stats.regen<=base.stats.regen+1)) {
        throw Error('Outfit exceeds budget: '+items.map(item => item.id).join(', '));
      }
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
    expect(inv.equipped).toEqual({ mage: { crown: 'briar' }, seer: {}, warden: {}, knight: {}, sovereign: {} });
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
