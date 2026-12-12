/**
 * Склейка: игровой цикл, интерфейс (HUD и оверлеи) и сохранение рекорда.
 */
import './style.css';
import { CAMPAIGN_HP_PER_CHAPTER, ENEMIES } from './core/config';
import { buyMetaUpgrade, goldForRun, parseMetaProgress } from './core/systems/meta';
import {
  awardHeroXp, heroAwardLines, heroLevelUpNotice, HERO_PROGRESS_KEY, parseHeroProgress, resetTalents,
  serializeHeroProgress, spendTalent, talentPoints, type HeroAward,
} from './core/hero-progress';
import { HeroCamp } from './ui/hero-camp';
import { parseSoundPref, parseSoundVolume, serializeSoundPref } from './audio/limiter';
import { SoundPlayer } from './audio/sound';
import { nearbyDanger } from './audio/tension';
import { chooseUpgrade, createGame, step, timeToDawn, togglePause } from './core/game';
import type { GameEvent, GameState } from './core/types';
import { hasLunarEvolution, LUNAR_EVOLUTION_NAME, LUNAR_MAGNET_LEVEL } from './core/systems/evolution';
import { UPGRADES, type UpgradeId } from './core/upgrades';
import { InputController } from './input/input';
import { Renderer } from './render/renderer';
import { showBanner, hideBanner } from './ui/banner';
import { iconSvg } from './ui/icons';
import { hasSolarEvolution, solarEvolutionHint } from './core/systems/fire-ring';
import { RunStats } from './ui/stats';
import {
  CHAPTERS, HEROES, completeChapter, isChapterUnlocked, isHeroUnlocked, nextChapter, parseCampaign,
  type CampaignProgress, type ChapterId, type HeroId,
} from './core/campaign';
import { choiceViews, newlyUnlocked, validSelection } from './ui/campaign-ui';

// Новые события игры показывайте так: showBanner('Текст'). Баннер сам исчезает.
export { showBanner };

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const view = $('view');
const renderer = new Renderer($<HTMLCanvasElement>('c'));
const input = new InputController(view);
const overlays = { start: $('startO'), levelUp: $('lvlO'), dead: $('deadO'), won: $('wonO'), pause: $('pauseO') };

const BEST_KEY = 'night-meadow-best';
let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* хранилище недоступно */ }

// Прогресс кампании живёт в своём ключе. Старый рекорд переносим только при первой миграции.
const CAMPAIGN_KEY = 'night-meadow-campaign';
let campaignRaw: string | null = null;
try { campaignRaw = localStorage.getItem(CAMPAIGN_KEY); } catch { /* хранилище недоступно */ }
let campaign: CampaignProgress = parseCampaign(campaignRaw, campaignRaw === null ? best : 0);
function saveCampaign(): void {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign)); } catch { /* хранилище недоступно */ }
}
if (campaignRaw === null) saveCampaign();
let chapterId: ChapterId = CHAPTERS.find(c => !campaign.completed.includes(c.id))?.id ?? 'ruins';
let heroId: HeroId = validSelection(HEROES, null, (id) => isHeroUnlocked(campaign, id));
/** Глава текущего забега: «Ещё раз» повторяет именно её. */
let runChapter: ChapterId = chapterId;
/** Следующая глава после победы (null — кампания пройдена или забег не выигран). */
let nextStage: ChapterId | null = null;

const SOUND_KEY = 'night-meadow-sound';
let soundPref: string | null = null;
try { soundPref = localStorage.getItem(SOUND_KEY); } catch { /* хранилище недоступно */ }
const META_KEY = 'night-meadow-meta';
let metaPref: string | null = null;
try { metaPref = localStorage.getItem(META_KEY); } catch { /* хранилище недоступно */ }
let meta = parseMetaProgress(metaPref);
const camp = $<HTMLDialogElement>('camp');
const shopButton = $<HTMLButtonElement>('shopB');

function saveMeta(): void {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* хранилище недоступно */ }
}

// Прогресс героев (опыт и таланты) живёт в своём ключе.
let heroProgressRaw: string | null = null;
try { heroProgressRaw = localStorage.getItem(HERO_PROGRESS_KEY); } catch { /* хранилище недоступно */ }
let heroProgress = parseHeroProgress(heroProgressRaw);

function saveHeroProgress(): void {
  try { localStorage.setItem(HERO_PROGRESS_KEY, serializeHeroProgress(heroProgress)); } catch { /* хранилище недоступно */ }
}

