import { canContinueNight, continueNight, enableDawnRun, endlessTime } from '../core/systems/endless';
import type { GameState } from '../core/types';
import type { IntroView } from './level-intro';
import { fmtTime, goalLabel } from './level-text';

const BEST_KEY = 'night-meadow-endless-best';
let sessionBest = 0;

export function recordEndlessResult(state: GameState): { time: number; best: number } | undefined {
  if (!state.endless || state.phase !== 'dead') return;
  const time = endlessTime(state);
  sessionBest = Math.max(sessionBest, time);
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const saved = Number(raw);
    if (Number.isFinite(saved)) sessionBest = Math.max(sessionBest, saved);
    if (raw === null || sessionBest > saved || !Number.isFinite(saved)) {
      localStorage.setItem(BEST_KEY, String(sessionBest));
    }
  } catch { /* Доступна только текущая сессия. */ }
  return { time, best: sessionBest };
}

export function prepareEndlessUi(state: GameState, classic: boolean, intro: IntroView): void {
  document.getElementById('continueNightB')?.remove();
  document.getElementById('nightII')?.remove();
  document.getElementById('objC')!.style.removeProperty('display');
  if (!classic) return;
  enableDawnRun(state);
  if (state.dawnRun) intro.goal = goalLabel({ type: 'survive', seconds: state.objective.target });
}

export function finishEndlessUi(
  state: GameState,
  renderSummary: (box: HTMLElement, state: GameState) => void,
): boolean {
  if (canContinueNight(state)) {
    const button = document.createElement('button');
    button.id = 'continueNightB';
    button.type = 'button';
    button.className = 'snd';
    button.textContent = 'Continue the night';
    button.addEventListener('click', () => {
      if (!continueNight(state)) return;
      const marker = document.createElement('span');
      marker.id = 'nightII';
      marker.className = 'chip dim';
      marker.textContent = 'Night II';
      const goal = document.getElementById('objC')!;
      goal.style.display = 'none';
      goal.after(marker);
      button.remove();
    });
    document.getElementById('nextB')!.after(button);
  }
  const result = recordEndlessResult(state);
  if (!result) return false;
  document.getElementById('deadTitle')!.textContent = 'Endless Night';
  document.getElementById('deadTagline')!.textContent = 'The second night claims you.';
  document.getElementById('sum')!.textContent = `Night II: ${fmtTime(result.time)} · Best: ${fmtTime(result.best)}`;
  renderSummary(document.getElementById('sumD')!, state);
  document.getElementById('lootGuide')?.remove();
  return true;
}
