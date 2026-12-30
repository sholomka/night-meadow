import { describe, expect, it } from 'vitest';
import { HEROES } from '../src/core/campaign';
import { MAGIC, STATS_START } from '../src/core/config';
import { equip, parseInventory } from '../src/core/equipment';
import { createGame, step } from '../src/core/game';
import { createHeroProgress, xpForLevel } from '../src/core/hero-progress';
import { runeModifiers, RUNE_EFFICIENCY, RUNE_POWER } from '../src/core/runes';
import { spellsFor } from '../src/core/systems/magic';
import { spawnEnemy } from '../src/core/systems/spawning';

const idle = { moveX: 0, moveY: 0 };
const classic = { classicMagic: true, seed: 42 };

describe('Classic magic', () => {
  it('keeps magic opt-in outside Story and leaves Adventure alone', () => {
    expect(createGame().magic).toBeUndefined();
    expect(createGame({ classicMagic: false }).magic).toBeUndefined();
    expect(createGame({ ...classic, adventure: true }).magic).toBeUndefined();
    expect(createGame({ story: true, classicMagic: false }).magic).toBeDefined();
    const s = createGame(classic);
    expect(s.story).toBeUndefined();
    expect(s.weather).toBeDefined();
  });

  for (const { id } of HEROES) {
    it(id + ' casts all class spells and the charged ultimate', () => {
      const s = createGame({ ...classic, heroId: id });
      const m = s.magic!;
      s.player.hp = 1;
      const enemy = spawnEnemy(s, 'golem', { x: -80, y: 0 });
      enemy.hp = enemy.maxHp = 1000;
      spellsFor(id).forEach((spell, slot) => {
        m.mana = m.maxMana;
        const events = step(s, { ...idle, spell: slot }, 0);
        expect(events).toContainEqual(expect.objectContaining({ type: 'spell', slot, radius: spell.radius }));
        expect(m.mana).toBe(m.maxMana - spell.cost);
        expect(m.cooldowns[slot]).toBe(spell.cooldown);
        expect(step(s, { ...idle, spell: slot }, 0).some(e => e.type === 'spell')).toBe(false);
      });
      s.charge = 1;
      const mana = m.mana;
      expect(step(s, { ...idle, ultimate: true }, 0)).toContainEqual(
        expect.objectContaining({ type: 'ultimate', hero: id }));
      expect(s.charge).toBe(0);
      expect(m.mana).toBe(mana);
    });
  }

  it('aims both the spell and normal autofire at the nearest visible enemy', () => {
    const s = createGame({ ...classic, view: { w: 400, h: 80 } });
    const cast = { ...idle, spell: 0, attack: { x: 1, y: 0 }, autoFire: false };
    spawnEnemy(s, 'slime', { x: 0, y: 60 });
    step(s, cast, 0);
    expect(s.magic!.mana).toBe(s.magic!.maxMana);
    expect(s.projectiles).toHaveLength(0);
    const far = spawnEnemy(s, 'golem', { x: 150, y: 0 });
    const near = spawnEnemy(s, 'golem', { x: -90, y: 0 });
    step(s, cast, 0);
    expect(s.projectiles[0]!.vx).toBeLessThan(0);
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(far.hp).toBe(far.maxHp);
  });

  it('uses hero rank, equipped gear and active runes, then regenerates mana', () => {
    const heroProgress = createHeroProgress();
    heroProgress.mage.xp = xpForLevel(1) + xpForLevel(2);
    const inventory = equip(parseInventory('{"owned":["thorn"]}'), 'mage', 'thorn');
    const s = createGame({ ...classic, heroProgress, inventory });
    const m = s.magic!;
    expect(m.maxMana).toBe(MAGIC.mana + 2 * MAGIC.perRank);
    Object.assign(m, runeModifiers(['power', 'efficiency'], s.heroRank!));
    expect(s.stats.damage).toBeGreaterThan(STATS_START.damage);
    s.stats.critChance = 0;
    const target = spawnEnemy(s, 'golem', { x: 100, y: 0 });
    const [shot, frost] = spellsFor('mage');
    step(s, { ...idle, spell: 0 }, 0);
    expect(target.maxHp - target.hp).toBeCloseTo(s.stats.damage * shot.power * RUNE_POWER);
    step(s, { ...idle, spell: 1 }, 0);
    const remaining = m.maxMana - shot.cost - Math.ceil(frost.cost * RUNE_EFFICIENCY);
    expect(m.mana).toBe(remaining);
    step(s, idle, .05);
    expect(m.mana).toBeCloseTo(remaining + .05 * MAGIC.regen);
    expect(m.cooldowns[0]).toBeCloseTo(shot.cooldown - .05);
  });
});
