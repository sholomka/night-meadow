import { describe, expect, it } from 'vitest';
import { BIOMES, chapterLook } from '../src/render/biomes';
import { HERO_LIGHT, heroLightAt, heroLook } from '../src/render/hero';
import { GROUND, luma, seenLuma } from '../src/render/horror';

describe('облик глав и героев', () => {
  it('неизвестная глава и герой рисуются как Поляна и Маг', () => {
    expect(chapterLook(undefined)).toBe('meadow');
    expect(chapterLook('marsh')).toBe('marsh');
    expect(chapterLook('ruins')).toBe('ruins');
    expect(chapterLook('peaks')).toBe('peaks');
    expect(chapterLook('lava')).toBe('meadow');
    expect(heroLook(undefined)).toBe('mage');
    expect(heroLook('warden')).toBe('warden');
    expect(heroLook('seer')).toBe('seer');
  });

  it('Поляна сохраняет прежнюю палитру', () => {
    expect(BIOMES.meadow.ground).toBe(GROUND);
    expect(BIOMES.meadow.night).toBe('5, 6, 10');
    expect(BIOMES.meadow.fogDensity).toBe(1);
  });

  it('у каждой главы своя палитра, а земля не темнее и не светлее поляны заметно', () => {
    const grounds = new Set(Object.values(BIOMES).map((b) => b.ground));
    const wisps = new Set(Object.values(BIOMES).map((b) => b.wisp));
    expect(grounds.size).toBe(Object.keys(BIOMES).length);
    expect(wisps.size).toBe(Object.keys(BIOMES).length);
    for (const b of Object.values(BIOMES)) {
      expect(Math.abs(luma(b.ground) - luma(GROUND))).toBeLessThan(4);
      // Враг средней яркости на краю света всё ещё отличим от земли главы.
      expect(seenLuma('#7bd35b', 250, 500, 1, b.ground) - seenLuma(b.ground, 250, 500)).toBeGreaterThan(8);
    }
  });

  it('огонёк каждого героя своего цвета и рядом с фигурой', () => {
    expect(new Set(Object.values(HERO_LIGHT)).size).toBe(3);
    for (const look of ['mage', 'warden', 'seer'] as const) {
      for (const facing of [1, -1] as const) {
        const p = heroLightAt(look, 100, 100, facing);
        expect(Math.sign(p.x - 100)).toBe(facing);
        expect(Math.hypot(p.x - 100, p.y - 100)).toBeLessThan(30);
      }
    }
  });
});
