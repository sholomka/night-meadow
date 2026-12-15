import type { HeroId } from '../core/campaign';
import { ITEMS, type Inventory } from '../core/equipment';
import {
  available, damageBonus, materials, maxRank, parseForge, recipe, salePrice, transact, upgradeCost,
  type Action, type Forge,
} from '../core/forge';
import type { GameEvent, GameState } from '../core/types';
import { gearArt } from './gear-art';

const key = 'night-meadow-forge-v1';
let session: Forge | undefined;
const applied = new WeakSet<GameState>();
const collected = new WeakSet<GameEvent>();

function load(): Forge {
  if (session) return session;
  try { return parseForge(localStorage.getItem(key)); }
  catch { return parseForge(null); }
}

function persist(forge: Forge): void {
  try {
    localStorage.setItem(key, JSON.stringify(forge));
    session = undefined;
  } catch { session = forge; }
}

export function applyForge(s: GameState): void {
  const weapon = s.equipment.find(item => item.slot === 'weapon');
  if (!weapon || applied.has(s)) return;
  const rank = load().ranks[weapon.id] ?? 0;
  if (rank) {
    s.stats.damage *= 1 + damageBonus(rank);
    applied.add(s);
  }
}

function resources(ore: number, embers: number) {
  return [ore && `${ore} ore`, embers && `${embers} ember${embers === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
}

export function gather(_s: GameState, events: readonly GameEvent[]): string | undefined {
  if (!events.length) return;
  const { ore, embers } = materials(events.filter(event => {
    if (collected.has(event)) return false;
    collected.add(event);
    return true;
  }));
  if (!ore && !embers) return;
  const forge = load();
  persist({
    ...forge,
    ore: Math.min(Number.MAX_SAFE_INTEGER, forge.ore + ore),
    embers: Math.min(Number.MAX_SAFE_INTEGER, forge.embers + embers),
  });
  return 'Forge · +' + resources(ore, embers);
}

type Options = {
  hero: HeroId;
  inventory: Inventory;
  gold: number;
  save: (inventory: Inventory, gold: number) => void;
};

export function forgePanel({ hero, inventory, gold, save }: Options): HTMLElement {
  const forge = load();
  const root = document.createElement('section');
  root.className = 'forge';
  root.innerHTML = `
    <div class="forge-stock">
      <b>${gold} gold</b><b>${forge.ore} ore</b><b>${forge.embers} embers</b>
      <small>Chests yield ore, bosses drop embers and cleared levels grant both.${session ? ' Session only.' : ''}</small>
    </div>`;
  let committed = false;
  function card(action: Action, title: string, empty: string) {
    const items = ITEMS.filter(item => available(inventory, action, item));
    const section = document.createElement('section');
    section.className = 'forge-card';
    section.innerHTML = `<h3>${title}</h3>`;
    root.append(section);
    if (!items.length) {
      section.append(empty);
      return;
    }
    const select = document.createElement('select');
    select.setAttribute('aria-label', title);
    for (const item of items) {
      const rank = forge.ranks[item.id];
      const suffix = action !== 'craft' && rank ? ' +' + rank : '';
      select.add(new Option(`${item.name}${suffix} · ${item.rarity} ${item.slot}`, item.id));
    }
    const weapon = inventory.equipped[hero].weapon;
    if (action === 'upgrade' && items.some(item => item.id === weapon)) select.value = weapon!;
    if (action === 'craft' && items.some(item => item.id === 'thorn')) select.value = 'thorn';
    const details = document.createElement('div');
    details.className = 'forge-details';
    const button = document.createElement('button');
    button.type = 'button';
    section.append(select, details, button);

    function preview() {
      const item = items[select.selectedIndex]!;
      const rank = forge.ranks[item.id] ?? 0;
      const percent = (level: number) => Math.round(damageBonus(level) * 100) + '%';
      const next = transact({ inventory, gold, forge }, action, item.id);
      button.disabled = !next;
      let info = item.description;
      if (action === 'upgrade') {
        info = `Rank ${rank}/${maxRank} · +${percent(rank)} damage while equipped`;
        button.textContent = rank === maxRank ? 'Fully upgraded' :
          `Upgrade to +${percent(rank + 1)} · ${upgradeCost(rank)} gold`;
      } else if (action === 'craft') {
        const { ore, embers } = recipe(item);
        button.textContent = 'Craft · ' + resources(ore, embers);
      } else {
        if (rank) info = `Selling removes all ${rank} upgrade ranks. ` + info;
        button.textContent = `Sell · +${salePrice(item)} gold`;
      }
      details.replaceChildren(gearArt(item), info);
      let confirming = false;
      button.onclick = () => {
        if (committed || !next || !root.isConnected) return;
        if (action === 'sell' && !confirming) {
          confirming = true;
          button.textContent = `Confirm sale of ${item.name}`;
          return;
        }
        committed = true;
        persist(next.forge);
        save(next.inventory, next.gold);
      };
    }
    select.onchange = preview;
    preview();
  }

  card('upgrade', 'Bran’s smithy', 'Craft or find a weapon to upgrade it for all heroes.');
  card('craft', 'Craft equipment', 'Your collection is complete.');
  card('sell', 'Sell unused gear', 'No spare gear. Unequip an item on every hero to sell it.');
  return root;
}
