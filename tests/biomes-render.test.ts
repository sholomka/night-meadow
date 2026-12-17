import { describe, expect, it } from 'vitest';
import { BIOMES, chapterLook } from '../src/render/biomes';
import { HERO_LIGHT, heroLightAt, heroLook } from '../src/render/hero';
import { GROUND, luma, seenLuma } from '../src/render/horror';
import { bakeStageTerrain } from '../src/render/stage-terrain';
import { levelsOf, type Stage } from '../src/core/levels';
import { HEROES, type ChapterId } from '../src/core/campaign';

// Записываем геометрию в мировых координатах без браузера и растеризации.
function terrainCommands(chapter: ChapterId, stage: Stage, left: number) {
  const commands: unknown[] = [];
  const context = new Proxy({}, {
    get: (_, method) => (...values: unknown[]) => {
      commands.push([method, ...values]);
      return { addColorStop: () => {} };
    },
  }) as CanvasRenderingContext2D;
  bakeStageTerrain(context, chapter, stage, left, 0, 384);
  return commands;
}

describe('земля этапов кампании', () => {
  for (const { id } of Object.values(BIOMES)) {
    it(`${id}: три разных участка у старта, вдали от логова сохраняется второй этап`, () => {
      const plans = levelsOf(id).map(level => terrainCommands(id, level.stage, 0));
      expect(new Set(plans.map(plan => JSON.stringify(plan))).size).toBe(3);
      for (const x of [-1536, 1536]) {
        expect(terrainCommands(id, 3, x)).toEqual(terrainCommands(id, 2, x));
      }
    });
  }
});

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
    expect(new Set(Object.values(HERO_LIGHT)).size).toBe(HEROES.length);
    for (const { id: look } of HEROES) {
      for (const facing of [1, -1] as const) {
        const p = heroLightAt(look, 100, 100, facing);
        expect(Math.sign(p.x - 100)).toBe(look === 'sovereign' ? -1 : facing);
        expect(Math.hypot(p.x - 100, p.y - 100)).toBeLessThan(30);
      }
    }
  });
});
