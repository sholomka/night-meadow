/**
 * Заготовки для быстрой отрисовки: offscreen-холсты со светящимися пятнами и
 * кадрами анимации. Рисуются один раз в разрешении экрана (с учётом devicePixelRatio),
 * дальше каждый кадр — только drawImage.
 */

export type Layer = HTMLCanvasElement;

/** Холст размером w×h CSS-пикселей; контекст уже масштабирован под dpr. */
export function makeLayer(w: number, h: number, dpr: number): { canvas: Layer; g: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * dpr));
  canvas.height = Math.max(1, Math.ceil(h * dpr));
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas 2D is unavailable');
  g.scale(dpr, dpr);
  return { canvas, g };
}

/** '#rrggbb' → [r, g, b]. */
export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Смешивает цвет с белым (k > 0) или чёрным (k < 0). */
export function shade(hex: string, k: number): string {
  const [r, g, b] = rgb(hex);
  const t = k > 0 ? 255 : 0;
  const a = Math.abs(k);
  const mix = (c: number) => Math.round(c + (t - c) * a);
  return `#${((1 << 24) | (mix(r) << 16) | (mix(g) << 8) | mix(b)).toString(16).slice(1)}`;
}

const GLOW_SIZE = 64;

/**
 * Мягкие светящиеся пятна по цвету. Рисуются в режиме 'lighter' (аддитивно),
 * поэтому перекрытия складываются в яркий свет, а не в грязь.
 */
export class GlowCache {
  private cache = new Map<string, Layer>();
  constructor(private dpr: number) {}

  get(color: string): Layer {
    let sprite = this.cache.get(color);
    if (!sprite) {
      const { canvas, g } = makeLayer(GLOW_SIZE, GLOW_SIZE, this.dpr);
      const c = GLOW_SIZE / 2;
      const grad = g.createRadialGradient(c, c, 0, c, c, c);
      grad.addColorStop(0, rgba(color, 1));
      grad.addColorStop(0.18, rgba(color, 0.65));
      grad.addColorStop(0.45, rgba(color, 0.18));
      grad.addColorStop(1, rgba(color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
      sprite = canvas;
      this.cache.set(color, sprite);
    }
    return sprite;
  }

  /** Рисует пятно радиусом r в текущем режиме смешивания. */
  draw(g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): void {
    g.drawImage(this.get(color), x - r, y - r, r * 2, r * 2);
  }
}

/** Набор кадров анимации одного существа: обычные и «вспышка попадания». */
export interface FrameSet {
  frames: Layer[];
  flash: Layer[];
  /**
   * Слой поверх темноты: тонкая холодная обводка по контуру тела и светящиеся глаза
   * того же кадра. Рисуется аддитивно, чтобы силуэт врага отделялся от ночи.
   */
  overlay: Layer[];
  /** Половина стороны кадра в CSS-пикселях: кадр рисуется от (x - half, y - half). */
  half: number;
}

/** Обводка по контуру: толщина в CSS-пикселях и яркость. */
export const RIM = { width: 1.1, alpha: 0.32 } as const;
const RIM_DIRS = 8;

/**
 * Рисует кадры функцией draw(g, k), где k ∈ [0, 1) — доля цикла анимации.
 * Центр существа — в (0, 0) контекста. eyes(g, k) рисует только глаза в той же позе,
 * rim — цвет лунной обводки силуэта (без него обводки нет).
 */
export function bakeFrames(
  count: number,
  half: number,
  dpr: number,
  shadow: (g: CanvasRenderingContext2D, k: number) => void,
  body: (g: CanvasRenderingContext2D, k: number) => void,
  eyes: (g: CanvasRenderingContext2D, k: number) => void = () => {},
  rim?: string,
): FrameSet {
  const frames: Layer[] = [];
  const flash: Layer[] = [];
  const eyeFrames: Layer[] = [];
  const size = half * 2;
  for (let i = 0; i < count; i++) {
    const k = i / count;
    const bodyLayer = makeLayer(size, size, dpr);
    bodyLayer.g.translate(half, half);
    body(bodyLayer.g, k);

    const normal = makeLayer(size, size, dpr);
    normal.g.translate(half, half);
    shadow(normal.g, k);
    normal.g.drawImage(bodyLayer.canvas, -half, -half, size, size);
    frames.push(normal.canvas);

    const top = makeLayer(size, size, dpr);
    if (rim) drawRim(top.g, bodyLayer.canvas, size, rim);
    top.g.translate(half, half);
    eyes(top.g, k);
    eyeFrames.push(top.canvas);

    // Вспышка: тот же силуэт, залитый цветом кости; тень остаётся тенью.
    bodyLayer.g.globalCompositeOperation = 'source-atop';
    bodyLayer.g.fillStyle = 'rgba(232, 224, 206, 0.8)';
    bodyLayer.g.fillRect(-half, -half, size, size);
    const lit = makeLayer(size, size, dpr);
    lit.g.translate(half, half);
    shadow(lit.g, k);
    lit.g.drawImage(bodyLayer.canvas, -half, -half, size, size);
    flash.push(lit.canvas);
  }
  return { frames, flash, overlay: eyeFrames, half };
}

/**
 * Контур силуэта: тело, сдвинутое во все стороны на RIM.width, залитое цветом обводки,
 * минус само тело. Получается тонкое светлое кольцо снаружи силуэта.
 */
function drawRim(g: CanvasRenderingContext2D, body: Layer, size: number, color: string): void {
  const ring = makeLayer(size, size, 1);
  ring.canvas.width = body.width; ring.canvas.height = body.height;
  const rg = ring.g;
  const px = (RIM.width * body.width) / size;
  for (let i = 0; i < RIM_DIRS; i++) {
    const a = (i / RIM_DIRS) * Math.PI * 2;
    rg.drawImage(body, Math.cos(a) * px, Math.sin(a) * px);
  }
  rg.globalCompositeOperation = 'source-in';
  rg.fillStyle = rgba(color, RIM.alpha);
  rg.fillRect(0, 0, body.width, body.height);
  rg.globalCompositeOperation = 'destination-out';
  rg.drawImage(body, 0, 0);
  g.drawImage(ring.canvas, 0, 0, size, size);
}
