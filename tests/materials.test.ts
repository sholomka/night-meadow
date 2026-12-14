import { describe, expect, it } from 'vitest';
import { materialLayers } from '../src/render/three/materials';

const size = 128;
const stride = size * size * 4;
const data = materialLayers(size);

describe('materialLayers', () => {
  it('packs eight deterministic RGBA8 slices at the requested resolution', () => {
    for (const n of [1, 37, size]) {
      const bytes = n === size ? data : materialLayers(n);
      expect(bytes).toBeInstanceOf(Uint8Array);
      expect(bytes.length).toBe(8 * n * n * 4);
      const repeat = materialLayers(n);
      expect(bytes.every((value, i) => value === repeat[i])).toBe(true);
    }
  });

  const layers = [
    ['cloth', 190, 235], ['metal', 55, 90], ['skin', 140, 165], ['fur', 105, 135],
    ['leather', 140, 170], ['bone', 155, 185], ['scales', 85, 115], ['crystal', 25, 55],
  ] as const;

  layers.forEach(([name, low, high], layer) => {
    const bytes = data.subarray(layer * stride, (layer + 1) * stride);

    it(`preserves base color and varied roughness for ${name} in slice ${layer}`, () => {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        let squares = 0;
        for (let i = c; i < bytes.length; i += 4) {
          const value = bytes[i]!;
          sum += value;
          squares += value * value;
        }
        const mean = sum / (size * size);
        expect(mean).toBeGreaterThan(c === 3 ? low : 194);
        expect(mean).toBeLessThan(c === 3 ? high : 214);
        expect(squares / (size * size) - mean * mean).toBeGreaterThan(16);
      }
    });

    it(`keeps ${name} detail at mip level 3 and wraps without a visible jump`, () => {
      const mip = new Float64Array(16 * 16);
      let horizontal = 0, vertical = 0, wrapX = 0, wrapY = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4 + 1;
          const value = bytes[i]!;
          const block = Math.floor(y / 8) * 16 + Math.floor(x / 8);
          mip[block] = mip[block]! + value / 64;
          // Центры крайних пикселей разделяет один шаг сетки.
          if (x) horizontal += Math.abs(value - bytes[i - 4]!);
          else wrapX += Math.abs(value - bytes[i + (size - 1) * 4]!);
          if (y) vertical += Math.abs(value - bytes[i - size * 4]!);
          else wrapY += Math.abs(value - bytes[i + (size - 1) * size * 4]!);
        }
      }
      expect(Math.max(...mip) - Math.min(...mip)).toBeGreaterThan(15);
      expect(wrapX).toBeLessThan(2 * horizontal / (size - 1));
      expect(wrapY).toBeLessThan(2 * vertical / (size - 1));
    });
  });
});
