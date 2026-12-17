import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HeroId } from '../src/core/campaign';
import { ACHIEVEMENT_TARGETS, SYNERGY } from '../src/core/config';
import { createGame, step } from '../src/core/game';
import { ACHIEVEMENTS, achievementProgress, evaluateAchievements } from '../src/core/systems/achievements';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameEvent } from '../src/core/types';
import { loadAchievementProgress, parseAchievementProgress, saveAchievementProgress } from '../src/ui/achievement-save';

const idle = { moveX: 0, moveY: 0 };
const cast = { ...idle, ultimate: true };
const unlocks = (events: GameEvent[]) => events.flatMap(e => e.type === 'achievementUnlocked' ? [e.id] : []);

function run({ daily = false, heroId = 'mage' as HeroId } = {}) {
  const state = createGame({ heroId, seed: 1 });
  state.spawnTimer = state.fireTimer = state.lightningTimer = state.frostTimer = Infinity;
  state.achievements = { progress: { counts: {}, unlocked: [] }, daily, synergies: [] };
  return state as typeof state & { achievements: NonNullable<typeof state.achievements> };
}

describe('Achievements', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('unlocks once and counts enemy kills on the terminal step', () => {
    const state = run();
    state.objective = { type: 'kills', target: 1, current: 0 };
    spawnEnemy(state, 'slime', { x: 100, y: 0 });
    state.charge = 1;
    const events = step(state, cast, 0);

    expect(state.phase).toBe('won');
    expect(unlocks(events).filter(id => id === 'kills-1')).toEqual(['kills-1']);
    expect(state.achievements.progress.counts).toMatchObject({ kills: 1, 'kills.slime': 1, wins: 1 });
    expect(unlocks(step(state, cast, 0))).toEqual([]);
    expect(state.achievements.progress.counts.wins).toBe(1);
  });

  it('persists partial progress and unlocks across reloads and new runs', () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    });

    const first = run();
    const [target] = ACHIEVEMENT_TARGETS.enemyKills.slime;
    for (let i = 0; i < target - 1; i++) spawnEnemy(first, 'slime', { x: 100, y: 0 });
    first.charge = 1;
    expect(unlocks(step(first, cast, 0))).toContain('kills-1');
    saveAchievementProgress(first.achievements.progress);

    const next = run();
    next.achievements.progress = loadAchievementProgress();
    expect(next.achievements.progress.counts['kills.slime']).toBe(target - 1);
    spawnEnemy(next, 'slime', { x: 100, y: 0 });
    next.charge = 1;
    expect(unlocks(step(next, cast, 0))).toEqual(['kills.slime-1']);
    saveAchievementProgress(next.achievements.progress);
    expect(loadAchievementProgress()).toEqual(next.achievements.progress);
  });

  it('clamps progress bars and retains earned completion', () => {
    const achievement = ACHIEVEMENTS.find(({ id }) => id === 'kills.slime-1')!;
    const { target } = achievement;
    expect(achievementProgress(achievement, { counts: {}, unlocked: [] })).toEqual({ value: 0, target, unlocked: false });
    expect(achievementProgress(achievement, { counts: { 'kills.slime': target - 1 }, unlocked: [] }).value).toBe(target - 1);
    expect(achievementProgress(achievement, { counts: { 'kills.slime': target + 1 }, unlocked: [] }).value).toBe(target);
    expect(achievementProgress(achievement, { counts: {}, unlocked: [achievement.id] })).toEqual({ value: target, target, unlocked: true });
  });

  it('evaluates survival, level and chest progress from simulation data without mutating its inputs', () => {
    const state = run();
    state.time = 600;
    state.player.level = 20;
    const events = [{ type: 'chestOpened', reward: 'heal', x: 0, y: 0 }] satisfies GameEvent[];
    const result = evaluateAchievements(state, state.achievements, events);

    expect(result.progress.unlocked).toEqual(expect.arrayContaining(['survivalSeconds-4', 'level-4', 'chests-1']));
    expect(result.progress.counts).toEqual({ survivalSeconds: 600, level: 20, chests: 1 });
    expect(state.achievements.progress).toEqual({ counts: {}, unlocked: [] });
    expect(events).toHaveLength(1);
  });

  it('requires all synergies in a single run', () => {
    const first = run();
    first.stats.orbitBlades = 1;
    first.stats.lightningLevel = 1;
    first.upgradeLevels.speed = SYNERGY.moonTrail.passiveLevel;
    first.upgradeLevels.pierce = SYNERGY.stormLock.passiveLevel;
    expect(unlocks(step(first, idle, 0))).toEqual(['synergy.moonTrail-1', 'synergy.stormLock-1']);

    const next = run();
    next.achievements.progress = first.achievements.progress;
    next.stats.fireRingLevel = 1;
    next.upgradeLevels.regen = SYNERGY.emberDew.passiveLevel;
    expect(unlocks(step(next, idle, 0))).toEqual(['synergy.emberDew-1']);
    next.stats.orbitBlades = next.stats.lightningLevel = 1;
    next.upgradeLevels.speed = SYNERGY.moonTrail.passiveLevel;
    next.upgradeLevels.pierce = SYNERGY.stormLock.passiveLevel;
    expect(unlocks(step(next, idle, 0))).toEqual(['synergiesInRun-1']);
  });

  it('counts unique hero ultimates across runs', () => {
    let progress = run().achievements.progress;
    for (const heroId of ['mage', 'mage', 'warden', 'seer', 'knight', 'sovereign'] as const) {
      const state = run({ heroId });
      state.achievements.progress = progress;
      state.charge = 1;
      const events = step(state, cast, 0);
      expect(unlocks(events).includes('ultimateKinds-1')).toBe(heroId === 'knight');
      progress = state.achievements.progress;
    }
    expect(progress.counts.ultimateKinds).toBe(5);
  });

  it('credits Daily victories only in Daily Challenge runs', () => {
    const classic = run();
    classic.time = classic.objective.target;
    expect(unlocks(step(classic, idle, 0))).toContain('wins-1');
    expect(classic.achievements.progress.counts.dailyWins).toBeUndefined();

    const daily = run({ daily: true });
    daily.time = daily.objective.target;
    daily.achievements.progress = classic.achievements.progress;
    expect(unlocks(step(daily, idle, 0))).toEqual(['dailyWins-1']);
    expect(daily.achievements.progress.counts.wins).toBe(2);
  });

  it('drops malformed stats, unknown ids and duplicate unlocks when loading', () => {
    expect(parseAchievementProgress('{')).toEqual({ counts: {}, unlocked: [] });
    expect(parseAchievementProgress(JSON.stringify({
      counts: { kills: 5, 'kills.bat': -1, chests: '3', wins: 1.5, level: 1e30 },
      unlocked: ['kills-1', 'unknown', 3, 'kills-1'],
    }))).toEqual({ counts: { kills: 5 }, unlocked: ['kills-1'] });
    expect(new Set(ACHIEVEMENTS.map(({ id }) => id)).size).toBe(50);
  });
});
