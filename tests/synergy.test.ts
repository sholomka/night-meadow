import { describe, expect, it } from 'vitest';
import { BALANCE, ENEMIES, LIGHTNING, SYNERGY } from '../src/core/config';
import { chooseUpgrade, createGame, step } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import { hasSynergy, SYNERGIES, synergyHint, updateSynergies } from '../src/core/systems/synergy';
import type { Enemy, EnemyKind, GameEvent, GameState, SynergyId } from '../src/core/types';
import type { UpgradeId } from '../src/core/upgrades';

const idle = { moveX: 0, moveY: 0 };
const DT = 1 / 60;

/** Забег без волн и без искры: виден только эффект связки и её оружия. */
function quietGame(): GameState {
  const s = createGame({ seed: 1 });
  s.spawnTimer = Infinity;
  s.fireTimer = Infinity;
  return s;
}

function choose(s: GameState, id: UpgradeId, times = 1): void {
  for (let i = 0; i < times; i++) {
    s.phase = 'levelUp';
    s.upgradeChoices = [id];
    chooseUpgrade(s, id);
  }
}

function tough(s: GameState, x: number, y = 0, kind: EnemyKind = 'golem'): Enemy {
  const e = spawnEnemy(s, kind, { x, y });
  e.hp = e.maxHp = 10_000;
  return e;
}

function run(s: GameState, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) events.push(...step(s, idle, DT));
  return events;
}

const procs = (events: GameEvent[], id: SynergyId) =>
  events.filter((e) => e.type === 'synergy' && e.id === id);
const unlocks = (events: GameEvent[]) =>
  events.flatMap((e) => e.type === 'synergyUnlocked' ? [e.id] : []);

describe.each(SYNERGIES.map((def) => [def.name, def] as const))('связка %s', (_name, def) => {
  it('включается только нужной парой, в любом порядке', () => {
    const weaponOnly = quietGame();
    choose(weaponOnly, def.weapon);
    const passiveOnly = quietGame();
    choose(passiveOnly, def.passive, def.passiveLevel);
    const tooLow = quietGame();
    choose(tooLow, def.weapon);
    choose(tooLow, def.passive, def.passiveLevel - 1);
    for (const s of [weaponOnly, passiveOnly, tooLow]) {
      expect(hasSynergy(s, def.id)).toBe(false);
      expect(unlocks(run(s, 0.1))).toEqual([]);
    }

    choose(passiveOnly, def.weapon);
    choose(tooLow, def.passive);
    for (const s of [passiveOnly, tooLow]) {
      // Объявляется один раз и не тянет за собой чужие связки.
      expect(unlocks(run(s, 0.5))).toEqual([def.id]);
    }
  });

  it('выключается, когда пропадает улучшение или оружие', () => {
    for (const lose of ['passive', 'weapon'] as const) {
      const s = quietGame();
      choose(s, def.weapon);
      choose(s, def.passive, def.passiveLevel);
      s.player.maxHp = 1000;
      // Вне касания героя, но в зоне клинков, молнии и огня.
      tough(s, BALANCE.orbitRadius);
      expect(procs(run(s, 1), def.id).length).toBeGreaterThan(0);

      if (lose === 'passive') delete s.upgradeLevels[def.passive];
      else Object.assign(s.stats, { orbitBlades: 0, lightningLevel: 0, fireRingLevel: 0 });
      s.lightningTimer = s.fireRingTimer = 0;
      const after = run(s, 1);
      expect(hasSynergy(s, def.id)).toBe(false);
      expect(procs(after, def.id)).toEqual([]);
      expect(s.synergy).toMatchObject({ active: [], afterimages: [] });
    }
  });
});

