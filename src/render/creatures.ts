/**
 * Внешний вид обычных врагов: кадры анимации запекаются в спрайты (см. sprites.ts),
 * поэтому толпа из сотен врагов стоит по одному drawImage на врага (и ещё одному на глаза).
 *
 * Жуткая ночь: тела приглушённые, но у каждого вида свой цвет (CREATURE_TONES), а поверх
 * темноты отдельным слоем рисуются тонкая лунная обводка силуэта и светящиеся глаза.
 * Размеры и хитбоксы прежние: рисунок укладывается в тот же радиус.
 */
import { ENEMIES } from '../core/config';
import type { EnemyKind } from '../core/types';
import { CREATURE_TONES, HORROR, horrorTone } from './horror';
import { bakeFrames, rgba, shade, type FrameSet } from './sprites';

const TAU = Math.PI * 2;
const FRAMES = 12;

/** Скорость цикла анимации, радиан в секунду: медленное тяжёлое «дыхание». */
const CYCLE_SPEED: Partial<Record<EnemyKind, number>> = { slime: 3.6, bat: 16, golem: 3.2, ghost: 3 };

type BodyFn = (g: CanvasRenderingContext2D, r: number, color: string, k: number) => void;
type EyesFn = (g: CanvasRenderingContext2D, r: number, k: number) => void;
interface Look { body: BodyFn; eyes: EyesFn }

const PALE_EYE = '#e4dcc0';
const GHOST_EYE = '#cfe2f2';

function groundShadow(r: number, scale = 1, alpha = 0.5) {
  return (g: CanvasRenderingContext2D) => {
    g.fillStyle = `rgba(2, 3, 6, ${alpha})`;
    g.beginPath(); g.ellipse(0, r * 0.9, r * 0.95 * scale, r * 0.3 * scale, 0, 0, TAU); g.fill();
  };
}

/** Светящийся глаз: мягкий ореол и яркая точка. size — радиус зрачка. */
function eye(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, stretch = 1): void {
  const halo = g.createRadialGradient(x, y, 0, x, y, size * 3.2);
  halo.addColorStop(0, rgba(color, 0.55));
  halo.addColorStop(0.4, rgba(color, 0.18));
  halo.addColorStop(1, rgba(color, 0));
  g.fillStyle = halo;
  g.fillRect(x - size * 3.2, y - size * 3.2, size * 6.4, size * 6.4);
  g.fillStyle = color;
  g.beginPath(); g.ellipse(x, y, size, size * stretch, 0, 0, TAU); g.fill();
  g.fillStyle = shade(color, 0.6);
  g.beginPath(); g.ellipse(x, y, size * 0.45, size * 0.45 * stretch, 0, 0, TAU); g.fill();
}

/** Слизень → болотная жижа: дышит, оседает, внизу тянутся потёки. */
function slimePose(r: number, k: number) {
  const s = Math.sin(k * TAU);
  return { sx: 1 + s * 0.1, sy: 1 - s * 0.1, base: r * 0.9 };
}

