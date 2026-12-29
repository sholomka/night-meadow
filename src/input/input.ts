import type { Input } from '../core/types';
import { GamepadInput } from './gamepad';
import { activateOnTouch, capturePointer, onInputReset, releasePointer } from './touch';
import { adaptiveRadius, readAdaptive, updateAdaptive } from './adaptive';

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
  mode?: JoystickMode;
}

/** Фиксированный джойстик: ручка не уходит дальше радиуса, основание стоит на месте. */
export function clampJoystick(j: Joystick, radius: number): void {
  const len = Math.hypot(j.dx, j.dy);
  if (len <= radius) return;
  j.dx = (j.dx / len) * radius;
  j.dy = (j.dy / len) * radius;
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

export type JoystickMode = 'floating' | 'fixed' | 'adaptive' | 'follow';

type Project = (x: number, y: number) => { x: number; y: number };

// Цель пересчитывается каждый кадр, даже если палец неподвижен, а камера следует за героем.
export function followMovement({ x, y }: ReturnType<Project>): Input {
  const distance = Math.hypot(x, y);
  if (distance <= 12) return { moveX: 0, moveY: 0 };
  const k = Math.min(1, (distance - 12) / 32) / distance;
  return { moveX: x * k, moveY: y * k };
}

/** Центр фиксированного джойстика: левый нижний угол поля с отступом. */
export function fixedJoystickBase(width: number, height: number, radius: number): { x: number; y: number } {
  const margin = radius + 28;
  return { x: Math.min(margin, width / 2), y: Math.max(height - margin, height / 2) };
}

/** Палец попал в зону фиксированного джойстика (чуть шире самого круга, чтобы легче попадать). */
export function inFixedZone(base: { x: number; y: number }, x: number, y: number, radius: number): boolean {
  return Math.hypot(x - base.x, y - base.y) <= radius * 1.8;
}

/** Клавиатура и «виртуальный джойстик» (палец или мышь по полю) превращаются в Input. */
export class InputController {
  private readonly gamepad = new GamepadInput();
  private gamepadMovement: Input = { moveX: 0, moveY: 0 };
  private held = new Set<'up' | 'down' | 'left' | 'right'>();
  private active: (Joystick & { touch: boolean }) | null = null;
  mode: JoystickMode = 'floating';
  /** Радиус джойстика в CSS-пикселях. */
  get joyRadius(): number {
    return this.coarse ? (this.compact.matches ? 44 : 56) : 40;
  }

  get displayRadius(): number {
    return this.active?.mode === 'adaptive' ? adaptiveRadius(this.joyRadius) : this.joyRadius;
  }

  /** Активный джойстик; в фиксированном режиме на сенсорном экране — ещё и неактивный, чтобы его было видно. */
  get joystick(): Joystick | null {
    if (this.active) return this.active;
    if (this.mode === 'fixed' && this.coarse) {
      const base = this.fixedBase();
      return { x0: base.x, y0: base.y, dx: 0, dy: 0, pointerId: -1 };
    }
    return null;
  }

  private readonly coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  private readonly compact = matchMedia('(max-width: 600px), (max-height: 500px)');
  private readonly spells: HTMLElement | null;
  private readonly surface: HTMLElement;

  private fixedBase(): { x: number; y: number } {
    const r = this.surface.getBoundingClientRect();
    const bar = this.spells;
    const radius = this.joyRadius;
    // Учитываем реальную границу панели после поворота и отступов экрана.
    if (bar && !bar.hidden && bar.offsetLeft - bar.offsetWidth / 2 < 2 * radius + 32) {
      return fixedJoystickBase(r.width, bar.offsetTop, radius);
    }
    return fixedJoystickBase(r.width, r.height, radius);
  }

  constructor(surface: HTMLElement, manual = () => false) {
    this.surface = surface;
    this.spells = surface.querySelector('#spellbar');
    surface.querySelectorAll<HTMLButtonElement>('#dodge, #storyAction, #autoFire').forEach(activateOnTouch);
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
    onInputReset(() => this.clear(), () => {
      if (this.active?.touch) this.clearPointer();
    });

    // Жест может начаться на HUD или в отступе у края экрана.
    const panel = '.over.on:not(.intro), dialog[open]';
    // Заставка исчезает на pointerdown. Блокируем прокрутку с начала жеста,
    // даже если к touchstart класс on уже снят. Кнопкам оставляем обычный click.
    surface.addEventListener('touchstart', e => {
      const target = e.target;
      if (!e.cancelable || !(target instanceof Element)) return;
      if (target === surface || target.parentElement === surface && target instanceof HTMLCanvasElement
          || target.closest('.over.intro')) e.preventDefault();
    }, { capture: true, passive: false });
    if (this.coarse) document.addEventListener('touchmove', e => {
      if (e.cancelable && !(e.target instanceof Element && e.target.closest(panel))) e.preventDefault();
    }, { capture: true, passive: false });
    // У панелей своя прокрутка. Не передаём жест глобальному блокировщику поля в main.ts.
    surface.addEventListener('touchmove', (e) => {
      if (e.target instanceof Element && e.target.closest(panel)) e.stopPropagation();
    }, { passive: true });

    surface.addEventListener('pointerdown', (e) => {
      // Второй палец может нажимать кнопки, но не перехватывает движение.
      if (this.active || e.button !== 0 || (manual() && e.pointerType !== 'touch')) return;
      if (e.target !== surface && !(e.target instanceof HTMLCanvasElement)) return;
      const r = surface.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const touch = e.pointerType === 'touch';
      const mode = touch ? this.mode : 'floating';
      if (mode === 'fixed' && this.coarse) {
        const base = this.fixedBase();
        if (!inFixedZone(base, x, y, this.joyRadius)) return;
        this.active = { x0: base.x, y0: base.y, dx: x - base.x, dy: y - base.y, pointerId: e.pointerId, mode, touch };
        clampJoystick(this.active, this.joyRadius);
      } else {
        this.active = { x0: x, y0: y, dx: 0, dy: 0, pointerId: e.pointerId, mode, touch };
      }
      if (!capturePointer(surface, e)) this.active = null;
    });
    surface.addEventListener('pointermove', (e) => {
      const j = this.active;
      if (!j || e.pointerId !== j.pointerId) return;
      const r = surface.getBoundingClientRect();
      if (j.mode === 'follow') {
        j.x0 = e.clientX - r.left;
        j.y0 = e.clientY - r.top;
        return;
      }
      j.dx = e.clientX - r.left - j.x0;
      j.dy = e.clientY - r.top - j.y0;
      if (j.mode === 'adaptive') updateAdaptive(j, this.joyRadius);
      else if (j.mode === 'fixed' && this.coarse) clampJoystick(j, this.joyRadius);
      else followJoystick(j, this.joyRadius);
    });
    const end = (e: PointerEvent) => {
      if (this.active && e.pointerId === this.active.pointerId) this.active = null;
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
    surface.addEventListener('lostpointercapture', end);
  }

  pollGamepad(): void {
    this.gamepadMovement = this.gamepad.poll();
  }

  read(project?: Project): Input {
    const j = this.active;
    if (j) {
      if (j.mode === 'follow' && project) return followMovement(project(j.x0, j.y0));
      if (j.mode === 'adaptive') return readAdaptive(j, this.joyRadius);
      const len = Math.hypot(j.dx, j.dy);
      if (len > 8) {
        const k = Math.min(1, len / this.joyRadius) / len;
        return { moveX: j.dx * k, moveY: j.dy * k };
      }
    }
    const h = this.held;
    const moveX = Number(h.has('right')) - Number(h.has('left'));
    const moveY = Number(h.has('down')) - Number(h.has('up'));
    return moveX || moveY ? { moveX, moveY } : this.gamepadMovement;
  }

  clear(): void {
    this.held.clear();
    this.clearPointer();
  }

  private clearPointer(): void {
    const pointer = this.active?.pointerId;
    this.active = null;
    if (pointer !== undefined) releasePointer(this.surface, pointer);
  }
}