const heroCamp = new HeroCamp($('campBody'), {
  onSelectHero(id) { heroId = id; renderCampaign(); updateShop(); },
  onSpendTalent(id, talent) {
    const next = spendTalent(heroProgress, id, talent);
    if (next === heroProgress) return;
    heroProgress = next;
    saveHeroProgress();
    updateShop();
  },
  onResetTalents(id) {
    heroProgress = resetTalents(heroProgress, id);
    saveHeroProgress();
    updateShop();
  },
  onBuyMeta(id) {
    const next = buyMetaUpgrade(meta, id);
    if (next === meta) return;
    meta = next;
    saveMeta();
    updateShop();
    renderCampaign();
  },
});

/** Обновляет кнопку лагеря и, если он нужен, содержимое экрана. */
function updateShop(): void {
  const points = talentPoints(heroProgress[heroId]);
  shopButton.textContent = `Camp · ${meta.gold} gold${points ? ` · ${points} talent point${points === 1 ? '' : 's'}` : ''}`;
  heroCamp.update({ heroes: heroProgress, meta, campaign, heroId });
}
shopButton.addEventListener('click', () => { updateShop(); camp.showModal(); });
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
const STICK_KEY = 'night-meadow-joystick';
const stickSelect = $<HTMLSelectElement>('stick');
let stickPref: string | null = null;
try { stickPref = localStorage.getItem(STICK_KEY); } catch { /* хранилище недоступно */ }
input.mode = stickPref === 'floating' ? 'floating' : 'fixed';
stickSelect.value = input.mode;
stickSelect.addEventListener('change', () => {
  input.mode = stickSelect.value === 'fixed' ? 'fixed' : 'floating';
  input.clear();
  try { localStorage.setItem(STICK_KEY, input.mode); } catch { /* хранилище недоступно */ }
});
$('settingsB').addEventListener('click', () => settings.showModal());
const soundBtn = $<HTMLButtonElement>('sndB');

const soundTouch = $<HTMLButtonElement>('sndT');

function updateSoundButton(): void {
  soundBtn.textContent = `Sound: ${sound.enabled ? 'on' : 'off'}`;
  soundBtn.setAttribute('aria-pressed', String(sound.enabled));
  soundTouch.textContent = sound.enabled ? '\u{1F50A}' : '\u{1F507}';
  soundTouch.setAttribute('aria-pressed', String(sound.enabled));
}

function toggleSound(): void {
  sound.unlock();
  const on = sound.toggle();
  try { localStorage.setItem(SOUND_KEY, serializeSoundPref(on)); } catch { /* не страшно */ }
  updateSoundButton();
}

/** События шага получают и рендерер, и звук. */
/**
 * Опыт герою за пройденный уровень. Новое событие levelComplete несёт звёзды; старая победа по
 * рассвету (только victory) засчитывается как одна звезда — запасной путь.
 */
let lastHeroAward: HeroAward | null = null;
/** Тексты наград героя за последний уровень: для карточки итогов. Пусто, если уровень не пройден. */
export function heroRewardLines(): string[] {
  return lastHeroAward ? heroAwardLines(lastHeroAward) : [];
}
function awardHero(events: GameEvent[]): void {
  if (!state) return;
  const done = events.find((e) => e.type === 'levelComplete');
  if (!done && !events.some((e) => e.type === 'victory')) return;
  const stars = done && done.type === 'levelComplete' ? done.stars : 1;
  lastHeroAward = awardHeroXp(heroProgress, state.heroId, { stars, kills: state.kills, levelId: state.levelId });
  heroProgress = lastHeroAward.progress;
  saveHeroProgress();
  updateShop();
  const notice = heroLevelUpNotice(lastHeroAward);
  if (notice) showBanner(notice);
}

function dispatch(events: GameEvent[]): void {
  awardHero(events);
  runStats.record(events);
  announce(events);
  renderer.handleEvents(events);
  sound.handleEvents(events);
}

const runStats = new RunStats();

/** Выбор улучшения открыт сундуком, а не новым уровнем: так и подписываем экран. */
let chestChoice = false;

const SWARM_SIDE: Record<string, string> = { left: 'from the left', right: 'from the right', top: 'from above', bottom: 'from below' };

/** Баннеры для событий поляны. Появление Стража объявляет сам рендерер. */
function announce(events: GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'swarmWarning') showBanner(`A bat swarm is breaking in ${SWARM_SIDE[e.side] ?? ''}!`.replace(' !', '!'));
    else if (e.type === 'eliteSpawn') showBanner('Something stepped out of the dark — it guards a chest');
    else if (e.type === 'chestOpened' && e.reward === 'upgrade') chestChoice = true;
    else if (e.type === 'chestOpened') showBanner('Chest: your strength returns');
  }
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let state: GameState | null = null;
let size = { w: 800, h: 500 };