const slime: Look = {
  body(g, r, color, k) {
    const { sx, sy, base } = slimePose(r, k);
    const tone = color;
    g.save();
    g.translate(0, base);
    g.scale(sx, sy);
    const grad = g.createLinearGradient(0, -r * 1.8, 0, 0);
    grad.addColorStop(0, shade(tone, 0.18));
    grad.addColorStop(1, shade(tone, -0.35));
    g.fillStyle = grad;
    // Бесформенный бугристый ком, слегка кривой.
    g.beginPath();
    g.moveTo(-r * 1.05, 0);
    g.bezierCurveTo(-r * 1.15, -r * 1.0, -r * 0.7, -r * 1.55, -r * 0.1, -r * 1.7);
    g.bezierCurveTo(r * 0.35, -r * 1.85, r * 1.1, -r * 1.25, r * 1.0, 0);
    g.quadraticCurveTo(0, r * 0.15, -r * 1.05, 0);
    g.fill();
    // Потёки снизу: тянутся и капают в такт дыханию.
    const drip = (Math.sin(k * TAU) + 1) * 0.5;
    g.beginPath();
    for (const [dx, len] of [[-0.6, 0.35], [0.15, 0.5], [0.7, 0.28]] as const) {
      const l = r * len * (0.7 + drip * 0.5);
      g.moveTo(r * dx - r * 0.1, -r * 0.05);
      g.quadraticCurveTo(r * dx, l * 1.3, r * dx + r * 0.1, -r * 0.05);
    }
    g.fill();
    g.strokeStyle = rgba(HORROR.void, 0.6); g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-r * 1.05, 0);
    g.bezierCurveTo(-r * 1.15, -r * 1.0, -r * 0.7, -r * 1.55, -r * 0.1, -r * 1.7);
    g.bezierCurveTo(r * 0.35, -r * 1.85, r * 1.1, -r * 1.25, r * 1.0, 0);
    g.stroke();
    // Влажный холодный блик.
    g.fillStyle = 'rgba(214, 240, 200, 0.3)';
    g.beginPath(); g.ellipse(-r * 0.45, -r * 1.2, r * 0.2, r * 0.1, -0.6, 0, TAU); g.fill();
    g.restore();
    // Рот: тёмная щель под глазами.
    const mouthY = base - r * 0.55 * sy;
    g.fillStyle = HORROR.void;
    g.beginPath(); g.ellipse(r * 0.05, mouthY, r * 0.35 * sx, r * 0.07 + r * 0.05 * (sy - 0.9) * 5, 0.08, 0, TAU); g.fill();
  },
  eyes(g, r, k) {
    const { sx, sy, base } = slimePose(r, k);
    const eyeY = base - r * 1.0 * sy;
    // Разные по размеру глаза — неприятная асимметрия.
    eye(g, -r * 0.34 * sx, eyeY, r * 0.1, PALE_EYE);
    eye(g, r * 0.3 * sx, eyeY - r * 0.06, r * 0.075, PALE_EYE);
  },
};

/** Летучая мышь: фиолетово-серые перепонки на костистых пальцах, красные глазки. */
function batPose(r: number, k: number) {
  const flap = Math.sin(k * TAU);
  return { flap, lift: -flap * r * 0.18 - r * 0.2 };
}

