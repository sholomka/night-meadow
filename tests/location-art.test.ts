import { describe, expect, it } from 'vitest';
import { CHAPTERS, type ChapterId } from '../src/core/campaign';
import { BOSS_NAMES, CHAPTER_ENEMIES, ENEMIES } from '../src/core/config';
import { createGame } from '../src/core/game';
import { updateEnemies } from '../src/core/systems/enemies';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { EnemyKind } from '../src/core/types';
import { BIOMES, chapterLook } from '../src/render/biomes';
import { BOSS_LOOKS } from '../src/render/bosses';
import { hasOwnLook } from '../src/render/creatures';
import { CREATURE_TONES, luma, seenLuma } from '../src/render/horror';
import { WEATHER_COUNTS, gustStrength, windAt } from '../src/render/weather';

const chapterIds = CHAPTERS.map((c) => c.id) as ChapterId[];
const BASE_KINDS: EnemyKind[] = ['slime', 'bat', 'golem', 'ghost', 'boss'];
const localKinds = chapterIds.flatMap((id) => [...CHAPTER_ENEMIES[id]]);

describe('облик локаций', () => {
  it('Frost Peaks — своя локация, а не поляна', () => {
    expect(chapterLook('peaks')).toBe('peaks');
    expect(BIOMES.peaks.weather).toBe('snow');
  });

  it('у каждой локации своя погода, тонировка света и цвет тьмы', () => {
    for (const field of ['weather', 'tint', 'night', 'fog'] as const) {
      expect(new Set(chapterIds.map((id) => BIOMES[id][field])).size, field).toBe(chapterIds.length);
    }
    for (const id of chapterIds) {
      expect(BIOMES[id].tintAlpha).toBeGreaterThan(0);
      // Тонировка мягкая: не заливает кадр цветом.
      expect(BIOMES[id].tintAlpha).toBeLessThanOrEqual(0.3);
    }
  });

  it('погода не перегружает кадр: несколько сотен частиц на экран', () => {
    for (const [kind, [main, extra]] of Object.entries(WEATHER_COUNTS)) {
      expect(main + extra, kind).toBeGreaterThan(0);
      expect(main + extra, kind).toBeLessThanOrEqual(400);
    }
  });

  it('метель в горах идёт порывами: есть и затишье, и сильный ветер', () => {
    let calm = Infinity, peak = 0;
    for (let t = 0; t < 120; t += 0.25) {
      const g = gustStrength(t);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      calm = Math.min(calm, g); peak = Math.max(peak, g);
    }
    expect(calm).toBe(0);
    expect(peak).toBeGreaterThan(0.8);
    // В порыв снег летит заметно быстрее, чем в затишье.
    const tCalm = [...Array(480).keys()].map((i) => i / 4).find((t) => gustStrength(t) === 0)!;
    const tGust = [...Array(480).keys()].map((i) => i / 4).find((t) => gustStrength(t) > 0.8)!;
    expect(Math.abs(windAt('snow', tGust).vx)).toBeGreaterThan(Math.abs(windAt('snow', tCalm).vx) * 3);
    // Дождь над топью косой и быстрый, пепел в руинах медленный.
    expect(windAt('rain', 0).vy).toBeGreaterThan(windAt('ash', 0).vy * 10);
  });
});

describe('враги локаций', () => {
  it('у каждой локации есть свои враги, и они не повторяются в других', () => {
    for (const id of chapterIds) expect(CHAPTER_ENEMIES[id].length, id).toBeGreaterThan(0);
    expect(new Set(localKinds).size).toBe(localKinds.length);
    expect(localKinds.length).toBeGreaterThanOrEqual(4);
    expect(localKinds.length).toBeLessThanOrEqual(6);
    for (const kind of localKinds) expect(BASE_KINDS).not.toContain(kind);
  });

  it('каждый новый враг описан в ENEMIES и нарисован своим рисунком', () => {
    for (const kind of localKinds) {
      const def = ENEMIES[kind];
      expect(def, kind).toBeDefined();
      expect(def.hp).toBeGreaterThan(0);
      expect(def.speed).toBeGreaterThan(0);
      expect(def.xp).toBeGreaterThan(0);
      expect(hasOwnLook(kind), kind).toBe(true);
      expect(kind in CREATURE_TONES, kind).toBe(true);
    }
  });

  it('враги читаются на земле каждой локации у края света', () => {
    const tones = CREATURE_TONES as Record<string, { body: string; opacity: number }>;
    for (const id of chapterIds) {
      const ground = BIOMES[id].ground;
      for (const [kind, tone] of Object.entries(tones)) {
        const body = seenLuma(tone.body, 250, 500, tone.opacity, ground);
        expect(body - seenLuma(ground, 250, 500), `${kind} на ${id}`).toBeGreaterThan(20);
      }
    }
    // Земля гор при этом не светлее поляны: снег — декор, а не заливка.
    expect(Math.abs(luma(BIOMES.peaks.ground) - luma(BIOMES.meadow.ground))).toBeLessThan(4);
  });

  it('новые враги идут к герою по общим правилам движения', () => {
    for (const kind of localKinds) {
      const state = createGame({ seed: 3 });
      const enemy = spawnEnemy(state, kind, { x: state.player.x + 220, y: state.player.y });
      const start = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
      for (let i = 0; i < 30; i++) {
        state.time += 1 / 60;
        updateEnemies(state, 1 / 60, []);
      }
      expect(Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y), kind).toBeLessThan(start - 10);
    }
  });

  it('ледяной голем крепче всех обычных врагов, ледяной дух проходит сквозь толпу', () => {
    const regular = (Object.keys(ENEMIES) as EnemyKind[]).filter((k) => k !== 'boss' && k !== 'iceGolem');
    for (const k of regular) expect(ENEMIES.iceGolem.hp).toBeGreaterThan(ENEMIES[k].hp);
    expect(ENEMIES.wraith.ignoresCrowd).toBe(true);
  });
});

describe('боссы локаций', () => {
  it('у босса каждой локации своё имя на баннере', () => {
    expect(BOSS_NAMES).toEqual({
      meadow: 'Meadow Warden',
      marsh: 'Mother of the Bog',
      ruins: 'The Stone King',
      peaks: 'Heart of Winter',
    });
    expect(BOSS_NAMES.meadow).toBe(ENEMIES.boss.name);
  });

  it('у босса каждой локации свой рисунок и цвет свечения', () => {
    for (const field of ['aura', 'eye', 'body', 'draw', 'outline'] as const) {
      expect(new Set(chapterIds.map((id) => BOSS_LOOKS[id][field])).size, field).toBe(chapterIds.length);
    }
    for (const id of chapterIds) {
      const look = BOSS_LOOKS[id];
      expect(look.eyes.length).toBeGreaterThanOrEqual(2);
      // Глаза внутри силуэта босса.
      for (const [x, y] of look.eyes) expect(Math.hypot(x, y)).toBeLessThan(1);
      expect(luma(look.rim) - luma(look.body), id).toBeGreaterThan(40);
    }
  });
});
