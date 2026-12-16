import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAILY_STEP, REPLAY } from '../src/core/config';
import { createDailyGame } from '../src/core/daily';
import { chooseUpgrade, createGame, step } from '../src/core/game';
import { decodeReplay, encodeReplay, packInput, recordStep, createReplayLog, unpackInput } from '../src/core/systems/replay';
import type { GameState, Input } from '../src/core/types';
import { loadDailyReplay, recordDailyBest } from '../src/ui/daily-best';

const SEED = 20261216;
const idle = { moveX: 0, moveY: 0 };

/** Аналоговый ввод с неокруглёнными осями: проверяет, что живой забег идёт по записанному вводу. */
function joystick(tick: number): Input {
  return { moveX: Math.cos(tick / 70) * 0.777, moveY: Math.sin(tick / 45) * 0.333, ultimate: tick % 400 === 0 };
}

const snapshot = (s: GameState) => ({
  ...s.player, time: s.time, kills: s.kills, charge: s.charge, enemies: s.enemies.length, upgrades: { ...s.upgradeLevels },
  weather: s.weather?.active,
});

/** Играет Daily до конца забега или предела шагов и запоминает состояние после каждого шага. */
function play(game: GameState, ticks: number, input: (tick: number) => Input) {
  const frames: ReturnType<typeof snapshot>[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    while (game.phase === 'levelUp') chooseUpgrade(game, game.upgradeChoices[tick % game.upgradeChoices.length]!);
    if (game.phase !== 'playing') break;
    step(game, input(tick), DAILY_STEP);
    frames.push(snapshot(game));
  }
  return frames;
}

function recorded(ticks = 7200) {
  const game = createDailyGame(SEED);
  const frames = play(game, ticks, joystick);
  return { game, frames, log: encodeReplay(game.recording!)! };
}

/** Ведёт только призрака: живой герой бессмертен и не получает улучшений. */
function ghostFrames(log: string, count: number) {
  const live = createDailyGame(SEED, log);
  const frames: ReturnType<typeof snapshot>[] = [];
  for (let i = 0; i < count; i++) {
    live.phase = 'playing';
    live.player.hp = live.player.maxHp;
    live.player.xp = 0;
    step(live, idle, DAILY_STEP);
    frames.push(snapshot(live.ghost!.run));
  }
  return { live, frames };
}

describe('Replay ghost', () => {
  it('repeats the recorded run step by step from the same seed and log', () => {
    const { game, frames, log } = recorded();
    expect(game.recording!.choices.length).toBeGreaterThan(1);
    expect(game.kills).toBeGreaterThan(0);
    expect(frames.some(frame => frame.weather)).toBe(true);

    const first = ghostFrames(log, frames.length);
    expect(first.frames).toEqual(frames);
    expect(ghostFrames(log, frames.length).frames).toEqual(first.frames);
    expect(first.live.ghost!.active).toBe(false);
    expect(first.live.ghost!.run.phase).toBe(game.phase);
  });

  it('does not change the live run', () => {
    const { log } = recorded(1200);
    const other = (tick: number) => ({ moveX: tick % 200 < 100 ? -1 : 1, moveY: 0.5 });
    const raced = play(createDailyGame(SEED, log), 1800, other);
    expect(raced).toEqual(play(createDailyGame(SEED), 1800, other));
  });

  it('stops quietly when the log ends', () => {
    const { log } = recorded(30);
    const { live, frames } = ghostFrames(log, 60);
    expect(live.ghost!.active).toBe(false);
    expect(frames[59]).toEqual(frames[29]);
  });

  it('exists only in daily runs', () => {
    for (const game of [createGame({ seed: SEED }), createGame({ seed: SEED, adventure: true }),
      createGame({ seed: SEED, story: true })]) {
      step(game, idle, DAILY_STEP);
      expect(game.ghost).toBeUndefined();
      expect(game.recording).toBeUndefined();
    }
    expect(createDailyGame(SEED).ghost).toBeUndefined();
  });
});

describe('Replay log', () => {
  it('quantizes axes, keeps buttons and survives encoding', () => {
    const input = unpackInput(packInput({ moveX: 0.126, moveY: -2, ultimate: true, dash: true }));
    expect(input).toEqual({ moveX: 0.13, moveY: -1, ultimate: true, autoFire: false, interact: false, dash: true });
    expect(unpackInput(packInput(input))).toEqual(input);

    const log = createReplayLog();
    for (let i = 0; i < 500; i++) recordStep(log, i < 400 ? { moveX: 1, moveY: 0 } : joystick(i));
    log.choices.push(2, 0, 1);
    expect(decodeReplay(encodeReplay(log))).toEqual(log);
  });

  it('ignores corrupted, truncated and incompatible logs', () => {
    const { log } = recorded(600);
    const [, sum, ...rest] = log.split('|');
    const broken = [null, undefined, 42, '', 'garbage', '1|||', log.slice(0, -3), log + '|x',
      log.replace(/.$/, (c) => (c === '1' ? '2' : '1')), [REPLAY.version - 1, sum, ...rest].join('|')];
    for (const text of broken) {
      expect(decodeReplay(text)).toBeNull();
      expect(createDailyGame(SEED, text as string).ghost).toBeUndefined();
    }
  });

  it('does not save an empty or oversized log', () => {
    expect(encodeReplay(createReplayLog())).toBeNull();
    const log = createReplayLog();
    for (let i = 0; i < REPLAY.maxSteps + 10; i++) recordStep(log, idle);
    expect(log.steps).toHaveLength(REPLAY.maxSteps + 1);
    expect(encodeReplay(log)).toBeNull();
  });
});

describe('Daily replay storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the log of the best run only and returns it only for its date', () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
      removeItem: (key: string) => saved.delete(key),
    });
    recordDailyBest('2026-12-16', { time: 30, kills: 5 }, 'first');
    recordDailyBest('2026-12-16', { time: 20, kills: 9 }, 'worse');
    expect(loadDailyReplay('2026-12-16')).toBe('first');
    recordDailyBest('2026-12-16', { time: 40, kills: 1 }, 'better');
    expect(loadDailyReplay('2026-12-16')).toBe('better');
    expect(loadDailyReplay('2026-12-17')).toBeNull();
    expect(JSON.parse(saved.get('night-meadow-daily-replay')!)).toEqual({ date: '2026-12-16', log: 'better' });
    // Запись из другой сессии читается из хранилища, испорченная — пропускается.
    saved.set('night-meadow-daily-replay', JSON.stringify({ date: '2026-12-18', log: 'stored' }));
    expect(loadDailyReplay('2026-12-18')).toBe('stored');
    saved.set('night-meadow-daily-replay', '{broken');
    expect(loadDailyReplay('2026-12-18')).toBeNull();
  });
});
