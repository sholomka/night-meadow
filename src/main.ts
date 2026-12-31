import { addPrivacyLink } from './ui/privacy';
import { setupMovementMode } from './ui/movement-mode';
import { HeroPortrait } from './render/portrait';
import { inspectHero } from './ui/inspect';
import { preloadHeroes } from './render/three/glb';
/**
 * Склейка: игровой цикл, интерфейс (HUD и оверлеи) и сохранение рекорда.
 */
import './style.css';
import './spellbar.css';
import './ui/navigation.css';
import './mobile.css';
import './runes.css';
import { applyRunes } from './ui/runes';
import { beginLegacy, trackLegacy } from './ui/legacy';
import { applyForge, gather } from './ui/forge';
import './legacy.css';
import './forge.css';
import { spellsFor, spellCost } from './core/systems/magic';
import { Spellbar } from './ui/spellbar';
import { ULTIMATES } from './core/systems/ultimate';
import { CAMPAIGN_HP_PER_CHAPTER, ENEMIES, wavePace } from './core/config';
import { buyMetaTalent, buyMetaUpgrade, goldForRun, parseMetaProgress } from './core/systems/meta';
import {
  awardHeroXp, heroAwardLines, heroLevelUpNotice, HERO_PROGRESS_KEY, parseHeroProgress, resetTalents,
  serializeHeroProgress, spendTalent, talentPoints, type HeroAward,
} from './core/hero-progress';
import { HeroCamp } from './ui/hero-camp';
import { setupCinema } from './ui/cinema';
import { parseSoundPref, parseSoundVolume, serializeSoundPref } from './audio/limiter';
import { SoundPlayer } from './audio/sound';
import { nearbyDanger } from './audio/tension';
import { musicCue } from './audio/score';
import { chooseUpgrade, createGame, step, togglePause } from './core/game';
import type { GameEvent, GameState } from './core/types';
import { hasLunarEvolution, LUNAR_EVOLUTION_NAME, LUNAR_MAGNET_LEVEL } from './core/systems/evolution';
import { UPGRADES, type UpgradeId } from './core/upgrades';
import { InputController } from './input/input';
import { ITEMS, awardItem, equip, parseInventory } from './core/equipment';
import { gearArt } from './ui/gear-art';
import { Wardrobe } from './ui/inventory';
import { Renderer } from './render/renderer';
import { Scene } from './render/three/scene';
import { profiles, type Quality } from './render/three/quality';
import { showDeathRecap } from './ui/death-recap';
import { showBanner, hideBanner } from './ui/banner';
import { announceWeather } from './ui/weather-banner';
import { iconSvg } from './ui/icons';
import { hasSolarEvolution, solarEvolutionHint } from './core/systems/fire-ring';
import { SYNERGIES, synergyHint } from './core/systems/synergy';
import { RunStats } from './ui/stats';
import {
  CHAPTERS, HEROES, isChapterUnlocked, isHeroUnlocked, parseCampaign,
  type CampaignProgress, type ChapterId, type HeroId,
} from './core/campaign';
import { chapterHero, choiceViews } from './ui/campaign-ui';
import {
  LEVEL_PROGRESS_KEY, LEVELS, getLevel, currentLevel, parseLevelProgress, recordLevel, toCampaign,
  type LevelId, type LevelProgress,
} from './core/levels';
import { levelCard, renderLevelCard, renderWorldMap, selectNode, starTotal } from './ui/world-map';
import {
  MAP_SEEN_KEY, journeyPlan, parseJourneySeen, seenFor, serializeJourneySeen, type JourneyPlan,
} from './ui/map-journey';
import { introFor, LevelIntro } from './ui/level-intro';
import { browserFullscreenAvailable } from './ui/fullscreen';
import { levelResult, nextLabel, outcomeStars, type LevelResult } from './ui/level-result';
import { bindShare, cancelReview, eligibleForReview, scheduleReview } from './ui/result-actions';
import { objectiveHud } from './ui/level-hud';
import { levelPlace } from './ui/level-text';
import { classicDawnGoal, enableDawnRun } from './core/systems/endless';
import { goalLabel } from './ui/level-text';
import { beginAchievements, trackAchievements } from './ui/achievements';

// Новые события игры показывайте так: showBanner('Текст'). Баннер сам исчезает.
export { showBanner };

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

void preloadHeroes();

const view = $('view');
let requested:number|undefined;
const spellbar = new Spellbar($('spellbar'), slot => { requested = slot; });
const surface = $<HTMLCanvasElement>('c');
const world = $<HTMLCanvasElement>('world3d');
const graphics = $<HTMLSelectElement>('graphics');
const GRAPHICS_KEY = 'night-meadow-graphics';
let classic: Renderer | undefined;
let scene: Scene | undefined;
try {
  const saved=localStorage.getItem(GRAPHICS_KEY);
  if(saved && (saved==='2d'||Object.hasOwn(profiles,saved))) graphics.value=saved;
} catch { /* Нет хранилища. */ }

