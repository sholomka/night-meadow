import { expect, it } from 'vitest';
import { sovereign } from '../src/render/three/sovereign';
import { HERO_TIERS } from '../src/render/hero-tiers';

it('keeps facial geometry, UVs and animated joints valid across hero tiers', () => {
  for (const { index } of HERO_TIERS) {
    const model = sovereign(index);
    const v = model.vertices;
    expect(v.every(Number.isFinite)).toBe(true);
    expect(model.bones.length).toBeLessThanOrEqual(30);
    expect(model.indices.every(i => i < v.length / 14)).toBe(true);
    const weights = new Set<number>();
    let valid = true;
    for (let n = 0; n < v.length; n += 14) {
      if (v[n + 8] !== 8) continue;
      const u = v[n + 6]!, t = v[n + 7]!;
      valid &&= u >= 0 && u <= 1 && t >= 0 && t <= 1;
      if (v[n + 13]! > 0) weights.add(v[n + 12]!);
    }
    expect(valid).toBe(true);
    expect(weights.size).toBe(1);
    const [joint] = weights;
    const smile = (time:number) => model.pose(time,0,0,0)[3 * joint!]!;
    expect(smile(1)).toBeLessThan(smile(3));
  }
});
