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
const CYCLE_SPEED: Partial<Record<EnemyKind, number>> = {
  slime: 3.6, bat: 16, golem: 3.2, ghost: 3,
  rotcap: 7, lurker: 4, gargoyle: 6, wraith: 3.4, iceGolem: 2.8,
};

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

/** Ходячая поганка Поляны: бурая шляпка в пятнах, ножка-тело, семенящие корешки. */
function rotcapPose(r: number, k: number) {
  const s = Math.sin(k * TAU);
  return { bob: -Math.abs(s) * r * 0.18, tilt: s * 0.12 };
}

const rotcap: Look = {
  body(g, r, color, k) {
    const { bob, tilt } = rotcapPose(r, k);
    const s = Math.sin(k * TAU);
    // Корешки-ножки шагают по очереди.
    g.strokeStyle = shade(color, -0.4); g.lineWidth = r * 0.14; g.lineCap = 'round';
    g.beginPath();
    for (const side of [-1, 1]) {
      const lift = Math.max(0, side * s) * r * 0.25;
      g.moveTo(side * r * 0.2, r * 0.4); g.lineTo(side * r * 0.45, r * 0.9 - lift);
    }
    g.stroke();
    g.save();
    g.translate(0, bob);
    g.rotate(tilt);
    // Бледная ножка с юбочкой.
    g.fillStyle = '#a89c86';
    g.beginPath(); g.ellipse(0, r * 0.2, r * 0.38, r * 0.55, 0, 0, TAU); g.fill();
    g.strokeStyle = rgba(HORROR.void, 0.6); g.lineWidth = 1; g.stroke();
    // Шляпка: широкий купол, снизу пластинки.
    const cap = g.createLinearGradient(0, -r * 1.1, 0, -r * 0.1);
    cap.addColorStop(0, shade(color, 0.2)); cap.addColorStop(1, shade(color, -0.35));
    g.fillStyle = cap;
    g.beginPath(); g.moveTo(-r * 1.05, -r * 0.2);
    g.bezierCurveTo(-r * 1.0, -r * 1.25, r * 1.0, -r * 1.25, r * 1.05, -r * 0.2);
    g.quadraticCurveTo(0, r * 0.05, -r * 1.05, -r * 0.2); g.fill();
    g.strokeStyle = HORROR.void; g.lineWidth = 1.2; g.stroke();
    g.strokeStyle = rgba(HORROR.void, 0.45); g.lineWidth = 0.7;
    g.beginPath();
    for (let i = -3; i <= 3; i++) { g.moveTo(i * r * 0.12, -r * 0.12); g.lineTo(i * r * 0.2, -r * 0.02); }
    g.stroke();
    // Бледные пятна-бородавки на шляпке.
    g.fillStyle = 'rgba(226, 214, 190, 0.7)';
    for (const [x, y, s2] of [[-0.5, -0.6, 0.12], [0.1, -0.82, 0.1], [0.55, -0.5, 0.14], [-0.15, -0.45, 0.07]] as const) {
      g.beginPath(); g.arc(x * r, y * r, s2 * r, 0, TAU); g.fill();
    }
    // Чёрная щель рта на ножке.
    g.fillStyle = HORROR.void;
    g.beginPath(); g.ellipse(0, r * 0.38, r * 0.16, r * 0.06, 0, 0, TAU); g.fill();
    g.restore();
  },
  eyes(g, r, k) {
    const { bob, tilt } = rotcapPose(r, k);
    g.save(); g.translate(0, bob); g.rotate(tilt);
    eye(g, -r * 0.16, r * 0.12, r * 0.08, '#e8d48a');
    eye(g, r * 0.16, r * 0.12, r * 0.08, '#e8d48a');
    g.restore();
  },
};

/** Болотный хищник Топи: низкая широкая туша с гребнем, тина свисает с боков, пасть до ушей. */
function lurkerPose(r: number, k: number) {
  const s = Math.sin(k * TAU);
  return { sx: 1 + s * 0.06, crawl: s * r * 0.08 };
}