function enable3D(enabled:boolean) {
  for(const option of graphics.options) if(option.value!=='2d') option.disabled=!enabled;
}

function chooseRenderer() {
  if (graphics.value !== '2d') {
    try {
      scene ??= new Scene(world, surface);
      scene.quality=graphics.value as Quality;
      world.hidden = false;
      return scene;
    } catch (error) {
      console.warn('Using classic graphics', error);
      graphics.value = '2d';
      enable3D(false);
    }
  }
  world.hidden = true;
  return classic ??= new Renderer(surface);
}
let renderer = chooseRenderer();
const input = new InputController(view, () => false);
const overlays = {
  start: $('startO'), levelUp: $('lvlO'), dead: $('deadO'), won: $('wonO'), pause: $('pauseO'),
  intro: $('introO'), end: $('endO'),
};

const BEST_KEY = 'night-meadow-best';
let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* хранилище недоступно */ }

// Прогресс кампании — звёзды по уровням в LEVEL_PROGRESS_KEY. При первом запуске новой версии
// переносим прежний прогресс глав (а он, в свою очередь, — самый старый рекорд).
const CAMPAIGN_KEY = 'night-meadow-campaign';
let levelRaw: string | null = null;
let campaignRaw: string | null = null;
try {
  levelRaw = localStorage.getItem(LEVEL_PROGRESS_KEY);
  campaignRaw = localStorage.getItem(CAMPAIGN_KEY);
} catch { /* хранилище недоступно */ }
let levels: LevelProgress = levelRaw !== null ? parseLevelProgress(levelRaw)
  : parseLevelProgress(null, parseCampaign(campaignRaw, campaignRaw === null ? best : 0));
function saveLevels(): void {
  try { localStorage.setItem(LEVEL_PROGRESS_KEY, JSON.stringify(levels)); } catch { /* хранилище недоступно */ }
}
if (levelRaw === null) saveLevels();
/** Прогресс по главам выводится из уровней: открытие героев и награды за главы. */
let campaign: CampaignProgress = toCampaign(levels);
/** Узел, выбранный на карте. */
let selectedLevel: LevelId = selectNode(levels, null);
const heroKey = (chapter: ChapterId) => `night-meadow-choice-${chapter}`;
const preferences = new Map<ChapterId, HeroId>();
for (const { id } of CHAPTERS) {
  if (!isChapterUnlocked(campaign, id)) continue;
  try {
    const saved = localStorage.getItem(heroKey(id));
    if (saved) preferences.set(id, chapterHero(id, campaign, saved));
  } catch { /* Выбор останется в памяти до закрытия страницы. */ }
}

function heroForLevel(level: LevelId): HeroId {
  const chapter = getLevel(level).chapterId;
  return chapterHero(chapter, campaign, preferences.get(chapter));
}

function chooseHero(id: HeroId): void {
  if (!isHeroUnlocked(campaign, id)) return;
  const chapter = getLevel(selectedLevel).chapterId;
  preferences.set(chapter, id);
  try { localStorage.setItem(heroKey(chapter), id); } catch { /* Хранилище недоступно. */ }
  renderCampaign();
  updateShop();
}

// Что карта уже показала: туман, шаги героя и огни проигрываются один раз при следующем показе.
let journeyRaw: string | null = null;
try { journeyRaw = localStorage.getItem(MAP_SEEN_KEY); } catch { /* хранилище недоступно */ }
let journeySeen = parseJourneySeen(journeyRaw, levels);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** План анимации для показа карты; запоминает, что игрок это увидел. */
function takeJourney(): JourneyPlan | null {
  const plan = journeyPlan(levels, journeySeen);
  journeySeen = seenFor(levels);
  try { localStorage.setItem(MAP_SEEN_KEY, serializeJourneySeen(journeySeen)); } catch { /* хранилище недоступно */ }
  return plan;
}
/** Уровень текущего забега: Replay повторяет именно его. */
let runLevel: LevelId = selectedLevel;
/** Локация предыдущего забега: при смене показываем переход между локациями. */
let lastChapter: ChapterId | null = null;
/** Итоги последней победы: куда ведёт Next. */
let lastResult: LevelResult | null = null;
/** Событие levelComplete текущего забега: звёзды за уровень. */
let completion: Extract<GameEvent, { type: 'levelComplete' }> | null = null;
const intro = new LevelIntro($('introO'));

