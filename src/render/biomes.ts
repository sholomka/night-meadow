import type { ChapterId } from '../core/campaign';

/**
 * Облик глав кампании: Поляна, Топь, Руины, Ледяные пики. Только цвета и плотности для рендерера —
 * баланс и правила глав живут в src/core. Яркость земли у всех глав близка к поляне,
 * чтобы враги читались одинаково хорошо (проверяется в тестах).
 */
import { GROUND, HORROR } from './horror';



export interface Biome {
  id: ChapterId;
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
  /** Тонировка света всей сцены (режим 'soft-light') и её сила. */
  tint: string;
  tintAlpha: number;
  /** Погода над локацией: частицы хранит и рисует рендерер (weather.ts). */
  weather: WeatherKind;
}

/** Светлячки над травой, дождь над топью, пепел с искрами в руинах, метель в горах. */
export type WeatherKind = 'fireflies' | 'rain' | 'ash' | 'snow';

export const BIOMES: Record<ChapterId, Biome> = {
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
    tint: '#6f88a8',
    tintAlpha: 0.12,
    weather: 'fireflies',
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
    tint: '#4f9a6a',
    tintAlpha: 0.22,
    weather: 'rain',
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
    tint: '#b0603a',
    tintAlpha: 0.2,
    weather: 'ash',
  },
  // Ледяные пики: синеватый наст, позёмка быстро несётся по ветру, холодный голубой свет.
  peaks: {
    id: 'peaks',
    ground: '#141c27',
    fog: '#d4e4f4',
    fogDensity: 0.95,
    fogDrift: 26,
    wisp: '#8fd0ff',
    wispCore: '#f2f8ff',
    wispRarity: 31,
    night: '6, 10, 18',
    tint: '#8ec4ff',
    tintAlpha: 0.24,
    weather: 'snow',
  },
};

/** Приводит произвольное значение chapterId к известному облику; по умолчанию — поляна. */
export function chapterLook(id: unknown): ChapterId {
  return id === 'marsh' || id === 'ruins' || id === 'peaks' ? id : 'meadow';
}
