import { describe, expect, it } from 'vitest';
import { CreatureSprites } from '../src/render/creatures';
import { hash } from '../src/render/meadow';
import { rgb, rgba, shade } from '../src/render/sprites';

describe('графика поляны', () => {
  it('декор тайла зависит только от его координат', () => {
    expect(hash(3, -7)).toBe(hash(3, -7));
    expect(hash(-120, 45)).toBe(hash(-120, 45));
    // Соседние тайлы получают разный декор.
    const values = new Set<number>();
    for (let x = -5; x < 5; x++) for (let y = -5; y < 5; y++) values.add(hash(x, y));
    expect(values.size).toBe(100);
  });

  it('хеш раскладывает декор равномерно, а не полосами', () => {
    const buckets = [0, 0, 0];
    for (let x = 0; x < 60; x++) for (let y = 0; y < 60; y++) buckets[hash(x, y) % 3]!++;
    for (const count of buckets) expect(count).toBeGreaterThan(1000);
  });

  it('кадр анимации врага всегда в пределах набора и зависит от фазы', () => {
    for (const kind of ['slime', 'bat', 'golem', 'ghost'] as const) {
      for (let t = -3; t < 30; t += 0.37) {
        const frame = CreatureSprites.frameIndex(kind, t, 1.3);
        expect(Number.isInteger(frame)).toBe(true);
        expect(frame).toBeGreaterThanOrEqual(0);
        expect(frame).toBeLessThan(12);
      }
    }
    const frames = new Set([0, 1, 2, 3, 4, 5].map((phase) => CreatureSprites.frameIndex('slime', 10, phase)));
    expect(frames.size).toBeGreaterThan(3);
  });

  it('цветовые помощники осветляют и затемняют', () => {
    expect(rgb('#7bd35b')).toEqual([123, 211, 91]);
    expect(rgba('#ff0000', 0.5)).toBe('rgba(255, 0, 0, 0.5)');
    expect(shade('#808080', 1)).toBe('#ffffff');
    expect(shade('#808080', -1)).toBe('#000000');
    expect(shade('#7bd35b', 0)).toBe('#7bd35b');
  });
});
