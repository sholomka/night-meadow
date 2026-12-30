import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../src/core/game';
import * as levels from '../src/core/levels';
import { ECLIPSE, eclipseHint, eclipseWaves } from '../src/core/systems/eclipse';
import type { GameEvent } from '../src/core/types';

type Stage = keyof typeof ECLIPSE.stages;

function setup(id: Stage) {
  const chapter = id.split('-')[0];
  const original = levels.LEVELS.find(l => l.chapterId === chapter && l.stage === 3)!;
  const state = createGame({ levelId: original.id, seed: 42 });
  // Пока новые этапы не внесены в каталог, берём сложность третьего этапа главы.
  vi.spyOn(levels, 'difficultyTime').mockImplementation(s => original.startDifficulty + s.time);
  state.levelId = id as levels.LevelId;
  state.player.x = 371;
  state.player.y = -592;
  return state;
}

afterEach(() => { vi.restoreAllMocks(); });

describe('Classic eclipse ambushes', () => {
  const ids = Object.keys(ECLIPSE.stages) as Stage[];

  it('gives each new stage a distinct warning and leaves old stages alone', () => {
    const hints = new Set(ids.map(eclipseHint));
    expect(hints.size).toBe(12);
    expect(hints.has('')).toBe(false);
    const state = createGame();
    expect(eclipseHint(state.levelId)).toBe('');
    state.time = 60;
    eclipseWaves(state, 60, []);
    expect(state.enemies).toHaveLength(0);
  });

  it.each(ids)('spawns once per crossing, off screen, with one periodic elite on %s', id => {
    const state = setup(id);
    const events: GameEvent[] = [];
    const { first, interval, pack } = ECLIPSE.stages[id];
    expect(first).toBeGreaterThanOrEqual(25);
    const dt = 1 / 64;
    for (let wave = 0; wave < ECLIPSE.eliteEvery; wave++) {
      state.time = first + wave * interval - dt;
      eclipseWaves(state, dt, events);
      expect(state.enemies).toHaveLength(0);
      state.time += dt;
      eclipseWaves(state, dt, events);
      expect(state.enemies.map(e => e.kind)).toEqual(pack.map(([kind]) => kind));
      state.time += dt;
      eclipseWaves(state, dt, events);
      expect(state.enemies).toHaveLength(pack.length);
      for (const e of state.enemies) {
        expect(Math.hypot(e.x - state.player.x, e.y - state.player.y))
          .toBeGreaterThan(Math.hypot(state.view.w, state.view.h) / 2);
      }
      const leader = state.enemies[0]!;
      const elite = wave === ECLIPSE.eliteEvery - 1;
      expect(state.enemies.filter(e => e.elite)).toEqual(elite ? [leader] : []);
      expect(events).toEqual(elite ? [{ type: 'eliteSpawn', x: leader.x, y: leader.y }] : []);
      state.enemies.length = 0;
    }
  });

  it('switches bat pincers from horizontal to vertical even on fractional steps', () => {
    const state = setup('meadow-5');
    const { first, interval } = ECLIPSE.stages['meadow-5'];
    state.time = first + 0.003;
    eclipseWaves(state, 0.016, []);
    expect(state.enemies.map(e => Math.sign(e.x - state.player.x))).toEqual([1, 1, -1, -1]);
    state.enemies.length = 0;
    state.time += interval;
    eclipseWaves(state, 0.016, []);
    expect(state.enemies.map(e => Math.sign(e.y - state.player.y))).toEqual([1, 1, -1, -1]);
  });

  it('stops for the boss and skips other modes', () => {
    const state = setup('peaks-6');
    state.time = ECLIPSE.stages['peaks-6'].first;
    for (const mode of [{ bossSpawnIndex: 1 }, { story: {} }, { endless: {} }, { adventure: {} }]) {
      eclipseWaves({ ...state, ...mode } as typeof state, 0.016, []);
    }
    expect(state.enemies).toHaveLength(0);
  });
});
