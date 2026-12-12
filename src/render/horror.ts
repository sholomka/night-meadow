/**
 * Жуткая ночь: общая палитра и чистые функции для эффектов рендерера
 * (сердцебиение при низком здоровье, подёргивания врагов, глаза во тьме).
 * Без DOM: всё проверяется тестами в Node.
 */

/** Палитра раунда «Хоррор»: общая для графики, интерфейса и звука. */
export const HORROR = {
  void: '#05060a',
  night: '#0b0d14',
  moon: '#9fb3c8',
  bone: '#d9d3c3',
  blood: '#8f1d24',
  bloodBright: '#d3262f',
  /** Тёплый огонёк посоха — единственное тёплое пятно в мире. */
  ember: '#ffa040',
} as const;

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Плавная ступенька 0…1 между a и b. */
export function smoothstep(a: number, b: number, v: number): number {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
}

/**
 * Холодный обесцвеченный тон: цвет врага теряет насыщенность и уходит в темноту.
 * desaturate и darken — доли 0…1.
 */
export function horrorTone(hex: string, desaturate = 0.6, darken = 0.55): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const gray = r * 0.3 + g * 0.59 + b * 0.11;
  // Лёгкий холодный сдвиг: в лунном свете всё отдаёт синевой.
  const mix = (c: number, cold: number) => {
    const d = c + (gray + cold - c) * desaturate;
    return Math.max(0, Math.min(255, Math.round(d * (1 - darken))));
  };
  const out = (mix(r, -6) << 16) | (mix(g, 0) << 8) | mix(b, 10);
  return `#${(out | (1 << 24)).toString(16).slice(1)}`;
}

/**
 * Насколько сильны эффекты низкого здоровья: 0 при половине здоровья и выше,
 * 1 при 10% и ниже. Нарастает плавно.
 */
export function lowHealthIntensity(hp: number, maxHp: number): number {
  if (maxHp <= 0) return 0;
  const ratio = hp / maxHp;
  return smoothstep(0.5, 0.1, ratio);
}

/** Частота ударов сердца, ударов в секунду: медленно, далеко от порога стробоскопа (3 Гц). */
export const HEARTBEAT_HZ = 1.1;

/**
 * Удар сердца «тук-тук»: 0…1, два мягких пика за период. Огибающая гладкая,
 * без резких скачков яркости.
 */
export function heartbeat(t: number, hz = HEARTBEAT_HZ): number {
  const phase = ((t * hz) % 1 + 1) % 1;
  // Расстояние по кругу: на стыке периодов нет скачка.
  const bump = (center: number, width: number) => {
    const raw = Math.abs(phase - center);
    const d = Math.min(raw, 1 - raw) / width;
    return Math.exp(-d * d);
  };
  return clamp01(bump(0.15, 0.09) + bump(0.4, 0.1) * 0.65);
}

/**
 * Редкое подёргивание врага: большую часть времени (0, 0), изредка короткий рывок
 * на пару пикселей. phase — собственная фаза врага, чтобы толпа дёргалась вразнобой.
 */
export function twitchOffset(t: number, phase: number, amplitude = 2): { x: number; y: number } {
  const gate = Math.sin(t * 0.9 + phase * 7.3);
  if (gate < 0.985) return { x: 0, y: 0 };
  const k = (gate - 0.985) / 0.015;
  return {
    x: Math.sin(t * 61 + phase * 13) * amplitude * k,
    y: Math.cos(t * 47 + phase * 5) * amplitude * 0.6 * k,
  };
}

/**
 * Глаза, что следят из темноты: насколько видна пара глаз.
 * Глаза то открываются, то медленно моргают; гаснут, если маг подошёл близко
 * (их никогда не застать на свету) и к рассвету.
 */
