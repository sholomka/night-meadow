/**
 * Облик босса в каждой локации. В логике это один вид `boss` (одинаковый радиус и хитбокс),
 * а рисунок, цвет свечения и снарядов выбираются по главе:
 * Страж поляны с костяными рогами, Мать трясины из ила и камыша,
 * Каменный король в короне и Сердце зимы — ледяной кристалл с горящим ядром.
 *
 * Тело рисуется в координатах босса (центр в 0, 0), позу задаёт bossPose().
 */
import type { ChapterId } from '../core/campaign';
import { CREATURE_TONES, HORROR } from './horror';
import { shade } from './sprites';

const TAU = Math.PI * 2;

export interface BossLook {
  /** Основной цвет тела. */
  body: string;
  /** Лунная обводка силуэта поверх темноты. */
  rim: string;
  /** Широкое зарево вокруг босса и его снарядов. */
  aura: string;
  /** Яркий цвет глаз и ядра снаряда. */
  eye: string;
  /** Светлая сердцевина глаз. */
  eyeCore: string;
  /** Тёмная заливка снаряда и его светлый контур. */
  shotFill: string;
  shotStroke: string;
  /** Где у босса глаза: доли радиуса от центра (для свечения поверх ночи). */
  eyes: readonly (readonly [number, number])[];
  /** Контур тела без украшений: по нему идёт обводка поверх ночи. */
  outline: (g: CanvasRenderingContext2D, r: number) => void;
  /** Полный рисунок тела. flash — вспышка попадания. */
  draw: (g: CanvasRenderingContext2D, r: number, flash: boolean, t: number) => void;
}

/** Тяжёлое дыхание и шаг: корпус приподнимается и оседает. */
export function bossPose(g: CanvasRenderingContext2D, t: number): void {
  const breath = 1 + Math.sin(t * 1.8) * 0.04;
  g.translate(0, -Math.abs(Math.sin(t * 2.2)) * 3);
  g.scale(1 / breath, breath);
}

function bodyGradient(g: CanvasRenderingContext2D, r: number, color: string, flash: boolean): CanvasGradient | string {
  if (flash) return '#fff';
  const grad = g.createLinearGradient(0, -r * 0.9, 0, r * 0.9);
  grad.addColorStop(0, shade(color, 0.14));
  grad.addColorStop(1, shade(color, -0.5));
  return grad;
}

/** Пустые глазницы и угли зрачков. */
function sockets(g: CanvasRenderingContext2D, r: number, eyes: BossLook['eyes'], pupil: string, flash: boolean): void {
  g.fillStyle = HORROR.void;
  g.beginPath();
  for (const [x, y] of eyes) { g.moveTo(r * x + r * 0.15, r * y); g.ellipse(r * x, r * y, r * 0.15, r * 0.1, 0, 0, TAU); }
  g.fill();
  g.fillStyle = flash ? '#fff' : pupil;
  g.beginPath();
  for (const [x, y] of eyes) { g.moveTo(r * x + r * 0.05, r * y); g.arc(r * x, r * y, r * 0.05, 0, TAU); }
  g.fill();
}

// ——— Страж поляны ———

function wardenOutline(g: CanvasRenderingContext2D, r: number): void {
  g.beginPath();
  g.moveTo(-r, r * 0.2); g.lineTo(-r * 0.78, -r * 0.42); g.lineTo(-r * 0.3, -r * 0.6); g.lineTo(0, -r * 0.88);
  g.lineTo(r * 0.3, -r * 0.6); g.lineTo(r * 0.78, -r * 0.42); g.lineTo(r, r * 0.2);
  g.lineTo(r * 0.62, r * 0.9); g.lineTo(r * 0.2, r * 0.72); g.lineTo(-r * 0.2, r * 0.9); g.lineTo(-r * 0.62, r * 0.72);
  g.closePath();
}

const WARDEN_EYES = [[-0.27, -0.18], [0.27, -0.18]] as const;

