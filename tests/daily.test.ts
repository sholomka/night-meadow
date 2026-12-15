import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAILY_STEP } from '../src/core/config';
import { dailyChallenge } from '../src/core/daily';
import { createGame, step } from '../src/core/game';
import { recordDailyBest } from '../src/ui/daily-best';

describe('Daily Challenge', () => {
  it('uses the same seed throughout a local calendar day and a different seed the next day', () => {
    const morning = dailyChallenge(new Date(2026, 11, 31, 0, 5));
    const evening = dailyChallenge(new Date(2026, 11, 31, 23, 55));
    const nextDay = dailyChallenge(new Date(2027, 0, 1, 0, 5));

    expect(morning.date).toBe('2026-12-31');
    expect(evening).toEqual(morning);
    expect(nextDay.date).toBe('2027-01-01');
    expect(nextDay.seed).not.toBe(morning.seed);
  });

  it('replays the same spawns, enemies and upgrade offers with the same inputs', () => {
    const first = createGame({ seed: dailyChallenge(new Date(2026, 11, 15, 8)).seed });
    const replay = createGame({ seed: dailyChallenge(new Date(2026, 11, 15, 20)).seed });
    const nextDay = createGame({ seed: dailyChallenge(new Date(2026, 11, 16, 8)).seed });

    for (let tick = 0; tick < 120; tick++) {
      const input = { moveX: tick < 60 ? 1 : 0, moveY: tick < 60 ? 0 : -1 };
      expect(step(replay, input, DAILY_STEP)).toEqual(step(first, input, DAILY_STEP));
      step(nextDay, input, DAILY_STEP);
      expect(replay.spawnTimer).toBe(first.spawnTimer);
      expect(replay.enemies).toEqual(first.enemies);
    }

    expect(first.enemies.length).toBeGreaterThan(0);
    expect(nextDay.enemies).not.toEqual(first.enemies);
    for (const run of [first, replay]) {
      const { x, y, xpToNext } = run.player;
      run.gems.push({ x, y, value: xpToNext, collected: false });
      step(run, { moveX: 0, moveY: 0 }, DAILY_STEP);
    }
    expect(first.upgradeChoices).toHaveLength(3);
    expect(replay.upgradeChoices).toEqual(first.upgradeChoices);
  });
});

describe('Daily best', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the best saved run per date, breaking time ties by kills', () => {
    const saved = new Map([
      ['night-meadow-daily-best.2026-12-15', JSON.stringify({ time: 30, kills: 12 })],
    ]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    });

    expect(recordDailyBest('2026-12-15', { time: 28, kills: 20 })).toEqual({ time: 30, kills: 12 });
    expect(recordDailyBest('2026-12-15', { time: 30, kills: 14 })).toEqual({ time: 30, kills: 14 });
    expect(recordDailyBest('2026-12-16', { time: 15, kills: 3 })).toEqual({ time: 15, kills: 3 });
    expect(JSON.parse(saved.get('night-meadow-daily-best.2026-12-15')!)).toEqual({ time: 30, kills: 14 });
    expect(JSON.parse(saved.get('night-meadow-daily-best.2026-12-16')!)).toEqual({ time: 15, kills: 3 });
  });
});
