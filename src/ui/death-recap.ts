import { route } from '../core/adventure';
import { area } from '../core/areas';
import { getLevel } from '../core/levels';
import { startZone, type Checkpoint } from '../core/story';
import type { AttackKind, GameState } from '../core/types';

const attackNames: Record<AttackKind, string> = {
  contact: 'Close contact',
  swarm: 'Swarm rush',
  bolt: 'Magic bolt',
  volley: 'Bolt volley',
  ring: 'Ring of bolts',
  arrow: 'Aimed arrow',
  eruption: 'Ground eruption',
  curse: 'Curse circle',
  pounce: 'Pounce',
  slam: 'Ground slam',
  trap: 'Trap burst',
  meteor: 'Meteor impact',
};

export interface Retry {
  daily?: boolean;
  /** Сохранение, с которым кнопка повтора создаст новый забег. */
  checkpoint?: Checkpoint;
}

/** Место, откуда начнёт забег кнопка Try again. */
export function retryPoint(state: GameState, { daily, checkpoint }: Retry): string {
  if (daily) return 'Today’s Daily Challenge · from the start';
  if (state.story) {
    const zone = startZone(state.levelId, checkpoint);
    const saved = zone !== startZone(state.levelId);
    return area(zone, state.levelId).name + (saved ? ' · checkpoint' : ' · start of the level');
  }
  if (state.adventure) return route(state.levelId)[0]!.name + ' · start of the level';
  return getLevel(state.levelId).name + (state.endless ? ' · start of the first night' : ' · start of the level');
}

/** Строки разбора; пусто, если герой не погиб (Daily показывает тот же экран и после победы). */
export function deathRecap(state: GameState, retry: Retry): [label: string, text: string][] {
  if (state.phase !== 'dead') return [];
  const rows: [string, string][] = [];
  if (state.fatalBlow) {
    const { source, attack, damage } = state.fatalBlow;
    rows.push(['Slain by', source], ['Final blow', `${attackNames[attack]} · ${Math.round(damage)} damage`]);
  }
  rows.push(['Try again from', retryPoint(state, retry)]);
  return rows;
}

export function showDeathRecap(state: GameState, retry: Retry): void {
  const box = document.getElementById('deathRecap')!;
  const rows = deathRecap(state, retry);
  box.hidden = !rows.length;
  box.replaceChildren(...rows.flatMap(([label, text]) => {
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = text;
    return [term, value];
  }));
}