function drawWarden(g: CanvasRenderingContext2D, r: number, flash: boolean): void {
  // Ветвистые костяные рога.
  g.strokeStyle = flash ? '#fff' : '#a59d90';
  g.lineWidth = r * 0.1; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(side * r * 0.4, -r * 0.5); g.lineTo(side * r * 0.8, -r * 0.98); g.lineTo(side * r * 0.92, -r * 1.38);
    g.moveTo(side * r * 0.8, -r * 0.98); g.lineTo(side * r * 0.48, -r * 1.22);
    g.moveTo(side * r * 0.88, -r * 1.2); g.lineTo(side * r * 1.15, -r * 1.3);
  }
  g.stroke();
  g.fillStyle = bodyGradient(g, r, CREATURE_TONES.boss.body, flash);
  g.strokeStyle = HORROR.void; g.lineWidth = 2;
  wardenOutline(g, r); g.fill(); g.stroke();
  // Кровавые трещины.
  if (!flash) {
    g.strokeStyle = 'rgba(143, 29, 36, 0.8)'; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-r * 0.6, -r * 0.3); g.lineTo(-r * 0.4, r * 0.1); g.lineTo(-r * 0.55, r * 0.5);
    g.moveTo(r * 0.55, -r * 0.25); g.lineTo(r * 0.35, r * 0.2); g.lineTo(r * 0.5, r * 0.6);
    g.stroke();
    g.strokeStyle = '#c23a3a'; g.lineWidth = 0.8; g.stroke();
  }
  // Пасть с костяными клыками.
  g.fillStyle = HORROR.void;
  g.beginPath();
  g.moveTo(-r * 0.36, r * 0.18); g.quadraticCurveTo(0, r * 0.62, r * 0.36, r * 0.18);
  g.quadraticCurveTo(0, r * 0.3, -r * 0.36, r * 0.18);
  g.fill();
  g.fillStyle = flash ? '#fff' : HORROR.bone;
  g.beginPath();
  for (const fx of [-0.22, -0.08, 0.08, 0.22]) {
    g.moveTo(r * (fx - 0.04), r * 0.24); g.lineTo(r * fx, r * 0.38); g.lineTo(r * (fx + 0.04), r * 0.24);
  }
  g.fill();
  sockets(g, r, WARDEN_EYES, HORROR.bloodBright, flash);
}

// ——— Мать трясины ———

function bogOutline(g: CanvasRenderingContext2D, r: number): void {
  g.beginPath();
  g.moveTo(-r * 1.15, r * 0.75);
  g.bezierCurveTo(-r * 1.25, -r * 0.2, -r * 0.8, -r * 0.95, 0, -r * 1.0);
  g.bezierCurveTo(r * 0.8, -r * 0.95, r * 1.25, -r * 0.2, r * 1.15, r * 0.75);
  g.quadraticCurveTo(0, r * 1.0, -r * 1.15, r * 0.75);
  g.closePath();
}

const BOG_EYES = [[-0.42, -0.3], [0.38, -0.36], [0, -0.55], [-0.15, -0.12], [0.2, -0.1]] as const;

function drawBog(g: CanvasRenderingContext2D, r: number, flash: boolean, t: number): void {
  // Камыш растёт прямо из спины.
  g.strokeStyle = flash ? '#fff' : '#2a4034'; g.lineWidth = 2; g.lineCap = 'round';
  g.beginPath();
  for (const [x, h] of [[-0.6, 0.65], [-0.35, 0.85], [0.3, 0.9], [0.55, 0.6], [0.05, 0.75]] as const) {
    const sway = Math.sin(t * 1.4 + x * 5) * r * 0.06;
    g.moveTo(x * r, -r * 0.7); g.quadraticCurveTo(x * r, -r * (0.7 + h * 0.5), x * r + sway, -r * (0.7 + h));
  }
  g.stroke();
  g.fillStyle = flash ? '#fff' : '#3a2a1e';
  for (const [x, h] of [[-0.35, 0.85], [0.3, 0.9]] as const) {
    g.beginPath(); g.ellipse(x * r + Math.sin(t * 1.4 + x * 5) * r * 0.06, -r * (0.6 + h), r * 0.05, r * 0.12, 0, 0, TAU); g.fill();
  }
  // Туша из ила.
  g.fillStyle = bodyGradient(g, r, '#34503c', flash);
  g.strokeStyle = HORROR.void; g.lineWidth = 2;
  bogOutline(g, r); g.fill(); g.stroke();
  if (!flash) {
    // Свисающая тина и пузыри на шкуре.
    g.strokeStyle = 'rgba(110, 150, 96, 0.7)'; g.lineWidth = 2;
    g.beginPath();
    for (const x of [-0.9, -0.55, -0.1, 0.35, 0.8]) {
      g.moveTo(x * r, r * 0.2); g.lineTo(x * r + Math.sin(t * 2 + x * 4) * r * 0.05, r * (0.75 + Math.abs(x) * 0.1));
    }
    g.stroke();
    g.fillStyle = 'rgba(150, 200, 150, 0.25)';
    for (let i = 0; i < 5; i++) {
      const k = ((t * 0.5 + i * 0.2) % 1);
      g.beginPath(); g.arc(r * (-0.7 + i * 0.35), r * (0.4 - k * 0.6), r * (0.04 + k * 0.05), 0, TAU); g.fill();
    }
  }
  // Пасть-трещина и россыпь глаз.
  g.fillStyle = HORROR.void;
  g.beginPath(); g.moveTo(-r * 0.55, r * 0.25); g.quadraticCurveTo(0, r * 0.7, r * 0.55, r * 0.25); g.quadraticCurveTo(0, r * 0.4, -r * 0.55, r * 0.25); g.fill();
  sockets(g, r, BOG_EYES, '#c8e66a', flash);
}

