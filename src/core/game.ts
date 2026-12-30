/**
 * Точка входа игровой логики. Никакого DOM и canvas: только состояние и правила.
 * Отрисовка, ввод и интерфейс живут в src/render, src/input и src/main.ts.
 */
import { BALANCE, CAMPAIGN_HP_PER_CHAPTER, FROST_PULSE, SOVEREIGN, SWARM, PLAYER_START, STATS_START, ULTIMATE_CHARGE } from './config';
import { CHAPTERS, type CampaignProgress, type ChapterId, type HeroId } from './campaign';
import { UPGRADES } from './upgrades';
import { getLevel, LEVELS, type LevelId } from './levels';
import { Rng } from './rng';
import { applyMetaUpgrades, offerStartingChoice, trySecondWind, type MetaProgress } from './systems/meta';
import { applyEquipment, loadout, type Inventory } from './equipment';
import { applyHeroProgress, type HeroProgress } from './hero-progress';
import type { GameEvent, GameState, Input } from './types';
import { updateEnemies } from './systems/enemies';
import { updatePlayer } from './systems/movement';
import { updatePickups } from './systems/pickups';
import { eclipseWaves } from './systems/eclipse';
import { updateSpawning } from './systems/spawning';
import { updateEndless } from './systems/endless';
import { createWeather, updateWeather } from './systems/weather';
import { initMagic, updateMagic } from './systems/magic';
import { updateWeapons } from './systems/weapons';
import { updateLightning } from './systems/lightning';
import { updateFrostPulse } from './systems/frost';
import { updateUltimate } from './systems/ultimate';
import { createObjective, updateObjective } from './systems/objective';
import { updateChests } from './systems/elites';
import { updateChapterEncounters } from './systems/chapter-encounters';
import { updateBossProjectiles, updateBossShooting, updateBossSpawning } from './systems/boss';

import { updateHamlet } from './hamlet';
import { updateRaiders } from './systems/raiders';
import { nearby, startStory, storyStep, updateStory, type Checkpoint } from './story';
import { createAdventure, route } from './adventure';
import { updateFireRing } from './systems/fire-ring';
import { updateSynergies } from './systems/synergy';
import { recordStep, updateGhostReplay } from './systems/replay';
import { updateAchievements } from './systems/achievements';

export { chooseUpgrade } from './systems/progression';
export { timeToDawn } from './systems/dawn';

const STARTING_WEAPON = { mage: null, warden: 'orbit', seer: 'lightning', knight: null, sovereign: 'lightning' } as const;

export interface CreateGameOptions {
  classicMagic?: boolean;
  adventure?: boolean;
  story?: boolean;
  checkpoint?: Checkpoint;
  /** Уровень кампании. Если задан, локация берётся из него, а chapterId игнорируется. */
  levelId?: LevelId;
  chapterId?: ChapterId;
  heroId?: HeroId;
  campaign?: CampaignProgress;
  seed?: number;
  meta?: MetaProgress;
  /** Таланты героев: применяются к новому забегу после мета-улучшений. */
  heroProgress?: HeroProgress;
  inventory?: Inventory;
  view?: { w: number; h: number };
}