const lurker: Look = {
  body(g, r, color, k) {
    const { sx, crawl } = lurkerPose(r, k);
    g.save();
    g.translate(0, r * 0.25);
    g.scale(sx, 1 / sx);
    // Перепончатые лапы по бокам.
    g.fillStyle = shade(color, -0.35);
    for (const side of [-1, 1]) {
      for (const f of [-1, 1]) {
        g.beginPath();
        g.ellipse(side * r * 0.95, f * r * 0.3 + side * f * crawl, r * 0.32, r * 0.16, side * 0.5, 0, TAU);
        g.fill();
      }
    }
    // Туша: приплюснутый бугристый овал.
    const body = g.createLinearGradient(0, -r * 0.8, 0, r * 0.6);
    body.addColorStop(0, shade(color, 0.12)); body.addColorStop(1, shade(color, -0.4));
    g.fillStyle = body;
    g.beginPath(); g.ellipse(0, 0, r * 1.0, r * 0.62, 0, 0, TAU); g.fill();
    g.strokeStyle = rgba(HORROR.void, 0.7); g.lineWidth = 1.2; g.stroke();
    // Гребень по спине.
    g.fillStyle = shade(color, -0.25);
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(i * r * 0.22 - r * 0.09, -r * 0.5); g.lineTo(i * r * 0.22, -r * 0.82 - (i % 2 ? 0 : r * 0.1)); g.lineTo(i * r * 0.22 + r * 0.09, -r * 0.5);
    }
    g.fill();
    // Свисающая тина.
    g.strokeStyle = 'rgba(96, 130, 84, 0.75)'; g.lineWidth = 1.3; g.lineCap = 'round';
    g.beginPath();
    for (const x of [-0.75, -0.35, 0.4, 0.8]) { g.moveTo(x * r, r * 0.3); g.lineTo(x * r + crawl * 0.5, r * 0.62); }
    g.stroke();
    // Широкая пасть с иглами-зубами.
    g.fillStyle = HORROR.void;
    g.beginPath(); g.moveTo(-r * 0.62, r * 0.05); g.quadraticCurveTo(0, r * 0.42, r * 0.62, r * 0.05);
    g.quadraticCurveTo(0, r * 0.2, -r * 0.62, r * 0.05); g.fill();
    g.fillStyle = 'rgba(217, 211, 195, 0.8)';
    g.beginPath();
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) { g.moveTo(x * r - 1, r * 0.12); g.lineTo(x * r, r * 0.24); g.lineTo(x * r + 1, r * 0.12); }
    g.fill();
    g.restore();
  },
  eyes(g, r, k) {
    const { sx } = lurkerPose(r, k);
    // Глаза на макушке, как у жабы: жёлто-зелёные и разные.
    eye(g, -r * 0.42 * sx, r * 0.25 - r * 0.32, r * 0.11, '#c8e66a');
    eye(g, r * 0.42 * sx, r * 0.25 - r * 0.36, r * 0.13, '#c8e66a');
  },
};

/** Каменная горгулья Руин: сложенные крылья-плиты, рога, когти, присевшая поза хищника. */
function gargoylePose(r: number, k: number) {
  const s = Math.sin(k * TAU);
  return { flap: s, hop: -Math.max(0, s) * r * 0.2 };
}

const gargoyle: Look = {
  body(g, r, color, k) {
    const { flap, hop } = gargoylePose(r, k);
    g.save();
    g.translate(0, hop);
    // Крылья: угловатые каменные плиты, взмахивают тяжело.
    for (const side of [-1, 1]) {
      const tip = -r * 0.5 * flap;
      g.fillStyle = shade(color, -0.3);
      g.beginPath();
      g.moveTo(side * r * 0.4, -r * 0.35);
      g.lineTo(side * r * 1.6, -r * 0.95 + tip);
      g.lineTo(side * r * 1.5, -r * 0.2 + tip * 0.6);
      g.lineTo(side * r * 1.15, r * 0.1 + tip * 0.3);
      g.lineTo(side * r * 0.5, r * 0.25);
      g.closePath(); g.fill();
      g.strokeStyle = rgba(HORROR.void, 0.7); g.lineWidth = 1; g.stroke();
      g.strokeStyle = 'rgba(200, 190, 220, 0.25)';
      g.beginPath(); g.moveTo(side * r * 0.45, -r * 0.3); g.lineTo(side * r * 1.55, -r * 0.9 + tip); g.stroke();
    }
    // Присевшее тело.
    const body = g.createLinearGradient(0, -r * 0.9, 0, r * 0.9);
    body.addColorStop(0, shade(color, 0.15)); body.addColorStop(1, shade(color, -0.4));
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(-r * 0.55, r * 0.8); g.lineTo(-r * 0.62, -r * 0.1); g.lineTo(-r * 0.42, -r * 0.62);
    g.lineTo(r * 0.42, -r * 0.62); g.lineTo(r * 0.62, -r * 0.1); g.lineTo(r * 0.55, r * 0.8);
    g.closePath(); g.fill();
    g.strokeStyle = HORROR.void; g.lineWidth = 1.3; g.stroke();
    // Рога.
    g.fillStyle = shade(color, -0.2);
    g.beginPath();
    g.moveTo(-r * 0.4, -r * 0.6); g.lineTo(-r * 0.62, -r * 1.12); g.lineTo(-r * 0.18, -r * 0.62);
    g.moveTo(r * 0.4, -r * 0.6); g.lineTo(r * 0.62, -r * 1.12); g.lineTo(r * 0.18, -r * 0.62);
    g.fill();
    // Трещины в камне и когти.
    g.strokeStyle = rgba(HORROR.void, 0.65); g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(-r * 0.2, r * 0.05); g.lineTo(0, r * 0.35); g.lineTo(-r * 0.12, r * 0.6); g.stroke();
    g.fillStyle = HORROR.bone;
    g.beginPath();
    for (const x of [-0.5, -0.3, 0.3, 0.5]) { g.moveTo(x * r - 1.2, r * 0.8); g.lineTo(x * r, r * 1.0); g.lineTo(x * r + 1.2, r * 0.8); }
    g.fill();
    // Оскал.
    g.fillStyle = HORROR.void;
    g.fillRect(-r * 0.25, -r * 0.12, r * 0.5, r * 0.12);
    g.restore();
  },
  eyes(g, r, k) {
    const { hop } = gargoylePose(r, k);
    // Фиолетовые руны вместо глаз — как камни с рунами на плитах.
    eye(g, -r * 0.22, hop - r * 0.36, r * 0.09, '#b49cff');
    eye(g, r * 0.22, hop - r * 0.36, r * 0.09, '#b49cff');
  },
};

