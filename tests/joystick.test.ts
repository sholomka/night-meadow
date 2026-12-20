import { afterEach, describe, expect, it, vi } from 'vitest';
import { clampJoystick, fixedJoystickBase, followJoystick, inFixedZone, InputController, type Joystick } from '../src/input/input';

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

describe('InputController', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  function setup(mode: InputController['mode'] = 'floating') {
    const page = Object.assign(new EventTarget(), { hidden: false });
    const orientation = new EventTarget();
    vi.stubGlobal('document', page);
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('matchMedia', () => orientation);
    const captured = new Set<number>();
    const surface = Object.assign(new EventTarget(), {
      querySelector: () => null,
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      setPointerCapture: (id: number) => captured.add(id),
      hasPointerCapture: (id: number) => captured.has(id),
      releasePointerCapture: (id: number) => captured.delete(id),
    });
    const input = new InputController(surface as unknown as HTMLElement);
    input.mode = mode;
    const pointer = (type: string, pointerId: number, clientX: number) =>
      surface.dispatchEvent(Object.assign(new Event(type), { pointerType: 'touch', pointerId, clientX, clientY: 100, button: 0 }));
    pointer('pointerdown', 1, 100);
    pointer('pointermove', 1, 160);
    return { input, pointer, page, captured, orientation };
  }

  it('follow mode projects a held finger each frame, slows near the hero and stops on release', () => {
    const { input, pointer } = setup('follow');
    let heroX = 100;
    const read = () => input.read((x, y) => ({ x: x - heroX, y: y - 100 }));
    expect(read().moveX).toBe(1);
    heroX = 132;
    expect(read().moveX).toBeCloseTo(0.5);
    heroX = 155;
    expect(read().moveX).toBe(0);
    pointer('pointermove', 1, 50);
    pointer('pointerdown', 2, 300);
    expect(read().moveX).toBe(-1);
    pointer('pointerup', 1, 50);
    expect(read().moveX).toBe(0);
    pointer('pointerdown', 3, 300);
    expect(read().moveX).toBe(1);
    pointer('pointercancel', 3, 300);
    expect(input.joystick).toBeNull();
  });

  it('adaptive mode reverses on a short drag and clears capture when switching', () => {
    const { input, pointer, captured } = setup('adaptive');
    expect(input.read().moveX).toBe(1);
    pointer('pointermove', 1, 128);
    expect(input.read().moveX).toBe(-1);
    input.clear();
    input.mode = 'follow';
    expect(captured.size).toBe(0);
    expect(input.read()).toEqual({ moveX: 0, moveY: 0 });
  });

  it('второй палец не перехватывает движение', () => {
    const { input, pointer } = setup();
    pointer('pointerdown', 2, 200);
    pointer('pointermove', 2, 100);
    pointer('pointerup', 2, 100);
    expect(input.read()).toEqual({ moveX: 1, moveY: 0 });
    pointer('lostpointercapture', 1, 160);
    expect(input.joystick).toBeNull();
  });

  it.each(['visibilitychange', 'pagehide', 'blur', 'change'])('сбрасывает ввод при %s', (type) => {
    const { input, page, captured, orientation } = setup();
    page.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
    page.hidden = true;
    (type === 'change' ? orientation : page).dispatchEvent(new Event(type));
    expect(captured.size).toBe(0);
    expect(input.read()).toEqual({ moveX: 0, moveY: 0 });
  });
});
