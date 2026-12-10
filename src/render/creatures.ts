/**
 * Внешний вид обычных врагов: кадры анимации запекаются в спрайты (см. sprites.ts),
 * поэтому толпа из сотен врагов стоит по одному drawImage на врага.
 */
import { ENEMIES } from '../core/config';
import type { EnemyKind } from '../core/types';
import { bakeFrames, shade, type FrameSet } from './sprites';

const TAU = Math.PI * 2;
const FRAMES = 12;

/** Скорость цикла анимации, радиан в секунду (как раньше в рендерере). */
const CYCLE_SPEED: Partial<Record<EnemyKind, number>> = { slime: 6, bat: 18, golem: 4.5, ghost: 5 };

type BodyFn = (g: CanvasRenderingContext2D, r: number, color: string, k: number) => void;

function groundShadow(r: number, scale = 1, alpha = 0.35) {
  return (g: CanvasRenderingContext2D) => {
    g.fillStyle = `rgba(4, 6, 18, ${alpha})`;
    g.beginPath(); g.ellipse(0, r * 0.9, r * 0.95 * scale, r * 0.3 * scale, 0, 0, TAU); g.fill();
  };
}

/** Слизень: сжимается и растягивается, блестящий бок и милые глазки. */
const slime: BodyFn = (g, r, color, k) => {
  const s = Math.sin(k * TAU);
  const sx = 1 + s * 0.12, sy = 1 - s * 0.12;
  const base = r * 0.9;
  g.save();
  g.translate(0, base);
  g.scale(sx, sy);
  const grad = g.createLinearGradient(0, -r * 1.8, 0, 0);
  grad.addColorStop(0, shade(color, 0.25));
  grad.addColorStop(1, shade(color, -0.35));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-r, 0);
  g.bezierCurveTo(-r * 1.05, -r * 1.1, -r * 0.55, -r * 1.75, 0, -r * 1.75);
  g.bezierCurveTo(r * 0.55, -r * 1.75, r * 1.05, -r * 1.1, r, 0);
  g.quadraticCurveTo(0, r * 0.18, -r, 0);
  g.fill();
  g.strokeStyle = shade(color, -0.55); g.lineWidth = 1.2; g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.45)';
  g.beginPath(); g.ellipse(-r * 0.42, -r * 1.2, r * 0.22, r * 0.14, -0.6, 0, TAU); g.fill();
  g.restore();
  const eyeY = base - r * 0.95 * sy;
  for (const side of [-1, 1]) {
    g.fillStyle = '#1b2230';
    g.beginPath(); g.ellipse(side * r * 0.32 * sx, eyeY, r * 0.12, r * 0.17, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(side * r * 0.32 * sx - r * 0.04, eyeY - r * 0.06, r * 0.05, 0, TAU); g.fill();
  }
};

