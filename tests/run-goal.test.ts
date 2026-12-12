import { describe, expect, it } from 'vitest';
import { RUN_LENGTH } from '../src/core/config';
import { createGame, step, timeToDawn } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameState } from '../src/core/types';

const idle = { moveX: 0, moveY: 0 };

/** Игра без автоматического появления врагов. */
function quietGame(seed = 1): GameState {
  const s = createGame({ seed });
  s.spawnTimer = Infinity;
  s.swarm.nextAt = Infinity;
  return s;
}

describe('цель забега: дожить до рассвета', () => {
  it('RUN_LENGTH — десять минут', () => {
    expect(RUN_LENGTH).toBe(600);
  });

  it.each([[100, 3], [50, 2], [15, 1]])('начисляет звёзды при %i здоровья', (hp, stars) => {
    const s = quietGame();
    s.player.hp = hp;
    s.time = s.objective.target - 0.1;
    expect(step(s, idle, 0.05)).not.toContainEqual({ type: 'victory' });
    expect(s.objective.current).toBe(s.time);
    s.time = s.objective.target - 0.01;
    const events = step(s, idle, 0.05);
    expect(s.phase).toBe('won');
    expect(s.objective.current).toBe(s.objective.target);
    expect(events).toContainEqual({ type: 'victory' });
    expect(events).toContainEqual({ type: 'levelComplete', levelId: s.levelId, stars });
    expect(step(s, idle, 0.05)).toEqual([]);
  });

  it('охота продолжается после старого рассвета до последнего убийства', () => {
    const s = createGame({ levelId: 'marsh-2', seed: 1 });
    s.time = RUN_LENGTH;
    s.kills = s.objective.target - 1;
    step(s, idle, 0);
    expect(s.phase).toBe('playing');
    expect(s.objective.current).toBe(s.kills);
    s.kills++;
    expect(step(s, idle, 0)).toContainEqual({ type: 'levelComplete', levelId: s.levelId, stars: 3 });
  });

  it('смерть на последнем шаге важнее победы', () => {
    const s = quietGame();
    s.time = s.objective.target - 0.01;
    spawnEnemy(s, 'bat', s.player);
    s.player.hp = 1;
    expect(step(s, idle, 0.05)).toContainEqual({ type: 'gameOver' });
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