const SOUND_KEY = 'night-meadow-sound';
let soundPref: string | null = null;
try { soundPref = localStorage.getItem(SOUND_KEY); } catch { /* хранилище недоступно */ }
const META_KEY = 'night-meadow-meta';
let metaPref: string | null = null;
try { metaPref = localStorage.getItem(META_KEY); } catch { /* хранилище недоступно */ }
let meta = parseMetaProgress(metaPref);
const camp = $<HTMLDialogElement>('camp');
const INVENTORY_KEY = 'night-meadow-equipment-v1';
let inventoryRaw: string | null = null;
try { inventoryRaw = localStorage.getItem(INVENTORY_KEY); } catch { /* Доступна только текущая сессия. */ }
let inventory = parseInventory(inventoryRaw);
// Незавершённое знакомство с первым предметом переживает перезагрузку.
const GUIDE_KEY = 'night-meadow-first-gear';
let firstGear: string | null = null;
try {
  const saved = localStorage.getItem(GUIDE_KEY);
  if (saved && inventory.owned.includes(saved)) firstGear = saved;
} catch { /* Память текущей сессии. */ }
function guide(id:string|null) {
  firstGear=id;
  try {
    if(id) localStorage.setItem(GUIDE_KEY,id);
    else localStorage.removeItem(GUIDE_KEY);
  } catch { /* Память текущей сессии. */ }
  $('characterB').textContent=id?'Hero · New':'Hero';
  if(!id) document.getElementById('lootGuide')?.remove();
}
function dismissGuide() {
  guide(null);
  camp.querySelector('.gear-guide')?.remove();
}
function saveInventory() {
  try { localStorage.setItem(INVENTORY_KEY, JSON.stringify(inventory)); } catch { /* Доступна только текущая сессия. */ }
}
const wardrobe = new Wardrobe((hero, id) => {
  inventory = equip(inventory,hero,id);
  if(firstGear) dismissGuide();
  saveInventory();
  const scroll = camp.scrollTop;
  updateShop();
  const narrow=matchMedia('(max-width:760px)').matches;
  camp.scrollTop = narrow ? 0 : scroll;
  const target=narrow?'.sheet-header button':`[data-item="${id}"]`;
  camp.querySelector<HTMLButtonElement>(target)?.focus({preventScroll:true});
});
const found: string[] = [];
let salvage = 0;
function rewardToast(text:string, legendary=false) {
  const toast=document.createElement('div');
  toast.className=legendary?'saga-notice gilded':'saga-notice';
  toast.setAttribute('role','status');
  toast.textContent=text;
  if (legendary) for (let i=0;i<16;i++) {
    const spark=document.createElement('i');
    spark.style.setProperty('--angle',i*22.5+'deg');
    toast.append(spark);
  }
  document.querySelectorAll(legendary?'.gilded':'.saga-notice:not(.gilded)').forEach(node=>node.remove());
  document.body.append(toast);
  setTimeout(()=>toast.remove(),legendary?3500:2300);
}

