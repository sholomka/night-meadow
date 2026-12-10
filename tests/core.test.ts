import { describe, expect, it } from 'vitest';
import { BALANCE, ENEMIES, PLAYER_START, enemyPool, spawnInterval } from '../src/core/config';
import { chooseUpgrade, createGame, step, togglePause } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { damageEnemy } from '../src/core/systems/combat';
import { addXp } from '../src/core/systems/progression';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameEvent, GameState } from '../src/core/types';
import { UPGRADES, availableUpgrades } from '../src/core/upgrades';

const idle = { moveX: 0, moveY: 0 };

/** Игра без случайного появления врагов: удобно для точечных проверок. */
function quietGame(seed = 1): GameState {
  const s = createGame({ seed });
  s.spawnTimer = Infinity;
  return s;
}

/** Прогоняет n шагов по 1/60 секунды. */
function run(s: GameState, n: number, input = idle): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < n; i++) all.push(...step(s, input, 1 / 60));
  return all;
}

describe('Rng', () => {
  it('с одинаковым seed выдаёт одинаковую последовательность', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });
  it('выдаёт числа в [0, 1)', () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('createGame', () => {
  it('создаёт героя в начале координат с полным здоровьем', () => {
    const s = createGame({ seed: 1 });
    expect(s.phase).toBe('playing');
    expect(s.player).toMatchObject({ x: 0, y: 0, hp: PLAYER_START.hp, level: 1 });
    expect(s.enemies).toHaveLength(0);
  });
});

describe('движение', () => {
  it('по диагонали герой не быстрее, чем по прямой', () => {
    const straight = quietGame();
    const diag = quietGame();
    run(straight, 60, { moveX: 1, moveY: 0 });
    run(diag, 60, { moveX: 1, moveY: 1 });
    const d1 = Math.hypot(straight.player.x, straight.player.y);
    const d2 = Math.hypot(diag.player.x, diag.player.y);
    expect(d2).toBeCloseTo(d1, 5);
    expect(d1).toBeCloseTo(PLAYER_START.speed, 0);
  });
  it('большой dt ограничивается, чтобы не было «телепорта»', () => {
    const s = quietGame();
    step(s, { moveX: 1, moveY: 0 }, 5);
    expect(s.player.x).toBeCloseTo(PLAYER_START.speed * BALANCE.maxDt, 5);
  });
});

describe('появление врагов', () => {
  it('со временем враги появляются чаще', () => {
    expect(spawnInterval(120)).toBeLessThan(spawnInterval(0));
    expect(spawnInterval(10_000)).toBeGreaterThan(0);
  });
  it('големы появляются только после минуты', () => {
    expect(enemyPool(30)).not.toContain('golem');
    expect(enemyPool(61)).toContain('golem');
  });
  it('враги появляются за краем экрана', () => {
    const s = createGame({ seed: 3, view: { w: 800, h: 500 } });
    run(s, 120);
    expect(s.enemies.length).toBeGreaterThan(0);
  });
});

describe('бой', () => {
  it('стартовый урон убивает слизня на первой минуте с двух попаданий', () => {
    const s = quietGame();
    s.time = 60;
    spawnEnemy(s, 'slime', { x: 100, y: 0 });
    const slime = s.enemies[0]!;
    damageEnemy(s, slime, s.stats.damage, []);
    expect(s.kills).toBe(0);
    damageEnemy(s, slime, s.stats.damage, []);
    expect(s.kills).toBe(1);
  });
  it('снаряд убивает слабого врага, тот роняет кристалл', () => {
    const s = quietGame();
    spawnEnemy(s, 'bat', { x: s.stats.magnet + 100, y: 0 });
    const events = run(s, 30);
    expect(s.kills).toBe(1);
    expect(s.gems).toHaveLength(1);
    expect(s.gems[0]!.value).toBe(ENEMIES.bat.xp);
    expect(events.some((e) => e.type === 'enemyKilled')).toBe(true);
  });
  it.each([
    [0, 1],
    [1, 2],
  ])('с пробиванием %i один снаряд задевает врагов: %i', (pierce, expectedHits) => {
    const s = quietGame();
    s.stats.damage = 0.01; // никто не умрёт
    s.stats.pierce = pierce;
    spawnEnemy(s, 'golem', { x: 80, y: 0 });
    spawnEnemy(s, 'golem', { x: 130, y: 0 });
    // 20 кадров меньше паузы между выстрелами: летит ровно один снаряд.
    const hits = run(s, 20).filter((e) => e.type === 'enemyHit');
    expect(hits).toHaveLength(expectedHits);
  });
  it('касание врага отнимает здоровье, затем даёт неуязвимость', () => {
    const s = quietGame();
    s.stats.damage = 0;
    spawnEnemy(s, 'slime', { x: 5, y: 0 });
    run(s, 1);
    expect(s.player.hp).toBe(PLAYER_START.hp - ENEMIES.slime.damage);
    run(s, 10); // меньше BALANCE.contactInvuln
    expect(s.player.hp).toBe(PLAYER_START.hp - ENEMIES.slime.damage);
  });
  it('при нуле здоровья игра заканчивается', () => {
    const s = quietGame();
    s.stats.damage = 0;
    s.player.hp = 1;
    spawnEnemy(s, 'golem', { x: 5, y: 0 });
    const events = run(s, 1);
    expect(s.phase).toBe('dead');
    expect(s.player.hp).toBe(0);
    expect(events).toContainEqual({ type: 'gameOver' });
  });
});

describe('опыт и улучшения', () => {
  it('сбор кристаллов поднимает уровень и предлагает 3 разных улучшения', () => {
    const s = quietGame();
    s.gems.push({ x: 0, y: 0, value: PLAYER_START.xpToNext, collected: false });
    const events = run(s, 1);
    expect(events).toContainEqual({ type: 'levelUp' });
    expect(s.phase).toBe('levelUp');
    expect(s.player.level).toBe(2);
    expect(new Set(s.upgradeChoices).size).toBe(3);
  });
  it('радиус притяжения не уменьшается после первого повышения уровня', () => {
    const s = quietGame();
    const distance = s.stats.magnet - 5;
    s.gems.push({ x: distance, y: 0, value: s.player.xpToNext, collected: false });
    expect(run(s, 30)).toContainEqual({ type: 'levelUp' });

    chooseUpgrade(s, s.upgradeChoices.find((id) => id !== 'magnet')!);
    s.player.x = 0;
    s.player.y = 0;
    s.gems.push({ x: distance, y: 0, value: 1, collected: false });
    run(s, 30);

    expect(s.player.level).toBe(2);
    expect(s.gems).toHaveLength(0);
    expect(s.player.xp).toBe(1);
  });
  it('магнит притягивает кристаллы', () => {
    const s = quietGame();
    s.gems.push({ x: s.stats.magnet - 5, y: 0, value: 1, collected: false });
    run(s, 30);
    expect(s.gems).toHaveLength(0);
    expect(s.player.xp).toBe(1);
  });
  it('на экране выбора улучшения время стоит', () => {
    const s = quietGame();
    addXp(s, PLAYER_START.xpToNext, []);
    const t = s.time;
    run(s, 60);
    expect(s.time).toBe(t);
  });
  it('выбор улучшения меняет характеристику и возвращает в игру', () => {
    const s = quietGame();
    addXp(s, PLAYER_START.xpToNext, []);
    s.upgradeChoices = ['multishot', 'speed', 'heart'];
    chooseUpgrade(s, 'multishot');
    expect(s.stats.projectiles).toBe(2);
    expect(s.upgradeLevels.multishot).toBe(1);
    expect(s.phase).toBe('playing');
  });
  it('нельзя выбрать улучшение, которого не предлагали', () => {
    const s = quietGame();
    addXp(s, PLAYER_START.xpToNext, []);
    s.upgradeChoices = ['speed', 'heart', 'regen'];
    chooseUpgrade(s, 'multishot');
    expect(s.stats.projectiles).toBe(1);
    expect(s.phase).toBe('levelUp');
  });
  it('лишний опыт сразу даёт следующий уровень', () => {
    const s = quietGame();
    addXp(s, 100, []);
    chooseUpgrade(s, s.upgradeChoices[0]!);
    expect(s.phase).toBe('levelUp');
    expect(s.player.level).toBe(3);
  });
  it('улучшение на пределе больше не предлагается', () => {
    const s = quietGame();
    s.upgradeLevels.multishot = UPGRADES.multishot.maxLevel;
    expect(availableUpgrades(s)).not.toContain('multishot');
  });
});

describe('пауза', () => {
  it('на паузе ничего не происходит', () => {
    const s = createGame({ seed: 1 });
    togglePause(s);
    run(s, 120, { moveX: 1, moveY: 0 });
    expect(s.time).toBe(0);
    expect(s.player.x).toBe(0);
    togglePause(s);
    expect(s.phase).toBe('playing');
  });
});

describe('детерминизм', () => {
  it('одинаковый seed и ввод дают одинаковую игру', () => {
    const a = createGame({ seed: 99 });
    const b = createGame({ seed: 99 });
    run(a, 600, { moveX: 0.5, moveY: -1 });
    run(b, 600, { moveX: 0.5, moveY: -1 });
    expect(a.kills).toBe(b.kills);
    expect(a.player).toEqual(b.player);
    expect(a.enemies.length).toBe(b.enemies.length);
  });
});