/** Летучая мышь: машет перепончатыми крыльями и подпрыгивает в такт. */
const bat: BodyFn = (g, r, color, k) => {
  const flap = Math.sin(k * TAU);
  const bob = -flap * r * 0.18;
  g.save();
  g.translate(0, bob - r * 0.2);
  const wingColor = shade(color, -0.25);
  for (const side of [-1, 1]) {
    const tipY = -r * 0.9 * flap;
    g.fillStyle = wingColor;
    g.beginPath();
    g.moveTo(side * r * 0.4, -r * 0.2);
    g.quadraticCurveTo(side * r * 1.2, -r * 0.6 + tipY * 0.6, side * r * 2, tipY - r * 0.2);
    g.quadraticCurveTo(side * r * 1.6, r * 0.1 + tipY * 0.3, side * r * 1.5, r * 0.25 + tipY * 0.2);
    g.quadraticCurveTo(side * r * 1.2, r * 0.05, side * r * 1.0, r * 0.4 + tipY * 0.1);
    g.quadraticCurveTo(side * r * 0.8, r * 0.15, side * r * 0.4, r * 0.3);
    g.closePath();
    g.fill();
    g.strokeStyle = shade(color, -0.55); g.lineWidth = 1; g.stroke();
  }
  // Ушки и тело.
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-r * 0.5, -r * 0.4); g.lineTo(-r * 0.35, -r * 1.05); g.lineTo(-r * 0.1, -r * 0.55);
  g.moveTo(r * 0.5, -r * 0.4); g.lineTo(r * 0.35, -r * 1.05); g.lineTo(r * 0.1, -r * 0.55);
  g.fill();
  const grad = g.createRadialGradient(-r * 0.2, -r * 0.3, 0, 0, 0, r * 0.8);
  grad.addColorStop(0, shade(color, 0.3));
  grad.addColorStop(1, shade(color, -0.3));
  g.fillStyle = grad;
  g.beginPath(); g.ellipse(0, 0, r * 0.62, r * 0.7, 0, 0, TAU); g.fill();
  g.fillStyle = '#ff6a5a';
  g.beginPath(); g.arc(-r * 0.24, -r * 0.12, r * 0.12, 0, TAU); g.arc(r * 0.24, -r * 0.12, r * 0.12, 0, TAU); g.fill();
  g.fillStyle = '#fff6';
  g.fillRect(-r * 0.12, r * 0.15, r * 0.08, r * 0.16); g.fillRect(r * 0.04, r * 0.15, r * 0.08, r * 0.16);
  g.restore();
};

/** Голем: тяжёлый шаг — корпус оседает на каждую ногу, камень с трещинами и рунами. */
const golem: BodyFn = (g, r, color, k) => {
  const stepWave = Math.sin(k * TAU);
  const drop = Math.abs(Math.sin(k * TAU)) * r * 0.1;
  const tilt = stepWave * 0.06;
  const dark = shade(color, -0.45);
  // Ноги: поочерёдно поднимаются.
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * stepWave) * r * 0.25;
    g.fillStyle = dark;
    g.fillRect(side * r * 0.55 - r * 0.25, r * 0.45 - lift, r * 0.5, r * 0.45);
  }
  g.save();
  g.translate(0, drop);
  g.rotate(tilt);
  const grad = g.createLinearGradient(0, -r, 0, r * 0.6);
  grad.addColorStop(0, shade(color, 0.2));
  grad.addColorStop(1, shade(color, -0.3));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-r * 0.95, r * 0.55); g.lineTo(-r, -r * 0.45); g.lineTo(-r * 0.6, -r * 0.95);
  g.lineTo(r * 0.55, -r); g.lineTo(r, -r * 0.4); g.lineTo(r * 0.95, r * 0.55);
  g.closePath(); g.fill();
  g.strokeStyle = dark; g.lineWidth = 1.5; g.stroke();
  // Руки-валуны качаются противоходом.
  for (const side of [-1, 1]) {
    g.fillStyle = shade(color, -0.15);
    g.beginPath(); g.arc(side * r * 1.05, r * 0.05 - side * stepWave * r * 0.15, r * 0.32, 0, TAU); g.fill();
    g.stroke();
  }
  // Трещины и мох.
  g.strokeStyle = dark; g.lineWidth = 1;
  g.beginPath(); g.moveTo(-r * 0.3, -r * 0.9); g.lineTo(-r * 0.15, -r * 0.55); g.lineTo(-r * 0.35, -r * 0.3);
  g.moveTo(r * 0.5, r * 0.1); g.lineTo(r * 0.3, r * 0.35); g.stroke();
  g.fillStyle = '#4e7a4a';
  g.beginPath(); g.ellipse(-r * 0.2, -r * 0.95, r * 0.4, r * 0.12, 0.05, 0, TAU); g.fill();
  // Светящиеся руны-глаза.
  g.fillStyle = '#ffcf6b';
  g.fillRect(-r * 0.45, -r * 0.4, r * 0.25, r * 0.12); g.fillRect(r * 0.2, -r * 0.4, r * 0.25, r * 0.12);
  g.fillStyle = 'rgba(255, 190, 90, 0.35)';
  g.fillRect(-r * 0.5, -r * 0.46, r * 0.35, r * 0.24); g.fillRect(r * 0.15, -r * 0.46, r * 0.35, r * 0.24);
  g.restore();
};