function collectItem(s:GameState, source:'chest'|'clear'|'boss') {
  const reward = awardItem(inventory,s,source);
  const {item,gold} = reward;
  const first = inventory.owned.length===0;
  inventory = reward.inventory;
  if (gold) {
    salvage += gold;
    meta = {...meta, gold:meta.gold+gold};
    saveMeta();
  } else {
    found.push(item.name);
    if (item.rarity==='legendary') rewardToast('Legendary · '+item.name,true);
    saveInventory();
    if(first) guide(item.id);
  }
  const label = item.rarity.toUpperCase()+' · '+item.name;
  if(first && source==='chest') return label+' · Yours to keep. Equip in Hero after the run.';
  return gold ? item.name+' · Duplicate · +'+gold+' gold' : label;
}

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
  onSelectHero: chooseHero,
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
  onBuyOffer(id) {
    const next = buyMetaTalent(meta, id);
    if (next === meta) return;
    meta = next;
    saveMeta();
    updateShop();
    renderCampaign();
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
function saveForge(next:typeof inventory, gold:number) {
  inventory=next;
  meta={...meta,gold};
  saveInventory();
  saveMeta();
  if (firstGear && !inventory.owned.includes(firstGear)) dismissGuide();
  updateShop();
  renderCampaign();
}

function clearedCampaign() { return levels.stars['peaks-3'] !== undefined; }

function updateShop(): void {
  const heroId = heroForLevel(selectedLevel);
  const points = talentPoints(heroProgress[heroId]);
  $('characterB').textContent = firstGear ? 'Hero \u00b7 New' : points ? 'Hero +' : 'Hero';
  heroCamp.update({ completed:clearedCampaign(),saveForge,heroes: heroProgress, meta, campaign, heroId, inventory, wardrobe });
  if(firstGear) {
    const note = document.createElement('div');
    note.className='gear-guide';
    const tip=document.createElement('span');
    tip.textContent='Select a tile to compare stats. Equip applies the item to this hero next run. You can remove it for free.';
    const skip=document.createElement('button');
    skip.type='button';
    skip.textContent='Got it';
    skip.addEventListener('click',dismissGuide);
    note.append(tip,skip);
    camp.querySelector('.wardrobe header')?.after(note);
  }
}
function openCharacter() {
  const item=ITEMS.find(i=>i.id===firstGear);
  if(item) wardrobe.select(item,heroForLevel(selectedLevel));
  if (item) heroCamp.openInventory();
  else heroCamp.openOverview();
  camp.showModal();
  updateShop();
  camp.scrollTop=0;
  if(item) camp.querySelector('.sheet-nav')?.scrollIntoView({block:'start'});
  camp.querySelector<HTMLButtonElement>('.sheet-header button')?.focus({preventScroll:true});
}
$('characterB').addEventListener('click',openCharacter);

const VOLUME_KEY = 'night-meadow-volume';
let volumePref: string | null = null;
try { volumePref = localStorage.getItem(VOLUME_KEY); } catch { /* хранилище недоступно */ }
const volume = $('volume') as HTMLInputElement;
const volumeValue = $('volumeValue');
const settings = $('settings') as HTMLDialogElement;
settings.querySelector('h2')?.insertAdjacentHTML('afterend',
  '<small>Gamepad supported · Left stick / D-pad to move · A / Cross to confirm · B / Circle to pause</small>');
const volumeLevel = parseSoundVolume(volumePref);
const sound = new SoundPlayer(parseSoundPref(soundPref), volumeLevel);
const cinema = setupCinema(sound);
const more = $<HTMLDialogElement>('more');
const leaveRun = $<HTMLDialogElement>('leaveRun');
$('moreB').onclick = () => more.showModal();
volume.value = String(volumeLevel);
volumeValue.textContent = volume.value + '%';
volume.addEventListener('input', () => {
  sound.setVolume(volume.valueAsNumber);
  volumeValue.textContent = volume.value + '%';
  try { localStorage.setItem(VOLUME_KEY, volume.value); } catch { /* хранилище недоступно */ }
});
setupMovementMode(input);
$('settingsB').addEventListener('click', () => settings.showModal());
for (const id of ['playSettings', 'pauseSettings']) {
  const button = $(id);
  button.addEventListener('pointerdown', e => e.stopPropagation());
  button.addEventListener('click', () => {
    if (!state || intro.active) return;
    if (state.phase === 'playing') togglePause(state);
    if (state.phase !== 'paused') return;
    input.clear();
    settings.showModal();
  });
}
settings.addEventListener('close', () => input.clear());
// В iOS текст политики доступен из комплекта игры даже без сети.
const nativeIOS = location.protocol === 'capacitor:';
if (nativeIOS) addPrivacyLink(settings);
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
  trackAchievements(state, events);
  if (events.some((e) => e.type === 'revived')) showBanner('Second Wind! You rise again');
  for (const e of events) if (e.type === 'synergyUnlocked') {
    const synergy = SYNERGIES.find(({ id }) => id === e.id)!;
    rewardToast(`${synergy.name}: ${synergy.description}`);
  }
  if (state) for (const e of events) if (e.type === 'chestOpened') {
    const loot = collectItem(state,'chest');
    if (e.reward === 'upgrade') $('loot').textContent = loot;
    else showBanner(loot+' · Health restored');
  }
  awardHero(events);
  for (const e of events) if (e.type === 'levelComplete') completion = e;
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
    if (e.type === 'weatherStart') announceWeather(e);
    if (e.type === 'bossPhase') showBanner('Phase ' + (e.phase === 2 ? 'II' : 'III') + ' · Dodge the red circles!');
    if (e.type === 'swarmWarning') showBanner(`A bat swarm is breaking in ${SWARM_SIDE[e.side] ?? ''}!`.replace(' !', '!'));
    else if (e.type === 'eliteSpawn') showBanner('Something stepped out of the dark — it guards a chest');
    else if (e.type === 'chestOpened' && e.reward === 'upgrade') chestChoice = true;
  }
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let state: GameState | null = null;
let size = { w: 800, h: 500 };

function resizeGame() {
  size = renderer.resize(view.clientWidth, view.clientHeight);
  if (state) state.view = size;
}
const resizeObserver = new ResizeObserver(resizeGame);
resizeObserver.observe(view);
graphics.addEventListener('change', () => {
  renderer = chooseRenderer();
  resizeGame();
  if (state) renderer.reset(state);
  try { localStorage.setItem(GRAPHICS_KEY, graphics.value); } catch { /* До перезагрузки. */ }
});
world.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  scene = undefined;
  enable3D(false);
  if (world.hidden) return;
  graphics.value = '2d';
  renderer = chooseRenderer();
  resizeGame();
  if (state) renderer.reset(state);
});
world.addEventListener('webglcontextrestored', () => { enable3D(true); });

function renderChoices<T extends string>(
  boxId: string, items: readonly { id: T; name: string; description: string }[], selected: T,
  isUnlocked: (id: T) => boolean, onPick: (id: T) => void,
): void {
  const box = $(boxId);
  const restoreFocus = box.contains(document.activeElement);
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
    desc.textContent = c.locked ? `Clear ${CHAPTERS[index - 1]!.name} to unlock` : c.description;
    btn.append(name, desc);
    btn.addEventListener('click', () => onPick(c.id));
    box.appendChild(btn);
    if (restoreFocus && c.selected) btn.focus({ preventScroll: true });
  }
}

/** Телефон в портрете: карта раскладывается сверху вниз. */
const tallMap = matchMedia('(max-width: 600px)');
tallMap.addEventListener('change', () => renderCampaign());