const bat: Look = {
  body(g, r, color, k) {
    const { flap, lift } = batPose(r, k);
    g.save();
    g.translate(0, lift);
    for (const side of [-1, 1]) {
      const tipY = -r * 0.9 * flap;
      const membrane = g.createLinearGradient(0, -r, 0, r * 0.5);
      membrane.addColorStop(0, shade(color, 0.12));
      membrane.addColorStop(1, shade(color, -0.3));
      g.fillStyle = membrane;
      g.beginPath();
      g.moveTo(side * r * 0.4, -r * 0.2);
      g.quadraticCurveTo(side * r * 1.2, -r * 0.7 + tipY * 0.6, side * r * 2.05, tipY - r * 0.3);
      g.lineTo(side * r * 1.7, r * 0.05 + tipY * 0.3);
      g.lineTo(side * r * 1.45, r * 0.4 + tipY * 0.2);
      g.lineTo(side * r * 1.15, r * 0.15 + tipY * 0.1);
      g.lineTo(side * r * 0.85, r * 0.5 + tipY * 0.1);
      g.lineTo(side * r * 0.6, r * 0.2);
      g.lineTo(side * r * 0.4, r * 0.3);
      g.closePath();
      g.fill();
      // Кости пальцев крыла — светлые, лунные.
      g.strokeStyle = 'rgba(214, 204, 240, 0.5)'; g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(side * r * 0.45, -r * 0.15);
      g.lineTo(side * r * 2.0, tipY - r * 0.28);
      g.moveTo(side * r * 0.9, -r * 0.3 + tipY * 0.3);
      g.lineTo(side * r * 1.45, r * 0.38 + tipY * 0.2);
      g.moveTo(side * r * 0.7, -r * 0.2 + tipY * 0.2);
      g.lineTo(side * r * 0.85, r * 0.48 + tipY * 0.1);
      g.stroke();
    }
    // Острые уши и тело.
    g.fillStyle = shade(color, -0.22);
    g.beginPath();
    g.moveTo(-r * 0.5, -r * 0.4); g.lineTo(-r * 0.38, -r * 1.2); g.lineTo(-r * 0.1, -r * 0.55);
    g.moveTo(r * 0.5, -r * 0.4); g.lineTo(r * 0.38, -r * 1.2); g.lineTo(r * 0.1, -r * 0.55);
    g.fill();
    g.beginPath(); g.ellipse(0, 0, r * 0.58, r * 0.7, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(214, 204, 240, 0.35)'; g.lineWidth = 1; g.stroke();
    // Клыки.
    g.fillStyle = 'rgba(217, 211, 195, 0.75)';
    g.beginPath();
    g.moveTo(-r * 0.16, r * 0.18); g.lineTo(-r * 0.1, r * 0.42); g.lineTo(-r * 0.04, r * 0.18);
    g.moveTo(r * 0.04, r * 0.18); g.lineTo(r * 0.1, r * 0.42); g.lineTo(r * 0.16, r * 0.18);
    g.fill();
    g.restore();
  },
  eyes(g, r, k) {
    const { lift } = batPose(r, k);
    eye(g, -r * 0.24, lift - r * 0.12, r * 0.11, HORROR.bloodBright);
    eye(g, r * 0.24, lift - r * 0.12, r * 0.11, HORROR.bloodBright);
  },
};

/** Голем: серый могильный камень, в трещинах тлеет красное, шаг тяжёлый. */
function golemPose(r: number, k: number) {
  const stepWave = Math.sin(k * TAU);
  return { stepWave, drop: Math.abs(stepWave) * r * 0.1, tilt: stepWave * 0.06 };
}

const golem: Look = {
  body(g, r, color, k) {
    const { stepWave, drop, tilt } = golemPose(r, k);
    const tone = color;
    const dark = shade(tone, -0.45);
    for (const side of [-1, 1]) {
      const lift = Math.max(0, side * stepWave) * r * 0.25;
      g.fillStyle = dark;
      g.fillRect(side * r * 0.55 - r * 0.25, r * 0.45 - lift, r * 0.5, r * 0.45);
    }
    g.save();
    g.translate(0, drop);
    g.rotate(tilt);
    const grad = g.createLinearGradient(0, -r, 0, r * 0.6);
    grad.addColorStop(0, shade(tone, 0.15));
    grad.addColorStop(1, shade(tone, -0.35));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-r * 0.95, r * 0.55); g.lineTo(-r, -r * 0.45); g.lineTo(-r * 0.6, -r * 0.95);
    g.lineTo(-r * 0.15, -r * 0.82); g.lineTo(r * 0.55, -r); g.lineTo(r, -r * 0.4); g.lineTo(r * 0.95, r * 0.55);
    g.closePath(); g.fill();
    g.strokeStyle = HORROR.void; g.lineWidth = 1.5; g.stroke();
    // Длинные руки-валуны свисают почти до земли и качаются противоходом.
    for (const side of [-1, 1]) {
      g.fillStyle = shade(tone, -0.15);
      g.beginPath(); g.ellipse(side * r * 1.05, r * 0.2 - side * stepWave * r * 0.15, r * 0.28, r * 0.4, side * 0.2, 0, TAU); g.fill();
      g.stroke();
    }
    // Трещины, в которых тлеет кровавый свет.
    const cracks = () => {
      g.beginPath();
      g.moveTo(-r * 0.3, -r * 0.88); g.lineTo(-r * 0.12, -r * 0.55); g.lineTo(-r * 0.35, -r * 0.25); g.lineTo(-r * 0.2, r * 0.1);
      g.moveTo(r * 0.5, r * 0.05); g.lineTo(r * 0.28, r * 0.3); g.lineTo(r * 0.38, r * 0.5);
      g.moveTo(r * 0.1, -r * 0.1); g.lineTo(-r * 0.05, r * 0.2);
      g.stroke();
    };
    g.strokeStyle = rgba(HORROR.blood, 0.55); g.lineWidth = 3; cracks();
    g.strokeStyle = '#c23a3a'; g.lineWidth = 1; cracks();
    // Пасть: чёрный провал.
    g.fillStyle = HORROR.void;
    g.beginPath();
    g.moveTo(-r * 0.35, r * 0.0); g.lineTo(r * 0.35, r * 0.0); g.lineTo(r * 0.2, r * 0.2); g.lineTo(-r * 0.25, r * 0.18);
    g.closePath(); g.fill();
    g.restore();
  },
  eyes(g, r, k) {
    const { drop, tilt } = golemPose(r, k);
    g.save();
    g.translate(0, drop);
    g.rotate(tilt);
    // Узкие косые щели вместо глаз.
    g.save(); g.translate(-r * 0.33, -r * 0.38); g.rotate(0.25); eye(g, 0, 0, r * 0.13, HORROR.bloodBright, 0.35); g.restore();
    g.save(); g.translate(r * 0.33, -r * 0.38); g.rotate(-0.25); eye(g, 0, 0, r * 0.13, HORROR.bloodBright, 0.35); g.restore();
    g.restore();
  },
};