export function createGame(options: CreateGameOptions = {}): GameState {
  const wins = CHAPTERS.filter(chapter => options.campaign?.completed.includes(chapter.id)).length;
  const startingHp = PLAYER_START.hp + wins * CAMPAIGN_HP_PER_CHAPTER;
  const level = options.levelId ? getLevel(options.levelId)
    : LEVELS.find(l => l.chapterId === (options.chapterId ?? 'meadow'))!;
  const state: GameState = {
    equipment: options.inventory ? loadout(options.inventory, options.heroId ?? 'mage') : [],
    chapterId: level.chapterId,
    levelId: level.id,
    adventure: options.adventure ? createAdventure() : undefined,
    objective: options.adventure
      ? { type: 'boss', target: route(level.id).length, current: 0 }
      : createObjective(level.goal),
    heroId: options.heroId ?? 'mage',
    charge: ULTIMATE_CHARGE.initial,
    time: 0,
    phase: 'playing',
    player: {
      x: 0,
      y: 0,
      hp: startingHp,
      maxHp: startingHp,
      speed: PLAYER_START.speed,
      level: 1,
      xp: 0,
      xpToNext: PLAYER_START.xpToNext,
      invuln: 0,
      facing: 1,
    },
    stats: { ...STATS_START },
    enemies: [],
    projectiles: [],
    bossProjectiles: [],
    gems: [],
    chests: [],
    swarm: { index: 0, nextAt: SWARM.firstAt, pending: null },
    kills: 0,
    bossSpawnIndex: 0,
    spawnTimer: BALANCE.firstSpawnDelay,
    fireTimer: 0,
    lightningTimer: 0,
    frostTimer: 0,
    nextId: 1,
    rng: new Rng(options.seed ?? Date.now()),
    upgradeChoices: [],
    upgradeLevels: {},
    fireRingTimer: 0,
    view: options.view ?? { w: 800, h: 500 },
  };
  if (state.heroId === 'sovereign') state.robotTimers = [0, SOVEREIGN.stagger];
  const weapon = STARTING_WEAPON[state.heroId];
  if (state.heroId === 'knight') state.stats.frostDuration = FROST_PULSE.duration;
  if (weapon) {
    UPGRADES[weapon].apply(state);
    state.upgradeLevels[weapon] = 1;
  }
  if (options.meta) applyMetaUpgrades(state, options.meta);
  if (options.heroProgress) applyHeroProgress(state, options.heroProgress);
  if (state.equipment.length) applyEquipment(state,state.equipment);
  if (options.story) {
    state.ownedGear = options.inventory?.owned ?? [];
    startStory(state, options.checkpoint);
    initMagic(state);
  } else {
    if (options.classicMagic && !state.adventure) initMagic(state);
    // Погода живёт только в свободных забегах: сюжет не должен получать сюрпризов.
    state.weather = createWeather(state.rng.fork());
  }
  if (options.meta) offerStartingChoice(state, options.meta, !!(options.story && options.checkpoint));
  return state;
}

/** Один шаг симуляции. Возвращает события для отрисовки и звука. */
export function step(state: GameState, input: Input, dt: number): GameEvent[] {
  const events = simulate(state, input, dt);
  trySecondWind(state, events);
  return events;
}

function simulate(state: GameState, input: Input, dt: number): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'playing') return events;
  if (state.recording) input = recordStep(state.recording, input);
  if (state.ghost) updateGhostReplay(state.ghost, step);
  return updateAchievements(state, simulateStep(state, input, dt, events));
}

function simulateStep(state: GameState, input: Input, dt: number, events: GameEvent[]): GameEvent[] {
  const d = Math.min(Math.max(dt, 0), BALANCE.maxDt);
  const previousTime = state.time;
  state.time += d;
  if (state.story) {
    storyStep(state, state.story, input, d, events);
    if (state.phase === 'playing' && input.interact && !nearby(state,state.story)) {
      updateHamlet(state,input,events);
      input = {...input,interact:false};
    }
    if (state.phase !== 'playing') return events;
  } else {
    updatePlayer(state, input, d);
    updateEndless(state, d, events);
    updateWeather(state, events);
    if (state.phase !== 'playing') return events;
    updateSpawning(state, d, events);
    eclipseWaves(state, d, events);
    updateBossSpawning(state, events);
    updateChapterEncounters(state, previousTime, events);
  }
  const previousKills = state.kills;
  updateWeapons(state, d, events, input.attack, input.autoFire);
  if (state.magic) updateMagic(state, input, d, events);
  updateLightning(state, d, events);
  updateFireRing(state, d, events);
  updateFrostPulse(state, d, events);
  updateSynergies(state, d, events);
  updateUltimate(state, input, d, state.kills - previousKills, events);
  if (state.story) updateRaiders(state,d,events);
  if (state.phase !== 'playing') return events;
  updateEnemies(state, d, events);
  if (state.phase !== 'playing') return events;
  updateBossShooting(state, d, events);
  updateBossProjectiles(state, d, events);
  if (state.phase !== 'playing') return events;
  if (state.story) updateStory(state, state.story, input, events);
  else updateObjective(state, events, d);
  if (state.phase !== 'playing') return events;
  updatePickups(state, d, events);
  updateChests(state, d, events);
  return events;
}

export function togglePause(state: GameState): void {
  if (state.phase === 'playing') state.phase = 'paused';
  else if (state.phase === 'paused') state.phase = 'playing';
}
