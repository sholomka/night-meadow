import { describe, expect, it } from 'vitest';
import { BOSS_BY_CHAPTER, BOSS_HAZARDS } from '../src/core/config';
import { createGame, step, togglePause } from '../src/core/game';
import { getLevel, type LevelId } from '../src/core/levels';
import { updateBossShooting } from '../src/core/systems/boss';
import type { GameEvent } from '../src/core/types';

const idle = { moveX: 0, moveY: 0 };

function encounter(levelId: LevelId) {
  const state = createGame({ levelId, seed: 42 });
  // Проверяем попадания по герою только от атак босса.
  state.weather = undefined;
  const { goal } = getLevel(levelId);
  if (goal.type !== 'boss') throw new Error('Expected boss goal');
  state.spawnTimer = Infinity;
  state.time = goal.spawnAt;
  step(state, idle, 0);
  const boss = state.enemies.find(e => e.kind === 'boss')!;
  return { state, boss };
}

describe.each([
  ['meadow-3', 1, 3],
  ['marsh-3', 3, 5],
  ['ruins-3', 3, 5],
  ['peaks-3', 4, 7],
] as const)('%s', (levelId, second, third) => {
  it('keeps volleys and gives each wave a fixed, escapable target', () => {
    const { state, boss } = encounter(levelId);
    expect(boss.bossPhase).toBe(1);
    expect(boss.hazards).toEqual([]);
    for (const phase of [2, 3] as const) {
      boss.hp = boss.maxHp * (phase === 2 ? 0.6 : 0.3);
      boss.shotTimer = 0;
      const before = state.bossProjectiles.length;
      const events = step(state, idle, 0);
      expect(events).toContainEqual({ type: 'bossPhase', phase });
      expect(boss.bossPhase).toBe(phase);
      expect(state.bossProjectiles.length - before).toBe(BOSS_BY_CHAPTER[state.chapterId].angles.length);
      const circles = boss.hazards!;
      expect(circles).toHaveLength(phase === 2 ? second : third);
      expect(circles[0]).toMatchObject({ x: state.player.x, y: state.player.y });
      const expected = circles.map(({ x, y, radius }) => ({ type: 'bossImpact', x, y, radius }));
      const during: GameEvent[] = [];
      for (let i = 0; i < 90; i++) {
        during.push(...step(state, { moveX: 1, moveY: 0 }, 1 / 60));
      }
      expect(during.filter(e => e.type === 'bossImpact')).toEqual(expected);
      expect(during.some(e => e.type === 'bossPhase' || e.type === 'playerHit')).toBe(false);
      expect(boss.hazards).toEqual([]);
    }
  });
});

it('preserves a pending wave through pause and phase change, then warns again', () => {
  const { state, boss } = encounter('ruins-3');
  boss.hp = boss.maxHp / 2;
  step(state, idle, 0);
  const wave = boss.hazards!;
  togglePause(state);
  step(state, idle, 0.05);
  expect(wave[0]!.remaining).toBe(wave[0]!.duration);
  togglePause(state);
  boss.hp = 1;
  const events: GameEvent[] = [];
  updateBossShooting(state, 0.1, events);
  expect(boss.hazards).toBe(wave);
  expect(events).toEqual([{ type: 'bossPhase', phase: 3 }]);
  updateBossShooting(state, wave[0]!.remaining, events);
  expect(events.filter(e => e.type === 'bossImpact')).toHaveLength(3);
  expect(events.filter(e => e.type === 'playerHit')).toHaveLength(1);
  expect(boss.hazards).toHaveLength(5);
  expect(boss.hazards![0]!.remaining).toBe(BOSS_HAZARDS.duration[3]);
});

it('respects invulnerability, repeats attacks and ends the run once on lethal damage', () => {
  const { state, boss } = encounter('peaks-3');
  boss.hp = 1;
  boss.shotTimer = Infinity;
  state.player.hp = 1;
  state.player.invuln = 2;
  const events: GameEvent[] = [];
  updateBossShooting(state, 0, events);
  updateBossShooting(state, BOSS_HAZARDS.duration[3], events);
  expect(state.player.hp).toBe(1);
  expect(boss.hazards).toEqual([]);
  state.player.invuln = 0;
  updateBossShooting(state, BOSS_HAZARDS.cooldown[3], events);
  updateBossShooting(state, BOSS_HAZARDS.duration[3], events);
  expect(events.filter(e => e.type === 'bossImpact')).toHaveLength(14);
  expect(events.slice(-2)).toEqual([{ type: 'playerHit', amount: BOSS_HAZARDS.damage }, { type: 'gameOver' }]);
  expect(state.phase).toBe('dead');
  expect(state.player.hp).toBe(0);
});
