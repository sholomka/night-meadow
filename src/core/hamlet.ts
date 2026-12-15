import { terrain, type Zone } from './areas';
import { HAMLET, STORY } from './config';
import { ITEMS } from './equipment';
import { clearPath } from './navigation';
import type { Story } from './story';
import type { GameEvent, GameState, Input, Vec } from './types';

export { HAMLET };

type Kind = 'rack' | 'keeper' | 'merchant' | 'smith' | 'scout' | 'barrel' | 'entrance' | 'return' | 'treasure';
export interface HamletSite extends Vec { kind: Kind; name: string }
const site = (kind: Kind, name: string, x: number, y: number): HamletSite => ({ kind, name, x, y });

function passage(x: number, y: number, exit: Vec, name: string): HamletSite[] {
  return [
    site('barrel', 'Moon barrel', x, y),
    site('entrance', 'Moon tunnel', x, y),
    site('return', 'Return tunnel', exit.x, exit.y),
    site('treasure', name, exit.x + 150, exit.y),
  ];
}

const locations: Partial<Record<Zone, HamletSite[]>> = {
  village: [
    site('keeper', 'Nell · Cooper', 340, 1290),
    site('barrel', 'Cider barrel', 560, 1510),
    site('merchant', 'Iris · Merchant', 810, 1440),
    site('barrel', 'Cider barrel', 1260, 1040),
    site('smith', 'Bran · Smith', 1530, 825),
    site('rack', 'Bran’s wares', 1710, 845),
    site('barrel', 'Cider barrel', 1850, 985),
    site('scout', 'Pip · Scout', 2140, 1120),
  ],
  forest: passage(695, 1500, { x: 2730, y: 1780 }, 'Briar hoard'),
  crypt: passage(690, 1260, { x: 2510, y: 790 }, 'Silver reliquary'),
  lair: passage(1080, 1710, { x: 2830, y: 1310 }, 'Ember vault'),
};

interface Progress {
  broken: Set<HamletSite>;
  spent: number;
  quest: 'new' | 'active' | 'done';
  tempered: boolean;
  opened: boolean;
}

// При переходе между картами Story заменяется. Содержимое тайника остаётся на своей карте.
const progress = new WeakMap<Story, Progress>();

export function hamletSites(s: GameState): readonly HamletSite[] {
  const q = s.story;
  if (s.chapterId!=='meadow' || !q || !locations[q.zone]) return [];
  const state = progress.get(q);
  return locations[q.zone]!.filter(point => {
    switch (point.kind) {
      case 'barrel': return !state?.broken.has(point);
      case 'entrance':
      case 'return': return !!state?.broken.size;
      case 'treasure': return !!state?.broken.size && !state.opened;
      default: return true;
    }
  });
}

export function hamletTarget(s: GameState): HamletSite | undefined {
  if (!s.story || s.phase !== 'playing') return;
  let best: HamletSite | undefined;
  let reach: number = STORY.reach;
  for (const point of hamletSites(s)) {
    const distance = Math.hypot(s.player.x - point.x, s.player.y - point.y);
    if (distance <= reach && clearPath(terrain(s.story), s.player, point)) {
      best = point;
      reach = distance;
    }
  }
  return best;
}

function stock(s:GameState) {
  const id = HAMLET.wares.find(key=>!s.ownedGear?.includes(key));
  return ITEMS.find(item=>item.id===id);
}

export function hamletAction(s: GameState): string | undefined {
  const point = hamletTarget(s);
  if (!point || !s.story) return;
  const state = progress.get(s.story);
  const wallet = (state?.broken.size ?? 0) - (state?.spent ?? 0);
  switch (point.kind) {
    case 'rack': {
      const item=stock(s);
      return item ? `Buy ${item.name} · ${HAMLET.gearPrice} brass (${wallet})` : 'Sold out';
    }
    case 'merchant': return `Full tonic · ${HAMLET.tonicPrice} brass (have ${wallet})`;
    case 'smith': if (!state?.tempered) return `+${HAMLET.damage} damage · ${HAMLET.temperPrice} brass (have ${wallet})`;
      break;
    case 'keeper': if (state?.quest !== 'done' && (state?.broken.size ?? 0) >= HAMLET.seals) return 'Give Nell the seals';
      break;
    case 'barrel': return 'Break ' + point.name;
    case 'treasure': return 'Open ' + point.name;
    case 'entrance':
    case 'return': return 'Use ' + point.name;
  }
  return 'Talk to ' + point.name;
}