/** Ледяной дух Гор: длинный рваный плащ из инея, корона сосулек, внизу метёт позёмка. */
function wraithPose(r: number, k: number) {
  const sway = Math.sin(k * TAU);
  return { dy: sway * r * 0.12 - r * 0.2, lean: sway * 0.14 };
}

const wraith: Look = {
  body(g, r, color, k) {
    const { dy, lean } = wraithPose(r, k);
    g.save();
    g.translate(0, dy);
    g.rotate(lean);
    g.globalAlpha = CREATURE_TONES.wraith.opacity;
    const body = g.createLinearGradient(0, -r, 0, r * 1.5);
    body.addColorStop(0, shade(color, 0.2));
    body.addColorStop(0.55, rgba(shade(color, -0.1), 0.7));
    body.addColorStop(1, rgba(shade(color, -0.1), 0));
    g.fillStyle = body;
    const flutter = Math.sin(k * TAU * 2) * r * 0.18;
    // Капюшон и косой подол: дух летит против ветра.
    g.beginPath();
    g.moveTo(-r * 0.8, r * 0.3);
    g.quadraticCurveTo(-r * 0.85, -r * 1.05, 0, -r * 1.05);
    g.quadraticCurveTo(r * 0.85, -r * 1.05, r * 0.8, r * 0.3);
    g.lineTo(r * 1.15, r * 1.25 + flutter);
    g.lineTo(r * 0.45, r * 0.9);
    g.lineTo(r * 0.3, r * 1.55 - flutter);
    g.lineTo(-r * 0.15, r * 0.95);
    g.lineTo(-r * 0.55, r * 1.4 + flutter);
    g.lineTo(-r * 0.6, r * 0.8);
    g.closePath(); g.fill();
    g.globalAlpha = 1;
    // Корона из сосулек.
    g.fillStyle = '#e6f6ff';
    g.beginPath();
    for (const [x, h] of [[-0.45, 0.35], [-0.2, 0.55], [0.05, 0.42], [0.3, 0.6], [0.5, 0.3]] as const) {
      g.moveTo(x * r - r * 0.08, -r * 0.92); g.lineTo(x * r, -r * (0.92 + h)); g.lineTo(x * r + r * 0.08, -r * 0.92);
    }
    g.fill();
    // Тёмный провал под капюшоном.
    g.fillStyle = '#081420';
    g.beginPath(); g.ellipse(0, -r * 0.32, r * 0.48, r * 0.42, 0, 0, TAU); g.fill();
    g.restore();
  },
  eyes(g, r, k) {
    const { dy, lean } = wraithPose(r, k);
    g.save(); g.translate(0, dy); g.rotate(lean);
    eye(g, -r * 0.18, -r * 0.36, r * 0.08, '#8fe3ff', 0.6);
    eye(g, r * 0.18, -r * 0.36, r * 0.08, '#8fe3ff', 0.6);
    g.restore();
  },
};

