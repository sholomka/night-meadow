import type { HeroId } from '../core/campaign';
import { spellsFor } from '../core/systems/magic';
import {
  parseRunes, runeModifiers, runeUnlocked, RUNE_EFFICIENCY, RUNE_POWER, RUNE_RANKS,
  type Rune, type RuneChoices,
} from '../core/runes';
import type { GameState } from '../core/types';

const key = (hero: HeroId) => `night-meadow-runes-${hero}`;
const session = new Map<HeroId, RuneChoices>();

function load(hero: HeroId): RuneChoices {
  const temporary = session.get(hero);
  if (temporary) return temporary.slice();
  try {
    return parseRunes(localStorage.getItem(key(hero)));
  } catch {
    return parseRunes(null);
  }
}

export function applyRunes(s: GameState): void {
  if (s.magic) Object.assign(s.magic, runeModifiers(load(s.heroId), s.heroRank ?? 1));
}

export function runeTree(hero: HeroId, rank: number): HTMLElement {
  const SPELLS = spellsFor(hero);
  const choices = load(hero);
  const root = document.createElement('section');
  root.className = 'rune-tree';
  root.innerHTML = `
    <p>Choose one rune per spell. Switch freely before your next run.</p>
    <div class="rune-grid"></div>
    <footer><output></output><button type="button" class="snd">Reset runes</button></footer>`;
  const grid = root.querySelector('.rune-grid')!;
  const status = root.querySelector('output')!;
  const reset = root.querySelector('button')!;
  const refresh: (() => void)[] = [];

  function update(save: boolean) {
    if (save) {
      try {
        localStorage.setItem(key(hero), JSON.stringify(choices));
        session.delete(hero);
      } catch {
        session.set(hero, choices.slice());
      }
    }
    for (const render of refresh) render();
    const count = choices.filter((choice, i) => choice && runeUnlocked(i, rank)).length;
    status.textContent = `${count} / ${SPELLS.length} active${session.has(hero) ? ' · Session only' : ''}`;
    reset.disabled = !choices.some(Boolean);
  }

  SPELLS.forEach((spell, slot) => {
    const open = runeUnlocked(slot, rank);
    const branch = document.createElement('div');
    branch.className = 'rune-branch';
    branch.setAttribute('role', 'group');
    branch.setAttribute('aria-label', spell.name);
    branch.innerHTML = `
      <strong><span>${slot + 1}</span> ${spell.name}</strong>
      <small>${open ? '' : 'Unlock at rank ' + RUNE_RANKS[slot]}</small>
      <div class="rune-fork"></div>`;
    const label = branch.querySelector('small')!;
    const fork = branch.querySelector('.rune-fork')!;
    const effect = 'heal' in spell ? 'healing' : 'damage';
    const options: Record<Rune, string> = {
      power: `+${Math.round((RUNE_POWER - 1) * 100)}% ${effect}`,
      efficiency: `−${Math.round((1 - RUNE_EFFICIENCY) * 100)}% mana cost`,
    };
    for (const rune of ['power', 'efficiency'] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = !open;
      button.dataset.rune = rune;
      button.innerHTML = `<b>${rune === 'power' ? 'Power' : 'Efficiency'}</b>${options[rune]}`;
      button.onclick = () => {
        choices[slot] = rune;
        update(true);
      };
      refresh.push(() => button.setAttribute('aria-pressed', String(open && choices[slot] === rune)));
      fork.append(button);
    }
    if (open) refresh.push(() => {
      label.textContent = choices[slot] ? 'Rune active' : 'Choose a rune';
    });
    grid.append(branch);
  });
  reset.onclick = () => {
    choices.fill(null);
    update(true);
  };
  update(false);
  return root;
}
