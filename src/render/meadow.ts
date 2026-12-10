/**
 * Ночная поляна: земля с декором, светлячки и туман. Декор привязан к миру —
 * что лежит в тайле, решает хеш его координат, поэтому трава и цветы не «плывут».
 * Земля рисуется кусками (чанками) в offscreen-холсты и переиспользуется между кадрами.
 */
import { GlowCache, makeLayer, type Layer } from './sprites';

const TAU = Math.PI * 2;
/** Сторона тайла декора и чанка земли, в мировых пикселях. */
const TILE = 48;
const CHUNK_TILES = 8;
const CHUNK = TILE * CHUNK_TILES;
/** Сколько чанков держим в памяти: с запасом на экран 2560×1440. */
const MAX_CHUNKS = 48;
const FOG_TILE = 360;

export const hash = (x: number, y: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};

/** Точка, которая светится поверх темноты (шляпки грибов, звёздные цветы). */
interface GlowPoint { x: number; y: number; r: number; color: string; seed: number }
interface Chunk { canvas: Layer; glows: GlowPoint[] }

const FLOWERS = ['#e8d7ff', '#fff1b8', '#bfe3ff', '#ffc9de'];

export class Meadow {
  private chunks = new Map<string, Chunk>();
  constructor(private dpr: number, private glow: GlowCache) {}