describe('эффекты связок', () => {
  it('Moon Trail: образ ранит врага один раз и исчезает', () => {
    const s = quietGame();
    choose(s, 'orbit');
    choose(s, 'speed', SYNERGY.moonTrail.passiveLevel);
    const e = tough(s, BALANCE.orbitRadius);
    const events: GameEvent[] = [];
    updateSynergies(s, 0, events);
    const damage = s.stats.damage * BALANCE.orbitDamageMul * SYNERGY.moonTrail.damageShare;
    expect(e.hp).toBeCloseTo(e.maxHp - damage);
    updateSynergies(s, 0.01, events);
    expect(e.hp).toBeCloseTo(e.maxHp - damage);

    s.synergy!.trailTimer = Infinity;
    updateSynergies(s, SYNERGY.moonTrail.life, events);
    expect(s.synergy!.afterimages).toEqual([]);
  });

  it('Storm Lock: цель молнии замирает на время оглушения и снова идёт', () => {
    const s = quietGame();
    choose(s, 'lightning');
    choose(s, 'pierce', SYNERGY.stormLock.passiveLevel);
    const e = tough(s, 200);
    step(s, idle, DT);
    expect(e.stunTime).toBeCloseTo(SYNERGY.stormLock.stun - DT);
    e.knockback = undefined;
    const x = e.x;
    run(s, SYNERGY.stormLock.stun - 3 * DT);
    expect(e.x).toBe(x);
    run(s, 0.5);
    expect(e.x).toBeLessThan(x);
  });

  it('Storm Lock: не задетые враги и босс не оглушены, элита — на меньшее время', () => {
    const s = quietGame();
    choose(s, 'lightning');
    choose(s, 'pierce', SYNERGY.stormLock.passiveLevel);
    const boss = tough(s, 100, 0, 'boss');
    const elite = tough(s, 180);
    elite.elite = true;
    const far = tough(s, LIGHTNING.radius + LIGHTNING.jumpRadius + ENEMIES.golem.radius + 100);
    const events = step(s, idle, DT);
    expect(events).toContainEqual(expect.objectContaining({ type: 'lightning', targets: [boss.id, elite.id] }));
    expect(boss.stunTime).toBeUndefined();
    expect(elite.stunTime).toBeCloseTo(SYNERGY.stormLock.eliteStun - DT);
    expect(far.stunTime).toBeUndefined();
  });

  it('Ember Dew: волна лечит за каждого врага, но не выше предела', () => {
    const heal = (count: number, synergy: boolean): number => {
      const s = quietGame();
      choose(s, 'fireRing');
      if (synergy) choose(s, 'regen', SYNERGY.emberDew.passiveLevel);
      s.stats.regen = 0; // обычное лечение Росы не мешает счёту
      s.player.hp = 50;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        tough(s, Math.cos(a) * 60, Math.sin(a) * 60);
      }
      run(s, 0.5);
      return s.player.hp - 50;
    };
    expect(heal(3, false)).toBe(0);
    expect(heal(3, true)).toBe(3 * SYNERGY.emberDew.healPerHit);
    expect(heal(12, true)).toBe(SYNERGY.emberDew.maxPerWave);
  });
});

describe('подсказка связки на карточке', () => {
  it('молчит без второй половины, показывает прогресс, затем обещает связку', () => {
    const s = quietGame();
    expect(synergyHint(s, 'speed')).toBeNull();
    expect(synergyHint(s, 'orbit')).toBeNull();
    choose(s, 'orbit');
    expect(synergyHint(s, 'speed')).toBe('Moon Trail: Lunar Blades and Light Boots 0/2');
    choose(s, 'speed');
    expect(synergyHint(s, 'speed')).toBe('Unlocks Moon Trail: blades leave cutting afterimages');
    choose(s, 'speed');
    expect(synergyHint(s, 'speed')).toBeNull();
    expect(synergyHint(s, 'damage')).toBeNull();
  });

  it('обещает связку на карточке оружия, когда улучшение уже готово', () => {
    const s = quietGame();
    choose(s, 'regen', SYNERGY.emberDew.passiveLevel);
    expect(synergyHint(s, 'fireRing')).toContain('Unlocks Ember Dew');
  });
});
