import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGame, step } from '../src/core/game';
import { advanceLegacy, cacheFor, nightmareHp, readLegacy, secretName, secrets, startLegacy } from '../src/core/legacy';
import { damageEnemy } from '../src/core/systems/combat';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameEvent } from '../src/core/types';

const day = '2026-12-15';
const kill = { type: 'enemyKilled', kind: 'slime', x: 0, y: 0 } as const;
const win = { type: 'levelComplete', levelId: 'meadow-1', stars: 2 } as const;

describe('Legacy', () => {
  it('caps progress, applies rewards on future starts and rolls over only daily goals', () => {
    const data = readLegacy({ counts: { cache: -1, hunt: '20' }, relics: ['junk'] }, day);
    expect(data.counts).toEqual({});
    expect(data.relics).toEqual([]);
    const s = createGame();
    const run = startLegacy(s, data, true);
    const events = [...Array(21).fill(kill), ...Array(3).fill({ ...kill, kind: 'boss' }), win];
    expect(advanceLegacy(s, events, 0, data, run, day).message).toContain('Achievement');
    expect(advanceLegacy(s, events, 0, data, run, day).changed).toBe(false);
    const next = createGame();
    startLegacy(next, readLegacy(JSON.parse(JSON.stringify(data)), day), true);
    expect(next.player.hp).toBeGreaterThan(s.player.hp);
    expect(next.stats.regen).toBeGreaterThan(s.stats.regen);
    expect(next.stats.critChance).toBeGreaterThan(s.stats.critChance);
    advanceLegacy(s, [kill], 0, data, run, '2026-12-16');
    expect(data.counts).toEqual({ hunt: 1, slayer: 3 });
  });

  it.each([[false, true], [true, false], [true, true]])('gates Nightmare by completion %s and choice %s',
    (completed, nightmare) => {
      const s = createGame();
      const data = readLegacy({ nightmare }, day);
      const run = startLegacy(s, data, completed);
      const enemy = spawnEnemy(s, 'golem');
      const hp = enemy.hp;
      const active = nightmare && completed;
      advanceLegacy(s, [], 0, data, run, day);
      spawnEnemy(s, 'bat');
      advanceLegacy(s, [win], 0, data, run, day);
      expect(enemy.hp).toBe(hp * (active ? nightmareHp : 1));
      expect(data.counts.dawn).toBe(active ? 1 : undefined);
    });

  for (const secret of secrets) {
    function duel() {
      const s = createGame({ story: true, seed: 7, checkpoint: secret.zone === 'forest'
        ? { skills: [], level: 1, xp: 0 } : undefined });
      const data = readLegacy(null, day);
      const run = startLegacy(s, data, false);
      const cache = cacheFor(secret);
      const idle = { moveX: 0, moveY: 0 };
      const tick = (events: GameEvent[]) => advanceLegacy(s, events, .016, data, run, day);
      s.player.x = cache.x;
      s.player.y = cache.y;
      step(s, idle, .016);
      s.enemies = [];
      expect(tick(step(s, { ...idle, interact: true }, .016)).message).toContain('Secret duel');
      expect(run.fight).toBeUndefined();
      s.player.x += 120;
      s.charge = 1;
      expect(tick(step(s, { ...idle, ultimate: true }, .016)).message).toContain(secret.name);
      return { s, data, run, tick, boss: run.fight!.boss };
    }

    it(`summons ${secret.name} by choice and awards its relic for a real kill`, () => {
      const { s, data, run, tick, boss } = duel();
      expect(secretName(boss)).toBe(secret.name);
      expect(s.story?.guard).toBeUndefined();
      expect(s.bossSpawnIndex).toBe(0);
      advanceLegacy(s, [], 2, data, run, day);
      expect(s.bossProjectiles).toHaveLength(secret.kind === 'golem' ? 3 : 8);
      const events: GameEvent[] = [];
      damageEnemy(s, boss, boss.hp, events);
      s.enemies = [];
      expect(tick(events).message).toContain(secret.relic);
      tick([]);
      expect(data.relics).toEqual([secret.relic]);
      const next = createGame();
      startLegacy(next, data, false);
      if (secret.kind === 'golem') expect(next.stats.cooldown).toBeLessThan(s.stats.cooldown);
      else expect(next.stats.regen).toBeGreaterThan(s.stats.regen);
    });

    it(`never awards ${secret.relic} when leaving the map`, () => {
      const { s, tick, data } = duel();
      s.enemies = [];
      tick([{ type: 'passage' }]);
      expect(data.relics).toEqual([]);
    });
  }
});

afterEach(() => vi.unstubAllGlobals());

it('persists via the UI across module reloads', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
  const ui = await import('../src/ui/legacy');
  const s = createGame();
  ui.beginLegacy(s, false);
  ui.trackLegacy(s, [win], 0);
  expect(storage.size).toBe(1);
  vi.resetModules();
  const next = createGame();
  (await import('../src/ui/legacy')).beginLegacy(next, false);
  expect(next.stats.regen).toBeGreaterThan(s.stats.regen);
});
