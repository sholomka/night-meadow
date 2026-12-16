import { describe, expect, it } from 'vitest';
import { BALANCE, WEATHER } from '../src/core/config';
import { createDailyGame, dailyChallenge } from '../src/core/daily';
import { createGame, step } from '../src/core/game';
import { damageEnemy } from '../src/core/systems/combat';
import { enemyXp } from '../src/core/systems/elites';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameEvent } from '../src/core/types';

const idle = { moveX: 0, moveY: 0 };
const dt = BALANCE.maxDt;

function quietGame(seed = 42) {
  const state = createGame({ seed });
  state.spawnTimer = Infinity;
  state.fireTimer = Infinity;
  return state;
}

describe('Погодные события ночи', () => {
  it('начинает и завершает событие по расписанию', () => {
    const state = quietGame();
    const weather = state.weather!;
    const first = weather.upcoming[0]!;
    expect(first.startsAt).toBeGreaterThanOrEqual(WEATHER.firstAt);
    expect(first.startsAt).toBeLessThan(WEATHER.firstAt + WEATHER.jitter);
    state.time = first.startsAt - dt;
    expect(step(state, idle, 0)).toEqual([]);
    expect(weather.active).toBeNull();

    state.time = first.startsAt;
    expect(step(state, idle, 0)).toContainEqual({ type: 'weatherStart', kind: first.kind, endsAt: first.endsAt });
    expect(weather.active).toEqual(first);
    expect(step(state, idle, 0).some(event => event.type === 'weatherStart')).toBe(false);

    state.time = first.endsAt;
    expect(step(state, idle, 0)).toContainEqual({ type: 'weatherEnd', kind: first.kind });
    expect(weather.active).toBeNull();
    expect(weather.meteors).toHaveLength(0);
  });

  it('планирует три вида погоды на 30–60 секунд с паузами и без новых событий после отсечки', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const schedule = quietGame(seed).weather!.upcoming;
      for (const [i, event] of schedule.entries()) {
        kinds.add(event.kind);
        expect(event.startsAt).toBeLessThanOrEqual(WEATHER.lastAt);
        expect(event.endsAt - event.startsAt).toBeGreaterThanOrEqual(WEATHER.durationMin);
        expect(event.endsAt - event.startsAt).toBeLessThanOrEqual(WEATHER.durationMax);
        const previous = schedule[i - 1];
        if (previous) {
          expect(Math.abs(event.startsAt - previous.endsAt - WEATHER.clearInterval)).toBeLessThanOrEqual(WEATHER.jitter);
        }
      }
    }
    expect(kinds).toEqual(new Set(['fog', 'bloodMoon', 'meteorShower']));
  });

  it('ускоряет врагов и повышает ценность кристаллов только во время кровавой луны', () => {
    const clear = quietGame();
    const bloody = quietGame();
    const normal = spawnEnemy(clear, 'slime', { x: 300, y: 0 });
    const quick = spawnEnemy(bloody, 'slime', { x: 300, y: 0 });
    bloody.weather!.active = { kind: 'bloodMoon', startsAt: 0, endsAt: 2 * dt };
    step(clear, idle, dt);
    step(bloody, idle, dt);
    expect(300 - quick.x).toBeCloseTo((300 - normal.x) * WEATHER.bloodMoon.speedMultiplier);
    const events: GameEvent[] = [];
    damageEnemy(bloody, quick, quick.hp, events);
    expect(bloody.gems[0]?.value).toBe(enemyXp(quick) * WEATHER.bloodMoon.gemMultiplier);
    step(bloody, idle, 0);

    const next = spawnEnemy(bloody, 'slime', { x: normal.x, y: normal.y });
    step(clear, idle, dt);
    step(bloody, idle, dt);
    expect(next.x).toBeCloseTo(normal.x);
    damageEnemy(bloody, next, next.hp, events);
    expect(bloody.gems[1]?.value).toBe(enemyXp(next));
  });

  it('показывает круг, наносит урон внутри него и оставляет один сундук за дождь', () => {
    const state = quietGame();
    state.weather!.upcoming = [{ kind: 'meteorShower', startsAt: 0, endsAt: WEATHER.durationMin }];
    const hp = state.player.hp;
    const warning = step(state, idle, 0).find(event => event.type === 'meteorWarning')!;
    expect(warning.radius).toBe(WEATHER.meteor.radius);
    expect(warning.landsAt).toBe(WEATHER.meteor.telegraph);
    state.player.x = warning.x + warning.radius;
    state.player.y = warning.y;
    state.time = warning.landsAt - dt;
    expect(step(state, idle, 0)).toEqual([]);
    expect(state.player.hp).toBe(hp);

    state.time = warning.landsAt;
    expect(step(state, idle, 0)).toEqual([
      { type: 'meteorImpact', x: warning.x, y: warning.y, radius: warning.radius },
      { type: 'chestDropped', x: warning.x, y: warning.y },
      { type: 'playerHit', amount: WEATHER.meteor.damage },
    ]);
    expect(state.player.hp).toBe(hp - WEATHER.meteor.damage);
    expect(state.chests).toHaveLength(1);
    expect(state.weather!.meteors).toHaveLength(0);

    state.time = state.weather!.nextWarningAt;
    const second = step(state, idle, 0).find(event => event.type === 'meteorWarning')!;
    state.player.x = second.x + second.radius + 1;
    state.player.y = second.y;
    state.time = second.landsAt;
    expect(step(state, idle, 0)).toEqual([
      { type: 'meteorImpact', x: second.x, y: second.y, radius: second.radius },
    ]);
    expect(state.player.hp).toBe(hp - WEATHER.meteor.damage);
    expect(state.chests).toHaveLength(1);
  });

  it('сохраняет расписание Daily для одного сида при разном расходе RNG во время забега', () => {
    const { seed } = dailyChallenge(new Date(2026, 11, 16));
    const a = createDailyGame(seed);
    const b = createDailyGame(seed);
    a.spawnTimer = b.spawnTimer = Infinity;
    a.fireTimer = b.fireTimer = Infinity;
    expect(a.weather!.upcoming.length).toBeGreaterThan(1);
    for (const event of [...a.weather!.upcoming]) {
      spawnEnemy(a, 'slime');
      b.rng.next();
      b.rng.next();
      a.time = b.time = event.startsAt;
      const start = (events: GameEvent[]) => events.find(entry => entry.type === 'weatherStart');
      expect(start(step(a, idle, 0))).toEqual({ type: 'weatherStart', kind: event.kind, endsAt: event.endsAt });
      expect(start(step(b, idle, 0))).toEqual({ type: 'weatherStart', kind: event.kind, endsAt: event.endsAt });
    }
  });

  it('сохраняет отдельную погоду сюжетного режима', () => {
    expect(createGame({ seed: 42, story: true }).weather).toBeUndefined();
  });
});