/** Призрак: бледный рваный саван, пустые глазницы и вытянутый в крике рот. */
function ghostPose(r: number, k: number) {
  const sway = Math.sin(k * TAU);
  return { sway, dy: sway * r * 0.15 - r * 0.15, rot: sway * 0.1 };
}

const ghost: Look = {
  body(g, r, color, k) {
    const { sway, dy, rot } = ghostPose(r, k);
    g.save();
    g.translate(0, dy);
    g.rotate(rot);
    const halo = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.6);
    halo.addColorStop(0, rgba(color, 0.2));
    halo.addColorStop(1, rgba(color, 0));
    g.fillStyle = halo;
    g.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
    g.globalAlpha = CREATURE_TONES.ghost.opacity;
    const body = g.createLinearGradient(0, -r, 0, r * 1.3);
    body.addColorStop(0, shade(color, 0.15));
    body.addColorStop(0.6, rgba(shade(color, -0.15), 0.6));
    body.addColorStop(1, rgba(shade(color, -0.15), 0));
    g.fillStyle = body;
    const tail = Math.sin(k * TAU * 2) * r * 0.14;
    // Вытянутая голова и рваный подол из длинных лоскутов.
    g.beginPath();
    g.moveTo(-r * 0.95, r * 0.6);
    g.bezierCurveTo(-r * 1.0, -r * 0.55, -r * 0.6, -r * 1.1, 0, -r * 1.1);
    g.bezierCurveTo(r * 0.6, -r * 1.1, r * 1.0, -r * 0.55, r * 0.95, r * 0.6);
    g.lineTo(r * 0.8, r * 1.35 + tail);
    g.lineTo(r * 0.5, r * 0.75);
    g.lineTo(r * 0.25, r * 1.5 - tail);
    g.lineTo(0, r * 0.8);
    g.lineTo(-r * 0.3, r * 1.45 + tail);
    g.lineTo(-r * 0.55, r * 0.8);
    g.lineTo(-r * 0.85, r * 1.3 - tail);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
    // Пустые глазницы и рот в беззвучном крике.
    g.fillStyle = '#07080d';
    g.beginPath();
    g.ellipse(-r * 0.32, -r * 0.3, r * 0.15, r * 0.26, 0.15, 0, TAU);
    g.moveTo(r * 0.47, -r * 0.3);
    g.ellipse(r * 0.32, -r * 0.3, r * 0.15, r * 0.26, -0.15, 0, TAU);
    g.fill();
    g.beginPath(); g.ellipse(0, r * 0.28, r * 0.12, r * 0.28 + sway * r * 0.05, 0, 0, TAU); g.fill();
    g.restore();
  },
  eyes(g, r, k) {
    const { dy, rot } = ghostPose(r, k);
    g.save();
    g.translate(0, dy);
    g.rotate(rot);
    // Крошечные бледные огоньки на дне глазниц.
    eye(g, -r * 0.32, -r * 0.24, r * 0.06, GHOST_EYE);
    eye(g, r * 0.32, -r * 0.24, r * 0.06, GHOST_EYE);
    g.restore();
  },
};

const LOOKS: Partial<Record<EnemyKind, Look>> = { slime, bat, golem, ghost };
/** Во сколько радиусов помещается кадр (крылья мыши шире тела, лоскуты призрака длиннее). */
const EXTENT: Partial<Record<EnemyKind, number>> = { bat: 2.3, golem: 1.6, ghost: 1.8 };

/** Кадры каждого вида врага; новый вид без своего рисунка получает силуэт жижи своего цвета. */
export class CreatureSprites {
  private cache = new Map<EnemyKind, FrameSet>();
  constructor(private dpr: number) {}

  get(kind: EnemyKind): FrameSet {
    let set = this.cache.get(kind);
    if (!set) {
      const def = ENEMIES[kind];
      const r = def.radius;
      const look = LOOKS[kind] ?? slime;
      // Новый вид без своей палитры получает приглушённый собственный цвет.
      const tone = kind in CREATURE_TONES ? CREATURE_TONES[kind as keyof typeof CREATURE_TONES] : null;
      const color = tone?.body ?? horrorTone(def.color, 0.35, 0.35);
      const half = Math.ceil(r * (EXTENT[kind] ?? 1.4) + 4);
      const shadow = kind === 'ghost' || kind === 'bat' ? groundShadow(r, 0.7, 0.3) : groundShadow(r);
      set = bakeFrames(FRAMES, half, this.dpr, shadow,
        (g, k) => look.body(g, r, color, k),
        (g, k) => look.eyes(g, r, k),
        tone?.rim ?? HORROR.moon);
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
