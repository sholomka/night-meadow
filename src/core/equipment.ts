import { HEROES, type HeroId } from './campaign';
import { EQUIPMENT_GOLD, EQUIPMENT_WEIGHTS } from './config';
import { GEAR, LEGENDARY, SETS, type Modifier } from './gear-config';
import type { GameState } from './types';

export const SLOTS = ['crown', 'mantle', 'relic', 'weapon', 'armor', 'ring', 'amulet'] as const;
const RARITIES = ['common', 'rare', 'epic', 'legendary'] as const;
export type Slot = typeof SLOTS[number];
export type Rarity = typeof RARITIES[number];
export type Item = {
  id: string;
  name: string;
  slot: Slot;
  rarity: Rarity;
  color: string;
  description: string;
};
export type Inventory = {
  owned: string[];
  equipped: Record<HeroId, Partial<Record<Slot, string>>>;
};

function describe([stat, value]: Modifier): string {
  const units = {
    pierce: ' spark pierce', orbitBlades: ' lunar blade', lightningLevel: ' lightning level', projectiles: ' spark per shot',
    damage: '% spark and blade damage', speed: '% move speed', cooldown: '% shot cooldown',
    health: ' max HP', magnet: ' pickup radius', regen: ' HP/s', crit: '% crit chance',
  };
  return (value > 0 ? '+' : '') + value + units[stat];
}

function legendary(entry: typeof GEAR[number], count: number) {
  if (entry.rarity !== 'legendary') return;
  const [name, [stat, value], perPiece] = LEGENDARY[entry.id];
  const modifier: Modifier = [stat, value * (perPiece ? count : 1)];
  return { modifier, text: name + ' · ' + describe([stat,value]) + (perPiece ? ' per equipped item' : '') };
}

export const ITEMS: readonly Item[] = GEAR.map(entry => {
  const { bonus, cost, ...item } = entry;
  const effect = legendary(entry, 1);
  return { ...item, description: [describe(bonus), describe(cost)].join(', ') + (effect ? '. ' + effect.text : '') };
});

export function gearSets(items: readonly Item[]) {
  const ids = new Set(items.map(item => item.id));
  return SETS.map(({ name, pieces, bonuses }) => {
    const count = pieces.filter(id => ids.has(id)).length;
    return {
      name, pieces, count,
      bonuses: bonuses.map(([required, modifier]) => ({
        required, modifier, active: count >= required, text: describe(modifier),
      })),
    };
  });
}

const byId = new Map(ITEMS.map(item => [item.id, item]));

export function parseInventory(raw: string | null): Inventory {
  const inv: Inventory = { owned: [], equipped: { mage: {}, warden: {}, seer: {}, knight: {}, sovereign: {} } };
  if (!raw) return inv;
  let saved: Partial<Inventory> | null;
  try {
    saved = JSON.parse(raw);
  } catch {
    return inv;
  }
  if (!Array.isArray(saved?.owned)) return inv;
  inv.owned = [...new Set(saved.owned.filter(id => byId.has(id)))];
  for (const { id: hero } of HEROES) {
    for (const slot of SLOTS) {
      const id = saved.equipped?.[hero]?.[slot];
      if (id && inv.owned.includes(id) && byId.get(id)?.slot === slot) inv.equipped[hero][slot] = id;
    }
  }
  return inv;
}

export function equip(inv: Inventory, hero: HeroId, id: string): Inventory {
  const item = byId.get(id);
  if (!item || !inv.owned.includes(id)) return inv;
  const slots = { ...inv.equipped[hero] };
  if (slots[item.slot] === id) delete slots[item.slot];
  else slots[item.slot] = id;
  return { ...inv, equipped: { ...inv.equipped, [hero]: slots } };
}

export function loadout(inv: Inventory, hero: HeroId): Item[] {
  return SLOTS.flatMap(slot => {
    const item = byId.get(inv.equipped[hero][slot] ?? '');
    return item?.slot === slot && inv.owned.includes(item.id) ? [item] : [];
  });
}

function applyModifier({ player, stats }: GameState, [stat, value]: Modifier): void {
  switch (stat) {
    case 'pierce':
    case 'orbitBlades':
    case 'lightningLevel':
    case 'projectiles': stats[stat] += value; break;
    case 'damage': stats.damage *= 1 + value / 100; break;
    case 'speed': player.speed *= 1 + value / 100; break;
    case 'cooldown': stats.cooldown *= 1 + value / 100; break;
    case 'magnet': stats.magnet += value; break;
    case 'regen': stats.regen += value; break;
    case 'crit': stats.critChance = Math.min(1, stats.critChance + value / 100); break;
    case 'health': {
      const fraction = player.hp / player.maxHp;
      player.maxHp += value;
      player.hp = fraction * player.maxHp;
      break;
    }
  }
}

export function applyEquipment(state: GameState, items: readonly Item[]): void {
  for (const item of items) {
    const entry = GEAR.find(candidate => candidate.id === item.id);
    if (!entry) continue;
    applyModifier(state, entry.bonus);
    applyModifier(state, entry.cost);
    const effect = legendary(entry, items.length);
    if (effect) applyModifier(state, effect.modifier);
  }
  for (const set of gearSets(items)) {
    for (const bonus of set.bonuses) if (bonus.active) applyModifier(state, bonus.modifier);
  }
}

export function awardItem(
  inv: Inventory, state: GameState, source: 'chest' | 'clear' | 'boss',
): { inventory: Inventory; item: Item; gold: number } {
  const weights = EQUIPMENT_WEIGHTS[source];
  let roll = state.rng.int(RARITIES.reduce((sum, rarity) => sum + weights[rarity], 0));
  const rarity = RARITIES.find(key => {
    roll -= weights[key];
    return roll < 0;
  });
  const item = state.rng.pick(ITEMS.filter(candidate => candidate.rarity === rarity));
  if (inv.owned.includes(item.id)) return { inventory: inv, item, gold: EQUIPMENT_GOLD[item.rarity] };
  const inventory = { ...inv, owned: [...inv.owned, item.id] };
  return { inventory, item, gold: 0 };
}
