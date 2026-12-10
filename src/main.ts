/**
 * Склейка: игровой цикл, интерфейс (HUD и оверлеи) и сохранение рекорда.
 */
import './style.css';
import { META_BALANCE } from './core/config';
import { buyMetaUpgrade, goldForRun, metaUpgradeCost, parseMetaProgress, type MetaUpgradeId } from './core/systems/meta';
import { parseSoundPref, parseSoundVolume, serializeSoundPref } from './audio/limiter';
import { SoundPlayer } from './audio/sound';
import { chooseUpgrade, createGame, step, timeToDawn, togglePause } from './core/game';
import type { GameEvent, GameState } from './core/types';
import { hasLunarEvolution, LUNAR_EVOLUTION_NAME, LUNAR_MAGNET_LEVEL } from './core/systems/evolution';
import { UPGRADES, type UpgradeId } from './core/upgrades';
import { InputController } from './input/input';
import { Renderer } from './render/renderer';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Нет элемента #${id}`);
  return el as T;
};

const view = $('view');
const renderer = new Renderer($<HTMLCanvasElement>('c'));
const input = new InputController(view);
const overlays = { start: $('startO'), levelUp: $('lvlO'), dead: $('deadO'), won: $('wonO'), pause: $('pauseO') };

const BEST_KEY = 'night-meadow-best';
let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* хранилище недоступно */ }

const SOUND_KEY = 'night-meadow-sound';
let soundPref: string | null = null;
try { soundPref = localStorage.getItem(SOUND_KEY); } catch { /* хранилище недоступно */ }
const META_KEY = 'night-meadow-meta';
let metaPref: string | null = null;
try { metaPref = localStorage.getItem(META_KEY); } catch { /* хранилище недоступно */ }
let meta = parseMetaProgress(metaPref);
const shop = $<HTMLDialogElement>('shop');
const shopButton = $<HTMLButtonElement>('shopB');
const shopUpgrades = [
  { id: 'heart', button: $<HTMLButtonElement>('buyHeart') },
  { id: 'speed', button: $<HTMLButtonElement>('buySpeed') },
] satisfies { id: MetaUpgradeId; button: HTMLButtonElement }[];

function saveMeta(): void {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* хранилище недоступно */ }
}

function updateShop(): void {
  shopButton.textContent = `Лавка · ${meta.gold} зол.`;
  $('gold').textContent = `Золото: ${meta.gold}`;
  for (const { id, button } of shopUpgrades) {
    const upgrade = META_BALANCE.upgrades[id];
    const level = meta.levels[id];
    const cost = metaUpgradeCost(meta, id);
    const atMax = level >= upgrade.maxLevel;
    const bonus = id === 'heart'
      ? `+${META_BALANCE.upgrades.heart.hpPerLevel} здоровья`
      : `+${100 * META_BALANCE.upgrades.speed.speedPerLevel}% скорости`;
    button.textContent = atMax
      ? `${upgrade.name} · максимум`
      : `${upgrade.name} ${level}/${upgrade.maxLevel} · ${bonus} · ${cost} зол.`;
    button.disabled = atMax || meta.gold < cost;
  }
}

for (const { id, button } of shopUpgrades) {
  button.addEventListener('click', () => {
    const next = buyMetaUpgrade(meta, id);
    if (next === meta) return;
    meta = next;
    saveMeta();
    updateShop();
  });
}
shopButton.addEventListener('click', () => shop.showModal());
updateShop();

const VOLUME_KEY = 'night-meadow-volume';
let volumePref: string | null = null;
try { volumePref = localStorage.getItem(VOLUME_KEY); } catch { /* хранилище недоступно */ }
const volume = $('volume') as HTMLInputElement;
const volumeValue = $('volumeValue');
const settings = $('settings') as HTMLDialogElement;
const volumeLevel = parseSoundVolume(volumePref);
const sound = new SoundPlayer(parseSoundPref(soundPref), volumeLevel);
volume.value = String(volumeLevel);
volumeValue.textContent = volume.value + '%';
volume.addEventListener('input', () => {
  sound.setVolume(volume.valueAsNumber);
  volumeValue.textContent = volume.value + '%';
  try { localStorage.setItem(VOLUME_KEY, volume.value); } catch { /* хранилище недоступно */ }
});
$('settingsB').addEventListener('click', () => settings.showModal());
const soundBtn = $<HTMLButtonElement>('sndB');

function updateSoundButton(): void {
  soundBtn.textContent = `Звук: ${sound.enabled ? 'вкл' : 'выкл'}`;
  soundBtn.setAttribute('aria-pressed', String(sound.enabled));
}

function toggleSound(): void {
  sound.unlock();
  const on = sound.toggle();
  try { localStorage.setItem(SOUND_KEY, serializeSoundPref(on)); } catch { /* не страшно */ }
  updateSoundButton();
}