export function updateHamlet(s: GameState, input: Input, events: GameEvent[]): void {
  if (!input.interact || !s.story) return;
  const point = hamletTarget(s);
  if (!point) return;
  let state = progress.get(s.story);
  if (!state) {
    state = { broken: new Set(), spent: 0, quest: 'new', tempered: false, opened: false };
    progress.set(s.story, state);
  }
  const p = s.player;
  const speakers: Partial<Record<HamletSite['kind'],string>> = {
    smith:'Bran', rack:'Bran', keeper:'Nell', merchant:'Iris', scout:'Pip',
  };
  const say = (text: string): void => {
    events.push({ type:'dialogue', text, speaker:speakers[point.kind] });
  };
  const brass = state.broken.size - state.spent;
  switch (point.kind) {
    case 'rack': {
      const item=stock(s);
      if (!item) return say('Bran · You already own my whole collection.');
      if (brass < HAMLET.gearPrice) return say('Bran · Bring brass from the cider barrels.');
      state.spent += HAMLET.gearPrice;
      s.ownedGear = [...(s.ownedGear ?? []),item.id];
      events.push({type:'purchase',item});
      return say(item.name + ' · Yours to keep. Equip in Character after the run.');
    }
    case 'keeper':
      if (state.quest === 'done') return say('Nell · Your brass is yours to keep. Try the smith up the road.');
      if (state.broken.size < HAMLET.seals) {
        state.quest = 'active';
        return say(`Nell · Break cider barrels and bring me their wax seals. ${state.broken.size}/${HAMLET.seals}`);
      }
      state.quest = 'done';
      s.story.charm = true;
      p.maxHp += HAMLET.vitality;
      p.hp += HAMLET.vitality;
      return say(`Nell · My family crest! Take this charm. +${HAMLET.vitality} max health`);
    case 'scout':
      return say('Pip · In the woods, follow the west trail south. Break the barrel with a moon on it.');
    case 'barrel':
      state.broken.add(point);
      if (s.story.zone !== 'village') return say('A draft stirs the splinters. There’s a tunnel below!');
      return say(`+1 brass · ${brass + 1} held · ${state.quest === 'done' ? 'Try the smith' :
        state.broken.size >= HAMLET.seals ? 'Return seals to Nell' : 'Wax seal for Nell'}`);
    case 'merchant':
      if (p.hp >= p.maxHp && (!s.magic || s.magic.mana >= s.magic.maxMana))
        return say('Iris · Health and mana are full. Save your brass.');
      if (brass < HAMLET.tonicPrice) return say('Iris · Look for brass in the cider barrels.');
      state.spent += HAMLET.tonicPrice;
      p.hp = p.maxHp;
      if (s.magic) s.magic.mana = s.magic.maxMana;
      return say('Iris · Elderflower tonic! Health and mana restored.');
    case 'smith':
      if (state.tempered) return say('Bran · That edge will hold all the way through the woods.');
      if (brass < HAMLET.temperPrice) return say('Bran · Short on brass? Break the cider barrels.');
      state.spent += HAMLET.temperPrice;
      state.tempered = true;
      s.story.tempered = true;
      s.stats.damage += HAMLET.damage;
      return say(`Bran · Tempered in starlight. +${HAMLET.damage} damage`);
    case 'entrance':
    case 'return': {
      const destination = hamletSites(s).find(t => t.kind === (point.kind === 'entrance' ? 'return' : 'entrance'))!;
      p.x = destination.x;
      p.y = destination.y;
      s.story.dash = 0;
      return say(point.kind === 'entrance' ? 'Moon tunnel · The hoard lies just east.' : 'Back on the trail.');
    }
    case 'treasure':
      state.opened = true;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * STORY.heal);
      events.push({ type: 'chestOpened', reward: 'heal', x: point.x, y: point.y });
  }
}