const switchMap = $<HTMLButtonElement>('switchMap');
switchMap.onclick = () => {
  const eclipse = getLevel(selectedLevel).stage <= 3;
  if (eclipse && !clearedCampaign()) return;
  const page = LEVELS.filter(l => (l.stage > 3) === eclipse);
  selectedLevel = page.find(l => l.id === currentLevel(levels))?.id ?? page[page.length - 1]!.id;
  renderCampaign();
  updateShop();
  $('levelCard').scrollIntoView({ block: 'nearest' });
};

function renderCampaign(animation: JourneyPlan | null = null): void {
  selectedLevel = selectNode(levels, selectedLevel);
  const eclipse = getLevel(selectedLevel).stage > 3;
  $('worldMap').classList.toggle('eclipse-map', eclipse);
  switchMap.disabled = !clearedCampaign();
  switchMap.textContent = eclipse ? '← First map' : clearedCampaign() ? 'Eclipse →' : 'Eclipse · Beat stage 12';
  $('stageLbl').textContent = eclipse ? 'Eclipse' : 'Stages 1–12';
  const heroId = heroForLevel(selectedLevel);
  renderWorldMap($('worldMap'), {
    progress: levels, selected: selectedLevel, heroId, orientation: tallMap.matches ? 'tall' : 'wide',
    journey: animation, animate: !reducedMotion.matches,
    onSelect: (id) => {
      selectedLevel = id;
      renderCampaign();
      updateShop();
      $('levelCard').scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    },
  });
  const card = levelCard(levels, selectedLevel);
  $('attackHint').textContent = 'Auto attack. Tap a spell to spend mana.';
  $('combatKeys').textContent = 'Auto attack / 1-4 spells / Q ultimate';
  renderLevelCard($('levelCard'), card);
  $('startB').textContent = card.playLabel;
  const total = starTotal(levels);
  $('starTotal').textContent = `\u2605 ${total.stars} / ${total.max}`;
  renderChoices('heroes', HEROES, heroId, (id) => isHeroUnlocked(campaign, id), chooseHero);
  cinema.selectHero(heroId);
  const boosts = [
    campaign.completed.length ? `Chapter reward: +${campaign.completed.length * CAMPAIGN_HP_PER_CHAPTER} health` : '',
    meta.levels.heart ? `Heart ${meta.levels.heart}` : '',
    meta.levels.speed ? `Speed ${meta.levels.speed}` : '',
  ].filter(Boolean);
  $('boosts').textContent = boosts.length ? `Boons earned: ${boosts.join(', ')}` : `Clear all three stages of a land: +${CAMPAIGN_HP_PER_CHAPTER} health forever.`;
}
renderCampaign(takeJourney());
updateShop();

function showOverlay(which: keyof typeof overlays | null): void {
  if (which !== 'won') cancelReview();
  if (which) {
    if (which === 'pause') input.clear();
    spellbar.hide();
    requested = undefined;
  }
  for (const [name, el] of Object.entries(overlays)) el.classList.toggle('on', name === which);
}

function retryRun(): void { startRun(runLevel); }

/** Создаём забег сразу, а симуляцию запускаем после заставки. */
function startRun(levelId: LevelId = selectedLevel): void {
  runLevel = levelId;
  selectedLevel = levelId;
  const heroId = heroForLevel(levelId);
  lastPhase = null;
  shownChoices = null;
  completion = null;
  found.length = 0;
  salvage = 0;
  chestChoice = false;
  state = createGame({ classicMagic: true, view: size, meta, heroProgress, levelId, heroId, campaign, inventory });
  enableDawnRun(state);
  beginAchievements(state, false);
  applyForge(state);
  applyRunes(state);
  beginLegacy(state, clearedCampaign());
  renderer.reset(state);
  runStats.reset();
  hideBanner();
  lastLevel = 1;
  const view = introFor(levelId, lastChapter, heroId, state.heroRank);
  const dawn = classicDawnGoal(levelId);
  if (dawn) view.goal = goalLabel(dawn);
  lastChapter = view.chapterId;
  showOverlay('intro');
  updateHud(state);
  intro.show(view, () => {
    showOverlay(null);
    last = performance.now();
    showBanner(getLevel(levelId).name + ' · ' + HEROES.find(h => h.id === heroId)!.name);
  });
}

function returnToMenu(): void {
  intro.cancel();
  input.clear();
  requested = undefined;
  state = null;

  $('goldChip').hidden = $('bestChip').hidden = false;
  lastPhase = null;
  showOverlay('start');
  renderCampaign(takeJourney());
}

// Добыча и золото за дубликаты записываются при подборе. Здесь выдаём только
// золото забега, не засчитывая победу, звёзды, рекорд или опыт за прохождение.
for (const button of document.querySelectorAll<HTMLButtonElement>('.leave-run')) {
  button.onclick = () => {
    if (!state || (state.phase !== 'paused' && state.phase !== 'levelUp')) return;
    $('leaveGold').textContent = '+' + goldForRun(state) + ' gold from this run';
    leaveRun.showModal();
  };
}
$('confirmLeave').onclick = () => {
  if (!leaveRun.open || !state || (state.phase !== 'paused' && state.phase !== 'levelUp')) return;
  meta = { ...meta, gold: meta.gold + goldForRun(state) };
  saveMeta();
  leaveRun.close();
  returnToMenu();
  updateShop();
  $('startB').focus({ preventScroll: true });
};
$('resumeB').onclick = () => {
  if (state?.phase === 'paused') togglePause(state);
};

