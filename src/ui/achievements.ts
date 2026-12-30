import { ACHIEVEMENTS, achievementProgress } from '../core/systems/achievements';
import type { GameEvent, GameState } from '../core/types';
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

const button = node('button', 'Achievements');
button.type = 'button';
button.className = 'snd';
button.setAttribute('aria-haspopup', 'dialog');
document.getElementById('cinematics')?.after(button);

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

button.addEventListener('click', () => {
  let group: string | undefined;
  let section = node('section');
  let earned = 0;
  list.replaceChildren();

  const visible = ACHIEVEMENTS.filter(a => a.metric !== 'dailyWins' || progress.unlocked.includes(a.id));
  for (const achievement of visible) {
    if (group !== achievement.group) {
      group = achievement.group;
      section = node('section');
      section.append(node('h3', group));
      list.append(section);
    }

    const { unlocked, value, target } = achievementProgress(achievement, progress);
    const row = node('article');
    row.classList.toggle('earned', unlocked);
    const label = node('h4', achievement.title);
    label.id = `achievement-${achievement.id}`;
    const description = node('p', achievement.description);
    const bar = node('progress');
    bar.setAttribute('aria-labelledby', label.id);
    bar.max = target;
    bar.value = value;
    const format = achievement.metric === 'survivalSeconds' ? fmtTime : String;
    const count = node('span', unlocked ? 'Unlocked' : `${format(value)} / ${format(target)}`);
    row.append(label, description, bar, count);
    section.append(row);
    if (unlocked) earned += 1;
  }

  summary.textContent = `${earned} / ${visible.length} unlocked`;
  dialog.showModal();
  list.scrollTop = 0;
});
