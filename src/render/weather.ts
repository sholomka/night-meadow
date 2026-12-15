import type { GameState } from '../core/types';
import { storySetting } from './three/saga-land';
/**
 * Погода локации: светлячки над поляной, косой дождь над топью, пепел и искры в руинах,
 * метель с порывами в горах. Частицы живут только в рендерере, состояние игры не трогают.
 *
 * Частицы хранятся в координатах экрана и при движении камеры сдвигаются с параллаксом
 * (ближние быстрее дальних), поэтому их число не зависит от размера мира: несколько сотен
 * точек на кадр, по одному fill или stroke на слой.
 */
import type { WeatherKind } from './biomes';
import type { GlowCache } from './sprites';

const TAU = Math.PI * 2;

interface Particle {
  x: number;
  y: number;
  /** Глубина 0.35…1: ближние частицы крупнее, ярче и быстрее. */
  z: number;
  /** Своя фаза мерцания и покачивания. */
  seed: number;
}

/** Сколько частиц держит каждая погода (основной слой, второй слой). */
export const WEATHER_COUNTS: Record<WeatherKind, readonly [number, number]> = {
  fireflies: [34, 0],
  rain: [150, 0],
  ash: [90, 26],
  snow: [320, 0],
};

/** Запас за краем экрана, чтобы частицы не появлялись прямо в кадре. */
const PAD = 40;

/**
 * Сила порыва метели 0…1: долгие затишья и короткие нарастающие порывы.
 * Чистая функция времени — проверяется тестом.
 */
export function gustStrength(t: number): number {
  const slow = Math.sin(t * 0.21) * 0.6 + Math.sin(t * 0.53 + 1.7) * 0.4;
  const k = Math.max(0, (slow - 0.35) / 0.65);
  return Math.min(1, k * k * (3 - 2 * k));
}

/** Ветер по горизонтали и скорость падения ближних частиц, пикселей в секунду. */
export function windAt(kind: WeatherKind, t: number): { vx: number; vy: number } {
  switch (kind) {
    case 'rain': return { vx: -70, vy: 620 };
    case 'ash': return { vx: 14 + Math.sin(t * 0.3) * 10, vy: 26 };
    case 'snow': return { vx: -30 - gustStrength(t) * 260, vy: 60 + gustStrength(t) * 30 };
    default: return { vx: 0, vy: 0 };
  }
}

export class Weather {
  private main: Particle[] = [];
  /** Второй слой: искры над руинами. */
  private extra: Particle[] = [];
  private w = 0;
  private h = 0;
  private camX = NaN;
  private camY = NaN;
  private time = 0;

  constructor(readonly kind: WeatherKind) {}

  /** Двигает частицы по ветру. Вызывается и на паузе: погода не замирает. */
  update(dt: number): void {
    this.time += dt;
    if (this.w === 0) return;
    const t = this.time;
    const wind = windAt(this.kind, t);
    for (const p of this.main) {
      if (this.kind === 'fireflies') {
        p.x += Math.sin(t * 0.6 + p.seed) * 14 * dt;
        p.y += Math.cos(t * 0.45 + p.seed * 1.3) * 10 * dt;
      } else if (this.kind === 'ash') {
        p.x += (wind.vx + Math.sin(t * 1.3 + p.seed) * 12) * p.z * dt;
        p.y += wind.vy * p.z * dt;
      } else {
        // Снежинки покачиваются, капли летят ровно.
        const sway = this.kind === 'snow' ? Math.sin(t * 1.7 + p.seed) * 18 : 0;
        p.x += (wind.vx + sway) * p.z * dt;
        p.y += wind.vy * p.z * dt;
      }
      this.wrap(p);
    }
    for (const p of this.extra) {
      // Искры поднимаются от жаровен и гаснут на лету.
      p.x += Math.sin(t * 2.1 + p.seed) * 20 * dt;
      p.y -= (40 + p.z * 50) * dt;
      this.wrap(p);
    }
  }

