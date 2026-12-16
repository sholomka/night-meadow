import { describe, expect, it } from 'vitest';
import { area } from '../src/core/areas';
import { BOSS, BOSS_HAZARDS, ENEMIES, RAIDERS, STORY, WEATHER } from '../src/core/config';
import { createGame, step, type CreateGameOptions } from '../src/core/game';
import { advanceLegacy, readLegacy, secrets, startLegacy } from '../src/core/legacy';
import { journey, startZone, traps, type Checkpoint } from '../src/core/story';
import { summonBoss, updateBossProjectiles, updateBossShooting } from '../src/core/systems/boss';
import { updateEnemies } from '../src/core/systems/enemies';
import { trySecondWind } from '../src/core/systems/meta';
import { updateRaiders } from '../src/core/systems/raiders';
import { spawnEnemy } from '../src/core/systems/spawning';
import { updateWeather } from '../src/core/systems/weather';
import type { EnemyKind, GameState } from '../src/core/types';
import { deathRecap, retryPoint } from '../src/ui/death-recap';

const idle = { moveX: 0, moveY: 0 };
const checkpoint: Checkpoint = { skills: ['damage'], level: 2, xp: 0 };

function fragile(options: CreateGameOptions = {}): GameState {
  const s = createGame({ seed: 42, ...options });
  s.player.hp = 1;
  return s;
}

/** Ставит последний снаряд на героя и проверяет попадание. */
function land(s: GameState): void {
  const shot = s.bossProjectiles.at(-1)!;
  Object.assign(shot, { x: s.player.x, y: s.player.y, vx: 0, vy: 0 });
  s.bossProjectiles = [shot];
  updateBossProjectiles(s, 0.01, []);
}

describe('источник смертельного удара', () => {
  it('различает касание, элитного врага и мышь роя', () => {
    for (const [extra, attack, source] of [
      [{}, 'contact', 'Night Bat'],
      [{ elite: true }, 'contact', 'Elite Night Bat'],
      [{ swarm: { vx: 0, vy: 0 } }, 'swarm', 'Night Bat'],
    ] as const) {
      const s = fragile();
      Object.assign(spawnEnemy(s, 'bat', s.player), extra);
      updateEnemies(s, 0.01, []);
      expect(s.fatalBlow).toEqual({ attack, source, damage: ENEMIES.bat.damage });
    }
  });

  it('запоминает только смертельный удар, а не предыдущие', () => {
    const s = createGame({ seed: 42 });
    s.enemies = [];
    spawnEnemy(s, 'slime', s.player);
    updateEnemies(s, 0.01, []);
    expect(s.player.hp).toBeLessThan(s.player.maxHp);
    expect(s.fatalBlow).toBeUndefined();
    s.enemies = [];
    s.player.hp = 1;
    s.player.invuln = 0;
    spawnEnemy(s, 'golem', s.player);
    updateEnemies(s, 0.01, []);
    expect(s.fatalBlow?.source).toBe('Grave Golem');
  });

  it('называет босса по режиму и помнит стрелка после его гибели', () => {
    for (const [options, source] of [
      [{ levelId: 'meadow-1' }, 'Meadow Warden'],
      [{ levelId: 'meadow-1', adventure: true }, 'Thorn Stag'],
      [{ levelId: 'meadow-1', story: true }, 'Thorn Stag'],
    ] as const) {
      const s = fragile(options);
      summonBoss(s, [], { x: s.player.x + 200, y: s.player.y });
      s.enemies[0]!.shotTimer = 0;
      updateBossShooting(s, 0.01, []);
      s.enemies = [];
      land(s);
      expect(s.fatalBlow).toEqual({ attack: source === 'Thorn Stag' ? 'volley' : 'bolt', source,
        damage: BOSS.projectileDamage });
    }
  });

  it('отличает взрыв земли от снарядов босса', () => {
    const s = fragile({ levelId: 'meadow-3' });
    summonBoss(s, []);
    const boss = s.enemies[0]!;
    boss.hp = boss.maxHp * 0.5;
    boss.bossPhase = 2;
    boss.hazards = [{ x: s.player.x, y: s.player.y, radius: 50, remaining: 0.01, duration: 1 }];
    updateBossShooting(s, 0.02, []);
    expect(s.fatalBlow).toEqual({ attack: 'eruption', source: 'Meadow Warden', damage: BOSS_HAZARDS.damage });
  });

  it('различает приёмы врагов Story', () => {
    for (const [kind, attack, damage] of [
      ['ghost', 'curse', RAIDERS.necromancer.damage],
      ['lurker', 'pounce', RAIDERS.werewolf.damage],
      ['boss', 'slam', RAIDERS.boss.damage],
      ['rotcap', 'arrow', BOSS.projectileDamage],
    ] as const satisfies readonly (readonly [EnemyKind, string, number])[]) {
      const s = fragile({ story: true });
      spawnEnemy(s, kind, { x: s.player.x + 150, y: s.player.y });
      for (let i = 0; i < 40 && s.phase === 'playing' && !s.bossProjectiles.length; i++) updateRaiders(s, 0.05, []);
      if (attack === 'arrow') land(s);
      expect(s.fatalBlow).toEqual({ attack, damage,
        source: kind === 'boss' ? 'Thorn Stag' : ENEMIES[kind].name });
    }
  });

  it('называет стража моста его сюжетным именем', () => {
    for (const [levelId, source] of [['meadow-2', 'Toll Keeper'], ['marsh-2', 'Gate Guardian']] as const) {
      const s = fragile({ story: true, levelId });
      const guard = spawnEnemy(s, 'golem', s.player);
      guard.elite = true;
      s.story!.guard = guard.id;
      updateEnemies(s, 0.01, []);
      expect(s.fatalBlow?.source).toBe(source);
    }
  });

  it('приписывает залп дозорному', () => {
    const s = fragile({ story: true });
    s.player.hp = s.player.maxHp;
    const captain = spawnEnemy(s, 'slime', { x: s.player.x + 120, y: s.player.y });
    captain.shotTimer = 0;
    const chest = area('village').sites.findIndex(site => site.kind === 'chest');
    s.story!.watches.set(chest, [captain.id]);
    step(s, idle, 0.01);
    expect(s.bossProjectiles.at(-1)?.blow).toEqual({ attack: 'bolt', source: 'Slimeling' });
  });

  it('называет тайного босса', () => {
    for (const secret of secrets) {
      const s = fragile({ story: true, checkpoint: secret.zone === 'forest' ? checkpoint : undefined });
      const data = readLegacy(null, 'day');
      const run = startLegacy(s, data, false);
      const boss = Object.assign(spawnEnemy(s, secret.kind, { x: s.player.x + 100, y: s.player.y }),
        { elite: true, secretName: secret.name });
      run.fight = { boss, secret, timer: 0 };
      advanceLegacy(s, [], 0.01, data, run, 'day');
      land(s);
      expect(s.fatalBlow).toMatchObject({ source: secret.name, attack: secret.kind === 'golem' ? 'volley' : 'ring' });
    }
  });

  it('ловушка и метеорит не приписываются врагам', () => {
    const s = fragile({ story: true, levelId: 'meadow-2', checkpoint });
    expect(s.story!.zone).toBe('crypt');
    const trap = traps(s.story!)[0]!;
    Object.assign(s.player, { x: trap.x, y: trap.y });
    s.story!.elapsed += trap.remaining - 0.01;
    step(s, idle, 0.02);
    expect(s.fatalBlow).toEqual({ attack: 'trap', source: 'Floor trap', damage: STORY.trapDamage });

    const w = fragile();
    w.time = 1;
    w.weather = { upcoming: [], active: { kind: 'meteorShower', startsAt: 0, endsAt: 50 }, nextWarningAt: 40,
      chestPending: false, meteors: [{ x: w.player.x, y: w.player.y, radius: 50, landsAt: 1 }] };
    updateWeather(w, []);
    expect(w.fatalBlow).toEqual({ attack: 'meteor', source: 'Meteor shower', damage: WEATHER.meteor.damage });
  });

  it('Second Wind забывает удар, от которого герой поднялся', () => {
    const s = fragile();
    s.talents = { pullSpeed: 0, goldPercent: 0, reviveChance: 1, synergyDiscount: 0 };
    spawnEnemy(s, 'bat', s.player);
    updateEnemies(s, 0.01, []);
    expect(s.fatalBlow).toBeDefined();
    trySecondWind(s, []);
    expect(s.phase).toBe('playing');
    expect(s.fatalBlow).toBeUndefined();
  });
});

