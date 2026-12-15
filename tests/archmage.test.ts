import { describe, expect, it } from 'vitest';
import { archmage } from '../src/render/three/archmage';

describe('archmage', () => {
  it('keeps the grip and crystal rig aligned through every upgrade', () => {
    const base = archmage(0);
    expect(base.bones.slice(16)).toEqual([
      { parent: 14, x: 16, y: 32, z: 9 },
      { parent: 16, x: 16, y: 60, z: 9 },
    ]);
    for (const tier of [1,2,3,4]) {
      const upgraded = archmage(tier);
      expect(upgraded.bones).toEqual(base.bones);
      expect(upgraded.pose(.7,1.4,1,1)).toEqual(base.pose(.7,1.4,1,1));
    }
  });

  it.each([0,1,2,3,4])('packs a skinnable mesh with outward winding at tier %i', tier => {
    const model = archmage(tier);
    const { vertices: v, indices, bones } = model;
    expect(Object.keys(model).sort()).toEqual(['bones','indices','pose','vertices']);
    expect(v).toBeInstanceOf(Float32Array);
    expect(indices).toBeInstanceOf(Uint16Array);
    expect(v.length % 14).toBe(0);
    expect(indices.length % 3).toBe(0);
    expect(indices.length / 3).toBeLessThan(10000);
    expect(bones.length).toBeLessThanOrEqual(30);
    expect(bones.every(({parent,x,y,z},i) =>
      Number.isInteger(parent) && parent >= -1 && parent < i && [x,y,z].every(Number.isFinite))).toBe(true);
    expect(v.every(Number.isFinite)).toBe(true);
    expect(indices.every(index => index < v.length/14)).toBe(true);

    const unit = (x: number) => x>=0 && x<=1;
    const id = (x: number, limit: number) => Number.isInteger(x) && x>=0 && x<limit;
    const blended = new Set<number>();
    let crystal = false;
    for (let i=0; i<v.length; i+=14) {
      const length = Math.hypot(v[i+3]!,v[i+4]!,v[i+5]!);
      const a=v[i+11]!, b=v[i+12]!, w=v[i+13]!;
      if (Math.abs(length-1)>1e-5 || !unit(v[i+6]!) || !unit(v[i+7]!) ||
        !id(v[i+8]!,8) || !id(v[i+9]!,0x1000000) || !unit(v[i+10]!) ||
        !id(a,bones.length) || !id(b,bones.length) || !unit(w)) {
        throw new Error(`Invalid vertex ${i/14}`);
      }
      if (a!==b && w>0 && w<1) blended.add(b);
      if (v[i+8]===7 && v[i]!>15 && v[i+1]!>55 && v[i+10]!>.5) crystal=true;
    }
    expect(blended.size).toBeGreaterThanOrEqual(6);
    expect(crystal).toBe(true);

    // Сравниваем направление обхода с усреднённой нормалью вершин.
    for (let i=0;i<indices.length;i+=3) {
      const a=indices[i]!*14, b=indices[i+1]!*14, c=indices[i+2]!*14;
      const x=v[b]!-v[a]!, y=v[b+1]!-v[a+1]!, z=v[b+2]!-v[a+2]!;
      const r=v[c]!-v[a]!, s=v[c+1]!-v[a+1]!, t=v[c+2]!-v[a+2]!;
      const n = (k: number) => v[a+k]!+v[b+k]!+v[c+k]!;
      const dot = (y*t-z*s)*n(3)+(z*r-x*t)*n(4)+(x*s-y*r)*n(5);
      if (!(dot>0)) throw new Error(`Inverted or flat triangle ${i/3}`);
    }
  });

  it('separates idle, gait and cast and keeps poses deterministic', () => {
    const { pose, bones } = archmage(0);
    const idle = pose(1,0,0,0);
    expect(idle).toBeInstanceOf(Float32Array);
    expect(idle.length).toBe(3*bones.length);
    expect(idle.every(Number.isFinite)).toBe(true);
    expect(pose(1,2,0,0).every((angle,i) => angle===idle[i])).toBe(true);
    expect(pose(2,0,0,0)).not.toEqual(idle);
    const stride = pose(1,Math.PI/2,1,0);
    expect(stride).not.toEqual(idle);
    expect(pose(1,-Math.PI/2,1,0)).not.toEqual(stride);
    expect(pose(1,Math.PI/2,1,1)).not.toEqual(stride);
    expect(pose(1,0,0,0)).toEqual(idle);
  });
});