  /**
   * Рисует погоду поверх ночи. Слой 'solid' — в обычном режиме (дождь, пепел, снег),
   * 'glow' — в режиме 'lighter' (светлячки, искры).
   */
  draw(g: CanvasRenderingContext2D, glow: GlowCache, layer: 'solid' | 'glow', w: number, h: number, camX: number, camY: number): void {
    if (layer === 'solid') this.follow(w, h, camX, camY);
    const t = this.time;
    if (layer === 'glow') {
      if (this.kind === 'fireflies') {
        for (const p of this.main) {
          const blink = Math.max(0, Math.sin(t * (0.9 + p.z * 0.6) + p.seed * 7));
          if (blink < 0.08) continue;
          g.globalAlpha = blink * 0.55 * p.z;
          glow.draw(g, '#c8e070', p.x, p.y, 9 * p.z + 3);
          g.globalAlpha = blink * 0.9;
          glow.draw(g, '#f4ffc8', p.x, p.y, 1.8 + p.z);
        }
      }
      for (const p of this.extra) {
        const life = 0.5 + 0.5 * Math.sin(t * 3 + p.seed * 5);
        g.globalAlpha = life * 0.7;
        glow.draw(g, '#ff8a3a', p.x, p.y, 4 + p.z * 4);
      }
      g.globalAlpha = 1;
      return;
    }

    if (this.kind === 'rain') {
      const wind = windAt('rain', t);
      const len = 0.03;
      g.strokeStyle = 'rgba(170, 205, 200, 0.28)'; g.lineWidth = 1; g.lineCap = 'round';
      g.beginPath();
      for (const p of this.main) {
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - wind.vx * len * p.z, p.y - wind.vy * len * p.z);
      }
      g.stroke();
      // Круги от капель на земле: короткая вспышка в случайной точке.
      g.strokeStyle = 'rgba(170, 205, 200, 0.18)';
      g.beginPath();
      for (let i = 0; i < 14; i++) {
        const p = this.main[i * 7];
        if (!p) break;
        const k = ((t * 1.6 + p.seed) % 1 + 1) % 1;
        const rx = (p.seed * 977) % w, ry = (p.seed * 593) % h;
        g.moveTo(rx + 2 + k * 7, ry);
        g.ellipse(rx, ry, 2 + k * 7, 1 + k * 3, 0, 0, TAU);
      }
      g.stroke();
    } else if (this.kind === 'ash') {
      g.fillStyle = 'rgba(150, 140, 150, 0.45)';
      g.beginPath();
      for (const p of this.main) {
        const s = 0.8 + p.z * 1.6;
        g.rect(p.x, p.y, s, s * 0.7);
      }
      g.fill();
    } else if (this.kind === 'snow') {
      const gust = gustStrength(t);
      // В порыв мир чуть белеет: метель застилает обзор.
      if (gust > 0.02) {
        g.fillStyle = `rgba(214, 230, 246, ${(0.07 * gust).toFixed(3)})`;
        g.fillRect(0, 0, w, h);
      }
      // Два слоя: дальние мелкие и тусклые, ближние крупные и яркие.
      for (const near of [false, true]) {
        g.fillStyle = near ? 'rgba(240, 246, 255, 0.85)' : 'rgba(200, 218, 240, 0.5)';
        g.beginPath();
        for (const p of this.main) {
          if ((p.z > 0.7) !== near) continue;
          const s = 1 + p.z * 2.6;
          // В порыв снежинки вытягиваются в штрихи по ветру.
          const stretch = 1 + gust * 3 * p.z;
          g.rect(p.x, p.y, s * stretch, s);
        }
        g.fill();
      }
    }
  }

  /** Подстраивается под экран и сдвигает частицы вслед за камерой (параллакс). */
  private follow(w: number, h: number, camX: number, camY: number): void {
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h;
      this.main = this.spawn(WEATHER_COUNTS[this.kind][0]);
      this.extra = this.spawn(WEATHER_COUNTS[this.kind][1]);
    }
    if (Number.isFinite(this.camX)) {
      const dx = camX - this.camX, dy = camY - this.camY;
      // Скачок камеры (новый забег) не тащит частицы через весь экран.
      if (Math.abs(dx) < 400 && Math.abs(dy) < 400) {
        for (const p of this.main) { p.x -= dx * p.z; p.y -= dy * p.z; this.wrap(p); }
        for (const p of this.extra) { p.x -= dx * p.z; p.y -= dy * p.z; this.wrap(p); }
      }
    }
    this.camX = camX; this.camY = camY;
  }

  private spawn(count: number): Particle[] {
    const out: Particle[] = [];
    for (let i = 0; i < count; i++) {
      out.push({
        x: Math.random() * (this.w + PAD * 2) - PAD,
        y: Math.random() * (this.h + PAD * 2) - PAD,
        z: 0.35 + Math.random() * 0.65,
        seed: Math.random() * 100,
      });
    }
    return out;
  }

  /** Частица, ушедшая за край, возвращается с противоположного края. */
  private wrap(p: Particle): void {
    const spanX = this.w + PAD * 2, spanY = this.h + PAD * 2;
    if (p.x < -PAD) p.x += spanX; else if (p.x > this.w + PAD) p.x -= spanX;
    if (p.y < -PAD) p.y += spanY; else if (p.y > this.h + PAD) p.y -= spanY;
  }
}


