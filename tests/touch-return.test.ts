import { afterEach, expect, it, vi } from 'vitest';
import { AttackControl } from '../src/input/attack';
import { InputController } from '../src/input/input';

afterEach(() => vi.unstubAllGlobals());

class Control extends EventTarget {
  hidden = false;
  captured = new Set<number>();
  classList = { toggle: vi.fn(), remove: vi.fn() };
  contains(target: EventTarget) { return this === target; }
  closest = vi.fn((_selector: string): Control | null => null);
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { left: 0, top: 0 }; }
  setPointerCapture(id: number) { this.captured.add(id); }
  hasPointerCapture(id: number) { return this.captured.has(id); }
  releasePointerCapture(id: number) { this.captured.delete(id); }
}

function setup() {
  const page = new EventTarget();
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', page);
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
  vi.stubGlobal('Element', Control);
  vi.stubGlobal('HTMLCanvasElement', class extends Control {});
  const view = new Control();
  const fire = new Control();
  const surface = view as unknown as HTMLElement;
  const input = new InputController(surface);
  const attack = new AttackControl(surface, fire as unknown as HTMLButtonElement);
  function pointer(target: Control, type: string, clientX = 0) {
    const event = Object.assign(new Event(type), {
      pointerType: 'touch', pointerId: target === view ? 1 : 2, button: 0, clientX, clientY: 0,
    });
    Object.defineProperty(event, 'target', { value: target });
    view.dispatchEvent(event);
  }
  function drag() {
    pointer(view, 'pointerdown');
    pointer(view, 'pointermove', 60);
    pointer(fire, 'pointerdown');
    pointer(fire, 'pointermove', -40);
  }
  const aim = () => attack.read((x, y) => ({ x, y }));
  return { page, view, fire, input, attack, pointer, drag, aim };
}

it('discards stale movement and pending fire on pause even if capture has expired', () => {
  const { view, input, attack, drag, aim } = setup();
  drag();
  vi.spyOn(view, 'releasePointerCapture').mockImplementationOnce(() => {
    throw new DOMException('Pointer expired', 'NotFoundError');
  });
  input.clear();
  attack.show(false);
  expect(input.joystick).toBeNull();
  expect(aim()).toBeUndefined();
});

it.each(['pageshow', 'visibilitychange', 'fullscreenchange', 'webkitfullscreenchange', 'orientationchange'])(
  'clears both gestures on %s and accepts the next drag', type => {
    const { page, view, input, drag, aim } = setup();
    drag();
    expect(input.read().moveX).toBe(1);
    expect(aim()).toEqual({ x: -40, y: 0 });
    page.dispatchEvent(Object.assign(new Event(type), { persisted: true }));
    expect(view.captured.size).toBe(0);
    expect(input.joystick).toBeNull();
    expect(aim()).toBeUndefined();
    drag();
    expect(input.read().moveX).toBe(1);
    expect(aim()).toEqual({ x: -40, y: 0 });
  },
);

it('recovers missing pointer events only after the last finger leaves', () => {
  const { page, input, drag, aim } = setup();
  drag();
  page.dispatchEvent(Object.assign(new Event('touchend'), { touches: [{}] }));
  expect(input.read().moveX).toBe(1);
  expect(aim()).toEqual({ x: -40, y: 0 });
  page.dispatchEvent(Object.assign(new Event('touchcancel'), { touches: [] }));
  expect(input.joystick).toBeNull();
  expect(aim()).toBeUndefined();
});

it('keeps one short tap if touchend precedes pointerup', () => {
  const { page, fire, pointer, aim } = setup();
  pointer(fire, 'pointerdown');
  page.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }));
  pointer(fire, 'pointerup');
  expect(aim()).toBe(true);
  expect(aim()).toBeUndefined();
});

it('blocks page dragging again as soon as the panel closes', () => {
  const { page } = setup();
  const target = new Control();
  const move = () => {
    const e = new Event('touchmove', { cancelable: true });
    Object.defineProperty(e, 'target', { value: target });
    page.dispatchEvent(e);
    return e.defaultPrevented;
  };
  expect(move()).toBe(true);
  target.closest.mockReturnValueOnce(target);
  expect(move()).toBe(false);
  expect(target.closest).toHaveBeenCalledWith('.over.on:not(.intro), dialog[open]');
  expect(move()).toBe(true);
});
