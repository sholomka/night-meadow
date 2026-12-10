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
