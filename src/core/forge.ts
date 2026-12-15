import { EQUIPMENT_GOLD, HERO_PROGRESS, META_BALANCE } from './config';
import { ITEMS, type Inventory, type Item } from './equipment';
import type { GameEvent } from './types';

export type Forge = { ore: number; embers: number; ranks: Partial<Record<string, number>> };
export type Workshop = { forge: Forge; inventory: Inventory; gold: number };
export type Action = 'upgrade' | 'craft' | 'sell';

// Закалка даёт одну ступень «Мощи» за ранг, по шкале цен лагеря.
export const maxRank = HERO_PROGRESS.talents.find(t => t.id === 'might')!.maxLevel;
export const damageBonus = (rank: number) => rank * HERO_PROGRESS.perLevel.damage;
export const upgradeCost = (rank: number) => (rank + 1) * META_BALANCE.upgrades.heart.baseCost;
export const salePrice = (item: Item) => EQUIPMENT_GOLD[item.rarity];

export function recipe(item: Item) {
  const ore = salePrice(item);
  return { ore, embers: Math.floor(ore / EQUIPMENT_GOLD.epic) };
}

function valid(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function parseForge(raw: string | null): Forge {
  const forge: Forge = { ore: 0, embers: 0, ranks: {} };
  if (!raw) return forge;
  try {
    const saved = JSON.parse(raw) as Partial<Forge> | null;
    if (valid(saved?.ore)) forge.ore = saved.ore;
    if (valid(saved?.embers)) forge.embers = saved.embers;
    for (const item of ITEMS) {
      const rank = saved?.ranks?.[item.id];
      if (item.slot === 'weapon' && valid(rank) && rank <= maxRank) forge.ranks[item.id] = rank;
    }
  } catch { /* Повреждённая запись не мешает загрузке лагеря. */ }
  return forge;
}

export function materials(events: readonly GameEvent[]) {
  let ore = 0, embers = 0;
  for (const event of events) {
    if (event.type === 'chestOpened') ore++;
    if (event.type === 'levelComplete') { ore++; embers++; }
    if (event.type === 'enemyKilled' && event.kind === 'boss') embers++;
  }
  return { ore, embers };
}

export function available(inventory: Inventory, action: Action, item: Item): boolean {
  const owned = inventory.owned.includes(item.id);
  if (action === 'craft') return !owned;
  if (action === 'upgrade') return owned && item.slot === 'weapon';
  return owned && !Object.values(inventory.equipped).some(slots => slots[item.slot] === item.id);
}

export function transact({ forge, inventory, gold }: Workshop, action: Action, id: string): Workshop | undefined {
  const item = ITEMS.find(candidate => candidate.id === id);
  if (!item || !available(inventory, action, item) || !valid(gold) ||
      !valid(forge.ore) || !valid(forge.embers)) return;
  const ranks = { ...forge.ranks };
  switch (action) {
    case 'upgrade': {
      const rank = ranks[id] ?? 0;
      if (!valid(rank) || rank >= maxRank || gold < upgradeCost(rank)) return;
      ranks[id] = rank + 1;
      return { inventory, gold: gold - upgradeCost(rank), forge: { ...forge, ranks } };
    }
    case 'craft': {
      const cost = recipe(item);
      if (forge.ore < cost.ore || forge.embers < cost.embers) return;
      delete ranks[id];
      return {
        inventory: { ...inventory, owned: [...inventory.owned, id] }, gold,
        forge: { ore: forge.ore - cost.ore, embers: forge.embers - cost.embers, ranks },
      };
    }
    case 'sell': {
      if (!valid(gold + salePrice(item))) return;
      delete ranks[id];
      return {
        inventory: { ...inventory, owned: inventory.owned.filter(key => key !== id) },
        gold: gold + salePrice(item), forge: { ...forge, ranks },
      };
    }
  }
}
