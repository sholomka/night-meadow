import { describe, expect, it } from 'vitest';
import { BOSS, enemyPool } from '../src/core/config';
import { createGame, step, togglePause } from '../src/core/game';
import type { GameEvent } from '../src/core/types';

describe('Страж поляны (Босс)', () => {
  it('отсутствует в обычном пуле врагов', () => {
    for (const time of [0, 60, 180, 360, 540, 1000]) {
      const pool = enemyPool(time);
      expect(pool).not.toContain('boss');
    }
  });

  it('появляется ровно один раз на 3-й, 6-й и 9-й минутах (180, 360, 540 сек)', () => {
    const state = createGame({ seed: 42 });
    state.spawnTimer = Infinity;

    state.fireTimer = Infinity;

    const milestones = [180, 360, 540];
    for (const [index, targetTime] of milestones.entries()) {
      state.time = targetTime - 0.01;
      const earlyEvents = step(state, { moveX: 0, moveY: 0 }, 0.005);
      expect(earlyEvents.some((e) => e.type === 'bossSpawn')).toBe(false);
      const events = step(state, { moveX: 0, moveY: 0 }, 1 / 60);

      const spawnEvents = events.filter((e) => e.type === 'bossSpawn');
      expect(spawnEvents).toHaveLength(1);
      const spawnEv = spawnEvents[0];
      expect(spawnEv).toBeDefined();
      if (spawnEv && spawnEv.type === 'bossSpawn') {
        expect(spawnEv.x).toBeTypeOf('number');
        expect(spawnEv.y).toBeTypeOf('number');
      }

      const bosses = state.enemies.filter((e) => e.kind === 'boss' && !e.dead);
      expect(bosses).toHaveLength(index + 1);
      const boss = bosses.at(-1);
      expect(boss).toBeDefined();
      if (boss) {
        expect(boss.hp).toBeGreaterThan(0);
        expect(boss.maxHp).toBeGreaterThan(0);
      }

      // Проверка отсутствия дублей на следующем шаге
      const repeatEvents = step(state, { moveX: 0, moveY: 0 }, 1 / 60);
      expect(repeatEvents.filter((e) => e.type === 'bossSpawn')).toHaveLength(0);
    }
  });

  it('остаётся в забеге после появления за пределами узкого экрана', () => {
    const state = createGame({ seed: 4, view: { w: 320, h: 900 } });
    state.time = 179.99;
    state.spawnTimer = Infinity;

    const events = step(state, { moveX: 0, moveY: 0 }, 1 / 60);

    expect(events.some((e) => e.type === 'bossSpawn')).toBe(true);
    expect(state.enemies.some((enemy) => enemy.kind === 'boss')).toBe(true);
  });

  it('периодически стреляет снарядами, которые летят в сторону игрока', () => {
    const state = createGame({ seed: 42 });
    state.spawnTimer = Infinity;
    state.time = 179.99;
    step(state, { moveX: 0, moveY: 0 }, 1 / 60); // Спавн босса на 3 мин

    let shot: Extract<GameEvent, { type: 'bossShot' }> | undefined;
    for (let i = 0; i < 300 && !shot; i++) {
      const events = step(state, { moveX: 0, moveY: 0 }, 1 / 60);
      shot = events.find((e) => e.type === 'bossShot');
    }

    expect(shot).toBeDefined();
    expect(state.bossProjectiles).toHaveLength(1);
    const projectile = state.bossProjectiles[0]!;
    const dx = state.player.x - shot!.x;
    const dy = state.player.y - shot!.y;
    expect(dx * projectile.vx + dy * projectile.vy).toBeGreaterThan(0);
    expect(dx * projectile.vy - dy * projectile.vx).toBeCloseTo(0);
    expect(projectile.life).toBeGreaterThan(0);
  });

  it('снаряд наносит урон герою, уважает неуязвимость и истекает по времени жизни', () => {
    const state = createGame({ seed: 42 });
    state.spawnTimer = Infinity;

    // Искусственный снаряд босса в позицию игрока
    state.bossProjectiles.push({
      x: state.player.x,
      y: state.player.y,
      vx: 0,
      vy: 0,
      life: 1,
    });

    const initialHp = state.player.hp;
    const events = step(state, { moveX: 0, moveY: 0 }, 1 / 60);

    const hitEvent = events.find((e) => e.type === 'playerHit');
    expect(hitEvent).toBeDefined();
    expect(state.player.hp).toBeLessThan(initialHp);

    // Повторный шаг сразу не наносит урон из-за неуязвимости
    state.bossProjectiles.push({
      x: state.player.x,
      y: state.player.y,
      vx: 0,
      vy: 0,
      life: 1,
    });
    const events2 = step(state, { moveX: 0, moveY: 0 }, 1 / 60);
    expect(events2.find((e) => e.type === 'playerHit')).toBeUndefined();

    // Проверка истечения срока жизни снаряда
    state.bossProjectiles = [{
      x: 1000,
      y: 1000,
      vx: 0,
      vy: 0,
      life: 0.01,
    }];
    step(state, { moveX: 0, moveY: 0 }, 0.02);
    expect(state.bossProjectiles).toHaveLength(0);
  });

  it('позволяет уклониться от летящего снаряда', () => {
    const state = createGame({ seed: 42 });
    state.spawnTimer = Infinity;
    state.bossProjectiles.push({ x: 100, y: 0, vx: -150, vy: 0, life: 1 });

    for (let i = 0; i < 60; i++) {
      const events = step(state, { moveX: 0, moveY: 1 }, 1 / 60);
      expect(events.some((e) => e.type === 'playerHit')).toBe(false);
    }
    expect(state.player.hp).toBe(state.player.maxHp);
  });

  it('при смертельном попадании завершает забег и убирает попавший снаряд', () => {
    const state = createGame({ seed: 42 });
    state.spawnTimer = Infinity;
    state.player.hp = BOSS.projectileDamage;
    state.bossProjectiles.push({ x: 0, y: 0, vx: 0, vy: 0, life: 1 });

    const events = step(state, { moveX: 0, moveY: 0 }, 1 / 60);
    expect(events).toEqual([{ type: 'playerHit', amount: BOSS.projectileDamage }, { type: 'gameOver' }]);
    expect(state.phase).toBe('dead');
    expect(state.bossProjectiles).toHaveLength(0);
  });

  it('пауза останавливает симуляцию босса и снарядов', () => {
    const state = createGame({ seed: 42 });
    state.spawnTimer = Infinity;
    state.time = 179.99;
    step(state, { moveX: 0, moveY: 0 }, 1 / 60);

    state.bossProjectiles.push({
      x: 100,
      y: 100,
      vx: 10,
      vy: 10,
      life: 5,
    });

    const proj = state.bossProjectiles[0];
    const boss = state.enemies.find((e) => e.kind === 'boss');
    expect(proj).toBeDefined();
    expect(boss).toBeDefined();
    if (!proj || !boss) return;

    const projXBefore = proj.x;
    const bossXBefore = boss.x;

    togglePause(state);
    expect(state.phase).toBe('paused');

    step(state, { moveX: 0, moveY: 0 }, 1 / 60);

    expect(proj.x).toBe(projXBefore);
    expect(boss.x).toBe(bossXBefore);
  });

  it('босс уязвим для оружия, при гибели рождает событие enemyKilled с видом boss и оставляет опыт', () => {
    const state = createGame({ seed: 42 });
    state.spawnTimer = Infinity;
    state.time = 179.99;
    step(state, { moveX: 0, moveY: 0 }, 1 / 60);

    const boss = state.enemies.find((e) => e.kind === 'boss');
    expect(boss).toBeDefined();
    if (!boss) return;

    boss.hp = 1;
    state.stats.damage = 5;
    // Помещаем снаряд героя в центр босса
    state.projectiles.push({
      x: boss.x,
      y: boss.y,
      vx: 0,
      vy: 0,
      life: 1,
      pierce: 0,
      hit: new Set(),
    });

    const events = step(state, { moveX: 0, moveY: 0 }, 1 / 60);

    const killedEvent = events.find((e) => e.type === 'enemyKilled' && e.kind === 'boss');
    expect(killedEvent).toBeDefined();
    expect(boss.dead).toBe(true);
    expect(state.gems.length).toBeGreaterThan(0);
    const gem = state.gems[0];
    expect(gem).toBeDefined();
    if (gem) {
      expect(gem.value).toBeGreaterThan(0);
    }
  });
});