const resizeObserver = new ResizeObserver(() => {
  size = renderer.resize(view.clientWidth, view.clientHeight);
  if (state) state.view = size;
});
resizeObserver.observe(view);

function renderChoices<T extends string>(
  boxId: string, items: readonly { id: T; name: string; description: string }[], selected: T,
  isUnlocked: (id: T) => boolean, onPick: (id: T) => void,
): void {
  const box = $(boxId);
  box.replaceChildren();
  for (const [index, c] of choiceViews(items, selected, isUnlocked).entries()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'snd choice' + (c.locked ? ' locked' : '');
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(c.selected));
    btn.dataset.id = c.id;
    btn.disabled = c.locked;
    const name = document.createElement('b');
    name.textContent = c.locked ? `\u{1F512} ${c.name}` : c.name;
    const desc = document.createElement('small');
    desc.textContent = c.locked ? `After the ${CHAPTERS[index - 1]!.name} chapter` : c.description;
    btn.append(name, desc);
    btn.addEventListener('click', () => onPick(c.id));
    box.appendChild(btn);
  }
}

function renderCampaign(): void {
  chapterId = validSelection(CHAPTERS, chapterId, (id) => isChapterUnlocked(campaign, id));
  heroId = validSelection(HEROES, heroId, (id) => isHeroUnlocked(campaign, id));
  renderChoices('chapters', CHAPTERS, chapterId, (id) => isChapterUnlocked(campaign, id), (id) => { chapterId = id; renderCampaign(); });
  renderChoices('heroes', HEROES, heroId, (id) => isHeroUnlocked(campaign, id), (id) => { heroId = id; renderCampaign(); });
  $('chapterLbl').textContent = `Chapters · ${campaign.completed.length} of ${CHAPTERS.length} cleared`;
  const boosts = [
    campaign.completed.length ? `Chapter reward: +${campaign.completed.length * CAMPAIGN_HP_PER_CHAPTER} health` : '',
    meta.levels.heart ? `Heart ${meta.levels.heart}` : '',
    meta.levels.speed ? `Speed ${meta.levels.speed}` : '',
  ].filter(Boolean);
  $('boosts').textContent = boosts.length ? `Boons earned: ${boosts.join(', ')}` : `First win in each chapter: +${CAMPAIGN_HP_PER_CHAPTER} health forever.`;
}
renderCampaign();

function showOverlay(which: keyof typeof overlays | null): void {
  for (const [name, el] of Object.entries(overlays)) el.classList.toggle('on', name === which);
}

function startRun(chapter: ChapterId = chapterId): void {
  runChapter = chapter;
  lastPhase = null;
  shownChoices = null;
  state = createGame({ view: size, meta, heroProgress, chapterId: chapter, heroId, campaign });
  renderer.reset(state);
  runStats.reset();
  hideBanner();
  lastLevel = 1;
  showOverlay(null);
  showBanner(CHAPTERS.find(c => c.id === chapter)!.name + ' · ' + HEROES.find(h => h.id === heroId)!.name);
}

function returnToMenu(): void {
  state = null;
  lastPhase = null;
  renderCampaign();
  showOverlay('start');
}

/**
 * Подписи эволюций на карточках: id улучшения → текст (или null, когда эволюция уже есть).
 * Новая эволюция добавляется одной строкой, например для fireRing/fireRate:
 *   fireRing: solarHint, fireRate: solarHint,
 */
const evolutionHints: Partial<Record<string, (s: GameState) => string | null>> = {
  orbit: lunarHint,
  magnet: lunarHint,
  fireRing: solarHint,
  fireRate: solarHint,
};

function solarHint(s: GameState): string | null {
  return hasSolarEvolution(s) ? null : solarEvolutionHint(s);
}

function lunarHint(s: GameState): string | null {
  return hasLunarEvolution(s)
    ? null
    : `${LUNAR_EVOLUTION_NAME}: blades and Magnet ${s.upgradeLevels.magnet ?? 0}/${LUNAR_MAGNET_LEVEL}`;
}

