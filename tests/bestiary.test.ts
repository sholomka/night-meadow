import { describe, expect, it } from 'vitest';
import { creature } from '../src/render/three/bestiary';

const kinds = ['slime','rotcap','bat','gargoyle','ghost','wraith','lurker','golem','iceGolem'] as const;

describe.each(kinds)('%s', (kind) => {
  const { vertices, indices, bones, pose } = creature(kind);
  const stride = 14;
  const count = vertices.length / stride;
  const range = (n: number) => n >= 0 && n <= 1;
  const joint = (n: number) => Number.isInteger(n) && n >= 0 && n < bones.length;

  it('fits the local scale and packs valid skin and material attributes', () => {
    expect(vertices).toBeInstanceOf(Float32Array);
    expect(Number.isInteger(count)).toBe(true);
    expect(vertices.every(Number.isFinite)).toBe(true);
    let floor = Infinity, height = 0, radius = 0;
    const blends = new Set<number>();
    for (let i = 0; i < vertices.length; i += stride) {
      const [x, y, z, nx, ny, nz, u, v, material, tint, glow, a, b, weight] =
        vertices.subarray(i, i + stride) as unknown as [
          number, number, number, number, number, number, number,
          number, number, number, number, number, number, number,
        ];
      floor = Math.min(floor, y);
      height = Math.max(height, y);
      radius = Math.max(radius, Math.hypot(x, z));
      if (Math.abs(Math.hypot(nx, ny, nz) - 1) > 1e-5 ||
          ![u, v, glow, weight].every(range) || !joint(a) || !joint(b) ||
          !Number.isInteger(material) || material < 0 || material > 7 ||
          !Number.isInteger(tint) || tint < 0 || tint > 0xffffff) {
        throw new Error('Invalid creature vertex ' + i / stride);
      }
      if (weight > 0 && weight < 1) {
        if (bones[b]!.parent !== a) throw new Error('Unrelated joint pair');
        blends.add(b);
      }
    }
    expect(blends.size).toBeGreaterThanOrEqual(1);
    expect(floor).toBe(0);
    expect(height).toBeGreaterThan(15);
    expect(radius).toBeGreaterThan(8);
  });

  it('has outward winding and nondegenerate UVs throughout the mesh', () => {
    expect(indices).toBeInstanceOf(Uint16Array);
    expect(indices.length % 3).toBe(0);
    expect(indices.length / 3).toBeGreaterThanOrEqual(450);
    expect(indices.length / 3).toBeLessThanOrEqual(1000);
    expect(indices.every(i => i < count)).toBe(true);
    let volume = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i]! * stride, b = indices[i + 1]! * stride, c = indices[i + 2]! * stride;
      const ab = (k: number) => vertices[b + k]! - vertices[a + k]!;
      const ac = (k: number) => vertices[c + k]! - vertices[a + k]!;
      let alignment = 0;
      for (let k = 0; k < 3; k++) {
        const j = (k + 1) % 3, l = (k + 2) % 3;
        const normal = ab(j) * ac(l) - ab(l) * ac(j);
        alignment += normal * (vertices[a + k + 3]! + vertices[b + k + 3]! + vertices[c + k + 3]!);
        volume += normal * vertices[a + k]! / 6;
      }
      if (alignment <= 0 || ab(6) * ac(7) === ab(7) * ac(6)) {
        throw new Error('Invalid creature triangle ' + i / 3);
      }
    }
    expect(volume).toBeGreaterThan(0);
  });

  it('animates an ordered skeleton with breathing, periodic gait and a separate strike', () => {
    expect(bones.length).toBeLessThanOrEqual(12);
    bones.forEach(({ parent, x, y, z }, i) => {
      expect([x, y, z].every(Number.isFinite)).toBe(true);
      expect(i === 0 ? parent === -1 : joint(parent) && parent < i).toBe(true);
    });
    const idle = pose(0, 0, 0, 0);
    expect(idle).toBeInstanceOf(Float32Array);
    expect(idle.length).toBe(bones.length * 3);
    expect(pose(0, 1, 0, 0)).toEqual(idle);
    expect(pose(1, 0, 0, 0)).not.toEqual(idle);
    const stridePose = pose(0, 1, 1, 0);
    expect(stridePose).not.toEqual(pose(0, 1 + Math.PI, 1, 0));
    expect(stridePose).toEqual(pose(0, 1 + 2 * Math.PI, 1, 0));
    expect(pose(0, 0, 0, 1)).not.toEqual(idle);
    expect(pose(1, 2, 1, 1).every(Number.isFinite)).toBe(true);
  });
});
