import { CHAPTER_ENEMIES, ENDLESS, RUN_LENGTH, endlessDifficulty, enemyPool, wavePace } from '../config';
import type { LevelGoal, LevelId } from '../levels';
import type { Enemy, GameEvent, GameState } from '../types';
import { summonBoss } from './boss';
import { makeElite } from './elites';
import { spawnEnemy } from './spawning';

/** У First Night в Classic цель забега — дожить до рассвета. */
export function classicDawnGoal(levelId: LevelId): Extract<LevelGoal, { type: 'survive' }> | undefined {
  if (levelId === 'meadow-1') return { type: 'survive', seconds: RUN_LENGTH };
}

export function enableDawnRun(state: GameState): void {
  const goal = classicDawnGoal(state.levelId);
  if (!goal || state.story || state.adventure) return;
  state.dawnRun = true;
  state.objective.target = goal.seconds;
}

export function canContinueNight(state: GameState): boolean {
  return !!state.dawnRun && state.phase === 'won' && state.time >= RUN_LENGTH;
}

export function continueNight(state: GameState): boolean {
  if (!canContinueNight(state)) return false;
  state.endless = { startedAt: state.time, spawnTimer: 0, nextWaveAt: 0, nextBossAt: ENDLESS.firstBossAt };
  state.phase = 'playing';
  return true;
}

export function endlessTime(state: GameState): number {
  return state.endless ? state.time - state.endless.startedAt : 0;
}

function scaleHealth(enemy: Enemy, multiplier: number): void {
  enemy.hp *= multiplier;
  enemy.maxHp = enemy.hp;
}

export function updateEndless(state: GameState, dt: number, events: GameEvent[]): void {
  const night = state.endless;
  if (!night) return;
  const elapsed = endlessTime(state);
  const difficulty = endlessDifficulty(elapsed);
  night.spawnTimer -= dt * wavePace(state.time).spawnRate;
  let count = 0;
  while (night.spawnTimer <= 0) {
    night.spawnTimer += difficulty.spawnInterval;
    count++;
  }
  if (elapsed >= night.nextWaveAt) {
    night.nextWaveAt += ENDLESS.waveInterval;
    count += ENDLESS.waveSize;
  }
  count = Math.min(count, ENDLESS.maxEnemies - state.enemies.length);
  if (count > 0) {
    const pool = [...enemyPool(state.time), ...CHAPTER_ENEMIES[state.chapterId]];
    for (let i = 0; i < count; i++) {
      const enemy = spawnEnemy(state, state.rng.pick(pool));
      scaleHealth(enemy, difficulty.hpMultiplier);
      if (state.rng.next() < difficulty.eliteChance) {
        makeElite(enemy);
        events.push({ type: 'eliteSpawn', x: enemy.x, y: enemy.y });
      }
    }
  }
  // Следующий босс ждёт освобождения арены, если предыдущий ещё жив.
  if (elapsed >= night.nextBossAt && !state.enemies.some(enemy => enemy.kind === 'boss' && !enemy.dead)) {
    summonBoss(state, events);
    scaleHealth(state.enemies[state.enemies.length - 1]!, ENDLESS.bossHpMultiplier * difficulty.hpMultiplier);
    night.nextBossAt = elapsed + difficulty.bossInterval;
  }
}
