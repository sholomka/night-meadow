import { describe, expect, it } from 'vitest';
import { ELITE, ENEMIES, SWARM, eliteChance } from '../src/core/config';
import { chooseUpgrade, createGame, step } from '../src/core/game';
import { damageEnemy } from '../src/core/systems/combat';
import { enemyRadius, enemyXp } from '../src/core/systems/elites';
import { spawnEnemy } from '../src/core/systems/spawning';
import { UPGRADES, type UpgradeId } from '../src/core/upgrades';
import type { GameEvent } from '../src/core/types';

const idle = { moveX: 0, moveY: 0 };

describe('Элитные враги', () => {
  it('шанс нулевой до 1:30 и растёт с временем до потолка', () => {
    expect(eliteChance(0)).toBe(0);
    expect(eliteChance(ELITE.startTime - 1)).toBe(0);
    expect(eliteChance(ELITE.startTime)).toBeGreaterThan(0);
    expect(eliteChance(300)).toBeGreaterThan(eliteChance(100));
    expect(eliteChance(100000)).toBe(ELITE.maxChance);
  });

  it('до 1:30 элит нет, после — встречаются изредка', () => {
    const early = createGame({ seed: 3 });
    early.time = 60;
    for (let i = 0; i < 400; i++) spawnEnemy(early);
    expect(early.enemies.some((e) => e.elite)).toBe(false);

    const late = createGame({ seed: 3 });
    late.time = 400;
    for (let i = 0; i < 5000; i++) spawnEnemy(late);
    const share = late.enemies.filter((e) => e.elite).length / 5000;
    expect(share).toBeGreaterThan(0.001);
    expect(share).toBeLessThan(0.02);
  });

  it('заказанный явно враг (страж, мыши роя) элитой не становится', () => {
    const state = createGame({ seed: 1 });
    state.time = 1000;
    for (let i = 0; i < 200; i++) expect(spawnEnemy(state, 'boss').elite).toBeUndefined();
  });

  it('элитный враг крупнее, крепче и даёт больше опыта', () => {
    const state = createGame({ seed: 5 });
    state.time = 400;
    let elite = spawnEnemy(state);
    while (!elite.elite) elite = spawnEnemy(state);
    const plain = spawnEnemy(state, elite.kind);
    expect(elite.maxHp).toBeCloseTo(plain.maxHp * ELITE.hpMultiplier);
    expect(enemyRadius(elite)).toBeCloseTo(ENEMIES[elite.kind].radius * ELITE.radiusMultiplier);
    expect(enemyXp(elite)).toBe(enemyXp(plain) * ELITE.xpMultiplier);
  });

  it('элита быстрее своего вида и не исчезает далеко за экраном', () => {
    const state = createGame({ seed: 3, view: { w: 800, h: 500 } });
    state.spawnTimer = Infinity;
    state.fireTimer = Infinity;
    const plain = spawnEnemy(state, 'slime', { x: 300, y: 0 });
    const elite = spawnEnemy(state, 'slime', { x: 0, y: 300 });
    elite.elite = true;
    step(state, idle, 0.05);
    expect(300 - elite.y).toBeCloseTo((300 - plain.x) * ELITE.speedMultiplier);

    const far = spawnEnemy(state, 'slime', { x: 5000, y: 0 });
    far.elite = true;
    const lost = spawnEnemy(state, 'slime', { x: 5000, y: 100 });
    step(state, idle, 1 / 60);
    expect(state.enemies).toContain(far);
    expect(state.enemies).not.toContain(lost);
  });

  it('элитный враг роняет сундук, обычный — нет', () => {
    const state = createGame({ seed: 1 });
    const events: GameEvent[] = [];
    const plain = spawnEnemy(state, 'slime', { x: 50, y: 0 });
    damageEnemy(state, plain, 1e9, events);
    expect(state.chests).toHaveLength(0);

    const elite = spawnEnemy(state, 'slime', { x: 80, y: 0 });
    elite.elite = true;
    damageEnemy(state, elite, 1e9, events);
    expect(state.chests).toEqual([{ x: 80, y: 0, collected: false }]);
    expect(events.some((e) => e.type === 'chestDropped')).toBe(true);
  });
});

