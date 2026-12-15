import { describe, expect, it } from 'vitest';
import { mapGamepad } from '../src/input/gamepad';

function pad(axes: number[] = [], ...pressed: number[]) {
  const buttons = Array.from({ length: 16 }, (_, index) => ({ pressed: pressed.includes(index) }));
  return { axes, buttons };
}

describe('mapGamepad', () => {
  it('ignores stick drift inside the radial dead zone and rescales analog movement', () => {
    expect(mapGamepad(pad([0.1, -0.1])).movement).toEqual({ moveX: 0, moveY: 0 });
    expect(mapGamepad(pad([0, -0.2])).movement).toEqual({ moveX: 0, moveY: 0 });
    expect(mapGamepad(pad([0.6, 0])).movement.moveX).toBeCloseTo(0.5);
  });

  it('normalizes stick diagonals to unit length', () => {
    const { moveX, moveY } = mapGamepad(pad([1, -1])).movement;
    expect(moveX).toBeCloseTo(Math.SQRT1_2);
    expect(moveY).toBeCloseTo(-Math.SQRT1_2);
    expect(Math.hypot(moveX, moveY)).toBeCloseTo(1);
  });

  it('uses the D-pad before the stick and normalizes its diagonals', () => {
    const { moveX, moveY } = mapGamepad(pad([-1, 0], 12, 15)).movement;
    expect(moveX).toBeCloseTo(Math.SQRT1_2);
    expect(moveY).toBeCloseTo(-Math.SQRT1_2);
    const opposite = mapGamepad(pad([], 13, 14)).movement;
    expect(opposite.moveX).toBeCloseTo(-Math.SQRT1_2);
    expect(opposite.moveY).toBeCloseTo(Math.SQRT1_2);
  });

  it('emits actions on press edges and rearms them on release', () => {
    const first = mapGamepad(pad([], 0, 1, 5));
    expect(first.edges).toEqual({ confirm: true, cancel: true, ultimate: true });

    const held = mapGamepad(pad([], 0, 1, 5, 7), first.down);
    expect(held.edges).toEqual({ confirm: false, cancel: false, ultimate: false });
    const triggerOnly = mapGamepad(pad([], 7), held.down);
    expect(triggerOnly.edges.ultimate).toBe(false);

    const released = mapGamepad(pad(), triggerOnly.down);
    expect(mapGamepad(pad([], 0, 1, 7), released.down).edges).toEqual(first.edges);
  });
});