/** События шага получают и рендерер, и звук. */
function dispatch(events: GameEvent[]): void {
  renderer.handleEvents(events);
  sound.handleEvents(events);
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let state: GameState | null = null;
let size = { w: 800, h: 500 };

const resizeObserver = new ResizeObserver(() => {
  size = renderer.resize(view.clientWidth, view.clientHeight);
  if (state) state.view = size;
});
resizeObserver.observe(view);

function showOverlay(which: keyof typeof overlays | null): void {
  for (const [name, el] of Object.entries(overlays)) el.classList.toggle('on', name === which);
}

function startRun(): void {
  state = createGame({ view: size, meta });
  renderer.reset(state);
  showOverlay(null);
}

function returnToMenu(): void {
  state = null;
  lastPhase = null;
  showOverlay('start');
}

function renderUpgradeCards(s: GameState): void {
  const box = $('cards');
  box.replaceChildren();
  s.upgradeChoices.forEach((id, i) => {
    const u = UPGRADES[id];
    const level = s.upgradeLevels[id] ?? 0;
    const btn = document.createElement('button');
    btn.className = 'card';
    const title = document.createElement('b');
    title.textContent = `${i + 1}. ${u.name}`;
    const desc = document.createElement('span');
    desc.textContent = u.description;
    if ((id === 'orbit' || id === 'magnet') && !hasLunarEvolution(s)) {
      desc.textContent += ` · ${LUNAR_EVOLUTION_NAME}: клинки и Магнит ${s.upgradeLevels.magnet ?? 0}/${LUNAR_MAGNET_LEVEL}`;
    }
    const lvl = document.createElement('small');
    lvl.textContent = level ? `Уже взято: ${level}${u.maxLevel ? ` из ${u.maxLevel}` : ''}` : 'Новое';
    btn.append(title, desc, lvl);
    // Кнопка помнит само улучшение, а не номер: так она не применит чужое из нового набора.
    btn.addEventListener('click', () => pickId(id));
    box.appendChild(btn);
  });
  (box.firstElementChild as HTMLElement | null)?.focus();
}

function pick(index: number): void {
  const id = state?.upgradeChoices[index];
  if (id) pickId(id);
}

function pickId(id: UpgradeId): void {
  if (!state || state.phase !== 'levelUp') return;
  dispatch(chooseUpgrade(state, id));
  // Опыта могло хватить сразу на следующий уровень: показываем новый набор немедленно.
  syncOverlay(state);
}

function finishRun(s: GameState): void {
  if (s.time > best) {
    best = s.time;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* не страшно */ }
  }
  const gold = goldForRun(s);
  meta = { ...meta, gold: meta.gold + gold };
  saveMeta();
  updateShop();
  const stats = `уровень ${s.player.level}, убито монстров: ${s.kills}. Золото: +${gold}.`;
  $('sum').textContent = `Продержались ${fmt(s.time)}, ${stats}`;
  $('wonSum').textContent = `Время ${fmt(s.time)}, ${stats}`;
}

const evolutionStatus = $('ev');

function updateHud(s: GameState): void {
  const evolved = hasLunarEvolution(s);
  if (evolutionStatus.hidden === evolved) {
    evolutionStatus.hidden = !evolved;
    evolutionStatus.textContent = evolved ? LUNAR_EVOLUTION_NAME : '';
  }
  const p = s.player;
  $('hpB').style.width = `${(100 * p.hp) / p.maxHp}%`;
  $('xpB').style.width = `${(100 * p.xp) / p.xpToNext}%`;
  $('lv').textContent = String(p.level);
  $('tm').textContent = fmt(s.time);
  $('kl').textContent = String(s.kills);
  $('dn').textContent = fmt(Math.ceil(timeToDawn(s)));
  $('bt').textContent = fmt(best);
}

let lastPhase: GameState['phase'] | null = null;
let shownChoices: GameState['upgradeChoices'] | null = null;

/** Приводит оверлеи к текущей фазе. Карточки перерисовывает и при новом наборе в той же фазе. */
function syncOverlay(s: GameState): void {
  const newChoices = s.phase === 'levelUp' && s.upgradeChoices !== shownChoices;
  if (s.phase === lastPhase && !newChoices) return;
  lastPhase = s.phase;
  if (s.phase === 'levelUp') {
    shownChoices = s.upgradeChoices;
    renderUpgradeCards(s);
    showOverlay('levelUp');
  } else if (s.phase === 'dead') { finishRun(s); showOverlay('dead'); }
  else if (s.phase === 'won') { finishRun(s); showOverlay('won'); }
  else if (s.phase === 'paused') showOverlay('pause');
  else showOverlay(null);
}

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state) {
    dispatch(step(state, input.read(), dt));
    renderer.updateEffects(dt);
    syncOverlay(state);
    renderer.draw(state, input.joystick, input.joyRadius);
    updateHud(state);
  }
  requestAnimationFrame(frame);
}

// Браузер разрешает звук только после жеста игрока: создаём AudioContext на первом из них.
addEventListener('pointerdown', () => sound.unlock(), true);
addEventListener('keydown', () => sound.unlock(), true);

addEventListener('keydown', (e) => {
  if (settings.open || shop.open) return;
  if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
  if (!state || state.phase === 'dead' || state.phase === 'won') {
    if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startRun(); }
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause(state);
  if (state.phase === 'levelUp' && /^Digit[1-3]$/.test(e.code)) pick(Number(e.code.slice(5)) - 1);
});
addEventListener('blur', () => { if (state?.phase === 'playing') togglePause(state); });
view.addEventListener('pointerdown', () => { if (state?.phase === 'paused') togglePause(state); });
$('startB').addEventListener('click', startRun);
$('againB').addEventListener('click', startRun);
$('againWonB').addEventListener('click', startRun);
$('menuB').addEventListener('click', returnToMenu);
$('menuWonB').addEventListener('click', returnToMenu);
soundBtn.addEventListener('click', () => { toggleSound(); soundBtn.blur(); });
$('bt').textContent = fmt(best);
updateSoundButton();

requestAnimationFrame(frame);
