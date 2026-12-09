import { describe, expect, it } from 'vitest';
import { RateLimiter, SOUND_MIN_GAP, parseSoundPref, pickSounds, serializeSoundPref } from '../src/audio/limiter';
import type { GameEvent } from '../src/core/types';

const hit: GameEvent = { type: 'enemyHit', x: 0, y: 0, amount: 1 };
const kill: GameEvent = { type: 'enemyKilled', x: 0, y: 0, kind: 'bat' };

describe('RateLimiter', () => {
  it('не повторяет звук раньше минимального промежутка', () => {
    const l = new RateLimiter({ a: 0.1 });
    expect(l.tryPlay('a', 0)).toBe(true);
    expect(l.tryPlay('a', 0.05)).toBe(false);
    expect(l.tryPlay('a', 0.1)).toBe(true);
  });

  it('разные звуки ограничиваются независимо', () => {
    const l = new RateLimiter({ a: 1, b: 1 });
    expect(l.tryPlay('a', 0)).toBe(true);
    expect(l.tryPlay('b', 0)).toBe(true);
  });

  it('reset забывает историю', () => {
    const l = new RateLimiter({ a: 1 });
    l.tryPlay('a', 0);
    l.reset();
    expect(l.tryPlay('a', 0.5)).toBe(true);
  });
});

describe('pickSounds', () => {
  it('сотня попаданий за кадр даёт один звук', () => {
    const l = new RateLimiter(SOUND_MIN_GAP);
    const events = Array.from({ length: 100 }, () => hit);
    expect(pickSounds(events, l, 0)).toEqual(['enemyHit']);
  });

  it('частые попадания в соседних кадрах прорежены', () => {
    const l = new RateLimiter(SOUND_MIN_GAP);
    let played = 0;
    // 60 кадров по 1/60 с, в каждом есть попадание
    for (let i = 0; i < 60; i++) played += pickSounds([hit], l, i / 60).length;
    expect(played).toBeLessThanOrEqual(Math.ceil(1 / SOUND_MIN_GAP.enemyHit));
    expect(played).toBeGreaterThan(5);
  });

  it('разные события в одном кадре звучат все, по порядку', () => {
    const l = new RateLimiter(SOUND_MIN_GAP);
    const events: GameEvent[] = [hit, kill, hit, { type: 'levelUp' }, { type: 'playerHit', amount: 3 }];
    expect(pickSounds(events, l, 0)).toEqual(['enemyHit', 'enemyKilled', 'levelUp', 'playerHit']);
  });

  it('пустая пачка — тишина', () => {
    expect(pickSounds([], new RateLimiter(SOUND_MIN_GAP), 0)).toEqual([]);
  });
});

describe('настройка звука', () => {
  it('по умолчанию звук включён', () => {
    expect(parseSoundPref(null)).toBe(true);
    expect(parseSoundPref('мусор')).toBe(true);
  });

  it('сохранение и чтение согласованы', () => {
    expect(parseSoundPref(serializeSoundPref(false))).toBe(false);
    expect(parseSoundPref(serializeSoundPref(true))).toBe(true);
  });
});