/** Next на экране итогов: заставка следующего уровня или финал кампании. */
function goNext(): void {
  if (lastResult?.next) startRun(lastResult.next);
  else showCampaignEnd();
}

function showCampaignEnd(): void {
  intro.cancel();
  state = null;
  lastPhase = null;
  const total = starTotal(levels);
  $('endStars').textContent = `\u2605 ${total.stars} / ${total.max}`;
  $('endText').textContent = total.stars >= total.max
    ? 'Every star is yours. The night will not come back.'
    : 'The night is over. Return to the map to earn every star.';
  renderCampaign();
  showOverlay('end');
}

/** Экран итогов уровня: место, звёзды с анимацией, награды, подпись Next. */
function renderLevelResult(result: LevelResult, loot:string): void {
  $('wonPlace').textContent = levelPlace(result.levelId);
  $('wonTitle').textContent = getLevel(result.levelId).name;
  const starsBox = $('wonStars');
  starsBox.setAttribute('aria-label', `${result.stars} of 3 stars`);
  [...starsBox.children].forEach((star, i) => {
    star.classList.remove('on');
    star.classList.toggle('lit', i < result.stars);
  });
  void starsBox.offsetWidth;
  for (const star of starsBox.children) star.classList.add('on');
  $('wonText').textContent = result.campaignComplete
    ? 'The last night is over. Dawn rises over every land.'
    : result.next === 'meadow-4' ? 'Winter has fallen. The eclipse draws new enemies to the Meadow.'
    : result.nextIsNewChapter
      ? `${CHAPTERS.find(c => c.id === getLevel(result.levelId).chapterId)!.name} is safe. A new land awaits.`
      : 'Shadows melt in the first light. The path goes on.';
  const rewards = $('rewards');
  const lines = [loot, ...result.rewards, ...heroRewardLines()];
  rewards.replaceChildren(...lines.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
  rewards.hidden = lines.length === 0;
  $('nextB').textContent = nextLabel(result);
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
    const synergy = synergyHint(s, id);
    if (synergy) desc.textContent += ` · ${synergy}`;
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
function renderSummary(box: HTMLElement, s: GameState, gold?: number): void {
  const top = el('div', 'row');
  for (const [label, value] of [
    ['Time', fmt(s.time)], ['Level', String(s.player.level)],
    ['Kills', String(s.kills)], ['Damage', String(Math.round(runStats.damage))],
  ]) top.append(el('span', 'big', `${label}: <em>${value}</em>`));
  if (gold !== undefined) top.append(el('span', 'big', `Gold: <em>+${gold} (total ${meta.gold})</em>`));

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
  if (found.length) box.append(el('div','sec','New equipment · Camp'),el('div','loot-line',found.join(' · ')));
  if (salvage) box.append(el('div','loot-line',`Duplicate gear · +${salvage} gold`));
}

function finishRun(s: GameState): void {
  showDeathRecap(s, { daily: false, checkpoint: undefined });
  $('deadTitle').textContent = 'The night won';
  $('deadTagline').textContent = 'Darkness closed over the meadow.';
  if (s.time > best) {
    best = s.time;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* не страшно */ }
  }
  lastResult = null;
  if (s.phase !== 'won') lastHeroAward = null;
  const gold = goldForRun(s);
  if (s.phase === 'won') {
    const stars = outcomeStars(completion, s.levelId, s.player.hp, s.player.maxHp);
    const before = levels;
    levels = recordLevel(levels, s.levelId, stars);
    saveLevels();
    campaign = toCampaign(levels);
    lastResult = levelResult(before, levels, s.levelId, stars, gold);
    selectedLevel = lastResult.next ?? s.levelId;
    const loot = collectItem(s,s.objective.type === 'boss' ? 'boss' : 'clear');
    renderLevelResult(lastResult,loot);
    if (eligibleForReview(lastResult.previousBest, Object.keys(levels.stars).length)) scheduleReview();
  }
  bindShare($(lastResult ? 'shareWon' : 'shareDead') as HTMLButtonElement, {
    level: getLevel(s.levelId).name, hero: HEROES.find(h => h.id === s.heroId)!.name,
    time: fmt(s.time), kills: s.kills, stars: lastResult?.stars ?? 0,
  });
  meta = { ...meta, gold: meta.gold + gold };
  saveMeta();
  updateShop();
  $('sum').textContent = `You held out for ${fmt(s.time)}. The dark will remember.`;
  $('wonSum').textContent = lastResult
    ? `You stood your ground for ${fmt(s.time)}. Campaign stars: \u2605 ${lastResult.totalStars} / ${lastResult.maxStars}.`
    : '';
  renderCampaign();
  renderSummary($(s.phase === 'won' ? 'sumW' : 'sumD'), s, gold);
  document.getElementById('lootGuide')?.remove();
  const first=ITEMS.find(i=>i.id===firstGear);
  if(first) {
    const panel=document.createElement('section');
    panel.id='lootGuide';
    const text=document.createElement('span');
    text.textContent='First gear · '+first.name+'. Kept even after defeat. Compare it before your next run.';
    const inspect=document.createElement('button');
    inspect.type='button';
    inspect.textContent='Inspect gear';
    inspect.addEventListener('click',openCharacter);
    const skip=document.createElement('button');
    skip.type='button';
    skip.textContent='Dismiss';
    skip.addEventListener('click',dismissGuide);
    panel.append(gearArt(first),text,inspect,skip);
    $(s.phase==='won'?'wonText':'sum').after(panel);
  }
}

const evolutionStatus = $('ev');
const waveStatus = $('wave');
const xpBar = document.querySelector<HTMLElement>('.bar.xp')!;
let lastLevel = 1;

function updateHud(s: GameState): void {
  const wave = wavePace(s.time);
  waveStatus.hidden = s.phase !== 'playing' || wave.phase === 'normal';
  if (!waveStatus.hidden) {
    const label = wave.phase === 'warning' ? 'Rush in' : wave.phase === 'rush' ? 'Enemy rush' : 'Regroup';
    const text = `${label} ${wave.seconds}s`;
    if (waveStatus.textContent !== text) {
      waveStatus.dataset.phase = wave.phase;
      waveStatus.textContent = text;
    }
  }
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
  $('gd').textContent = String(goldForRun(s) + salvage);
  $('hpB').style.width = `${(100 * p.hp) / p.maxHp}%`;
  document.querySelector('.hud')?.classList.toggle('low', p.hp > 0 && p.hp / p.maxHp <= 0.3);
  $('xpB').style.width = `${(100 * p.xp) / p.xpToNext}%`;
  $('lv').textContent = String(p.level);
  $('tm').textContent = fmt(s.time);
  $('kl').textContent = String(s.kills);
  const goal = objectiveHud(s.objective, classicDawnGoal(s.levelId) ?? getLevel(s.levelId).goal, s.time);
  $('objT').textContent = goal.text;
  $('objB').style.width = `${100 * goal.fraction}%`;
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
    $('loot').hidden = !chestChoice;
    chestChoice = false;
    renderUpgradeCards(s);
    showOverlay('levelUp');
  } else if (s.phase === 'dead') { finishRun(s); showOverlay('dead'); }
  else if (s.phase === 'won') { finishRun(s); showOverlay('won'); }
  else if (s.phase === 'paused') {
    $('pauseSummary').textContent = getLevel(s.levelId).name + ' · ' + fmt(s.time) + ' · ' + goldForRun(s) + ' gold';
    showOverlay('pause');
  }
  else showOverlay(null);
}

