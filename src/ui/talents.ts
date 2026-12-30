import { META_TALENTS } from '../core/config';
import {
  META_TALENT_IDS, missingRequirements, talentCost, talentLevel, talentMaxLevel,
  type MetaProgress, type MetaTalentId,
} from '../core/systems/meta';

export interface TalentCard {
  id: MetaTalentId;
  level: number;
  maxLevel: number;
  affordable: boolean;
  /** Цена, недостающее требование или отметка о максимуме. */
  status: string;
}

export function talentCard(meta: MetaProgress, id: MetaTalentId): TalentCard {
  const cost = talentCost(meta, id);
  const missing = missingRequirements(meta, id);
  const needs = missing.map((need) => `${META_TALENTS.talents[need.id].name} ${need.level}`).join(', ');
  return {
    id,
    level: talentLevel(meta, id),
    maxLevel: talentMaxLevel(id),
    affordable: cost !== null && !missing.length && meta.gold >= cost,
    status: cost === null ? 'Mastered' : missing.length ? `Requires ${needs} · ${cost} gold` : `${cost} gold`,
  };
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

export function campOffers(meta: MetaProgress, buy: (id: MetaTalentId) => void): HTMLElement {
  const form = h('section', 'camp-offer-list');
  const tree = h('div', 'camp-offers');
  const later = h('details');
  later.append(h('summary', '', 'Locked and completed upgrades'));
  for (const id of META_TALENT_IDS) {
    const offer = META_TALENTS.talents[id];
    const card = talentCard(meta, id);
    const cost = talentCost(meta, id);
    const gated = cost === null || missingRequirements(meta, id).length > 0;
    const row = h('div', 'camp-offer');
    row.append(h('b', '', offer.name), h('span', 'lv', card.level + '/' + card.maxLevel),
      h('small', '', offer.description));
    if (gated) {
      row.append(h('small', 'requirement', card.status));
      later.append(row);
    } else {
      const button = h('button', 'snd', card.affordable ? 'Buy for ' + card.status : 'Need ' + (cost - meta.gold) + ' more gold');
      button.type = 'button';
      button.dataset.offer = id;
      button.disabled = !card.affordable;
      button.addEventListener('click', () => buy(id));
      row.append(button);
      tree.append(row);
    }
  }
  form.append(tree);
  if (later.childElementCount > 1) form.append(later);
  return form;
}
