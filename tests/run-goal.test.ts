import { describe, expect, it } from 'vitest';
import { BOSS, RUN_LENGTH } from '../src/core/config';
import { createGame, step, timeToDawn } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameState } from '../src/core/types';

const idle = { moveX: 0, moveY: 0 };

/** Игра без автоматического появления врагов. */
function quietGame(seed = 1): GameState {
  const s = createGame({ seed });
  s.spawnTimer = Infinity;
  s.bossSpawnIndex = BOSS.spawnTimes.length;
  return s;
}

describe('цель забега: дожить до рассвета', () => {
  it('RUN_LENGTH — десять минут', () => {
    expect(RUN_LENGTH).toBe(600);
  });

  it('до RUN_LENGTH игра продолжается, ровно на RUN_LENGTH — победа', () => {
    const s = quietGame();
    s.time = RUN_LENGTH - 0.1;
    expect(step(s, idle, 0.05)).not.toContainEqual({ type: 'victory' });
    expect(s.phase).toBe('playing');

    s.time = RUN_LENGTH - 0.05;
    const events = step(s, idle, 0.05);
    expect(s.phase).toBe('won');
    expect(s.time).toBe(RUN_LENGTH);
    expect(events).toContainEqual({ type: 'victory' });
    expect(events.filter((e) => e.type === 'victory')).toHaveLength(1);
  });

  it('время не уходит дальше RUN_LENGTH, даже если шаг перескочил его', () => {
    const s = quietGame();
    s.time = RUN_LENGTH - 0.01;
    step(s, idle, 0.05);
    expect(s.phase).toBe('won');
    expect(s.time).toBe(RUN_LENGTH);
  });

  it('обычный забег шагами по 1/60 тоже приходит к победе', () => {
    const s = quietGame();
      let won = 0;
    for (let i = 0; i < RUN_LENGTH * 60 + 10; i++) {
      won += step(s, idle, 1 / 60).filter((e) => e.type === 'victory').length;
      s.phase = s.phase === 'levelUp' ? 'playing' : s.phase;
    }
    expect(won).toBe(1);
    expect(s.phase).toBe('won');
  });

  it('после победы step() ничего не меняет', () => {
    const s = quietGame();
    s.time = RUN_LENGTH;
    step(s, idle, 0.05);
    expect(s.phase).toBe('won');
    spawnEnemy(s);
    const before = JSON.stringify({ ...s, rng: undefined });
    for (let i = 0; i < 10; i++) expect(step(s, { moveX: 1, moveY: 1 }, 0.05)).toEqual([]);
    expect(JSON.stringify({ ...s, rng: undefined })).toBe(before);
  });

  it('смерть раньше RUN_LENGTH — поражение, а не победа', () => {
    const s = quietGame();
    s.time = RUN_LENGTH - 5;
    spawnEnemy(s);
    const e = s.enemies[0]!;
    e.x = s.player.x; e.y = s.player.y;
    s.player.hp = 1;
    const events = step(s, idle, 0.05);
    expect(s.phase).toBe('dead');
    expect(events).toContainEqual({ type: 'gameOver' });
    expect(events).not.toContainEqual({ type: 'victory' });
    // и мёртвый герой не «доживает» до рассвета
    s.time = RUN_LENGTH;
    expect(step(s, idle, 0.05)).toEqual([]);
    expect(s.phase).toBe('dead');
  });

  it('смерть на последнем шаге важнее рассвета', () => {
    const s = quietGame();
    s.time = RUN_LENGTH - 0.01;
    spawnEnemy(s);
    const e = s.enemies[0]!;
    e.x = s.player.x; e.y = s.player.y;
    s.player.hp = 1;
    step(s, idle, 0.05);
    expect(s.phase).toBe('dead');
  });

  it('timeToDawn считает оставшиеся секунды и не уходит в минус', () => {
    const s = quietGame();
    expect(timeToDawn(s)).toBe(RUN_LENGTH);
    s.time = RUN_LENGTH - 72;
    expect(timeToDawn(s)).toBe(72);
    s.time = RUN_LENGTH + 5;
    expect(timeToDawn(s)).toBe(0);
  });
});

describe('звук победы', () => {
  it('событие victory превращается в звук victory', async () => {
    const { RateLimiter, SOUND_MIN_GAP, pickSounds } = await import('../src/audio/limiter');
    expect(pickSounds([{ type: 'victory' }], new RateLimiter(SOUND_MIN_GAP), 0)).toEqual(['victory']);
  });
});
