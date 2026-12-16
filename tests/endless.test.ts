import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAILY_STEP, ENDLESS, ENEMIES, RUN_LENGTH, enemyHpMultiplier } from '../src/core/config';
import { dailyChallenge } from '../src/core/daily';
import { createGame, step } from '../src/core/game';
import { canContinueNight, continueNight, enableDawnRun } from '../src/core/systems/endless';
import { spawnEnemy } from '../src/core/systems/spawning';
import { recordEndlessResult } from '../src/ui/endless';

const idle = { moveX: 0, moveY: 0 };

function dawnRun() {
  const state = createGame({ seed: 42 });
  enableDawnRun(state);
  state.spawnTimer = Infinity;
  state.swarm.nextAt = Infinity;
  state.time = RUN_LENGTH - DAILY_STEP / 2;
  return state;
}

describe('Endless Night', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('continues the same run after the 10:00 dawn without another victory', () => {
    const state = dawnRun();
    expect(continueNight(state)).toBe(false);
    const player = state.player;
    expect(step(state, idle, DAILY_STEP)).toContainEqual({ type: 'victory' });
    expect(state.phase).toBe('won');
    expect(continueNight(state)).toBe(true);
    const start = state.time;
    expect(step(state, idle, DAILY_STEP)).not.toContainEqual({ type: 'victory' });
    expect(state.time).toBeGreaterThan(start);
    expect(state.phase).toBe('playing');
    expect(state.player).toBe(player);
    expect(state.enemies.length).toBeGreaterThan(0);
    expect(continueNight(state)).toBe(false);
  });

  it('spawns tougher enemies later in Night II', () => {
    const state = dawnRun();
    step(state, idle, DAILY_STEP);
    continueNight(state);
    const sample = (elapsed: number) => {
      state.enemies = [];
      state.endless!.spawnTimer = 0;
      state.time = state.endless!.startedAt + elapsed;
      step(state, idle, DAILY_STEP);
      const enemy = state.enemies.find(enemy => !enemy.elite && enemy.kind !== 'boss')!;
      return enemy.maxHp / (ENEMIES[enemy.kind].hp * enemyHpMultiplier(state.time));
    };
    const early = sample(10);
    expect(sample(300)).toBeGreaterThan(early);
  });

  it('summons recurring bosses with at most one alive', () => {
    const state = dawnRun();
    step(state, idle, DAILY_STEP);
    continueNight(state);
    const night = state.endless!;
    state.time = night.startedAt + ENDLESS.firstBossAt;
    expect(step(state, idle, DAILY_STEP).some(event => event.type === 'bossSpawn')).toBe(true);
    state.time = night.startedAt + night.nextBossAt;
    expect(step(state, idle, DAILY_STEP).some(event => event.type === 'bossSpawn')).toBe(false);
    state.enemies.find(enemy => enemy.kind === 'boss')!.dead = true;
    expect(step(state, idle, DAILY_STEP).some(event => event.type === 'bossSpawn')).toBe(true);
    expect(state.enemies.filter(enemy => enemy.kind === 'boss')).toHaveLength(1);
  });

  it('finishes Daily Challenge at its existing goal without offering Night II', () => {
    const daily = dailyChallenge(new Date(2026, 11, 16));
    const state = createGame({ seed: daily.seed, levelId: 'meadow-1' });
    state.time = state.objective.target - DAILY_STEP / 2;
    expect(step(state, idle, DAILY_STEP)).toContainEqual({ type: 'victory' });
    expect(state.time).toBeLessThan(RUN_LENGTH);
    expect(canContinueNight(state)).toBe(false);
    expect(continueNight(state)).toBe(false);
    expect(state.phase).toBe('won');
  });

  it('ends on death and saves the best time since continuing', () => {
    const key = 'night-meadow-endless-best';
    const saved = new Map([[key, '30']]);
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => saved.get(name) ?? null,
      setItem: (name: string, value: string) => saved.set(name, value),
    });
    const die = (elapsed: number) => {
      const state = dawnRun();
      step(state, idle, DAILY_STEP);
      continueNight(state);
      state.time = state.endless!.startedAt + elapsed;
      expect(recordEndlessResult(state)).toBeUndefined();
      state.player.hp = 1;
      spawnEnemy(state, 'bat', state.player);
      expect(step(state, idle, 0)).toContainEqual({ type: 'gameOver' });
      expect(state.phase).toBe('dead');
      expect(step(state, idle, DAILY_STEP)).toEqual([]);
      return recordEndlessResult(state);
    };
    expect(die(24)).toEqual({ time: 24, best: 30 });
    expect(die(45)).toEqual({ time: 45, best: 45 });
    expect(saved.get(key)).toBe('45');
  });
});