/** Призрак: колышется, полупрозрачный, с мягким собственным свечением. */
const ghost: BodyFn = (g, r, color, k) => {
  const sway = Math.sin(k * TAU);
  g.save();
  g.translate(0, sway * r * 0.15 - r * 0.15);
  g.rotate(sway * 0.12);
  const halo = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.6);
  halo.addColorStop(0, 'rgba(190, 225, 255, 0.25)');
  halo.addColorStop(1, 'rgba(190, 225, 255, 0)');
  g.fillStyle = halo;
  g.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
  g.globalAlpha = 0.72;
  const body = g.createLinearGradient(0, -r, 0, r * 1.1);
  body.addColorStop(0, color);
  body.addColorStop(1, 'rgba(160, 200, 255, 0.1)');
  g.fillStyle = body;
  const tail = Math.sin(k * TAU * 2) * r * 0.12;
  g.beginPath();
  g.moveTo(-r, r * 0.75);
  g.bezierCurveTo(-r, -r * 0.45, -r * 0.65, -r, 0, -r);
  g.bezierCurveTo(r * 0.65, -r, r, -r * 0.45, r, r * 0.75);
  g.quadraticCurveTo(r * 0.65, r * 1.25 + tail, r * 0.33, r * 0.75);
  g.quadraticCurveTo(0, r * 0.25 - tail, -r * 0.33, r * 0.75);
  g.quadraticCurveTo(-r * 0.65, r * 1.25 + tail, -r, r * 0.75);
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = '#21243d';
  g.beginPath();
  g.ellipse(-r * 0.3, -r * 0.2, r * 0.12, r * 0.19, 0, 0, TAU);
  g.moveTo(r * 0.42, -r * 0.2);
  g.ellipse(r * 0.3, -r * 0.2, r * 0.12, r * 0.19, 0, 0, TAU);
  g.fill();
  g.beginPath(); g.ellipse(0, r * 0.2, r * 0.1, r * 0.14 + sway * r * 0.03, 0, 0, TAU); g.fill();
  g.restore();
};

const BODIES: Partial<Record<EnemyKind, BodyFn>> = { slime, bat, golem, ghost };
/** Во сколько радиусов помещается кадр (крылья мыши шире тела). */
const EXTENT: Partial<Record<EnemyKind, number>> = { bat: 2.3, golem: 1.6, ghost: 1.7 };

/** Кадры каждого вида врага; новый вид без своего рисунка получает силуэт слизня своего цвета. */
export class CreatureSprites {
  private cache = new Map<EnemyKind, FrameSet>();
  constructor(private dpr: number) {}

  get(kind: EnemyKind): FrameSet {
    let set = this.cache.get(kind);
    if (!set) {
      const def = ENEMIES[kind];
      const r = def.radius;
      const body = BODIES[kind] ?? slime;
      const half = Math.ceil(r * (EXTENT[kind] ?? 1.4) + 4);
      const shadow = kind === 'ghost' || kind === 'bat' ? groundShadow(r, 0.7, 0.22) : groundShadow(r);
      set = bakeFrames(FRAMES, half, this.dpr, shadow, (g, k) => body(g, r, def.color, k));
      this.cache.set(kind, set);
    }
    return set;
  }

  /** Индекс кадра: phase сдвигает цикл, чтобы толпа не двигалась в ногу. */
  static frameIndex(kind: EnemyKind, time: number, phase: number): number {
    const cycle = ((time * (CYCLE_SPEED[kind] ?? 6) + phase) / TAU) % 1;
    return Math.floor((cycle < 0 ? cycle + 1 : cycle) * FRAMES) % FRAMES;
  }
}