export function drawWeather(g: CanvasRenderingContext2D, s: GameState, w: number, h: number, reduced: boolean): void {
  const zone = s.story?.zone;
  if (!zone || w <= 0 || h <= 0) return;
  const outside = zone === 'bridge' || zone === 'forest' || zone === 'village';
  const t = reduced ? 0 : s.time;
  const setting = storySetting(s,zone);
  const tint = setting?.fog ?? (zone === 'lair' ? '226,109,66' : zone === 'temple' ? '217,183,243' : '162,210,227');
  g.save();
  // Полосы тумана у краёв оставляют открытым центр боя.
  const fog = g.createLinearGradient(0, 0, 0, h);
  fog.addColorStop(0, `rgba(${tint},.16)`);
  fog.addColorStop(.38 + .06 * Math.sin(t * .29), `rgba(${tint},0)`);
  fog.addColorStop(.7, `rgba(${tint},0)`);
  fog.addColorStop(1, `rgba(${tint},.09)`);
  g.fillStyle = fog;
  g.fillRect(0, 0, w, h);
  if (setting && setting.kind!=='town' && !reduced) {
    // В закрытых залах медленно дрейфуют пыль, споры и ледяная крошка.
    const snow = setting.kind==='ridge' || setting.kind==='citadel';
    const sparks = s.chapterId==='ruins';
    const count = Math.ceil(Math.min(128,w*h/6500)*(snow ? 1 : sparks ? .58 : .38));
    const gust = snow ? 48*Math.sin(t*.73) : 0;
    for (let layer=0;layer<2;layer++) {
      const speed = layer ? 1 : .58;
      const fall = (snow ? 67 : setting.kind==='ice' ? 18 : sparks ? -38 : -12)*speed*t;
      g.strokeStyle = 'rgba('+tint+(layer ? ',.68)' : ',.38)');
      g.lineWidth = layer ? 2 : 1.2;
      g.lineCap = 'round';
      g.beginPath();
      for (let i=layer;i<count;i+=2) {
        const drift = Math.sin(i*3+t*speed)*11 + (snow ? gust-37*t : 6*t)*speed;
        const x = ((i*.618034%1 + drift/(w+16))%1+1)%1*(w+16)-8;
        const y = ((i*.414214%1 + fall/(h+16))%1+1)%1*(h+16)-8;
        g.moveTo(x,y);
        g.lineTo(x+(snow ? -2 : .4),y+(sparks ? -3 : snow ? 2 : 1)*speed);
      }
      g.stroke();
    }
  } else if ((setting || outside) && !reduced) {
    // Два общих пути на весь дождь. Положение зависит только от времени симуляции.
    const density = setting ? (setting.inner ? .75 : 1) : zone === 'bridge' ? 1 : zone === 'forest' ? .65 : .4;
    const count = Math.ceil(Math.min(128, w * h / 6600) * density);
    for (let layer = 0; layer < 2; layer++) {
      const fall = t * (360 + 260 * layer);
      const length = 8 + layer * 7;
      g.strokeStyle = layer ? 'rgba(204,231,255,.31)' : 'rgba(178,215,245,.18)';
      g.lineWidth = layer ? 1.15 : .8;
      g.beginPath();
      for (let i = layer; i < count; i += 2) {
        const x = ((i * .618034 % 1) * (w + 8) + fall * .22) % (w + 8) - 4;
        const y = ((i * .414214 % 1) * (h + length) + fall) % (h + length) - length;
        g.moveTo(x, y);
        g.lineTo(x + length * .22, y + length);
      }
      g.stroke();
    }
  }
  g.restore();
}
