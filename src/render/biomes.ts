/**
 * Облик глав кампании: Поляна, Топь, Руины. Только цвета и плотности для рендерера —
 * баланс и правила глав живут в src/core. Яркость земли у всех глав близка к поляне,
 * чтобы враги читались одинаково хорошо (проверяется в тестах).
 */
import { GROUND, HORROR } from './horror';

/** Глава в отрисовке; повторяет ChapterId из src/core/campaign.ts. */
export type ChapterLook = 'meadow' | 'marsh' | 'ruins';

export interface Biome {
  id: ChapterLook;
  /** Основной цвет земли. */
  ground: string;
  /** Цвет стелющегося тумана. */
  fog: string;
  /** Плотность тумана относительно поляны. */
  fogDensity: number;
  /** Скорость сноса тумана, мировых пикселей в секунду. */
  fogDrift: number;
  /** Ореол блуждающих огоньков и их ядро. */
  wisp: string;
  wispCore: string;
  /** Как часто встречаются огоньки: один на столько тайлов (меньше — чаще). */
  wispRarity: number;
  /** Цвет ночной тьмы, «r, g, b». */
  night: string;
}

export const BIOMES: Record<ChapterLook, Biome> = {
  meadow: {
    id: 'meadow',
    ground: GROUND,
    fog: HORROR.moon,
    fogDensity: 1,
    fogDrift: 6,
    wisp: HORROR.moon,
    wispCore: '#dfe9f2',
    wispRarity: 23,
    night: '5, 6, 10',
  },
  marsh: {
    id: 'marsh',
    ground: '#101b19',
    fog: '#86a898',
    fogDensity: 1.35,
    fogDrift: 3,
    wisp: '#7fc79a',
    wispCore: '#e2f7d8',
    wispRarity: 15,
    night: '3, 8, 7',
  },
  ruins: {
    id: 'ruins',
    ground: '#18171d',
    fog: '#a29ab8',
    fogDensity: 0.8,
    fogDrift: 9,
    wisp: '#a48fe0',
    wispCore: '#efe6ff',
    wispRarity: 29,
    night: '7, 5, 11',
  },
};

/** Приводит произвольное значение chapterId к известному облику; по умолчанию — поляна. */
export function chapterLook(id: unknown): ChapterLook {
  return id === 'marsh' || id === 'ruins' ? id : 'meadow';
}
