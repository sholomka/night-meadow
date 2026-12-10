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

import { clampJoystick, fixedJoystickBase, inFixedZone } from '../src/input/input';

describe('фиксированный джойстик', () => {
  it('стоит в левом нижнем углу поля', () => {
    const b = fixedJoystickBase(400, 700, 56);
    expect(b.x).toBe(84);
    expect(b.y).toBe(616);
  });

  it('на очень маленьком поле остаётся внутри', () => {
    const b = fixedJoystickBase(100, 100, 56);
    expect(b.x).toBe(50);
    expect(b.y).toBe(50);
  });

  it('принимает касания в зоне и отвергает далёкие', () => {
    const b = { x: 84, y: 616 };
    expect(inFixedZone(b, 100, 600, 56)).toBe(true);
    expect(inFixedZone(b, 84 + 100, 616, 56)).toBe(true);
    expect(inFixedZone(b, 300, 300, 56)).toBe(false);
  });

  it('ограничивает ручку радиусом и не двигает основание', () => {
    const j = { x0: 84, y0: 616, dx: 200, dy: 0, pointerId: 1 };
    clampJoystick(j, 56);
    expect(j).toMatchObject({ x0: 84, y0: 616, dx: 56, dy: 0 });
  });
});