describe('точка повтора', () => {
  it('в Story совпадает с зоной, где начнётся новый забег', () => {
    for (const levelId of ['meadow-1', 'meadow-2', 'meadow-3', 'marsh-1'] as const) {
      for (const save of [undefined, checkpoint, { ...checkpoint, level: 9 }]) {
        const restarted = createGame({ story: true, levelId, checkpoint: save });
        const zone = restarted.story!.zone;
        expect(startZone(levelId, save)).toBe(zone);
        expect(retryPoint(restarted, { checkpoint: save })).toBe(area(zone, levelId).name
          + (zone === journey(levelId)[1] ? ' · checkpoint' : ' · start of the level'));
      }
    }
  });

  it('без сохранения отправляет из второй зоны к началу уровня', () => {
    const s = createGame({ story: true, checkpoint });
    expect(s.story!.zone).toBe('forest');
    expect(retryPoint(s, {})).toBe('Lantern Village · start of the level');
  });

  it('в остальных режимах называет начало забега', () => {
    expect(retryPoint(createGame({ adventure: true }), {})).toBe('Lantern Post · start of the level');
    const classic = createGame();
    expect(retryPoint(classic, {})).toMatch(/ · start of the level$/);
    classic.endless = { startedAt: 600, spawnTimer: 0, nextWaveAt: 0, nextBossAt: 0 };
    expect(retryPoint(classic, {})).toMatch(/ · start of the first night$/);
    expect(retryPoint(classic, { daily: true })).toMatch(/Daily Challenge/);
  });
});

it('собирает строки разбора только после поражения', () => {
  const s = fragile({ story: true });
  expect(deathRecap(s, {})).toEqual([]);
  spawnEnemy(s, 'golem', s.player);
  updateEnemies(s, 0.01, []);
  expect(deathRecap(s, {})).toEqual([
    ['Slain by', 'Grave Golem'],
    ['Final blow', `Close contact · ${ENEMIES.golem.damage} damage`],
    ['Try again from', 'Lantern Village · start of the level'],
  ]);
});