function renderUpgradeCards(s: GameState): void {
  const box = $('cards');
  box.replaceChildren();
  s.upgradeChoices.forEach((id, i) => {
    const u = UPGRADES[id];
    const level = s.upgradeLevels[id] ?? 0;
    const btn = document.createElement('button');
    btn.className = 'card';
    btn.style.setProperty('--i', String(i));
    const ico = document.createElement('span');
    ico.className = 'ico';
    ico.innerHTML = iconSvg(id); // статичный SVG из наших констант
    const title = document.createElement('b');
    title.textContent = `${i + 1}. ${u.name}`;
    const desc = document.createElement('span');
    desc.textContent = u.description;
    const hint = evolutionHints[id]?.(s);
    if (hint) desc.textContent += ` · ${hint}`;
    const lvl = document.createElement('span');
    lvl.className = level ? 'lv' : 'lv new';
    lvl.textContent = (level ? `Level ${level} → ${level + 1}` : 'New · level 1')
      + (u.maxLevel ? ` (max ${u.maxLevel})` : '');
    btn.append(ico, title, desc, lvl);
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

function el(tag: string, cls: string, html = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.innerHTML = html;
  return e;
}

/** Итоговый экран: время, уровень, убийства по видам, урон, улучшения, золото. */
function renderSummary(box: HTMLElement, s: GameState, gold: number): void {
  const top = el('div', 'row');
  for (const [label, value] of [
    ['Time', fmt(s.time)], ['Level', String(s.player.level)],
    ['Kills', String(s.kills)], ['Damage', String(Math.round(runStats.damage))],
    ['Gold', `+${gold} (total ${meta.gold})`],
  ]) top.append(el('span', 'big', `${label}: <em>${value}</em>`));

  const kills = el('div', 'row');
  const kinds = Object.entries(runStats.kills).sort((a, b) => b[1]! - a[1]!);
  for (const [kind, n] of kinds) {
    const name = (ENEMIES as Record<string, { name: string } | undefined>)[kind]?.name ?? kind;
    kills.append(el('span', 'big', `${name}: <em>${n}</em>`));
  }
  const taken = Object.entries(s.upgradeLevels).filter(([, lv]) => lv);
  const ups = el('div', 'row');
  for (const [id, lv] of taken) {
    const name = UPGRADES[id as UpgradeId]?.name ?? id;
    const tag = el('span', 'tag', iconSvg(id));
    tag.append(`${name} ${lv}`);
    ups.append(tag);
  }
  box.replaceChildren(top);
  if (kinds.length) box.append(el('div', 'sec', 'Defeated'), kills);
  if (taken.length) box.append(el('div', 'sec', 'Upgrades'), ups);
}

function finishRun(s: GameState): void {
  if (s.time > best) {
    best = s.time;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* не страшно */ }
  }
  nextStage = null;
  if (s.phase !== 'won') lastHeroAward = null;
  const unlockSum = $('unlockSum');
  unlockSum.hidden = true;
  if (s.phase === 'won') {
    const before = campaign;
    campaign = completeChapter(campaign, s.chapterId);
    saveCampaign();
    const found = [
      ...newlyUnlocked(HEROES, (id) => isHeroUnlocked(before, id), (id) => isHeroUnlocked(campaign, id)).map((h) => `hero ${h.name}`),
      ...newlyUnlocked(CHAPTERS, (id) => isChapterUnlocked(before, id), (id) => isChapterUnlocked(campaign, id)).map((c) => `chapter ${c.name}`),
    ];
    if (campaign !== before) found.push(`+${CAMPAIGN_HP_PER_CHAPTER} health forever`);
    found.push(...heroRewardLines());
    if (found.length) { unlockSum.textContent = `Reward: ${found.join(', ')}.`; unlockSum.hidden = false; }
    nextStage = nextChapter(s.chapterId);
    const done = nextStage === null;
    $('wonText').textContent = done
      ? 'All three nights are behind you. Meadow, Marsh and Ruins saw the dawn — campaign complete!'
      : 'Shadows melt in the first light. But another night lies ahead.';
    $('nextB').hidden = done;
    if (nextStage) {
      chapterId = nextStage;
      $('nextB').textContent = `Next · ${CHAPTERS.find(c => c.id === nextStage)!.name}`;
    }
    heroId = validSelection(HEROES, heroId, (id) => isHeroUnlocked(campaign, id));
  }
  const gold = goldForRun(s);
  meta = { ...meta, gold: meta.gold + gold };
  saveMeta();
  updateShop();
  $('sum').textContent = `You held out for ${fmt(s.time)}. The dark will remember.`;
  $('wonSum').textContent = `You stood your ground for ${fmt(s.time)}.`;
  renderCampaign();
  renderSummary($(s.phase === 'won' ? 'sumW' : 'sumD'), s, gold);
}

const evolutionStatus = $('ev');
const xpBar = document.querySelector<HTMLElement>('.bar.xp')!;
let lastLevel = 1;

function updateHud(s: GameState): void {
  const evolved = hasLunarEvolution(s);
  if (evolutionStatus.hidden === evolved) {
    evolutionStatus.hidden = !evolved;
    evolutionStatus.textContent = evolved ? LUNAR_EVOLUTION_NAME : '';
  }
  const p = s.player;
  if (p.level > lastLevel) {
    xpBar.classList.remove('flash');
    void xpBar.offsetWidth;
    xpBar.classList.add('flash');
  }
  lastLevel = p.level;
  $('hpT').textContent = `${Math.ceil(Math.max(0, p.hp))}/${p.maxHp}`;
  $('gd').textContent = String(goldForRun(s));
  $('hpB').style.width = `${(100 * p.hp) / p.maxHp}%`;
  document.querySelector('.hud')?.classList.toggle('low', p.hp > 0 && p.hp / p.maxHp <= 0.3);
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
    $('lvlT').textContent = chestChoice ? 'The chest creaks open' : 'You grow stronger';
    chestChoice = false;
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
    if (state.phase === 'playing' && state.fireTimer === state.stats.cooldown) sound.playerShot();
    renderer.updateEffects(dt);
    syncOverlay(state);
    renderer.draw(state, input.joystick, input.joyRadius);
    updateHud(state);
  }
  // Пауза и выбор улучшения не прерывают музыку: она играет тише и продолжается.
  const hold = !document.hidden && (state?.phase === 'levelUp' || state?.phase === 'paused');
  sound.setTension(state?.phase === 'playing' && !document.hidden
    ? { hpFraction: state.player.hp / state.player.maxHp, danger: nearbyDanger(state.player, state.enemies, !!state.swarm.pending) } : null, hold);
  requestAnimationFrame(frame);
}

// Браузер разрешает звук только после жеста игрока: создаём AudioContext на первом из них.
for (const type of ['pointerdown', 'touchend', 'click', 'keydown'] as const) {
  addEventListener(type, () => sound.unlock(), true);
}
// После сворачивания вкладки iOS приостанавливает звук: возвращаем при следующем жесте.
document.addEventListener('visibilitychange', () => { if (!document.hidden) sound.unlock(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.setTension(null); });

addEventListener('keydown', (e) => {
  if (settings.open || camp.open) return;
  if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
  if (!state || state.phase === 'dead' || state.phase === 'won') {
    // Кнопки выбора главы и героя нажимаются сами: Enter и пробел не должны запускать забег.
    if ((e.target as Element | null)?.closest?.('button')) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (state?.phase === 'won' && nextStage) startRun(nextStage);
      else if (state) startRun(runChapter);
      else startRun();
    }
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause(state);
  if (state.phase === 'levelUp' && /^Digit[1-3]$/.test(e.code)) pick(Number(e.code.slice(5)) - 1);
});
addEventListener('blur', () => { if (state?.phase === 'playing') togglePause(state); });
view.addEventListener('pointerdown', () => { if (state?.phase === 'paused') togglePause(state); });
$('startB').addEventListener('click', () => {
  // На телефоне «Начать» сразу открывает полный экран (нужен жест пользователя).
  if (isCoarse && canFullscreen && !document.fullscreenElement) toggleFullscreen();
  startRun(chapterId);
});
$('againB').addEventListener('click', () => startRun(runChapter));
$('againWonB').addEventListener('click', () => startRun(runChapter));
$('nextB').addEventListener('click', () => startRun(nextStage ?? runChapter));
$('menuB').addEventListener('click', returnToMenu);
$('menuWonB').addEventListener('click', returnToMenu);
soundBtn.addEventListener('click', () => { toggleSound(); soundBtn.blur(); });
soundTouch.addEventListener('click', () => { toggleSound(); soundTouch.blur(); });
// Полный экран: Android и планшеты — через Fullscreen API; iPhone его не даёт, там работает установка на экран «Домой».
const fsButton = $<HTMLButtonElement>('fsB');
const isCoarse = matchMedia('(pointer: coarse)').matches;
const canFullscreen = document.fullscreenEnabled === true;
fsButton.hidden = !canFullscreen;
function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
fsButton.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  fsButton.textContent = document.fullscreenElement ? '\u2715' : '\u26F6';
});
const standalone = (navigator as unknown as { standalone?: boolean }).standalone === true
  || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
$('iosHint').hidden = !(isCoarse && /iPhone|iPad|iPod/.test(navigator.userAgent) && !canFullscreen && !standalone);
// Браузер не должен дёргаться: блокируем прокрутку и щипок пальцами над полем.
document.addEventListener('touchmove', (e) => {
  if ((e.target as Element | null)?.closest?.('.view, .touchbar')) e.preventDefault();
}, { passive: false });
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault());
$('pauseB').addEventListener('click', () => { if (state) togglePause(state); });
$('bt').textContent = fmt(best);
updateSoundButton();

requestAnimationFrame(frame);
