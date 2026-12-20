import type { Joystick } from './input';

const DEAD_ZONE = 4;

export function adaptiveRadius(radius: number): number {
  return radius * 0.4;
}

export function updateAdaptive(j: Joystick, radius: number): void {
  const limit = adaptiveRadius(radius);
  const distance = Math.hypot(j.dx, j.dy);
  if (distance <= limit) return;

  // Сдвигаем основание на величину превышения, оставляя ручку под пальцем.
  const scale = limit / distance;
  const dx = j.dx * scale;
  const dy = j.dy * scale;
  j.x0 += j.dx - dx;
  j.y0 += j.dy - dy;
  j.dx = dx;
  j.dy = dy;
}

export function readAdaptive(j: Joystick, radius: number): { moveX: number; moveY: number } {
  const distance = Math.hypot(j.dx, j.dy);
  if (distance <= DEAD_ZONE) return { moveX: 0, moveY: 0 };

  const speed = Math.min(1, (distance - DEAD_ZONE) / (adaptiveRadius(radius) - DEAD_ZONE));
  return { moveX: (j.dx / distance) * speed, moveY: (j.dy / distance) * speed };
}
