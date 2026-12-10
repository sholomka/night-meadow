/**
 * Точка входа игровой логики. Никакого DOM и canvas: только состояние и правила.
 * Отрисовка, ввод и интерфейс живут в src/render, src/input и src/main.ts.
 */
import { BALANCE, SWARM, PLAYER_START, STATS_START } from './config';
import { Rng } from './rng';
import { applyMetaUpgrades, type MetaProgress } from './systems/meta';
import type { GameEvent, GameState, Input } from './types';
import { updateEnemies } from './systems/enemies';
import { updatePlayer } from './systems/movement';
import { updatePickups } from './systems/pickups';
import { updateSpawning } from './systems/spawning';
import { updateWeapons } from './systems/weapons';
import { updateLightning } from './systems/lightning';
import { updateDawn } from './systems/dawn';
import { updateChests } from './systems/elites';
import { updateSwarm } from './systems/swarm';
import { updateBossProjectiles, updateBossShooting, updateBossSpawning } from './systems/boss';

import { updateFireRing } from './systems/fire-ring';

export { chooseUpgrade } from './systems/progression';
export { timeToDawn } from './systems/dawn';

export interface CreateGameOptions {
  seed?: number;
  meta?: MetaProgress;
  view?: { w: number; h: number };
}

export function createGame(options: CreateGameOptions = {}): GameState {
  const state: GameState = {
    time: 0,
    phase: 'playing',
    player: {
      x: 0,
      y: 0,
      hp: PLAYER_START.hp,
      maxHp: PLAYER_START.hp,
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
    nextId: 1,
    rng: new Rng(options.seed ?? Date.now()),
    upgradeChoices: [],
    upgradeLevels: {},
    fireRingTimer: 0,
    view: options.view ?? { w: 800, h: 500 },
  };
  if (options.meta) applyMetaUpgrades(state, options.meta);
  return state;
}

/** Один шаг симуляции. Возвращает события для отрисовки и звука. */
export function step(state: GameState, input: Input, dt: number): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'playing') return events;
  const d = Math.min(Math.max(dt, 0), BALANCE.maxDt);
  state.time += d;
  updatePlayer(state, input, d);
  updateSpawning(state, d, events);
  updateBossSpawning(state, events);
  updateSwarm(state, events);
  updateWeapons(state, d, events);
  updateLightning(state, d, events);
  updateFireRing(state, d, events);
  updateEnemies(state, d, events);
  if (state.phase !== 'playing') return events;
  updateBossShooting(state, d, events);
  updateBossProjectiles(state, d, events);
  if (state.phase !== 'playing') return events;
  updateDawn(state, events);
  if (state.phase !== 'playing') return events;
  updatePickups(state, d, events);
  updateChests(state, d, events);
  return events;
}

export function togglePause(state: GameState): void {
  if (state.phase === 'playing') state.phase = 'paused';
  else if (state.phase === 'paused') state.phase = 'playing';
}
