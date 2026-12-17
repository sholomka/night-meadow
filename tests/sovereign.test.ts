import { describe, expect, it } from 'vitest';
import { HEROES, isHeroUnlocked } from '../src/core/campaign';
import { LIGHTNING, SOVEREIGN } from '../src/core/config';
import { createGame, step } from '../src/core/game';
import { createHeroProgress, parseHeroProgress, serializeHeroProgress, xpForLevel } from '../src/core/hero-progress';
import { spawnEnemy } from '../src/core/systems/spawning';
import { ULTIMATES } from '../src/core/systems/ultimate';
import { robotPosition, updateWeapons } from '../src/core/systems/weapons';

const heroId = 'sovereign';
const idle = { moveX: 0, moveY: 0 };

describe('AI Sovereign', () => {
  it('starts unlocked and adds a fresh record to old saves', () => {
    expect(HEROES[4]).toMatchObject({ id: heroId, name: 'AI Sovereign' });
    expect(isHeroUnlocked({ completed: [] }, heroId)).toBe(true);
    const knight = { xp: xpForLevel(1), talents: { signature: 1 } };
    const progress = parseHeroProgress(JSON.stringify({ knight }));
    expect(progress.knight).toMatchObject(knight);
    expect(progress.sovereign).toEqual(createHeroProgress().sovereign);
    progress.sovereign.xp = xpForLevel(1);
    progress.sovereign.talents.signature = 1;
    const heroProgress = parseHeroProgress(serializeHeroProgress(progress));
    expect(createGame({ heroId, heroProgress }).stats.lightningLevel).toBe(2);
  });

  it('relays full damage even to a third target beyond initial range', () => {
    const s = createGame({ heroId, seed: 1 });
    const foes = [100, 200, 300].map(x => spawnEnemy(s, 'golem', { x, y: 0 }));
    const events = step(s, idle, 0);
    expect(events).toContainEqual(expect.objectContaining({ type: 'lightning', targets: foes.map(e => e.id) }));
    for (const e of foes) expect(e.maxHp - e.hp).toBe(LIGHTNING.damage[1]);
  });

  it('fires from each robot at its own nearest foe without a Story attack', () => {
    const s = createGame({ heroId, seed: 1, story: true });
    s.enemies = [];
    const left = robotPosition(s, 0), right = robotPosition(s, 1);
    spawnEnemy(s, 'golem', { x: left.x - 55, y: left.y });
    spawnEnemy(s, 'golem', { x: right.x + 55, y: right.y });
    updateWeapons(s, 0, []);
    expect(s.projectiles).toMatchObject([{ ...left, robot: 0 }]);
    expect(s.projectiles[0]!.vx).toBeLessThan(0);
    expect(s.robotTimers).toEqual([SOVEREIGN.cooldown, SOVEREIGN.stagger]);
    s.robotTimers![1] = 0;
    updateWeapons(s, 0, []);
    expect(s.projectiles[1]).toMatchObject({ ...right, robot: 1 });
    expect(s.projectiles[1]!.vx).toBeGreaterThan(0);
    expect(s.fireTimer).toBe(0);
    expect(createGame().robotTimers).toBeUndefined();
  });

  it('pulls surviving foes inward with Singularity and spends charge', () => {
    const s = createGame({ heroId, seed: 1 });
    s.charge = 1;
    s.lightningTimer = Infinity;
    const { radius, damage } = ULTIMATES.sovereign;
    const foe = spawnEnemy(s, 'golem', { x: radius, y: 0 });
    foe.hp = 100;
    const far = spawnEnemy(s, 'golem', { x: radius + 1, y: 0 });
    expect(step(s, { ...idle, ultimate: true }, 0)).toContainEqual(
      expect.objectContaining({ type: 'ultimate', hero: heroId, radius }),
    );
    expect(foe.hp).toBe(100 - damage);
    expect(foe.knockback!.vx).toBeLessThan(0);
    expect(far.hp).toBe(far.maxHp);
    expect(s.charge).toBe(0);
  });
});
