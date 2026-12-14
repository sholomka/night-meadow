import { describe, expect, it } from 'vitest';
import { ENEMIES, KNOCKBACK } from '../src/core/config';
import { createGame } from '../src/core/game';
import { damageEnemy } from '../src/core/systems/combat';
import { updateEnemies } from '../src/core/systems/enemies';
import { applyKnockback, updateEnemyKnockback } from '../src/core/systems/knockback';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { Enemy, GameEvent, GameState } from '../src/core/types';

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

/** Прогоняет один толчок до полного затухания шагами фиксированной длины dt. */
function runKnockbackToEnd(e: Enemy, dt: number): void {
  let safety = 0;
  while (e.knockback && safety++ < 1_000_000) updateEnemyKnockback(e, dt);
}

describe('отбрасывание врагов', () => {
  it('сильнее отбрасывает при тяжёлом ударе, элита и боссы сопротивляются', () => {
    const s = quietGame();
    const hit = (damage: number, kind: 'boss' | 'golem', elite = false) => {
      const enemy = spawnEnemy(s, kind, {x: 80, y: 0});
      enemy.elite = elite;
      damageEnemy(s, enemy, damage, []);
      return enemy.knockback!.vx;
    };
    expect(hit(9,'golem')).toBeGreaterThan(hit(1,'golem'));
    expect(hit(9,'golem',true)).toBeLessThan(hit(9,'golem'));
    expect(hit(9,'boss')).toBeLessThan(hit(9,'golem',true));
  });

  it('попадание по живому врагу толкает его от героя', () => {
    const s = quietGame();
    const e = tough(s, 50);
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    expect(e.knockback).toBeDefined();
    const before = e.x;
    updateEnemyKnockback(e, 1 / 60);
    expect(e.x).toBeGreaterThan(before);
  });

  it('эффект затухает и в итоге исчезает', () => {
    const s = quietGame();
    const e = tough(s, 50);
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    runKnockbackToEnd(e, 1 / 60);
    expect(e.knockback).toBeUndefined();
  });

  it('серия попаданий не разгоняет врага выше потолка скорости', () => {
    const s = quietGame();
    const e = tough(s, 50);
    for (let i = 0; i < 20; i++) applyKnockback(s, e);
    const k = e.knockback!;
    expect(Math.hypot(k.vx, k.vy)).toBeLessThanOrEqual(KNOCKBACK.maxSpeed + 1e-6);
  });

  it('враг ровно в точке героя не получает отбрасывание', () => {
    const s = quietGame();
    const e = spawnEnemy(s, 'golem', { x: 0, y: 0 });
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    expect(e.knockback).toBeUndefined();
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
    expect(e.knockback).toBeUndefined();
    expect(events.some((ev) => ev.type === 'enemyKilled')).toBe(true);
  });

  it('направление одинаково для снаряда, клинка и молнии: всегда от героя', () => {
    const s = quietGame();
    const a = tough(s, 0, 50);
    const b = tough(s, 0, 60);
    applyKnockback(s, a);
    applyKnockback(s, b);
    const ka = a.knockback!;
    const kb = b.knockback!;
    expect(ka.vx).toBeCloseTo(0, 5);
    expect(ka.vy).toBeGreaterThan(0);
    expect(kb.vx).toBeCloseTo(0, 5);
    expect(kb.vy).toBeGreaterThan(0);
  });

  describe('путь толчка не зависит от частоты кадров', () => {
    const expected = (KNOCKBACK.impulse - KNOCKBACK.stopSpeed) / KNOCKBACK.decayRate;

    it.each([1 / 20, 1 / 60, 1 / 120])('при dt = 1/%s секунды путь совпадает с аналитическим', (dt) => {
      const s = quietGame();
      const e = tough(s, 50);
      const events: GameEvent[] = [];
      damageEnemy(s, e, 1, events);
      const startX = e.x;
      runKnockbackToEnd(e, dt);
      expect(e.x - startX).toBeCloseTo(expected, 3);
    });
  });

  it('толчок не оставляет тесную пару внахлёст в том же кадре', () => {
    const s = quietGame();
    const minDist = ENEMIES.slime.radius * 2;
    // Два слизня строго на одной линии с героем, вплотную друг к другу.
    const near = spawnEnemy(s, 'slime', { x: 50, y: 0 });
    const far = spawnEnemy(s, 'slime', { x: 50 + minDist, y: 0 });
    near.hp = near.maxHp = 1000;
    far.hp = far.maxHp = 1000;
    const events: GameEvent[] = [];
    // Попадание по ближнему слизню: толчок направлен прямо на дальнего.
    damageEnemy(s, near, 1, events);
    updateEnemies(s, 1 / 60, events);
    const d = Math.hypot(far.x - near.x, far.y - near.y);
    expect(d).toBeGreaterThanOrEqual(minDist - 1e-6);
  });

  it('вытолкнутый за границу обзора враг убирается в том же кадре', () => {
    const s = quietGame();
    s.view = { w: 100, h: 100 };
    const maxX = s.view.w * 1.5;
    // Враг у самой границы: один толчок должен унести его за предел видимости.
    const e = spawnEnemy(s, 'slime', { x: maxX - 1, y: 0 });
    e.hp = e.maxHp = 1000;
    const events: GameEvent[] = [];
    damageEnemy(s, e, 1, events);
    updateEnemies(s, 1 / 60, events);
    expect(s.enemies).toHaveLength(0);
  });
});