// ——— Каменный король ———

function kingOutline(g: CanvasRenderingContext2D, r: number): void {
  g.beginPath();
  g.moveTo(-r * 0.95, r * 0.9); g.lineTo(-r * 1.05, -r * 0.2); g.lineTo(-r * 0.6, -r * 0.55);
  g.lineTo(-r * 0.45, -r * 0.95); g.lineTo(r * 0.45, -r * 0.95); g.lineTo(r * 0.6, -r * 0.55);
  g.lineTo(r * 1.05, -r * 0.2); g.lineTo(r * 0.95, r * 0.9);
  g.closePath();
}

const KING_EYES = [[-0.22, -0.62], [0.22, -0.62]] as const;

function drawKing(g: CanvasRenderingContext2D, r: number, flash: boolean): void {
  g.fillStyle = bodyGradient(g, r, '#6a6474', flash);
  g.strokeStyle = HORROR.void; g.lineWidth = 2; g.lineJoin = 'round';
  kingOutline(g, r); g.fill(); g.stroke();
  if (!flash) {
    // Кладка: тело сложено из блоков.
    g.strokeStyle = 'rgba(10, 8, 16, 0.55)'; g.lineWidth = 1.2;
    g.beginPath();
    for (const y of [-0.2, 0.25, 0.6]) { g.moveTo(-r * 0.98, r * y); g.lineTo(r * 0.98, r * y); }
    g.moveTo(-r * 0.3, -r * 0.2); g.lineTo(-r * 0.3, r * 0.25); g.moveTo(r * 0.4, -r * 0.2); g.lineTo(r * 0.4, r * 0.25);
    g.moveTo(0, r * 0.25); g.lineTo(0, r * 0.6); g.moveTo(-r * 0.6, r * 0.6); g.lineTo(-r * 0.6, r * 0.9); g.moveTo(r * 0.55, r * 0.6); g.lineTo(r * 0.55, r * 0.9);
    g.stroke();
    // Руны, что тлеют фиолетовым.
    g.strokeStyle = '#a48fe0'; g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-r * 0.65, -r * 0.05); g.lineTo(-r * 0.65, r * 0.15); g.moveTo(-r * 0.75, 0); g.lineTo(-r * 0.55, r * 0.1);
    g.moveTo(r * 0.7, r * 0.35); g.lineTo(r * 0.8, r * 0.5); g.lineTo(r * 0.7, r * 0.55);
    g.moveTo(-r * 0.15, r * 0.35); g.arc(-r * 0.15, r * 0.43, r * 0.08, -Math.PI / 2, TAU - Math.PI / 2);
    g.stroke();
  }
  // Корона из обломков: зубцы и тусклое золото.
  g.fillStyle = flash ? '#fff' : '#a88a3a';
  g.strokeStyle = HORROR.void; g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-r * 0.5, -r * 0.9);
  for (let i = 0; i < 5; i++) {
    const x = -r * 0.5 + i * r * 0.25;
    g.lineTo(x + r * 0.06, -r * (1.32 + (i % 2) * 0.1)); g.lineTo(x + r * 0.19, -r * 0.98);
  }
  g.lineTo(r * 0.5, -r * 0.9); g.closePath(); g.fill(); g.stroke();
  if (!flash) {
    g.fillStyle = '#d3262f';
    g.beginPath(); g.arc(0, -r * 1.05, r * 0.06, 0, TAU); g.fill();
  }
  // Щель забрала вместо рта.
  g.fillStyle = HORROR.void;
  g.fillRect(-r * 0.3, -r * 0.42, r * 0.6, r * 0.08);
  sockets(g, r, KING_EYES, '#b49cff', flash);
}

