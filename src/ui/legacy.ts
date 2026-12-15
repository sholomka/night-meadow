import { advanceLegacy, cacheFor, goals, nightmareHp, readLegacy, secrets, startLegacy,
  type Legacy, type LegacyRun } from '../core/legacy';
import type { GameEvent, GameState } from '../core/types';

const key = 'nightMeadow.legacy.1';
const today = () => new Date().toISOString().slice(0, 10);
let record: Legacy | undefined;
let current: { state: GameState; run: LegacyRun } | undefined;
let volatile = false;

function save(data: Legacy) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    volatile = false;
  } catch { volatile = true; }
}

function load() {
  const day = today();
  if (!record) {
    try { record = readLegacy(JSON.parse(localStorage.getItem(key) ?? 'null'), day); }
    catch { record = readLegacy(null, day); }
  }
  if (record.day !== day) Object.assign(record, readLegacy(record, day));
  return record;
}

export function beginLegacy(s: GameState, completed: boolean): void {
  current = { state: s, run: startLegacy(s, load(), completed) };
}

export function trackLegacy(s: GameState, events: readonly GameEvent[], dt: number): string | undefined {
  if (!record || current?.state !== s) return;
  const result = advanceLegacy(s, events, dt, record, current.run, events.length ? today() : record.day);
  if (result.changed) save(record);
  return result.message;
}

function node(tag: string, text = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

export function legacyPanel(completed: boolean): HTMLElement {
  const data = load();
  const root = node('section');
  root.className = 'legacy-panel';
  const mode = node('label');
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.checked = completed && data.nightmare;
  toggle.disabled = !completed;
  const status = node('small');
  function refresh() {
    status.textContent = volatile ? 'Storage unavailable · Progress lasts this session only' :
      'Rewards apply automatically when you start a run.';
  }
  toggle.onchange = () => {
    data.nightmare = toggle.checked;
    save(data);
    refresh();
  };
  mode.append(toggle, node('strong', 'Nightmare'), node('small', completed
    ? `×${nightmareHp} enemy health in all modes` : 'Complete Peaks 3 to unlock'));
  refresh();
  root.append(mode, status);
  for (const daily of [true, false]) {
    const section = node('section');
    section.append(node('h3', daily ? 'Daily quests' : 'Achievements'),
      node('small', daily ? 'Quests and bonuses reset at 00:00 UTC' : 'Permanent bonuses'));
    for (const goal of goals) {
      if (goal.daily !== daily) continue;
      const n = data.counts[goal.id] ?? 0;
      const row = node('div');
      row.classList.toggle('earned', n === goal.target);
      row.append(node('span', goal.title), node('strong', n === goal.target ? 'Earned' : `${n}/${goal.target}`),
        node('small', goal.reward.label));
      section.append(row);
    }
    root.append(section);
  }
  const hunt = node('section');
  hunt.append(node('h3', 'Secret duels'),
    node('small', 'In Story, open the cache, step back a dash length and catch it in your ultimate.'));
  for (const secret of secrets) {
    const row = node('div');
    const earned = data.relics.includes(secret.relic);
    row.classList.toggle('earned', earned);
    row.append(node('span', cacheFor(secret).name), node('strong', earned ? 'Earned' : 'Unclaimed'),
      node('small', `${secret.name} · ${secret.relic} grants permanent ${secret.reward.label}`));
    hunt.append(row);
  }
  root.append(hunt);
  return root;
}