  /** Земля и декор. camX/camY — мировая точка в центре экрана. */
  drawGround(g: CanvasRenderingContext2D, camX: number, camY: number, ox: number, oy: number, w: number, h: number): void {
    const cx0 = Math.floor((camX - w / 2) / CHUNK);
    const cy0 = Math.floor((camY - h / 2) / CHUNK);
    const cx1 = Math.floor((camX + w / 2) / CHUNK);
    const cy1 = Math.floor((camY + h / 2) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const chunk = this.chunk(cx, cy);
        // Округляем до пикселя устройства, чтобы на стыках чанков не было швов.
        const px = Math.round((cx * CHUNK + ox) * this.dpr) / this.dpr;
        const py = Math.round((cy * CHUNK + oy) * this.dpr) / this.dpr;
        g.drawImage(chunk.canvas, px, py, CHUNK, CHUNK);
      }
    }
  }

  /** Светящийся декор, светлячки — в аддитивном режиме поверх темноты. */
  drawGlows(g: CanvasRenderingContext2D, camX: number, camY: number, ox: number, oy: number, w: number, h: number, t: number): void {
    const cx0 = Math.floor((camX - w / 2) / CHUNK);
    const cy0 = Math.floor((camY - h / 2) / CHUNK);
    const cx1 = Math.floor((camX + w / 2) / CHUNK);
    const cy1 = Math.floor((camY + h / 2) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        for (const p of this.chunk(cx, cy).glows) {
          const pulse = 0.75 + 0.25 * Math.sin(t * 1.6 + p.seed);
          g.globalAlpha = 0.55 * pulse;
          this.glow.draw(g, p.color, p.x + ox, p.y + oy, p.r * (0.9 + 0.1 * pulse));
        }
      }
    }

    // Светлячки: дом в тайле, кружат вокруг него и мерцают.
    const x0 = Math.floor((camX - w / 2) / TILE) - 1;
    const y0 = Math.floor((camY - h / 2) / TILE) - 1;
    const x1 = x0 + Math.ceil(w / TILE) + 2;
    const y1 = y0 + Math.ceil(h / TILE) + 2;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const hh = hash(tx + 7919, ty - 104729);
        if (hh % 9 !== 0) continue;
        const s = (hh >>> 8) % 1000;
        const fx = tx * TILE + 24 + Math.sin(t * 0.6 + s) * 22 + Math.sin(t * 1.7 + s * 0.3) * 6;
        const fy = ty * TILE + 24 + Math.cos(t * 0.5 + s * 1.3) * 16 - Math.abs(Math.sin(t * 0.9 + s)) * 8;
        const blink = Math.max(0, Math.sin(t * (1.4 + (s % 7) * 0.15) + s));
        if (blink < 0.05) continue;
        g.globalAlpha = blink;
        this.glow.draw(g, '#d8ff8a', fx + ox, fy + oy, 9);
        g.globalAlpha = Math.min(1, blink * 1.4);
        this.glow.draw(g, '#fffbe0', fx + ox, fy + oy, 2.5);
      }
    }
    g.globalAlpha = 1;
  }

  /** Лёгкий туман: большие бледные пятна медленно плывут по поляне. */
  drawFog(g: CanvasRenderingContext2D, camX: number, camY: number, ox: number, oy: number, w: number, h: number, t: number): void {
    const drift = t * 9;
    const x0 = Math.floor((camX - drift - w / 2) / FOG_TILE) - 1;
    const y0 = Math.floor((camY - h / 2) / FOG_TILE) - 1;
    const sprite = this.glow.get('#9fb8e8');
    for (let ty = y0; ty <= y0 + Math.ceil(h / FOG_TILE) + 2; ty++) {
      for (let tx = x0; tx <= x0 + Math.ceil(w / FOG_TILE) + 2; tx++) {
        const hh = hash(tx * 3 + 1, ty * 5 - 2);
        if (hh % 3 === 0) continue;
        const fx = tx * FOG_TILE + (hh % FOG_TILE) + drift + ox;
        const fy = ty * FOG_TILE + ((hh >>> 9) % FOG_TILE) + Math.sin(t * 0.2 + hh) * 20 + oy;
        const r = 150 + ((hh >>> 4) % 120);
        g.globalAlpha = 0.07 + 0.03 * Math.sin(t * 0.3 + (hh % 100));
        g.drawImage(sprite, fx - r * 1.4, fy - r * 0.7, r * 2.8, r * 1.4);
      }
    }
    g.globalAlpha = 1;
  }

  private chunk(cx: number, cy: number): Chunk {
    const key = `${cx},${cy}`;
    let chunk = this.chunks.get(key);
    if (chunk) {
      // Свежий чанк — в конец очереди, старые вытесняются первыми.
      this.chunks.delete(key);
      this.chunks.set(key, chunk);
      return chunk;
    }
    chunk = this.bake(cx, cy);
    this.chunks.set(key, chunk);
    if (this.chunks.size > MAX_CHUNKS) {
      const oldest = this.chunks.keys().next().value;
      if (oldest !== undefined) this.chunks.delete(oldest);
    }
    return chunk;
  }

  private bake(cx: number, cy: number): Chunk {
    const { canvas, g } = makeLayer(CHUNK, CHUNK, this.dpr);
    const glows: GlowPoint[] = [];
    g.fillStyle = '#11262a';
    g.fillRect(0, 0, CHUNK, CHUNK);

    // Пятна мягкой травы и земли: тайлы рядом с краем рисуем тоже, чтобы пятна не обрывались на стыке.
    for (let ty = -1; ty <= CHUNK_TILES; ty++) {
      for (let tx = -1; tx <= CHUNK_TILES; tx++) {
        const wx = cx * CHUNK_TILES + tx, wy = cy * CHUNK_TILES + ty;
        const h = hash(wx, wy);
        const px = tx * TILE + (h % TILE), py = ty * TILE + ((h >>> 6) % TILE);
        if (h % 3 !== 2) {
          g.fillStyle = h % 2 ? 'rgba(40, 84, 66, 0.16)' : 'rgba(8, 20, 30, 0.22)';
          g.beginPath(); g.ellipse(px, py, 30 + (h >>> 12) % 30, 16 + (h >>> 16) % 14, ((h >>> 3) % 6) * 0.5, 0, TAU); g.fill();
        }
      }
    }

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const wx = cx * CHUNK_TILES + tx, wy = cy * CHUNK_TILES + ty;
        const h = hash(wx, wy);
        const bx = tx * TILE, by = ty * TILE;
        const at = (shift: number) => 8 + ((h >>> shift) % (TILE - 16));
        // Пучки травы почти везде.
        for (let n = 0; n < 1 + (h % 3); n++) this.grass(g, bx + at(n * 4 + 1), by + at(n * 4 + 3), h >>> (n * 3));
        const roll = (h >>> 20) % 100;
        const dx = bx + at(10), dy = by + at(14);
        if (roll < 9) this.flower(g, dx, dy, FLOWERS[h % FLOWERS.length]!, h);
        else if (roll < 12) this.flowerPatch(g, dx, dy, h, cx * CHUNK + dx, cy * CHUNK + dy, glows);
        else if (roll < 17) this.stone(g, dx, dy, 3 + (h % 5));
        else if (roll < 20) this.mushrooms(g, dx, dy, h, cx * CHUNK + dx, cy * CHUNK + dy, glows);
        else if (roll < 23) this.clover(g, dx, dy);
      }
    }
    return { canvas, glows };
  }

  private grass(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.strokeStyle = h % 2 ? '#2b5843' : '#244a3c';
    g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath();
    for (let i = -1; i <= 1; i++) {
      const lean = ((h >>> (i + 3)) % 5) - 2;
      g.moveTo(x + i * 2.5, y);
      g.quadraticCurveTo(x + i * 3, y - 5, x + i * 3.5 + lean, y - 8 - ((h >>> (i + 5)) % 4));
    }
    g.stroke();
  }

  private flower(g: CanvasRenderingContext2D, x: number, y: number, color: string, h: number): void {
    g.strokeStyle = '#2f6046'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y + 7); g.quadraticCurveTo(x - 2, y + 3, x, y); g.stroke();
    g.fillStyle = color;
    const rot = (h % 10) * 0.3;
    for (let i = 0; i < 5; i++) {
      const a = rot + (i * TAU) / 5;
      g.beginPath(); g.ellipse(x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, 2.2, 1.4, a, 0, TAU); g.fill();
    }
    g.fillStyle = '#ffd56a';
    g.beginPath(); g.arc(x, y, 1.3, 0, TAU); g.fill();
  }

  /** Полянка звёздных цветов: несколько цветков, один из них светится. */
  private flowerPatch(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    const color = FLOWERS[(h >>> 2) % FLOWERS.length]!;
    for (let i = 0; i < 4; i++) this.flower(g, x + ((h >>> i) % 13) - 6, y + ((h >>> (i + 4)) % 11) - 5, color, h >>> i);
    glows.push({ x: wx, y: wy, r: 14, color: '#d9c8ff', seed: h % 100 });
  }

  private stone(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    g.fillStyle = 'rgba(4, 8, 16, 0.4)';
    g.beginPath(); g.ellipse(x + 1, y + r * 0.5, r * 1.3, r * 0.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#4a5866';
    g.beginPath(); g.ellipse(x, y, r * 1.2, r * 0.85, 0, 0, TAU); g.fill();
    g.fillStyle = '#6b7c8c';
    g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.35, -0.3, 0, TAU); g.fill();
  }

  /** Грибы-светляки: голубые шляпки светятся в темноте. */
  private mushrooms(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    const count = 1 + (h % 3);
    for (let i = 0; i < count; i++) {
      const mx = x + i * 6 - count * 2, my = y + (i % 2) * 3;
      const s = 0.8 + ((h >>> (i + 2)) % 4) * 0.15;
      g.fillStyle = '#d9d2c0';
      g.fillRect(mx - 1.2 * s, my - 4 * s, 2.4 * s, 4 * s);
      g.fillStyle = h % 4 === 0 ? '#ff9a7a' : '#7fe0ff';
      g.beginPath(); g.ellipse(mx, my - 4 * s, 4 * s, 2.8 * s, 0, Math.PI, TAU); g.fill();
      g.fillStyle = '#ffffffaa';
      g.beginPath(); g.arc(mx - 1.2 * s, my - 5.5 * s, 0.7 * s, 0, TAU); g.fill();
    }
    glows.push({ x: wx, y: wy - 4, r: 16, color: h % 4 === 0 ? '#ff9a6a' : '#5fd8ff', seed: h % 100 });
  }

  private clover(g: CanvasRenderingContext2D, x: number, y: number): void {
    g.fillStyle = '#356b4a';
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 - Math.PI / 2;
      g.beginPath(); g.arc(x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5, 2.4, 0, TAU); g.fill();
    }
  }
}