describe('Сундук', () => {
  const setup = () => {
    const state = createGame({ seed: 2 });
    state.spawnTimer = Infinity;
    state.fireTimer = Infinity;
    state.chests.push({ x: 5, y: 0, collected: false });
    return state;
  };

  it('касание открывает выбор улучшения без траты опыта', () => {
    const state = setup();
    state.player.xp = 2;
    const level = state.player.level;
    const events = step(state, idle, 1 / 60);
    expect(state.phase).toBe('levelUp');
    expect(state.upgradeChoices.length).toBeGreaterThan(0);
    expect(state.player.xp).toBe(2);
    expect(state.player.level).toBe(level);
    expect(state.chests).toHaveLength(0);
    expect(events.some((e) => e.type === 'chestOpened' && e.reward === 'upgrade')).toBe(true);

    const choice = state.upgradeChoices[0] as UpgradeId;
    chooseUpgrade(state, choice);
    expect(state.phase).toBe('playing');
    expect(state.upgradeLevels[choice]).toBe(1);
  });

  it('далёкий сундук не открывается', () => {
    const state = setup();
    state.chests[0]!.x = 300;
    step(state, idle, 1 / 60);
    expect(state.phase).toBe('playing');
    expect(state.chests).toHaveLength(1);
  });

  it('сундук в радиусе притяжения сам летит к герою и открывается', () => {
    const state = setup();
    state.chests[0]!.x = ELITE.chestMagnetRadius - 20;
    for (let i = 0; i < 120 && state.phase === 'playing'; i++) step(state, idle, 1 / 60);
    expect(state.phase).toBe('levelUp');
    expect(state.chests).toHaveLength(0);
  });

  it('сундук дальше радиуса притяжения остаётся на месте', () => {
    const state = setup();
    state.chests[0]!.x = ELITE.chestMagnetRadius + 50;
    for (let i = 0; i < 60; i++) step(state, idle, 1 / 60);
    expect(state.chests[0]!.x).toBe(ELITE.chestMagnetRadius + 50);
  });

  it('если всё улучшено до предела, лечит', () => {
    // «Урон» и «Крепкое сердце» сейчас без предела: на время теста ограничиваем их.
    const unlimited = (['damage', 'heart'] as const).filter((id) => UPGRADES[id].maxLevel === undefined);
    for (const id of unlimited) UPGRADES[id].maxLevel = 1;
    try {
      const state = setup();
      for (const id of Object.keys(UPGRADES) as UpgradeId[]) {
        state.upgradeLevels[id] = UPGRADES[id].maxLevel ?? 1;
      }
      state.player.hp = 10;
      const events = step(state, idle, 1 / 60);
      expect(state.phase).toBe('playing');
      expect(state.player.hp).toBeGreaterThan(10);
      expect(events.some((e) => e.type === 'chestOpened' && e.reward === 'heal')).toBe(true);
    } finally {
      for (const id of unlimited) delete UPGRADES[id].maxLevel;
    }
  });
});

describe('Рой летучих мышей', () => {
  const run = () => {
    const state = createGame({ seed: 9 });
    state.spawnTimer = Infinity;
    state.fireTimer = Infinity;
    state.player.hp = state.player.maxHp = 1e9;
    state.weather = undefined;
    return state;
  };

  it('предупреждает заранее и вылетает по расписанию, затем планирует следующий', () => {
    const state = run();
    state.time = SWARM.firstAt - SWARM.warningLead - 0.5;
    expect(step(state, idle, 0.01).some((e) => e.type === 'swarmWarning')).toBe(false);
    state.time = SWARM.firstAt - SWARM.warningLead;
    const warn = step(state, idle, 0.01).find((e) => e.type === 'swarmWarning');
    expect(warn).toBeDefined();
    expect(state.enemies.filter((e) => e.swarm)).toHaveLength(0);

    state.time = SWARM.firstAt - 0.01;
    const events = step(state, idle, 0.02);
    expect(events.some((e) => e.type === 'swarmSpawn')).toBe(true);
    expect(state.enemies.filter((e) => e.swarm)).toHaveLength(SWARM.count);
    expect(state.swarm.index).toBe(1);
    expect(state.swarm.nextAt).toBeGreaterThan(SWARM.firstAt + SWARM.interval - SWARM.jitter - 0.001);
    expect(state.swarm.nextAt).toBeLessThan(SWARM.firstAt + SWARM.interval + SWARM.jitter + 0.001);
  });

  it('мыши летят по прямой с постоянной скоростью и не преследуют героя', () => {
    const state = run();
    state.time = SWARM.firstAt - 0.01;
    step(state, idle, 0.02);
    const bats = state.enemies.filter((e) => e.swarm);
    const start = bats.map((b) => ({ x: b.x, y: b.y, vx: b.swarm!.vx, vy: b.swarm!.vy }));
    // Герой отходит в сторону: траектории не меняются.
    for (let i = 0; i < 30; i++) step(state, { moveX: 0, moveY: 1 }, 1 / 60);
    const elapsed = 30 / 60;
    for (const [i, bat] of bats.entries()) {
      const s = start[i]!;
      expect(bat.x).toBeCloseTo(s.x + s.vx * elapsed, 4);
      expect(bat.y).toBeCloseTo(s.y + s.vy * elapsed, 4);
      expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(SWARM.speed);
    }
  });

  it.each(['left', 'right', 'top', 'bottom'] as const)('стая стартует за краем экрана (%s) и пролетает через поляну', side => {
    const state = run();
    state.swarm.pending = { side, offset: 0 };
    state.time = SWARM.firstAt - 0.01;
    step(state, idle, 0.02);
    const bats = state.enemies.filter((e) => e.swarm);
    const dir = bats[0]!.swarm!;
    const along = (b: { x: number; y: number }) => (b.x * dir.vx + b.y * dir.vy) / SWARM.speed;
    const half = (side === 'left' || side === 'right' ? state.view.w : state.view.h) / 2;
    expect(bats).toHaveLength(SWARM.count);
    for (const b of bats) expect(along(b) + ENEMIES.bat.radius).toBeLessThan(-half);
    // Через несколько секунд стая пересекает центр поляны.
    for (let i = 0; i < 360; i++) step(state, idle, 1 / 60);
    expect(state.enemies.some((e) => e.swarm && along(e) > 0)).toBe(true);
  });

  it('мышь роя даёт больше опыта', () => {
    const state = run();
    state.time = SWARM.firstAt - 0.01;
    step(state, idle, 0.02);
    const bat = state.enemies.find((e) => e.swarm)!;
    expect(enemyXp(bat)).toBe(ENEMIES.bat.xp * SWARM.xpMultiplier);
  });
});
