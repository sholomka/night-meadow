import { describe, expect, it } from 'vitest';
import { isHeroUnlocked, parseCampaign } from '../src/core/campaign';
import { ENEMIES, FROST_PULSE } from '../src/core/config';
import { createGame, step } from '../src/core/game';
import {
  createHeroProgress, parseHeroProgress, serializeHeroProgress, spendTalent, xpForLevel,
} from '../src/core/hero-progress';
import { spawnEnemy } from '../src/core/systems/spawning';

const idle = { moveX: 0, moveY: 0 };
const dt = 1 / 32;
const { radius, duration, interval, speedMultiplier, extraSeconds } = FROST_PULSE;

describe('Frost Knight', () => {
  it('unlocks after Ruins and preserves earlier saves', () => {
    expect(isHeroUnlocked({ completed: ['meadow', 'marsh'] }, 'knight')).toBe(false);
    const campaign = parseCampaign('{"completed":["meadow","marsh","ruins"]}', 0);
    expect(isHeroUnlocked(campaign, 'knight')).toBe(true);
    const seer = { xp: xpForLevel(1), talents: { signature: 1 }, cleared: ['marsh-1'] };
    const progress = parseHeroProgress(JSON.stringify({ seer }));
    expect(progress.seer).toMatchObject(seer);
    expect(progress.knight).toEqual(createHeroProgress().knight);
  });

  it('slows nearby enemies, wears off and pulses again after cooldown', () => {
    const state = createGame({ heroId: 'knight', seed: 7 });
    state.fireTimer = state.spawnTimer = Infinity;
    const target = spawnEnemy(state, 'golem', { x: radius, y: 0 });
    const bat = spawnEnemy(state, 'bat', { x: 0, y: 100 });
    bat.swarm = { vx: 10, vy: 0 };
    const outside = spawnEnemy(state, 'golem', { x: -radius - 1, y: 0 });
    const events = step(state, idle, dt);
    expect(events.filter(e => e.type === 'frostPulse')).toEqual([{ type: 'frostPulse', x: 0, y: 0, radius }]);
    const travel = ENEMIES.golem.speed * dt;
    expect(target.x).toBeCloseTo(radius - travel * speedMultiplier);
    expect(bat.x).toBeCloseTo(10 * dt * speedMultiplier);
    expect(outside.x).toBeCloseTo(-radius - 1 + travel);
    expect(outside.frostTime).toBeUndefined();
    for (let i = 1; i < duration / dt; i++) step(state, idle, dt);
    expect(target.frostTime).toBe(0);
    const x = target.x;
    step(state, idle, dt);
    expect(target.x).toBeCloseTo(x - travel);
    for (let i = duration / dt + 1; i < interval / dt; i++) step(state, idle, dt);
    expect(outside.frostTime).toBeUndefined();
    step(state, idle, dt);
    expect(outside.frostTime).toBeCloseTo(duration - dt);
    expect(target.frostTime).toBeCloseTo(duration - dt);
  });

  it('extends the slow per saved signature rank without granting lightning or affecting other heroes', () => {
    let progress = createHeroProgress();
    progress.knight.xp = xpForLevel(1) + xpForLevel(2);
    for (const rank of [1, 2]) {
      progress = spendTalent(progress, 'knight', 'signature');
      const heroProgress = parseHeroProgress(serializeHeroProgress(progress));
      const state = createGame({ seed: 7, heroId: 'knight', heroProgress });
      const target = spawnEnemy(state, 'golem', { x: 100, y: 0 });
      step(state, idle, dt);
      expect(target.frostTime).toBeCloseTo(duration + rank * extraSeconds - dt);
      expect(state.stats.lightningLevel).toBe(0);
    }
    const mage = createGame({ seed: 7, heroProgress: progress });
    const target = spawnEnemy(mage, 'golem', { x: 100, y: 0 });
    step(mage, idle, dt);
    expect(target.frostTime).toBeUndefined();
  });
});
