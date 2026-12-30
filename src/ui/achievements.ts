import { ENEMIES } from '../core/config';
import { ACHIEVEMENTS, achievementProgress } from '../core/systems/achievements';
import type { EnemyKind, GameEvent, GameState } from '../core/types';
import { loadAchievementProgress, saveAchievementProgress } from './achievement-save';
import { fmtTime } from './level-text';
import './achievements.css';

let progress = loadAchievementProgress();

export function beginAchievements(state: GameState, daily: boolean): void {
  state.achievements = { progress, daily, synergies: [] };
}

export function trackAchievements(state: GameState | null, events: readonly GameEvent[]): void {
  const updated = state?.achievements?.progress;
  if (updated && updated !== progress) {
    progress = updated;
    saveAchievementProgress(progress);
  }
  for (const event of events) {
    if (event.type !== 'achievementUnlocked') continue;
    const achievement = ACHIEVEMENTS.find(({ id }) => id === event.id);
    if (achievement) toastQueue.push(achievement.title);
  }
  if (!toast.textContent && toastQueue.length) showNextToast();
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

const button = document.getElementById('achievementsB');
button?.setAttribute('aria-haspopup', 'dialog');

const dialog = node('dialog');
dialog.className = 'achievements-dialog';
dialog.setAttribute('aria-labelledby', 'achievementsTitle');
const header = node('header');
const title = node('h2', 'Achievements');
title.id = 'achievementsTitle';
const close = node('button', 'Close');
close.type = 'button';
close.className = 'snd';
close.autofocus = true;
close.addEventListener('click', () => dialog.close());
header.append(title, close);
const summary = node('p');
const list = node('div');
list.className = 'achievements-list';
dialog.append(header, summary, list);
dialog.addEventListener('keydown', event => event.stopPropagation());

const toast = node('div');
toast.className = 'achievement-toast';
toast.setAttribute('role', 'status');
toast.setAttribute('aria-atomic', 'true');
document.body.append(dialog, toast);

const toastQueue: string[] = [];

function showNextToast(): void {
  const title = toastQueue.shift();
  if (!title) return;
  toast.textContent = `Achievement unlocked · ${title}`;
  window.setTimeout(() => {
    toast.textContent = '';
    showNextToast();
  }, 3200);
}

type Achievement = typeof ACHIEVEMENTS[number];

function goalLabel(goal: Achievement): string {
  if (goal.metric === 'kills' && goal.target === 1) return 'Defeat your first enemy.';
  if (goal.metric.startsWith('kills.')) {
    const kind = goal.metric.slice('kills.'.length) as EnemyKind;
    const name = kind === 'boss' ? 'Boss' : ENEMIES[kind].name;
    return `${name} · Total defeated`;
  }
  return goal.description;
}

function goalRow(goal: Achievement): HTMLElement {
  const { value, target } = achievementProgress(goal, progress);
  const format = goal.metric === 'survivalSeconds' ? fmtTime : String;
  const row = node('article');
  const label = goalLabel(goal);
  const bar = node('progress');
  bar.setAttribute('aria-label', label);
  bar.max = target;
  bar.value = value;
  row.append(node('p', label), bar, node('span', `${format(value)} / ${format(target)}`));
  return row;
}

function category(name: string, goals: Achievement[], earned = false): void {
  if (!goals.length) return;
  const details = node('details');
  const heading = node('summary', name);
  heading.append(node('span', String(goals.length)));
  details.append(heading);
  for (const goal of goals) {
    if (earned) {
      const row = node('article');
      row.append(node('strong', goal.title), node('p', goalLabel(goal)));
      details.append(row);
    } else {
      details.append(goalRow(goal));
    }
  }
  list.append(details);
}

button?.addEventListener('click', event => {
  event.preventDefault();
  list.replaceChildren();
  const earned = ACHIEVEMENTS.filter(goal => progress.unlocked.includes(goal.id))
    .sort((a, b) => progress.unlocked.indexOf(b.id) - progress.unlocked.indexOf(a.id));
  const pending = ACHIEVEMENTS.filter(goal => goal.metric !== 'dailyWins' && !progress.unlocked.includes(goal.id));
  summary.textContent = `${earned.length} of ${earned.length + pending.length} earned`;

  // При равном прогрессе отдаём предпочтение целям первого забега.
  const basics = ['kills', 'survivalSeconds', 'level', 'chests', 'wins'];
  const candidates = pending.filter(goal =>
    !pending.some(other => other.metric === goal.metric && other.target < goal.target));
  const next = candidates.map(goal => ({
    goal,
    fraction: achievementProgress(goal, progress).value / goal.target,
    priority: basics.includes(goal.metric) ? basics.indexOf(goal.metric) : basics.length,
  })).sort((a, b) => b.fraction - a.fraction || a.priority - b.priority)
    .slice(0, 3).map(item => item.goal);

  list.append(node('h3', next.length ? 'Next goals' : 'All goals reached'));
  list.append(...next.map(goalRow));
  category('Earned', earned, true);

  const remaining = pending.filter(goal => !next.includes(goal));
  if (remaining.length) list.append(node('h3', 'More goals'));
  for (const group of new Set(remaining.map(goal => goal.group))) {
    category(group, remaining.filter(goal => goal.group === group));
  }

  dialog.showModal();
  list.scrollTop = 0;
});
