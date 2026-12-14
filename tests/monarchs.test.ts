import { describe, expect, it } from 'vitest';
import { skinMatrices } from '../src/render/three/skeleton';
import { monarch } from '../src/render/three/monarchs';

describe.each(['meadow-1','meadow-2','marsh-1','marsh-2','ruins-1','ruins-2','peaks-1','peaks-2'] as const)('%s monarch', id => {
  const { vertices, indices, bones, pose } = monarch(id);
  const stride = 14;
  const count = vertices.length / stride;
  const range = (n: number) => n >= 0 && n <= 1;
  const joint = (n: number) => Number.isInteger(n) && n >= 0 && n < bones.length;

  it('fits the boss footprint and packs valid skin and material attributes', () => {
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
        throw new Error('Invalid monarch vertex ' + i / stride);
      }
      if (weight > 0 && weight < 1) {
        if (bones[b]!.parent !== a) throw new Error('Unrelated joint pair');
        blends.add(b);
      }
    }
    expect(blends.size).toBeGreaterThanOrEqual(10);
    expect(floor).toBe(0);
    expect(Math.abs(height - 23)).toBeLessThan(1);
    expect(radius).toBeGreaterThan(9);
    expect(radius).toBeLessThanOrEqual(10);
  });

  it('has outward winding and nondegenerate UVs throughout the mesh', () => {
    expect(indices).toBeInstanceOf(Uint16Array);
    expect(indices.length % 3).toBe(0);
    expect(indices.length / 3).toBeLessThanOrEqual(8000);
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
        throw new Error('Invalid monarch triangle ' + i / 3);
      }
    }
    expect(volume).toBeGreaterThan(0);
  });

  it('animates an ordered skeleton with breathing, periodic gait and a separate shot', () => {
    expect(bones.length).toBeLessThanOrEqual(30);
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
    const shot = pose(0, 0, 0, 1);
    expect(shot).not.toEqual(idle);
    expect(pose(0, 0, 0, .5)).not.toEqual(shot);
    expect(pose(1, 2, 1, 1).every(Number.isFinite)).toBe(true);
  });

  it('keeps the feet or robe on the ground through the attack and gait', () => {
    const matrices = new Float32Array(bones.length * 16);
    for (let frame = 0; frame < 16; frame++) {
      const t = frame * Math.PI / 8;
      skinMatrices(bones, pose(t, t, 1, frame % 2), matrices);
      let floor = Infinity;
      for (let i = 0; i < vertices.length; i += stride) {
        const y = (j: number) => matrices[j+1]! * vertices[i]! + matrices[j+5]! * vertices[i+1]! +
          matrices[j+9]! * vertices[i+2]! + matrices[j+13]!;
        const weight = vertices[i+13]!;
        floor = Math.min(floor, (1-weight)*y(vertices[i+11]!*16) + weight*y(vertices[i+12]!*16));
      }
      expect(floor).toBeGreaterThan(-.001);
      expect(floor).toBeLessThan(.5);
    }
  });
});