let last = performance.now();

function advanceRun(current: GameState, dt: number): void {
  const slot = requested;
  const advancing = current.phase === 'playing';
  const events = step(current, {
    ...input.read((x, y) => renderer === scene ? scene.movementDirection(x, y) : renderer.aim(current, x, y, false)),
    spell:slot, ultimate:slot === 4,
  }, dt);
  const resources = advancing && events.length ? gather(current,events) : undefined;
  const progress = advancing ? trackLegacy(current,events,dt) : undefined;
  dispatch(events);
  if (progress || resources) rewardToast([progress,resources].filter(Boolean).join(' · '));
  if (slot !== undefined && slot < 4 && current.magic && current.phase === 'playing'
      && !events.some(e => e.type === 'spell') && !current.magic.cooldowns[slot]) {
    const message = current.magic.mana < spellCost(current.magic,slot,current.heroId) ? 'Not enough mana'
      : slot === 3 ? 'Health is full' : 'No target in sight';
    showBanner(message,1100);
  }
  requested = undefined;
  if (current.phase === 'playing' && current.fireTimer === current.stats.cooldown) sound.playerShot();
}

function frame(now: number): void {
  const elapsed = (now - last) / 1000;
  if (state?.phase === 'playing' && !intro.active && isCoarse && renderer === scene) scene.adapt(elapsed);
  const dt = Math.min(0.05, elapsed);
  last = now;
  input.pollGamepad();
  if (state) {
    // Пока идёт заставка, поле видно, но время уровня стоит.
    if (!intro.active) {
      advanceRun(state, dt);
      syncOverlay(state);
    }
    renderer.updateEffects(dt);
    renderer.draw(state, input.joystick, input.displayRadius);
    updateHud(state);
    const playing = state.phase === 'playing' && !intro.active;
    const magic = state.magic;
    if (playing && magic) {
      spellbar.update({
        mana:magic.mana, maxMana:magic.maxMana, hero:state.heroId,
        ultimate:ULTIMATES[state.heroId].name, charge:state.charge,
        skills:spellsFor(state.heroId).map(({name,cooldown},i) => ({
          name,cost:spellCost(magic,i,state!.heroId),duration:cooldown,remaining:magic.cooldowns[i]!,
        })),
      });
    } else spellbar.hide();
  }
  // Пауза и выбор улучшения не прерывают музыку: она играет тише и продолжается.
  const hold = !document.hidden && (state?.phase === 'levelUp' || state?.phase === 'paused');
  sound.setTension(state?.phase === 'playing' && !document.hidden
    ? {
      hpFraction: state.player.hp / state.player.maxHp,
      danger: nearbyDanger(state.player, state.enemies,
        !!state.swarm.pending || (wavePace(state.time).phase === 'rush')),
    } : null,
    hold, state ? musicCue(state) : undefined);
  requestAnimationFrame(frame);
}

