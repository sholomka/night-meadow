import { describe, expect, it } from 'vitest';
import { createAdventure, route, updateAdventure } from '../src/core/adventure';
import { createGame } from '../src/core/game';
import { BASE_LEVELS as LEVELS } from '../src/core/levels';
import type { GameEvent, Vec } from '../src/core/types';

function kill({ x, y }: Vec, kind: 'bat' | 'boss' = 'bat'): GameEvent {
  return { type: 'enemyKilled', x, y, kind };
}

describe.each(LEVELS)('$id adventure', ({ id }) => {
  const stops = route(id);

  it('keeps landmarks separate and within hiking distance', () => {
    expect(stops.length).toBeGreaterThanOrEqual(4);
    expect(stops.length).toBeLessThanOrEqual(6);
    expect(stops.some(stop => stop.kind === 'hunt')).toBe(true);
    expect(stops.map(stop => stop.kind).filter(kind => kind === 'boss')).toHaveLength(1);
    expect(stops.at(-1)?.kind).toBe('boss');
    for (const [index, stop] of stops.entries()) {
      const prev = stops[index - 1] ?? { x: 0, y: 0 };
      const distance = Math.hypot(stop.x - prev.x, stop.y - prev.y);
      expect(distance).toBeGreaterThanOrEqual(index ? 800 : 160);
      expect(distance).toBeLessThanOrEqual(index ? 1600 : 180);
      for (const other of stops.slice(0, index)) {
        expect(Math.hypot(stop.x - other.x, stop.y - other.y)).toBeGreaterThan(stop.radius + other.radius);
      }
    }
  });

  it('advances once per stop and requires a summoned boss for victory', () => {
    const state = createGame({ levelId: id });
    const quest = createAdventure();
    const tick = (events: GameEvent[] = [], dt = 1) => updateAdventure(state, quest, dt, events);
    for (const [index, stop] of stops.entries()) {
      expect(quest).toEqual({ index, progress: 0, fighting: false });
      state.player.x = stop.x + stop.radius + 1;
      state.player.y = stop.y;
      expect(tick()).toBeNull();
      state.player.x--;
      if (stop.kind === 'boss') {
        expect(tick([kill(stop, 'boss')])).toBe('summon');
        expect(quest.fighting).toBe(true);
        expect(tick([kill(stop)])).toBeNull();
        state.player.x++;
        expect(tick([kill(state.player, 'boss')])).toBe('win');
        expect(quest.fighting).toBe(false);
        state.player.x--;
        expect(tick([kill(stop, 'boss')])).toBeNull();
      } else if (stop.kind === 'hold') {
        expect(tick([], 0.5)).toBeNull();
        state.player.x++;
        expect(tick([], stop.target)).toBeNull();
        expect(quest.progress).toBe(0.5);
        state.player.x--;
        expect(tick([], stop.target - 0.5)).toBe('advance');
      } else if (stop.kind === 'hunt') {
        const events = [kill(stop), kill(state.player), kill({ x: state.player.x + 1, y: stop.y })];
        expect(tick(events)).toBeNull();
        expect(quest.progress).toBe(2);
        expect(tick(Array(stop.target - 1).fill(kill(stop)))).toBe('advance');
      } else {
        expect(tick()).toBe('advance');
      }
    }
  });
});