export function watcherAlpha(t: number, seed: number, dist: number, lightRadius: number, dawn: number): number {
  const cycle = ((t * 0.07 + seed * 0.618) % 1 + 1) % 1;
  // Открыты треть цикла, плавно открываются и закрываются.
  const open = smoothstep(0, 0.04, cycle) * (1 - smoothstep(0.3, 0.34, cycle));
  // Моргание посреди «дежурства»: короткое, но не резкое.
  const blinkPhase = (cycle - 0.17) / 0.012;
  const blink = 1 - Math.exp(-blinkPhase * blinkPhase);
  const far = smoothstep(lightRadius * 1.2, lightRadius * 1.9, dist);
  return clamp01(open * blink * far * (1 - dawn));
}

/**
 * Тьма вокруг мага: плотность (0…1) на расстоянии dist от него при радиусе света radius.
 * Внутри ~трети радиуса мир виден почти как днём, дальше ночь сгущается, но не до черноты:
 * силуэты врагов различимы и у края света. К рассвету тьма рассеивается.
 */
export const NIGHT_PROFILE = {
  /** До этой доли радиуса тьмы нет совсем. */
  clear: 0.3,
  /** Плотность на 70% радиуса. */
  mid: 0.42,
  /** Самая густая тьма — у края радиуса и дальше. */
  max: 0.8,
} as const;

export function nightAlpha(dist: number, radius: number, dawn = 0): number {
  const d = radius > 0 ? dist / radius : 1;
  const { clear, mid, max } = NIGHT_PROFILE;
  const a = d < 0.7
    ? mid * smoothstep(clear, 0.7, d)
    : mid + (max - mid) * smoothstep(0.7, 1, d);
  return a * (1 - dawn * 0.85);
}

/**
 * Облик врагов в ночи: цвет тела, цвет лунной обводки по контуру и непрозрачность тела.
 * У каждого вида свой цвет, чтобы толпу читали силуэтом и цветом, а не только глазами.
 */
export const CREATURE_TONES = {
  /** Болотная жижа. */
  slime: { body: '#46703a', rim: '#a6d68e', opacity: 1 },
  /** Фиолетово-серые перепонки. */
  bat: { body: '#54476c', rim: '#c2b0ea', opacity: 1 },
  /** Серый могильный камень. */
  golem: { body: '#5d646c', rim: '#b4bec8', opacity: 1 },
  /** Бледно-голубой полупрозрачный саван. */
  ghost: { body: '#a3c0dc', rim: '#d6e8fa', opacity: 0.6 },
  /** Страж: тёмный, но не чёрный, с кровавыми трещинами. */
  boss: { body: '#5a4a4e', rim: '#c9c2d6', opacity: 1 },
  /** Поляна: красно-бурая шляпка ходячей поганки. */
  rotcap: { body: '#8a5040', rim: '#e8c0a8', opacity: 1 },
  /** Топь: тинно-зелёная шкура болотного хищника. */
  lurker: { body: '#2f5a5c', rim: '#9fdcd0', opacity: 1 },
  /** Руины: тёплый песчаник горгульи. */
  gargoyle: { body: '#7a7060', rim: '#e4dccb', opacity: 1 },
  /** Горы: ледяной полупрозрачный дух. */
  wraith: { body: '#8ad8ea', rim: '#e4f6ff', opacity: 0.65 },
  /** Горы: синеватый лёд голема. */
  iceGolem: { body: '#6a90a8', rim: '#cfeaff', opacity: 1 },
} as const;

/** Цвет земли поляны: основа чанка и пятна травы. */
export const GROUND = '#131c1a';

/** Яркость цвета (0…255) по тем же весам, что и обесцвечивание. */
export function luma(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
}

/**
 * Видимая яркость предмета цвета hex на расстоянии dist от мага: тело (с непрозрачностью
 * opacity поверх земли) под слоем тьмы цвета ночи.
 */
export function seenLuma(hex: string, dist: number, radius: number, opacity = 1, ground = GROUND): number {
  const lit = luma(hex) * opacity + luma(ground) * (1 - opacity);
  const a = nightAlpha(dist, radius);
  return lit * (1 - a) + luma(HORROR.void) * a;
}