// ——— Сердце зимы ———

function winterOutline(g: CanvasRenderingContext2D, r: number): void {
  g.beginPath();
  g.moveTo(0, -r * 1.35); g.lineTo(r * 0.35, -r * 0.7); g.lineTo(r * 0.95, -r * 0.95); g.lineTo(r * 0.75, -r * 0.2);
  g.lineTo(r * 1.15, r * 0.25); g.lineTo(r * 0.55, r * 0.5); g.lineTo(r * 0.45, r * 0.95); g.lineTo(0, r * 0.6);
  g.lineTo(-r * 0.45, r * 0.95); g.lineTo(-r * 0.55, r * 0.5); g.lineTo(-r * 1.15, r * 0.25); g.lineTo(-r * 0.75, -r * 0.2);
  g.lineTo(-r * 0.95, -r * 0.95); g.lineTo(-r * 0.35, -r * 0.7);
  g.closePath();
}

const WINTER_EYES = [[-0.3, -0.38], [0.3, -0.38]] as const;

function drawWinter(g: CanvasRenderingContext2D, r: number, flash: boolean, t: number): void {
  const body = flash ? '#fff' : (() => {
    const grad = g.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#d8f0ff'); grad.addColorStop(0.45, '#6a98c0'); grad.addColorStop(1, '#1c3048');
    return grad;
  })();
  g.fillStyle = body;
  g.strokeStyle = '#0a1622'; g.lineWidth = 2; g.lineJoin = 'miter';
  winterOutline(g, r); g.fill(); g.stroke();
  if (!flash) {
    // Грани кристалла сходятся к ядру.
    g.strokeStyle = 'rgba(230, 248, 255, 0.45)'; g.lineWidth = 1.2;
    g.beginPath();
    for (const [x, y] of [[0, -1.35], [0.95, -0.95], [1.15, 0.25], [0.45, 0.95], [-0.45, 0.95], [-1.15, 0.25], [-0.95, -0.95]] as const) {
      g.moveTo(0, r * 0.05); g.lineTo(x * r, y * r);
    }
    g.stroke();
    // Ядро: пульсирует, как сердце. Само свечение — в слое света.
    const beat = 0.8 + 0.2 * Math.sin(t * 3.2);
    const core = g.createRadialGradient(0, r * 0.05, 0, 0, r * 0.05, r * 0.32 * beat);
    core.addColorStop(0, '#ffffff'); core.addColorStop(0.4, '#9fe2ff'); core.addColorStop(1, 'rgba(60, 140, 220, 0)');
    g.fillStyle = core;
    g.beginPath(); g.arc(0, r * 0.05, r * 0.32 * beat, 0, TAU); g.fill();
  }
  sockets(g, r, WINTER_EYES, '#7fd8ff', flash);
}

export const BOSS_LOOKS: Record<ChapterId, BossLook> = {
  meadow: {
    body: CREATURE_TONES.boss.body, rim: CREATURE_TONES.boss.rim,
    aura: HORROR.blood, eye: HORROR.bloodBright, eyeCore: '#ffb0a0',
    shotFill: '#3a0a10', shotStroke: '#ff8a80',
    eyes: WARDEN_EYES, outline: wardenOutline, draw: drawWarden,
  },
  marsh: {
    body: '#34503c', rim: '#a8dcb4',
    aura: '#3f8a52', eye: '#c8e66a', eyeCore: '#f2ffd0',
    shotFill: '#12261a', shotStroke: '#a8e07a',
    eyes: BOG_EYES, outline: bogOutline, draw: drawBog,
  },
  ruins: {
    body: '#6a6474', rim: '#d6cce8',
    aura: '#6a4ab8', eye: '#b49cff', eyeCore: '#efe6ff',
    shotFill: '#1e1430', shotStroke: '#c8b0ff',
    eyes: KING_EYES, outline: kingOutline, draw: drawKing,
  },
  peaks: {
    body: '#6a98c0', rim: '#e4f6ff',
    aura: '#3c8ad8', eye: '#7fd8ff', eyeCore: '#f2fbff',
    shotFill: '#0c1c2c', shotStroke: '#bfeaff',
    eyes: WINTER_EYES, outline: winterOutline, draw: drawWinter,
  },
};
