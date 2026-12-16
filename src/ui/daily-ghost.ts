import { loadDailyReplay } from './daily-best';

const KEY = 'night-meadow-daily-ghost';
let enabled = true;

/** Журнал лучшего забега за дату, если призрак включён в меню. */
export function dailyGhostLog(date: string): string | null {
  return enabled ? loadDailyReplay(date) : null;
}

/** Переключатель призрака рядом с кнопкой Daily. */
export function mountGhostToggle(dailyButton: HTMLElement): void {
  try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* Только текущая сессия. */ }
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'ghostB';
  button.className = 'snd';
  button.title = 'Race your best Daily run of the day';
  const render = () => {
    button.textContent = `Ghost: ${enabled ? 'on' : 'off'}`;
    button.setAttribute('aria-pressed', String(enabled));
  };
  button.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* Только текущая сессия. */ }
    render();
  });
  render();
  dailyButton.after(button);
}