/** Ледяной голем Гор: глыба синеватого льда, кристаллы на плечах, снег на макушке. */
const iceGolem: Look = {
  body(g, r, color, k) {
    const { stepWave, drop, tilt } = golemPose(r, k);
    const dark = shade(color, -0.45);
    for (const side of [-1, 1]) {
      const lift = Math.max(0, side * stepWave) * r * 0.25;
      g.fillStyle = dark;
      g.fillRect(side * r * 0.5 - r * 0.24, r * 0.45 - lift, r * 0.48, r * 0.45);
    }
    g.save();
    g.translate(0, drop);
    g.rotate(tilt);
    const grad = g.createLinearGradient(-r, -r, r, r * 0.6);
    grad.addColorStop(0, shade(color, 0.3));
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, shade(color, -0.4));
    g.fillStyle = grad;
    // Граненая глыба.
    g.beginPath();
    g.moveTo(-r * 0.9, r * 0.55); g.lineTo(-r * 0.98, -r * 0.3); g.lineTo(-r * 0.5, -r * 0.9);
    g.lineTo(r * 0.35, -r * 0.95); g.lineTo(r * 0.98, -r * 0.35); g.lineTo(r * 0.9, r * 0.55);
    g.closePath(); g.fill();
    g.strokeStyle = '#0a1622'; g.lineWidth = 1.5; g.stroke();
    // Грани льда: светлые линии сколов.
    g.strokeStyle = 'rgba(220, 244, 255, 0.45)'; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-r * 0.5, -r * 0.9); g.lineTo(-r * 0.2, -r * 0.2); g.lineTo(r * 0.35, -r * 0.95);
    g.moveTo(-r * 0.2, -r * 0.2); g.lineTo(-r * 0.4, r * 0.5);
    g.moveTo(-r * 0.2, -r * 0.2); g.lineTo(r * 0.6, r * 0.1);
    g.stroke();
    // Кристаллы на плечах.
    g.fillStyle = '#cfeeff';
    g.beginPath();
    for (const side of [-1, 1]) {
      g.moveTo(side * r * 0.95, -r * 0.3); g.lineTo(side * r * 1.25, -r * 1.05); g.lineTo(side * r * 0.72, -r * 0.62);
      g.moveTo(side * r * 0.7, -r * 0.6); g.lineTo(side * r * 0.75, -r * 1.25); g.lineTo(side * r * 0.45, -r * 0.82);
    }
    g.fill();
    // Снежная шапка.
    g.fillStyle = 'rgba(236, 244, 250, 0.9)';
    g.beginPath(); g.ellipse(-r * 0.1, -r * 0.88, r * 0.42, r * 0.12, 0.05, 0, TAU); g.fill();
    // Руки-глыбы.
    for (const side of [-1, 1]) {
      g.fillStyle = shade(color, -0.15);
      g.beginPath(); g.ellipse(side * r * 1.05, r * 0.2 - side * stepWave * r * 0.15, r * 0.28, r * 0.4, side * 0.2, 0, TAU); g.fill();
      g.strokeStyle = '#0a1622'; g.lineWidth = 1.2; g.stroke();
    }
    // Пасть: тёмная трещина.
    g.fillStyle = '#081420';
    g.beginPath(); g.moveTo(-r * 0.3, r * 0.05); g.lineTo(r * 0.3, r * 0.02); g.lineTo(r * 0.12, r * 0.2); g.lineTo(-r * 0.2, r * 0.18); g.closePath(); g.fill();
    g.restore();
  },
  eyes(g, r, k) {
    const { drop, tilt } = golemPose(r, k);
    g.save(); g.translate(0, drop); g.rotate(tilt);
    eye(g, -r * 0.3, -r * 0.35, r * 0.11, '#7fd8ff', 0.5);
    eye(g, r * 0.3, -r * 0.35, r * 0.11, '#7fd8ff', 0.5);
    g.restore();
  },
};

const LOOKS: Partial<Record<EnemyKind, Look>> = { slime, bat, golem, ghost, rotcap, lurker, gargoyle, wraith, iceGolem };
/** Во сколько радиусов помещается кадр (крылья мыши шире тела, лоскуты призрака длиннее). */
const EXTENT: Partial<Record<EnemyKind, number>> = { bat: 2.3, golem: 1.6, ghost: 1.8, gargoyle: 1.75, wraith: 1.8, iceGolem: 1.6, lurker: 1.45 };
/** Летучие виды: тень бледнее и меньше. */
const FLYING: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['ghost', 'bat', 'wraith', 'gargoyle']);

/** Есть ли у вида собственный рисунок (а не запасной силуэт жижи). */
export function hasOwnLook(kind: EnemyKind): boolean {
  return kind in LOOKS;
}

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
      const shadow = FLYING.has(kind) ? groundShadow(r, 0.7, 0.3) : groundShadow(r);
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
