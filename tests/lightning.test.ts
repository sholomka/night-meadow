import { describe, expect, it } from 'vitest';
import { LIGHTNING } from '../src/core/config';
import { chooseUpgrade, createGame, step } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import { updateLightning } from '../src/core/systems/lightning';
import type { Enemy, GameEvent, GameState } from '../src/core/types';

/** Игра без появления врагов и без обычных снарядов: проверяем только молнию. */
function lightningGame(level: number): GameState {
  const s = createGame({ seed: 1 });
  s.spawnTimer = Infinity;
  s.fireTimer = Infinity;
  s.stats.lightningLevel = level;
  return s;
}

/** Крепкий враг, чтобы молния его не убила. */
function tough(s: GameState, x: number, y: number): Enemy {
  const e = spawnEnemy(s, 'golem', { x, y });
  e.hp = e.maxHp = 1000;
  return e;
}

function strike(s: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  updateLightning(s, 1 / 60, events);
  return events;
}

const bolts = (events: GameEvent[]) =>
  events.filter((e): e is Extract<GameEvent, { type: 'lightning' }> => e.type === 'lightning');

describe('цепная молния', () => {
  it('на уровне 0 не бьёт', () => {
    const s = lightningGame(0);
    const e = tough(s, 50, 0);
    const events: GameEvent[] = [];
    for (let i = 0; i < 600; i++) events.push(...step(s, { moveX: 0, moveY: 0 }, 1 / 60));
    expect(bolts(events)).toHaveLength(0);
    expect(e.hp).toBe(1000);
  });

  it('улучшение открывает оружие', () => {
    const s = lightningGame(0);
    s.phase = 'levelUp';
    s.upgradeChoices = ['lightning'];
    chooseUpgrade(s, 'lightning');
    expect(s.stats.lightningLevel).toBe(1);
  });

  it('бьёт ближайшего к герою врага', () => {
    const s = lightningGame(1);
    const far = tough(s, 200, 0);
    const near = tough(s, -80, 0);
    // Дальний враг вне радиуса перескока от ближнего, чтобы цепочка не дошла до него.
    expect(Math.hypot(far.x - near.x, far.y - near.y)).toBeGreaterThan(LIGHTNING.jumpRadius);
    const bolt = bolts(strike(s))[0]!;
    expect(bolt.points[0]).toEqual({ x: 0, y: 0 });
    expect(bolt.points[1]).toEqual({ x: near.x, y: near.y });
    expect(near.hp).toBe(1000 - LIGHTNING.damage[1]);
    expect(far.hp).toBe(1000);
  });

  it('задевает не больше K целей и никого дважды', () => {
    const level = 1;
    const s = lightningGame(level);
    // Два врага рядом друг с другом: молния могла бы прыгать между ними туда-обратно.
    const enemies = [tough(s, 40, 0), tough(s, 80, 0), tough(s, 120, 0), tough(s, 160, 0), tough(s, 200, 0)];
    const events = strike(s);
    const hits = events.filter((e) => e.type === 'enemyHit');
    expect(hits).toHaveLength(LIGHTNING.targets[level]);
    const touched = enemies.filter((e) => e.hp < 1000);
    expect(touched).toHaveLength(LIGHTNING.targets[level]);
    expect(bolts(events)[0]!.points).toHaveLength(LIGHTNING.targets[level] + 1);
  });

  it('при двух врагах не возвращается к первой цели', () => {
    const s = lightningGame(5);
    const a = tough(s, 40, 0);
    const b = tough(s, 60, 0);
    const events = strike(s);
    expect(events.filter((e) => e.type === 'enemyHit')).toHaveLength(2);
    expect(a.hp).toBeLessThan(1000);
    expect(b.hp).toBeLessThan(1000);
  });

  it('не бьёт врагов дальше радиуса', () => {
    const s = lightningGame(5);
    const e = tough(s, LIGHTNING.radius + 10, 0);
    expect(bolts(strike(s))).toHaveLength(0);
    expect(e.hp).toBe(1000);
  });

  it('не перескакивает дальше радиуса перескока', () => {
    const s = lightningGame(5);
    const first = tough(s, 50, 0);
    const lonely = tough(s, 50, LIGHTNING.jumpRadius + 10);
    strike(s);
    expect(first.hp).toBeLessThan(1000);
    expect(lonely.hp).toBe(1000);
  });

  it('урон падает по цепочке', () => {
    const s = lightningGame(3);
    tough(s, 40, 0); tough(s, 80, 0); tough(s, 120, 0);
    const amounts = strike(s)
      .filter((e): e is Extract<GameEvent, { type: 'enemyHit' }> => e.type === 'enemyHit')
      .map((e) => e.amount);
    expect(amounts).toHaveLength(3);
    expect(amounts[0]).toBe(LIGHTNING.damage[3]);
    expect(amounts[1]).toBeCloseTo(amounts[0]! * LIGHTNING.damageFalloff);
    expect(amounts[2]).toBeLessThan(amounts[1]!);
  });

  it('после удара ждёт перезарядку', () => {
    const s = lightningGame(1);
    tough(s, 50, 0);
    expect(bolts(strike(s))).toHaveLength(1);
    expect(bolts(strike(s))).toHaveLength(0);
    expect(s.lightningTimer).toBeGreaterThan(0);
  });
});
