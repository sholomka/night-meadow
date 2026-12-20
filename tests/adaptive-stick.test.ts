import { describe, expect, it } from 'vitest';
import { adaptiveRadius, readAdaptive, updateAdaptive } from '../src/input/adaptive';
import type { Joystick } from '../src/input/input';

function stick(dx: number, dy: number): Joystick {
  return { x0: 100, y0: 100, dx, dy, pointerId: 7 };
}

describe.each([44, 56])('adaptive joystick with base radius %i', (radius) => {
  it('ignores radial jitter and responds continuously past four pixels', () => {
    for (const j of [stick(0, 0), stick(-2, 3), stick(0, -4)]) {
      expect(readAdaptive(j, radius)).toEqual({ moveX: 0, moveY: 0 });
    }
    const j = stick(4.1, 0);
    const movement = readAdaptive(j, radius);
    expect(movement.moveX).toBeGreaterThan(0);
    expect(movement.moveX).toBeLessThan(0.01);
    expect(movement.moveY).toBe(0);
  });

  it('keeps the base still during partial travel and reads without drift', () => {
    const dy = -(4 + adaptiveRadius(radius)) / 2;
    const j = stick(0, dy);
    updateAdaptive(j, radius);
    expect(readAdaptive(j, radius).moveY).toBeCloseTo(-0.5);
    expect(readAdaptive(j, radius).moveY).toBeCloseTo(-0.5);
    expect(j).toEqual(stick(0, dy));
  });

  it('follows long diagonal drags while preserving direction and pointer position', () => {
    const j = stick(-120, 160);
    updateAdaptive(j, radius);
    expect(Math.hypot(j.dx, j.dy)).toBeCloseTo(adaptiveRadius(radius));
    expect(j.x0 + j.dx).toBeCloseTo(-20);
    expect(j.y0 + j.dy).toBeCloseTo(260);
    expect(j.pointerId).toBe(7);
    const movement = readAdaptive(j, radius);
    expect(movement.moveX).toBeCloseTo(-0.6);
    expect(movement.moveY).toBeCloseTo(0.8);
  });

  it('reverses at full speed within one base radius and stops immediately', () => {
    const j = stick(200, 0);
    updateAdaptive(j, radius);
    expect(readAdaptive(j, radius).moveX).toBeCloseTo(1);
    j.dx = 300 - radius - j.x0;
    updateAdaptive(j, radius);
    expect(readAdaptive(j, radius).moveX).toBeCloseTo(-1);
    j.dx = 0;
    updateAdaptive(j, radius);
    expect(readAdaptive(j, radius)).toEqual({ moveX: 0, moveY: 0 });
  });
});
