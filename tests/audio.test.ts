import { describe, expect, it } from 'vitest';
import { RateLimiter, SOUND_MIN_GAP, parseSoundPref, pickSounds, serializeSoundPref } from '../src/audio/limiter';
import type { GameEvent } from '../src/core/types';
import { nearbyDanger, tensionParameters } from '../src/audio/tension';
import type { Enemy } from '../src/core/types';

import { CHORD_BEATS, chordAt, degreeHz, motifAt } from '../src/audio/score';

describe('напряжение', () => {
  it('пульс появляется ниже 40% здоровья и учащается с потерей HP', () => {
    const beat = (hpFraction: number) => tensionParameters({ hpFraction, danger: 0 }).beatInterval;
    expect(beat(0.4)).toBe(0);
    expect(beat(0.39)).toBeGreaterThan(beat(0.1));
    expect(beat(-1)).toBe(beat(0));
    expect(beat(0)).toBeGreaterThan(0);
    expect(beat(NaN)).toBe(0);
  });

  it('с приближением угрозы фильтр опускается, низкий голос усиливается', () => {
    const at = (danger: number) => tensionParameters({ hpFraction: 1, danger });
    expect(at(1).cutoffHz).toBeLessThan(at(0).cutoffHz);
    expect(at(1).lowGain).toBeGreaterThan(at(0).lowGain);
    expect(at(2)).toEqual(at(1));
    expect(at(NaN)).toEqual(at(0));
  });

  it('учитывает предупреждение и расстояние до ближайшей особой цели', () => {
    const player = { x: 100, y: 50 };
    const enemy: Enemy = { ...player, id: 1, kind: 'bat', hp: 1, maxHp: 1, phase: 0, flash: 0, bladeCooldown: 0, dead: false };
    const danger = (enemies: Enemy[], warned = false) => nearbyDanger(player, enemies, warned);
    expect(danger([enemy])).toBe(0);
    expect(danger([], true)).toBeGreaterThan(0);
    expect(danger([{ ...enemy, x: 1000, kind: 'boss' }])).toBe(0);
    expect(danger([{ ...enemy, y: 450, elite: true }])).toBe(0.5);
    expect(danger([{ ...enemy, swarm: { vx: 1, vy: 0 } }, enemy], true)).toBe(1);
  });
});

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

describe('партитура', () => {
  it('держит каждую гармонию восемь долей и замыкает каденцию', () => {
    const roots = [2, 10, 7, 9];
    for (let beat = 0; beat < 64; beat++) {
      const chord = chordAt(beat);
      expect(chord).toBe(chordAt(beat - beat % CHORD_BEATS));
      expect(chord).toBe(chordAt(beat + 32));
      expect(Math.round(69 + 12 * Math.log2(degreeHz(chord.bass) / 440)) % 12)
        .toBe(roots[Math.floor(beat / 8) % 4]);
    }
  });

  it('бас, аккорды и челеста настроены в ре гармоническом миноре', () => {
    expect(degreeHz(4)).toBeCloseTo(220);
    for (let beat = 0; beat < 128; beat++) {
      const { bass, voices } = chordAt(beat);
      const note = motifAt(beat, 1);
      for (const degree of [bass, ...voices, ...(note === null ? [] : [note, note + 7])]) {
        const midi = 69 + 12 * Math.log2(degreeHz(degree) / 440);
        expect(midi).toBeCloseTo(Math.round(midi));
        expect([2, 4, 5, 7, 9, 10, 1]).toContain(Math.round(midi) % 12);
      }
    }
  });

  it('повторяет пятинотный мотив с паузами и вариантным окончанием', () => {
    const phrase = (index: number, seed: number) => Array.from({ length: 16 }, (_, i) => motifAt(index * 16 + i, seed));
    const first = phrase(0, 0);
    expect(first.filter(note => note !== null)).toHaveLength(5);
    expect(phrase(1, 0)).toEqual(first);
    expect(phrase(3, 0).filter((note, i) => note !== first[i])).toHaveLength(1);
    expect(phrase(0, 3)).toEqual(phrase(3, 0));
  });
});
