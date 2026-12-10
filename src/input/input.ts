import type { Input } from '../core/types';

const MOVE_KEYS: Record<string, 'up' | 'down' | 'left' | 'right'> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export interface Joystick {
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  pointerId: number;
}

/**
 * «Плавающий» джойстик: когда палец уходит дальше радиуса, основание едет за ним.
 * Так не нужно возвращать палец к точке касания, чтобы сменить направление.
 */
export function followJoystick(j: Joystick, radius: number): void {
  const len = Math.hypot(j.dx, j.dy);
  if (len <= radius) return;
  const over = (len - radius) / len;
  j.x0 += j.dx * over;
  j.y0 += j.dy * over;
  j.dx -= j.dx * over;
  j.dy -= j.dy * over;
}

/** Клавиатура и «виртуальный джойстик» (палец или мышь по полю) превращаются в Input. */
export class InputController {
  private held = new Set<'up' | 'down' | 'left' | 'right'>();
  joystick: Joystick | null = null;
  /** Радиус джойстика в CSS-пикселях. */
  readonly joyRadius = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 56 : 40;

  constructor(surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      const dir = MOVE_KEYS[e.code];
      if (!dir) return;
      this.held.add(dir);
      e.preventDefault();
    });
    addEventListener('keyup', (e) => {
      const dir = MOVE_KEYS[e.code];
      if (dir) this.held.delete(dir);
    });
    addEventListener('blur', () => this.clear());

    surface.addEventListener('pointerdown', (e) => {
      if (e.target !== surface && !(e.target instanceof HTMLCanvasElement)) return;
      const r = surface.getBoundingClientRect();
      this.joystick = { x0: e.clientX - r.left, y0: e.clientY - r.top, dx: 0, dy: 0, pointerId: e.pointerId };
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove', (e) => {
      const j = this.joystick;
      if (!j || e.pointerId !== j.pointerId) return;
      const r = surface.getBoundingClientRect();
      j.dx = e.clientX - r.left - j.x0;
      j.dy = e.clientY - r.top - j.y0;
      followJoystick(j, this.joyRadius);
    });
    const end = (e: PointerEvent) => {
      if (this.joystick && e.pointerId === this.joystick.pointerId) this.joystick = null;
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
  }

  read(): Input {
    const j = this.joystick;
    if (j) {
      const len = Math.hypot(j.dx, j.dy);
      if (len > 8) {
        const k = Math.min(1, len / this.joyRadius) / len;
        return { moveX: j.dx * k, moveY: j.dy * k };
      }
    }
    const h = this.held;
    return {
      moveX: (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0),
      moveY: (h.has('down') ? 1 : 0) - (h.has('up') ? 1 : 0),
    };
  }

  clear(): void {
    this.held.clear();
    this.joystick = null;
  }
}
