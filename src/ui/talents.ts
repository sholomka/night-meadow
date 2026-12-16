/**
 * Экран мета-талантов: кнопка в меню карты и диалог с деревом. Модуль только рисует
 * и сообщает о покупке; сохранение и состояние ведёт main.ts.
 */
import { META_TALENTS } from '../core/config';
import {
  META_TALENT_IDS, buyMetaTalent, missingRequirements, talentCost, talentLevel, talentMaxLevel,
  type MetaProgress, type MetaTalentId,
} from '../core/systems/meta';
import './talents.css';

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

export function mountTalents(read: () => MetaProgress, write: (next: MetaProgress) => void): void {
  const dialog = h('dialog', 'settings camp');
  dialog.id = 'metaTalents';
  dialog.setAttribute('aria-label', 'Meta talents');
  const form = h('form');
  form.method = 'dialog';
  dialog.append(form);
  // Горячие клавиши игры не должны запускать забег из-под открытого диалога.
  dialog.addEventListener('keydown', (event) => event.stopPropagation());

  const render = (focus?: MetaTalentId) => {
    const meta = read();
    const done = h('button', 'snd', 'Done');
    done.value = 'close';
    const header = h('div', 'sheet-header');
    header.append(h('h2', '', 'Meta Talents'), h('span', '', `${meta.gold} gold`), done);

    const tree = h('div', 'camp-tree');
    for (const [branch, label] of Object.entries(META_TALENTS.branches)) {
      const column = h('div', 'camp-branch');
      column.append(h('div', 'sec', label));
      for (const id of META_TALENT_IDS.filter((talent) => META_TALENTS.talents[talent].branch === branch)) {
        const card = talentCard(meta, id);
        const button = h('button', 'camp-talent');
        button.type = 'button';
        button.dataset.talent = id;
        button.dataset.level = String(card.level);
        button.disabled = !card.affordable;
        button.append(
          h('b', '', META_TALENTS.talents[id].name),
          h('span', 'lv', `${card.level}/${card.maxLevel}`),
          h('small', '', META_TALENTS.talents[id].description),
          h('small', '', card.status),
        );
        button.addEventListener('click', () => {
          const next = buyMetaTalent(read(), id);
          if (next === read()) return;
          write(next);
          render(id);
        });
        column.append(button);
      }
      tree.append(column);
    }

    form.replaceChildren(header, h('p', '', 'Permanent boons bought with run gold. They do not apply to the Daily Challenge.'), tree);
    // Фокус остаётся внутри диалога, даже если купленная кнопка стала недоступной.
    const same = focus ? form.querySelector<HTMLButtonElement>(`[data-talent="${focus}"]:not(:disabled)`) : null;
    if (focus) (same ?? done).focus();
  };

  const open = h('button', 'snd', 'Talents');
  open.type = 'button';
  open.id = 'metaTalentsB';
  open.addEventListener('click', () => {
    render();
    dialog.showModal();
  });
  document.querySelector('#startO .menu-actions')!.append(open);
  document.body.append(dialog);
}
