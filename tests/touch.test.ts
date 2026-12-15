import { afterEach, expect, it, vi } from 'vitest';
import { AttackControl } from '../src/input/attack';
import { InputController } from '../src/input/input';
import { activateOnTouch } from '../src/input/touch';

afterEach(() => vi.unstubAllGlobals());

class Button extends EventTarget {
  hidden = false;
  disabled = false;
  classList = { toggle: vi.fn(), remove: vi.fn() };
  contains(target: EventTarget) { return target === this; }
  hasPointerCapture() { return false; }
  click(detail = 0) { this.dispatchEvent(Object.assign(new Event('click'), { detail })); }
}

function pointer(surface: EventTarget, target: EventTarget, type: string, pointerId: number, x: number) {
  const event = Object.assign(new Event(type), {
    pointerId, button: 0, pointerType: 'touch', clientX: x, clientY: 100,
  });
  Object.defineProperty(event, 'target', { value: target });
  surface.dispatchEvent(event);
}

it('движение, прицеливание и заклинание независимы при трёх касаниях', () => {
  const page = new EventTarget();
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', page);
  vi.stubGlobal('Element', Button);
  vi.stubGlobal('HTMLCanvasElement', class extends EventTarget {});
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
  const bar = { hidden: false, offsetLeft: 160, offsetWidth: 300, offsetTop: 400 };
  const view = Object.assign(new Button(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 482 }),
    querySelector: () => bar,
    querySelectorAll: () => [],
    setPointerCapture: vi.fn(),
  });
  const surface = view as unknown as HTMLElement;
  const fire = new Button();
  const attack = new AttackControl(surface, fire as unknown as HTMLButtonElement);
  const input = new InputController(surface, () => true);
  input.mode = 'fixed';
  expect(input.joystick!.y0 + input.joyRadius).toBeLessThan(bar.offsetTop);
  input.mode = 'floating';
  const slot = new Button();
  const cast = vi.fn();
  activateOnTouch(slot as unknown as HTMLButtonElement);
  slot.addEventListener('click', cast);

  pointer(view, view, 'pointerdown', 1, 50);
  pointer(view, view, 'pointermove', 1, 110);
  pointer(view, fire, 'pointerdown', 2, 280);
  pointer(view, fire, 'pointermove', 2, 230);
  pointer(slot, slot, 'pointerdown', 3, 150);
  expect(cast).toHaveBeenCalledTimes(1);
  slot.click(1);
  expect(cast).toHaveBeenCalledTimes(1);
  expect(input.read()).toEqual({ moveX: 1, moveY: 0 });
  const project = (x: number, y: number) => ({ x, y });
  expect(attack.read(project)).toEqual({ x: -50, y: 0 });
  pointer(view, view, 'pointerup', 1, 110);
  expect(input.read().moveX).toBe(0);
  expect(attack.read(project)).toEqual({ x: -50, y: 0 });
  pointer(view, fire, 'pointercancel', 2, 230);
  expect(attack.read(project)).toBeUndefined();
  slot.click();
  expect(cast).toHaveBeenCalledTimes(2);
  slot.disabled = true;
  pointer(slot, slot, 'pointerdown', 4, 150);
  expect(cast).toHaveBeenCalledTimes(2);
});
