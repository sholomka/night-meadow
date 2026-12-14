import { describe, expect, it } from 'vitest';
import { terrainPixels } from '../src/render/three/terrain';

describe('terrainPixels', () => {
  it('packs three reproducible RGBA layers at arbitrary positive integer sizes', () => {
    const data = terrainPixels(97);
    expect(data).toBeInstanceOf(Uint8Array);
    expect(data.length).toBe(3 * 97 * 97 * 4);
    const repeat = terrainPixels(97);
    expect(data.every((v, i) => v === repeat[i])).toBe(true);
    for (const size of [0, -1, 1.5, NaN]) expect(() => terrainPixels(size)).toThrow(RangeError);
  });

  it('keeps modulation neutral and preserves distinct relief for grass, mud and stone', () => {
    const data = terrainPixels();
    const count = 256 * 256;
    expect(data.length).toBe(3 * count * 4);
    const heights = [];
    for (let layer = 0; layer < 3; layer++) {
      let light = 0, height = 0, contrast = 0, relief = 0, tinted = 0;
      for (let i = 0; i < count; i++) {
        const p = 4 * (layer * count + i);
        const value = data[p]!, h = data[p + 3]!;
        if (value !== data[p + 1] || value !== data[p + 2]) tinted++;
        light += value;
        height += h;
        contrast += (value - 128) ** 2;
        relief += h * h;
      }
      expect(tinted).toBe(0);
      expect(Math.abs(light / count - 128)).toBeLessThan(1);
      expect(contrast / count).toBeGreaterThan(10 ** 2);
      expect(relief / count - (height / count) ** 2).toBeGreaterThan(10 ** 2);
      heights.push(height / count);
    }
    const [grass, mud, stone] = heights;
    expect(mud).toBeLessThan(grass!);
    expect(stone).toBeGreaterThan(grass!);
  });

  it('has no sharp jump in light or height across either repeat boundary', () => {
    const size = 256;
    const data = terrainPixels(size);
    // Сравниваем соседние тексели через шов с обычными соседями внутри плитки.
    for (let layer = 0; layer < 3; layer++) {
      for (const channel of [0, 3]) {
        for (const step of [1, size]) {
          let seam = 0, interior = 0;
          for (let i = 0; i < size * size; i++) {
            const p = (layer * size * size + i) * 4 + channel;
            if (Math.floor(i / step) % size === size - 1) {
              seam += Math.abs(data[p]! - data[p - 4 * step * (size - 1)]!);
            } else {
              interior += Math.abs(data[p]! - data[p + 4 * step]!);
            }
          }
          expect(seam * (size - 1)).toBeLessThan(interior * 1.5);
        }
      }
    }
  });
});
