import { describe, expect, it } from 'vitest';
import {
  CREATURE_TONES, GROUND, HEARTBEAT_HZ, NIGHT_PROFILE, heartbeat, horrorTone, lowHealthIntensity, luma as lumaOf,
  nightAlpha, seenLuma, smoothstep, twitchOffset, watcherAlpha,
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

describe('читаемость врагов в ночи', () => {
  /** Радиус света: портрет телефона 428×926 и окно 960×600 (см. Renderer.lightRadius). */
  const RADII = [320, 450];

  it('вокруг мага светло, тьма сгущается плавно и не доходит до черноты', () => {
    for (const r of RADII) {
      expect(nightAlpha(0, r)).toBe(0);
      expect(nightAlpha(r * NIGHT_PROFILE.clear, r)).toBe(0);
      // В пределах трети радиуса мир почти не затемнён.
      expect(nightAlpha(r / 3, r)).toBeLessThan(0.02);
      let prev = 0;
      for (let d = 0; d <= r * 1.5; d += 5) {
        const a = nightAlpha(d, r);
        expect(a).toBeGreaterThanOrEqual(prev);
        expect(a).toBeLessThanOrEqual(0.8);
        prev = a;
      }
      expect(nightAlpha(r * 2, r)).toBeCloseTo(NIGHT_PROFILE.max);
      expect(nightAlpha(r * 2, r, 1)).toBeLessThan(0.2);
    }
    // Было до 94%: теперь самая густая тьма заметно прозрачнее.
    expect(NIGHT_PROFILE.max).toBeLessThanOrEqual(0.8);
  });

  it('тело врага в 250 px от мага заметно светлее земли', () => {
    for (const r of RADII) {
      const ground = seenLuma(GROUND, 250, r);
      for (const [kind, tone] of Object.entries(CREATURE_TONES)) {
        const body = seenLuma(tone.body, 250, r, tone.opacity);
        expect(body - ground, `${kind} при радиусе ${r}`).toBeGreaterThan(20);
      }
    }
  });

  it('у каждого вида свой цвет, обводка светлее тела', () => {
    const entries = Object.entries(CREATURE_TONES);
    for (const [kind, tone] of entries) {
      expect(lumaOf(tone.rim) - lumaOf(tone.body), kind).toBeGreaterThan(40);
    }
    // Попарно цвета тел различаются: толпу можно разобрать по цвету.
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [a, b] = [rgb(entries[i]![1].body), rgb(entries[j]![1].body)];
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(dist, `${entries[i]![0]} и ${entries[j]![0]}`).toBeGreaterThan(30);
      }
    }
    // Характерные оттенки: слизень зеленее всех, мышь лиловая, призрак голубой.
    const [sr, sg, sb] = rgb(CREATURE_TONES.slime.body);
    expect(sg).toBeGreaterThan(Math.max(sr, sb));
    const [br, bg, bb] = rgb(CREATURE_TONES.bat.body);
    expect(bb).toBeGreaterThan(bg); expect(br).toBeGreaterThan(bg);
    const [gr, , gb] = rgb(CREATURE_TONES.ghost.body);
    expect(gb).toBeGreaterThan(gr);
    expect(CREATURE_TONES.ghost.opacity).toBeLessThan(1);
  });
});
