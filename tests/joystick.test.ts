import { describe, expect, it } from 'vitest';
import { followJoystick, type Joystick } from '../src/input/input';

const stick = (dx: number, dy: number): Joystick => ({ x0: 100, y0: 100, dx, dy, pointerId: 1 });

describe('followJoystick', () => {
  it('не двигает основание, пока палец внутри радиуса', () => {
    const j = stick(30, 0);
    followJoystick(j, 40);
    expect(j).toMatchObject({ x0: 100, y0: 100, dx: 30, dy: 0 });
  });

  it('тянет основание за пальцем, когда он ушёл дальше радиуса', () => {
    const j = stick(100, 0);
    followJoystick(j, 40);
    expect(j.x0).toBeCloseTo(160);
    expect(j.dx).toBeCloseTo(40);
    // палец остался на месте: 100 + 100 = 160 + 40
    expect(j.x0 + j.dx).toBeCloseTo(200);
  });

  it('сохраняет направление по диагонали', () => {
    const j = stick(60, 80);
    followJoystick(j, 50);
    expect(Math.hypot(j.dx, j.dy)).toBeCloseTo(50);
    expect(j.dy / j.dx).toBeCloseTo(80 / 60);
    expect(j.x0 + j.dx).toBeCloseTo(160);
    expect(j.y0 + j.dy).toBeCloseTo(180);
  });
});
