import { describe, expect, it } from 'vitest';
import { KNOCKBACK } from '../src/core/config';
import { createGame } from '../src/core/game';
import { damageEnemy } from '../src/core/systems/combat';
import { applyKnockback, updateKnockback } from '../src/core/systems/knockback';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameEvent, GameState } from '../src/core/types';

/** Игра без появления врагов: удобно для точечных проверок отбрасывания. */
function quietGame(): GameState {
  const s = createGame({ seed: 1 });
  s.spawnTimer = Infinity;
  return s;
}

/** Крепкий враг справа от героя, чтобы попадания не убивали его. */
function tough(s: GameState, x: number, y = 0) {
  const e = spawnEnemy(s, 'golem', { x, y });
  e.hp = e.maxHp = 1000;
  return e;
}

describe('отбрасывание врагов', () => {
  it('попадание по живому врагу толкает его от героя', () => {
    const s = quietGame();
    const e = tough(s, 50);
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    expect(s.knockback.get(e.id)).toBeDefined();
    const before = e.x;
    updateKnockback(s, 1 / 60);
    expect(e.x).toBeGreaterThan(before);
  });

  it('эффект затухает и в итоге исчезает', () => {
    const s = quietGame();
    const e = tough(s, 50);
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    for (let i = 0; i < 300; i++) updateKnockback(s, 1 / 60);
    expect(s.knockback.has(e.id)).toBe(false);
  });

  it('серия попаданий не разгоняет врага выше потолка скорости', () => {
    const s = quietGame();
    const e = tough(s, 50);
    for (let i = 0; i < 20; i++) applyKnockback(s, e);
    const k = s.knockback.get(e.id)!;
    expect(Math.hypot(k.vx, k.vy)).toBeLessThanOrEqual(KNOCKBACK.maxSpeed + 1e-6);
  });

  it('враг ровно в точке героя не получает отбрасывание', () => {
    const s = quietGame();
    const e = spawnEnemy(s, 'golem', { x: 0, y: 0 });
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    expect(s.knockback.has(e.id)).toBe(false);
  });

  it('смертельное попадание не создаёт отбрасывание и работает как прежде', () => {
    const s = quietGame();
    const e = tough(s, 50);
    e.hp = e.maxHp = 1;
    const events: GameEvent[] = [];
    damageEnemy(s, e, 5, events);
    expect(e.dead).toBe(true);
    expect(s.kills).toBe(1);
    expect(s.gems).toHaveLength(1);
    expect(s.knockback.has(e.id)).toBe(false);
    expect(events.some((ev) => ev.type === 'enemyKilled')).toBe(true);
  });

  it('запись об отбрасывании убирается, когда враг пропадает из списка', () => {
    const s = quietGame();
    const e = tough(s, 50);
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    expect(s.knockback.has(e.id)).toBe(true);
    s.enemies = s.enemies.filter((x) => x.id !== e.id);
    updateKnockback(s, 1 / 60);
    expect(s.knockback.has(e.id)).toBe(false);
  });

  it('направление одинаково для снаряда, клинка и молнии: всегда от героя', () => {
    const s = quietGame();
    const a = tough(s, 0, 50);
    const b = tough(s, 0, 60);
    applyKnockback(s, a);
    applyKnockback(s, b);
    const ka = s.knockback.get(a.id)!;
    const kb = s.knockback.get(b.id)!;
    expect(ka.vx).toBeCloseTo(0, 5);
    expect(ka.vy).toBeGreaterThan(0);
    expect(kb.vx).toBeCloseTo(0, 5);
    expect(kb.vy).toBeGreaterThan(0);
  });
});
