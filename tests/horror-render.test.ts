import { describe, expect, it } from 'vitest';
import {
  HEARTBEAT_HZ, heartbeat, horrorTone, lowHealthIntensity, smoothstep, twitchOffset, watcherAlpha,
} from '../src/render/horror';
import { rgb } from '../src/render/sprites';

const saturation = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return Math.max(r, g, b) - Math.min(r, g, b);
};
const luma = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return r * 0.3 + g * 0.59 + b * 0.11;
};

describe('жуткая графика: чистые помощники', () => {
  it('холодный тон обесцвечивает и затемняет цвет врага', () => {
    for (const color of ['#7bd35b', '#a77be0', '#8d9aa3', '#caa23e']) {
      const tone = horrorTone(color);
      expect(tone).toMatch(/^#[0-9a-f]{6}$/);
      expect(saturation(tone)).toBeLessThan(saturation(color));
      expect(luma(tone)).toBeLessThan(luma(color));
    }
    expect(luma(horrorTone('#000000'))).toBeLessThan(2);
  });

  it('эффекты низкого здоровья нарастают по мере падения HP', () => {
    expect(lowHealthIntensity(100, 100)).toBe(0);
    expect(lowHealthIntensity(50, 100)).toBe(0);
    expect(lowHealthIntensity(10, 100)).toBe(1);
    expect(lowHealthIntensity(0, 100)).toBe(1);
    expect(lowHealthIntensity(5, 0)).toBe(0);
    let prev = -1;
    for (let hp = 60; hp >= 0; hp -= 2) {
      const k = lowHealthIntensity(hp, 100);
      expect(k).toBeGreaterThanOrEqual(prev);
      prev = k;
    }
  });

  it('сердцебиение медленное и плавное: не стробоскоп', () => {
    expect(HEARTBEAT_HZ).toBeLessThan(3);
    const dt = 1 / 240;
    let peaks = 0;
    let prev = heartbeat(0);
    let rising = false;
    for (let t = dt; t < 10; t += dt) {
      const v = heartbeat(t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      // Плавность: за 1/240 с яркость рамки меняется не больше чем на 6%.
      expect(Math.abs(v - prev)).toBeLessThan(0.06);
      if (v > prev) rising = true;
      else if (rising && v < prev) { if (prev > 0.5) peaks++; rising = false; }
      prev = v;
    }
    // Сильные пики не чаще 3 раз в секунду.
    expect(peaks / 10).toBeLessThan(3);
    expect(peaks).toBeGreaterThan(5);
  });

  it('враги дёргаются изредка и всего на пару пикселей', () => {
    let still = 0, total = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      for (const phase of [0, 1.7, 4.2]) {
        const o = twitchOffset(t, phase, 2);
        expect(Math.abs(o.x)).toBeLessThanOrEqual(2);
        expect(Math.abs(o.y)).toBeLessThanOrEqual(2);
        if (o.x === 0 && o.y === 0) still++;
        total++;
      }
    }
    expect(still / total).toBeGreaterThan(0.9);
    expect(still).toBeLessThan(total);
  });

  it('глаза наблюдателей гаснут рядом с магом и к рассвету', () => {
    // Ищем момент, когда глаза открыты вдали.
    let open = -1;
    for (let t = 0; t < 30; t += 0.05) if (watcherAlpha(t, 3, 1000, 150, 0) > 0.9) { open = t; break; }
    expect(open).toBeGreaterThanOrEqual(0);
    expect(watcherAlpha(open, 3, 100, 150, 0)).toBe(0);
    expect(watcherAlpha(open, 3, 1000, 150, 1)).toBe(0);
    for (let t = 0; t < 30; t += 0.1) {
      const a = watcherAlpha(t, 7, 1000, 150, 0);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
    }
  });

  it('smoothstep ограничен и монотонен', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
    // Обратный порядок границ — убывающая ступенька.
    expect(smoothstep(1, 0, 0)).toBe(1);
  });
});