// Браузер разрешает звук только после жеста игрока: создаём AudioContext на первом из них.
for (const type of ['pointerdown', 'touchend', 'click', 'keydown'] as const) {
  addEventListener(type, () => sound.unlock(), true);
}
// После сворачивания вкладки iOS приостанавливает звук: возвращаем при следующем жесте.
for (const type of ['focus', 'pageshow']) addEventListener(type, () => sound.recover());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return sound.recover();
  sound.background();
  if (state?.phase === 'playing' && !intro.active) togglePause(state);
});

addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
  if (intro.active) {
    // Любая клавиша пропускает заставку.
    if (!e.repeat) { e.preventDefault(); intro.skip(); }
    return;
  }
  if (overlays.end.classList.contains('on')) return;
  if (!state || state.phase === 'dead' || state.phase === 'won') {
    // Кнопки выбора главы и героя нажимаются сами: Enter и пробел не должны запускать забег.
    if ((e.target as Element | null)?.closest?.('button,select,a,textarea')) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (state?.phase === 'won') goNext();
      else if (state) retryRun();
      else startRun(selectedLevel);
    }
    return;
  }
  if (state.phase === 'playing' && !intro.active && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (state.magic && /^Digit[1-4]$/.test(e.code)) requested = Number(e.code.slice(5))-1;
    if (e.code === 'KeyQ') {
      if (state.magic) requested = 4;
    }
  }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause(state);
  if (state.phase === 'levelUp' && /^Digit[1-3]$/.test(e.code)) pick(Number(e.code.slice(5)) - 1);
});
addEventListener('blur', () => { if (state?.phase === 'playing' && !intro.active) togglePause(state); });
// Касание может начать прокрутку панели. Возобновляем бой только по завершённому тапу.
$('pauseO').addEventListener('click', e => {
  if ((e.target as Element).closest('button, select, #pauseMovement')) return;
  if (state?.phase === 'paused' && !settings.open) togglePause(state);
});
function startSelectedLevel() {
  // В мобильном браузере полный экран можно открыть по жесту пользователя.
  if (isCoarse && canFullscreen && !document.fullscreenElement) toggleFullscreen();
  startRun(selectedLevel);
}
$('startB').addEventListener('click', startSelectedLevel);
$('againB').addEventListener('click', retryRun);
$('againWonB').addEventListener('click', () => startRun(runLevel));
$('nextB').addEventListener('click', goNext);
$('menuB').addEventListener('click', returnToMenu);
$('menuWonB').addEventListener('click', returnToMenu);
$('endMapB').addEventListener('click', returnToMenu);
soundBtn.addEventListener('click', () => { toggleSound(); soundBtn.blur(); });
soundTouch.addEventListener('click', () => { toggleSound(); soundTouch.blur(); });
const fsButton = $<HTMLButtonElement>('fsB');
const isCoarse = matchMedia('(pointer: coarse)').matches;
const canFullscreen = browserFullscreenAvailable(nativeIOS, document.fullscreenEnabled);
fsButton.hidden = !canFullscreen;
function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
if (canFullscreen) fsButton.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  sound.recover();
  fsButton.textContent = document.fullscreenElement ? '\u2715' : '\u26F6';
});
const standalone = (navigator as unknown as { standalone?: boolean }).standalone === true
  || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
$('iosHint').hidden = nativeIOS || !(isCoarse && /iPhone|iPad|iPod/.test(navigator.userAgent) && !canFullscreen && !standalone);
// Браузер не должен дёргаться: блокируем прокрутку и щипок пальцами над полем.
document.addEventListener('touchmove', (e) => {
  if ((e.target as Element | null)?.closest?.('.view, .touchbar')) e.preventDefault();
}, { passive: false });
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault());
$('pauseB').addEventListener('click', () => { if (state) togglePause(state); });
$('bt').textContent = fmt(best);
updateSoundButton();

if (new URLSearchParams(location.search).get('hero') === 'sovereign') {
  const preview = createGame({ heroId:'sovereign', seed:1 });
  const portrait = new HeroPortrait();
  portrait.show(preview,0);
  inspectHero(portrait,preview,0,'AI Sovereign');
}

requestAnimationFrame(frame);
