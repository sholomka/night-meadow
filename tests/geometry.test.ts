import { describe, expect, it } from 'vitest';
import { mesh } from '../src/render/three/geometry';
import { camera } from '../src/render/three/scene';

describe('3D geometry', () => {
  it('uses radial normals for rounded surfaces and flat cylinder caps', () => {
    const orb=mesh('orb');
    for(let i=0;i<orb.length;i+=6) {
      expect(orb.slice(i+3,i+6)).toEqual(orb.slice(i,i+3));
    }
    const drum=mesh('drum');
    for(let i=0;i<drum.length;i+=6) {
      if(drum[i+4]===0) {
        expect(drum[i+3]).toBeCloseTo(drum[i]!);
        expect(drum[i+5]).toBeCloseTo(drum[i+2]!);
      } else expect(drum[i+4]).toBe(drum[i+1]);
    }
  });
  it('builds a bounded, deterministic canopy with unit normals', () => {
    const leaves=mesh('foliage');
    expect(leaves).toEqual(mesh('foliage'));
    expect(leaves.length%18).toBe(0);
    expect(leaves.length/18).toBeGreaterThan(0);
    expect(leaves.length/18).toBeLessThanOrEqual(400);
    for(let i=0;i<leaves.length;i+=6) {
      expect(Math.hypot(...leaves.subarray(i+3,i+6))).toBeCloseTo(1);
      expect(Math.hypot(...leaves.subarray(i,i+3))).toBeLessThan(1.6);
    }
  });
  for (const shape of ['box', 'rock', 'gem', 'orb', 'drum', 'cone','timber','robe'] as const) {
    it(`${shape} has complete triangles with outward unit normals`, () => {
      const vertices = mesh(shape);
      expect(vertices.length).toBeGreaterThan(0);
      expect(vertices.length % 18).toBe(0);
      for (let i = 0; i < vertices.length; i += 6) {
        const [x,y,z,nx,ny,nz] = vertices.subarray(i,i+6);
        expect(Math.hypot(nx!,ny!,nz!)).toBeCloseTo(1);
        expect(x!*nx! + y!*ny! + z!*nz!).toBeGreaterThan(0);
      }
    });
  }
  it.each([[360,740], [844,390], [960,600]])('projects the playable rectangle at %i by %i', (width,height) => {
    const {w,h,scale}=camera(width,height);
    expect(w*scale).toBeCloseTo(width);
    expect(h*scale*Math.sin(48*Math.PI/180)).toBeCloseTo(height);
  });
});
