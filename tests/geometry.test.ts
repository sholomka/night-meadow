import { describe, expect, it } from 'vitest';
import { mesh } from '../src/render/three/geometry';
import { camera } from '../src/render/three/scene';

describe('3D geometry', () => {
  for (const shape of ['box', 'rock', 'gem', 'orb', 'drum', 'cone'] as const) {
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
