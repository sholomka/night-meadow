import type { Stage } from '../core/levels';
import { bakeStageTerrain, STAGE_LOOKS, TERRAIN_PALETTES } from './stage-terrain';
/**
 * Земля главы. Поляна, Топь, Руины и Ледяные пики делят чанки, туман, огоньки и наблюдателей,
 * а отличаются палитрой (biomes.ts) и декором, который запекается в чанк.
 *
 * Ночная поляна: холодная мёртвая трава, могильные камни, блуждающие огоньки,
 * низкий туман и глаза, что следят из темноты. Декор привязан к миру —
 * что лежит в тайле, решает хеш его координат, поэтому трава и цветы не «плывут».
 * Земля рисуется кусками (чанками) в offscreen-холсты и переиспользуется между кадрами.
 */
import { BIOMES, type Biome } from './biomes';
import { HORROR, watcherAlpha } from './horror';
import { GlowCache, makeLayer, type Layer } from './sprites';

const TAU = Math.PI * 2;
/** Сторона тайла декора и чанка земли, в мировых пикселях. */
const TILE = 48;
const CHUNK_TILES = 8;
const CHUNK = TILE * CHUNK_TILES;
/** Сколько чанков держим в памяти: с запасом на экран 2560×1440. */
const MAX_CHUNKS = 48;
const FOG_TILE = 360;
/** Сетка «наблюдателей»: в редкой клетке кто-то смотрит из темноты. */
const WATCH_TILE = 150;

export const hash = (x: number, y: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};

/** Точка, которая светится поверх темноты (шляпки грибов, звёздные цветы). */
interface GlowPoint { x: number; y: number; r: number; color: string; seed: number }
interface Chunk { canvas: Layer; glows: GlowPoint[] }

/** Увядшие цветы: пепельные, лунные и цвета запёкшейся крови. */
const FLOWERS = ['#6a665d', '#58606b', '#683238', '#7a7466'];

export class Meadow {
  private chunks = new Map<string, Chunk>();
  private stage: Stage = 1;
  private dusk?: { height: number; gradient: CanvasGradient };

  setStage(stage: Stage): void {
    if (this.stage === stage) return;
    this.stage = stage;
    this.chunks.clear();
  }

  constructor(private dpr: number, private glow: GlowCache, readonly biome: Biome = BIOMES.meadow) {}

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
    if (STAGE_LOOKS[this.stage].dusk) {
      if (this.dusk?.height !== h) {
        const color = TERRAIN_PALETTES[this.biome.id].dusk;
        const gradient = g.createLinearGradient(0, 0, 0, h * 0.84);
        gradient.addColorStop(0, color + '40');
        gradient.addColorStop(0.55, color + '19');
        gradient.addColorStop(1, color + '00');
        this.dusk = { height: h, gradient };
      }
      g.fillStyle = this.dusk.gradient;
      g.fillRect(0, 0, w, h);
    }
    const cx0 = Math.floor((camX - w / 2) / CHUNK);
    const cy0 = Math.floor((camY - h / 2) / CHUNK);
    const cx1 = Math.floor((camX + w / 2) / CHUNK);
    const cy1 = Math.floor((camY + h / 2) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        for (const p of this.chunk(cx, cy).glows) {
          const pulse = 0.75 + 0.25 * Math.sin(t * 1.1 + p.seed);
          g.globalAlpha = 0.4 * pulse;
          this.glow.draw(g, p.color, p.x + ox, p.y + oy, p.r * (0.9 + 0.1 * pulse));
        }
      }
    }

    // Блуждающие огоньки: редкие, холодные, медленно плывут и гаснут.
    const x0 = Math.floor((camX - w / 2) / TILE) - 1;
    const y0 = Math.floor((camY - h / 2) / TILE) - 1;
    const x1 = x0 + Math.ceil(w / TILE) + 2;
    const y1 = y0 + Math.ceil(h / TILE) + 2;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const hh = hash(tx + 7919, ty - 104729);
        if (hh % this.biome.wispRarity !== 0) continue;
        const s = (hh >>> 8) % 1000;
        const fx = tx * TILE + 24 + Math.sin(t * 0.25 + s) * 30 + Math.sin(t * 0.7 + s * 0.3) * 6;
        const fy = ty * TILE + 24 + Math.cos(t * 0.2 + s * 1.3) * 20;
        const blink = Math.max(0, Math.sin(t * (0.5 + (s % 7) * 0.06) + s));
        if (blink < 0.05) continue;
        g.globalAlpha = blink * 0.5;
        this.glow.draw(g, this.biome.wisp, fx + ox, fy + oy, 12);
        g.globalAlpha = blink * 0.8;
        this.glow.draw(g, this.biome.wispCore, fx + ox, fy + oy, 2.5);
      }
    }
    g.globalAlpha = 1;
  }

  /**
   * Низкий туман: большие плоские бледные пятна медленно ползут по поляне.
   * strength — множитель плотности: второй проход поверх темноты делает мглу видимой в ночи.
   */
  drawFog(g: CanvasRenderingContext2D, camX: number, camY: number, ox: number, oy: number, w: number, h: number, t: number, strength = 1): void {
    const drift = t * this.biome.fogDrift;
    strength *= this.biome.fogDensity;
    const x0 = Math.floor((camX - drift - w / 2) / FOG_TILE) - 1;
    const y0 = Math.floor((camY - h / 2) / FOG_TILE) - 1;
    const sprite = this.glow.get(this.biome.fog);
    for (let ty = y0; ty <= y0 + Math.ceil(h / FOG_TILE) + 2; ty++) {
      for (let tx = x0; tx <= x0 + Math.ceil(w / FOG_TILE) + 2; tx++) {
        const hh = hash(tx * 3 + 1, ty * 5 - 2);
        if (hh % 3 === 0) continue;
        const fx = tx * FOG_TILE + (hh % FOG_TILE) + drift + ox;
        const fy = ty * FOG_TILE + ((hh >>> 9) % FOG_TILE) + Math.sin(t * 0.2 + hh) * 20 + oy;
        const r = 160 + ((hh >>> 4) % 140);
        g.globalAlpha = (0.12 + 0.04 * Math.sin(t * 0.3 + (hh % 100))) * strength;
        g.drawImage(sprite, fx - r * 1.6, fy - r * 0.55, r * 3.2, r * 1.1);
      }
    }
    g.globalAlpha = 1;
  }

  /**
   * Пары глаз в темноте за пределами света: открываются, медленно моргают и закрываются.
   * Подойдёшь ближе — гаснут. Рисовать в режиме 'lighter' поверх ночи.
   */
  drawWatchers(
    g: CanvasRenderingContext2D, camX: number, camY: number, ox: number, oy: number, w: number, h: number,
    t: number, hx: number, hy: number, lightRadius: number, dawn: number,
  ): void {
    if (dawn >= 1) return;
    const x0 = Math.floor((camX - w / 2) / WATCH_TILE);
    const y0 = Math.floor((camY - h / 2) / WATCH_TILE);
    const x1 = Math.floor((camX + w / 2) / WATCH_TILE);
    const y1 = Math.floor((camY + h / 2) / WATCH_TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const hh = hash(tx - 31337, ty + 4243);
        if (hh % 7 !== 0) continue;
        const x = tx * WATCH_TILE + 20 + ((hh >>> 5) % (WATCH_TILE - 40)) + ox;
        const y = ty * WATCH_TILE + 20 + ((hh >>> 13) % (WATCH_TILE - 40)) + oy;
        const a = watcherAlpha(t, (hh >>> 3) % 1000, Math.hypot(x - hx, y - hy), lightRadius, dawn);
        if (a <= 0.01) continue;
        const red = hh % 3 !== 0;
        const color = red ? HORROR.bloodBright : HORROR.bone;
        const gap = 4 + ((hh >>> 20) % 4);
        g.globalAlpha = a * 0.7;
        this.glow.draw(g, color, x - gap, y, 6);
        this.glow.draw(g, color, x + gap, y, 6);
        g.globalAlpha = a;
        this.glow.draw(g, red ? '#ff8a80' : '#fffaf0', x - gap, y, 1.8);
        this.glow.draw(g, red ? '#ff8a80' : '#fffaf0', x + gap, y, 1.8);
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
    g.fillStyle = this.biome.ground;
    g.fillRect(0, 0, CHUNK, CHUNK);
    if (this.biome.id === 'marsh') this.bakeMarsh(g, cx, cy, glows);
    else if (this.biome.id === 'ruins') this.bakeRuins(g, cx, cy, glows);
    else if (this.biome.id === 'peaks') this.bakePeaks(g, cx, cy, glows);
    else this.bakeMeadow(g, cx, cy, glows);
    bakeStageTerrain(g, this.biome.id, this.stage, cx * CHUNK, cy * CHUNK, CHUNK);
    return { canvas, glows };
  }

  private bakeMeadow(g: CanvasRenderingContext2D, cx: number, cy: number, glows: GlowPoint[]): void {

    // Пятна мягкой травы и земли: тайлы рядом с краем рисуем тоже, чтобы пятна не обрывались на стыке.
    for (let ty = -1; ty <= CHUNK_TILES; ty++) {
      for (let tx = -1; tx <= CHUNK_TILES; tx++) {
        const wx = cx * CHUNK_TILES + tx, wy = cy * CHUNK_TILES + ty;
        const h = hash(wx, wy);
        const px = tx * TILE + (h % TILE), py = ty * TILE + ((h >>> 6) % TILE);
        if (h % 3 !== 2) {
          g.fillStyle = h % 2 ? 'rgba(40, 56, 52, 0.16)' : 'rgba(3, 4, 8, 0.25)';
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
        if (h % STAGE_LOOKS[this.stage].decorStride !== 0) continue;
        const roll = (h >>> 20) % 100;
        const dx = bx + at(10), dy = by + at(14);
        if (roll < 9) this.flower(g, dx, dy, FLOWERS[h % FLOWERS.length]!, h);
        else if (roll < 12) this.flowerPatch(g, dx, dy, h, cx * CHUNK + dx, cy * CHUNK + dy, glows);
        else if (roll < 17) this.stone(g, dx, dy, 3 + (h % 5));
        else if (roll < 20) this.mushrooms(g, dx, dy, h, cx * CHUNK + dx, cy * CHUNK + dy, glows);
        else if (roll < 23) this.twigs(g, dx, dy, h);
        else if (roll < 25) this.grave(g, dx, dy, h);
      }
    }
  }

  /**
   * Топь: чёрные окна стоячей воды, мох, камыш с рогозом, кувшинки, гнилые пни,
   * круги от пузырей и болотные огни над гнилушками.
   */
  private bakeMarsh(g: CanvasRenderingContext2D, cx: number, cy: number, glows: GlowPoint[]): void {
    // Пятна мха и воды; соседние тайлы за краем — чтобы пятна не обрывались на стыке.
    for (let ty = -1; ty <= CHUNK_TILES; ty++) {
      for (let tx = -1; tx <= CHUNK_TILES; tx++) {
        const h = hash(cx * CHUNK_TILES + tx + 911, cy * CHUNK_TILES + ty - 377);
        const px = tx * TILE + (h % TILE), py = ty * TILE + ((h >>> 6) % TILE);
        const rx = 26 + (h >>> 12) % 34, ry = 12 + (h >>> 16) % 14, rot = ((h >>> 3) % 6) * 0.5;
        if (h % 4 === 0) {
          // Стоячая вода: тёмное окно с бледным краем, как отблеск луны.
          g.fillStyle = 'rgba(2, 7, 9, 0.6)';
          g.beginPath(); g.ellipse(px, py, rx, ry, rot, 0, TAU); g.fill();
          g.strokeStyle = 'rgba(130, 170, 160, 0.09)'; g.lineWidth = 1.2;
          g.beginPath(); g.ellipse(px, py, rx, ry, rot, Math.PI * 1.05, Math.PI * 1.7); g.stroke();
        } else if (h % 4 === 1) {
          g.fillStyle = 'rgba(38, 62, 44, 0.2)';
          g.beginPath(); g.ellipse(px, py, rx, ry, rot, 0, TAU); g.fill();
        } else if (h % 4 === 2) {
          g.fillStyle = 'rgba(3, 6, 6, 0.22)';
          g.beginPath(); g.ellipse(px, py, rx * 0.8, ry, rot, 0, TAU); g.fill();
        }
      }
    }

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const h = hash(cx * CHUNK_TILES + tx + 911, cy * CHUNK_TILES + ty - 377);
        const bx = tx * TILE, by = ty * TILE;
        const at = (shift: number) => 8 + ((h >>> shift) % (TILE - 16));
        for (let n = 0; n < (h % 3); n++) this.sedge(g, bx + at(n * 4 + 1), by + at(n * 4 + 3), h >>> (n * 3));
        if (h % STAGE_LOOKS[this.stage].decorStride !== 0) continue;
        const roll = (h >>> 20) % 100;
        const dx = bx + at(10), dy = by + at(14);
        const wx = cx * CHUNK + dx, wy = cy * CHUNK + dy;
        if (roll < 10) this.reeds(g, dx, dy, h);
        else if (roll < 16) this.lilyPads(g, dx, dy, h);
        else if (roll < 21) this.bubbles(g, dx, dy, h);
        else if (roll < 24) this.stump(g, dx, dy, h);
        else if (roll < 27) this.swampLights(g, dx, dy, h, wx, wy, glows);
        else if (roll < 29) this.stone(g, dx, dy, 2 + (h % 4));
        else if (roll < 30) this.sunkenCross(g, dx, dy, h);
      }
    }
  }

  /**
   * Руины: потрескавшиеся плиты старого двора, выпавшие камни с землёй и травой в щелях,
   * обломки колонн, щебень и руны, тлеющие фиолетовым.
   */
  private bakeRuins(g: CanvasRenderingContext2D, cx: number, cy: number, glows: GlowPoint[]): void {
    const SLAB = TILE / 2;
    for (let ty = 0; ty < CHUNK_TILES * 2; ty++) {
      for (let tx = 0; tx < CHUNK_TILES * 2; tx++) {
        const h = hash(cx * CHUNK_TILES * 2 + tx - 5003, cy * CHUNK_TILES * 2 + ty + 2711);
        const x = tx * SLAB, y = ty * SLAB;
        // Каждая пятая плита выпала: там земля и трава.
        if (h % 5 === 0) {
          g.fillStyle = 'rgba(16, 22, 20, 0.9)';
          g.fillRect(x + 1, y + 1, SLAB - 2, SLAB - 2);
          this.grass(g, x + SLAB / 2 + ((h >>> 4) % 7) - 3, y + SLAB - 6, h);
          continue;
        }
        const tone = 26 + ((h >>> 3) % 9);
        g.fillStyle = `rgb(${tone}, ${tone - 1}, ${tone + 5})`;
        // Плиты чуть просели и сдвинулись.
        const jx = ((h >>> 7) % 3) - 1, jy = ((h >>> 9) % 3) - 1;
        g.fillRect(x + 1.5 + jx * 0.5, y + 1.5 + jy * 0.5, SLAB - 3, SLAB - 3);
        // Светлая грань сверху и тёмный шов снизу — плиты читаются объёмом.
        g.fillStyle = 'rgba(160, 150, 180, 0.06)';
        g.fillRect(x + 1.5 + jx * 0.5, y + 1.5 + jy * 0.5, SLAB - 3, 1.2);
        g.fillStyle = 'rgba(2, 2, 5, 0.35)';
        g.fillRect(x + 1.5 + jx * 0.5, y + SLAB - 2.5 + jy * 0.5, SLAB - 3, 1);
        if (h % 4 === 1) this.crack(g, x + SLAB / 2, y + SLAB / 2, h);
      }
    }

    // Пятна сажи и мха по плитам; соседние тайлы за краем — без обрывов на стыке.
    for (let ty = -1; ty <= CHUNK_TILES; ty++) {
      for (let tx = -1; tx <= CHUNK_TILES; tx++) {
        const h = hash(cx * CHUNK_TILES + tx - 77, cy * CHUNK_TILES + ty + 191);
        if (h % 3 !== 0) continue;
        const px = tx * TILE + (h % TILE), py = ty * TILE + ((h >>> 6) % TILE);
        g.fillStyle = h % 2 ? 'rgba(30, 44, 36, 0.18)' : 'rgba(3, 3, 6, 0.3)';
        g.beginPath(); g.ellipse(px, py, 24 + (h >>> 12) % 26, 14 + (h >>> 16) % 12, ((h >>> 3) % 6) * 0.5, 0, TAU); g.fill();
      }
    }

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const h = hash(cx * CHUNK_TILES + tx - 77, cy * CHUNK_TILES + ty + 191);
        const bx = tx * TILE, by = ty * TILE;
        const at = (shift: number) => 10 + ((h >>> shift) % (TILE - 20));
        if (h % STAGE_LOOKS[this.stage].decorStride !== 0) continue;
        const roll = (h >>> 20) % 100;
        const dx = bx + at(10), dy = by + at(14);
        const wx = cx * CHUNK + dx, wy = cy * CHUNK + dy;
        if (roll < 9) this.rubble(g, dx, dy, h);
        else if (roll < 13) this.columnStump(g, dx, dy, h);
        else if (roll < 16) this.fallenColumn(g, dx, dy, h);
        else if (roll < 19) this.runeStone(g, dx, dy, h, wx, wy, glows);
        else if (roll < 21) this.mushrooms(g, dx, dy, h, wx, wy, glows);
        else if (roll < 23) this.twigs(g, dx, dy, h);
        else if (roll < 25) this.brazier(g, dx, dy, h, wx, wy, glows);
      }
    }
  }

  /**
   * Ледяные пики: синеватый наст с сугробами, лёд с трещинами, тёмные проталины скал,
   * заснеженные ели, валуны в снежных шапках и голубые кристаллы, что светятся во тьме.
   */
  private bakePeaks(g: CanvasRenderingContext2D, cx: number, cy: number, glows: GlowPoint[]): void {
    // Сугробы, лёд и проталины; соседние тайлы за краем — чтобы пятна не обрывались на стыке.
    for (let ty = -1; ty <= CHUNK_TILES; ty++) {
      for (let tx = -1; tx <= CHUNK_TILES; tx++) {
        const h = hash(cx * CHUNK_TILES + tx - 1409, cy * CHUNK_TILES + ty + 6113);
        const px = tx * TILE + (h % TILE), py = ty * TILE + ((h >>> 6) % TILE);
        const rx = 28 + (h >>> 12) % 34, ry = 13 + (h >>> 16) % 14, rot = ((h >>> 3) % 6) * 0.5;
        const kind = h % 7;
        if (kind === 0) {
          // Лёд: гладкое бледно-голубое окно с бликом и трещиной.
          g.fillStyle = 'rgba(96, 140, 180, 0.2)';
          g.beginPath(); g.ellipse(px, py, rx, ry, rot, 0, TAU); g.fill();
          g.strokeStyle = 'rgba(200, 230, 255, 0.16)'; g.lineWidth = 1.4;
          g.beginPath(); g.ellipse(px, py, rx * 0.8, ry * 0.7, rot, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
          g.strokeStyle = 'rgba(210, 236, 255, 0.14)'; g.lineWidth = 0.8;
          g.beginPath();
          g.moveTo(px - rx * 0.5, py - 2); g.lineTo(px - 3, py + 3); g.lineTo(px + rx * 0.3, py - 4);
          g.moveTo(px - 3, py + 3); g.lineTo(px + 2, py + ry * 0.6);
          g.stroke();
        } else if (kind === 1 || kind === 2) {
          // Сугроб: мягкое светлое пятно наста без резкого края и светлый гребень, на который ложится луна.
          this.softBlob(g, px, py, rx * 1.3, ry * 1.3, rot, '170, 192, 220', 0.26);
          this.softBlob(g, px - rx * 0.15, py - ry * 0.25, rx * 0.7, ry * 0.45, rot, '220, 232, 246', 0.2);
        } else if (kind === 3 || kind === 4) {
          // Проталина: тёмная каменистая земля.
          g.fillStyle = 'rgba(4, 6, 12, 0.3)';
          g.beginPath(); g.ellipse(px, py, rx * 0.7, ry * 0.8, rot, 0, TAU); g.fill();
        }
      }
    }

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const h = hash(cx * CHUNK_TILES + tx - 1409, cy * CHUNK_TILES + ty + 6113);
        const bx = tx * TILE, by = ty * TILE;
        const at = (shift: number) => 8 + ((h >>> shift) % (TILE - 16));
        // Снежная крупа и заструги почти везде.
        for (let n = 0; n < 1 + (h % 3); n++) this.sastrugi(g, bx + at(n * 4 + 1), by + at(n * 4 + 3), h >>> (n * 3));
        if (h % STAGE_LOOKS[this.stage].decorStride !== 0) continue;
        const roll = (h >>> 20) % 100;
        const dx = bx + at(10), dy = by + at(14);
        const wx = cx * CHUNK + dx, wy = cy * CHUNK + dy;
        // Ель высокая: ставим основание в нижнюю часть тайла, чтобы макушка не резалась краем чанка.
        if (roll < 9) this.pine(g, dx, by + 40 + ((h >>> 14) % 6), h);
        else if (roll < 15) this.snowRock(g, dx, dy, h);
        else if (roll < 18) this.iceCrystals(g, dx, dy, h, wx, wy, glows);
        else if (roll < 22) this.frozenShrub(g, dx, dy, h);
        else if (roll < 24) this.stone(g, dx, dy, 2 + (h % 4));
      }
    }
  }

  /** Мягкое пятно без резкого края: радиальный градиент, растянутый в эллипс. rgb — «r, g, b». */
  private softBlob(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot: number, rgb: string, alpha: number): void {
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    grad.addColorStop(0.6, `rgba(${rgb}, ${alpha * 0.6})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = grad;
    g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill();
    g.restore();
  }

  /** Заструги: короткие светлые штрихи наста, наметённые ветром в одну сторону. */
  private sastrugi(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.strokeStyle = h % 2 ? 'rgba(200, 218, 238, 0.22)' : 'rgba(160, 186, 214, 0.2)';
    g.lineWidth = 1.2; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 2; i++) {
      const len = 5 + ((h >>> (i + 4)) % 6);
      g.moveTo(x - len + i * 3, y + i * 3); g.lineTo(x + len + i * 3, y + i * 3 - 1.5);
    }
    g.stroke();
  }

  /** Заснеженная ель: тёмные ярусы хвои, на каждом снежная полоса. */
  private pine(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const height = 24 + (h % 9), width = 10 + ((h >>> 3) % 4);
    g.fillStyle = 'rgba(2, 4, 10, 0.5)';
    g.beginPath(); g.ellipse(x + 4, y + 1, width + 4, 3.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#2a2018';
    g.fillRect(x - 1.2, y - 4, 2.4, 5);
    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
      const top = y - 4 - height * (i + 1) / tiers - 3;
      const base = y - 4 - height * i / tiers;
      const w = width * (1 - i * 0.26);
      g.fillStyle = i % 2 ? '#1a2a2a' : '#152424';
      g.beginPath(); g.moveTo(x - w, base); g.lineTo(x, top); g.lineTo(x + w, base); g.closePath(); g.fill();
      // Снег на ярусе: светлая кромка по верхней грани.
      g.fillStyle = 'rgba(214, 228, 244, 0.75)';
      g.beginPath();
      g.moveTo(x - w * 0.75, base - 1); g.lineTo(x, top + 1.5); g.lineTo(x + w * 0.4, base - 2.5);
      g.lineTo(x - w * 0.1, base - 3.5);
      g.closePath(); g.fill();
    }
  }

  /** Валун со снежной шапкой. */
  private snowRock(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const r = 5 + (h % 5);
    g.fillStyle = 'rgba(2, 4, 10, 0.5)';
    g.beginPath(); g.ellipse(x + 2, y + r * 0.5, r * 1.4, r * 0.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#323844';
    g.beginPath();
    g.moveTo(x - r * 1.2, y + r * 0.4); g.lineTo(x - r, y - r * 0.5); g.lineTo(x - r * 0.2, y - r * 0.9);
    g.lineTo(x + r * 0.8, y - r * 0.6); g.lineTo(x + r * 1.2, y + r * 0.4);
    g.closePath(); g.fill();
    g.fillStyle = '#4a5262';
    g.beginPath(); g.moveTo(x + r * 0.2, y - r * 0.8); g.lineTo(x + r * 0.8, y - r * 0.6); g.lineTo(x + r * 1.1, y + r * 0.3); g.lineTo(x + r * 0.3, y); g.closePath(); g.fill();
    g.fillStyle = 'rgba(222, 234, 248, 0.85)';
    g.beginPath();
    g.moveTo(x - r * 1.05, y - r * 0.35); g.lineTo(x - r * 0.2, y - r * 0.95); g.lineTo(x + r * 0.8, y - r * 0.62);
    g.quadraticCurveTo(x, y - r * 0.35, x - r * 1.05, y - r * 0.35);
    g.fill();
  }

  /** Голубые кристаллы льда: светятся холодным светом поверх темноты. */
  private iceCrystals(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    g.fillStyle = 'rgba(2, 4, 10, 0.45)';
    g.beginPath(); g.ellipse(x + 1, y + 1, 8, 2.5, 0, 0, TAU); g.fill();
    const count = 2 + (h % 3);
    for (let i = 0; i < count; i++) {
      const px = x + (i - count / 2) * 3.5 + ((h >>> i) % 3);
      const height = 6 + ((h >>> (i + 3)) % 8);
      const lean = (((h >>> (i + 7)) % 5) - 2) * 0.8;
      g.fillStyle = i % 2 ? '#7fb8de' : '#a8d8f4';
      g.beginPath(); g.moveTo(px - 2, y); g.lineTo(px + lean, y - height); g.lineTo(px + 2, y); g.closePath(); g.fill();
      g.fillStyle = 'rgba(240, 250, 255, 0.7)';
      g.beginPath(); g.moveTo(px - 0.6, y - 1); g.lineTo(px + lean * 0.9, y - height + 1); g.lineTo(px, y - 1); g.closePath(); g.fill();
    }
    glows.push({ x: wx, y: wy - 5, r: 15, color: '#7fc8ff', seed: h % 100 });
  }

  /** Обмёрзший куст: голые ветки в инее. */
  private frozenShrub(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.strokeStyle = '#3a3a44'; g.lineWidth = 1.2; g.lineCap = 'round';
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      const tx = x + i * 3 + ((h >>> (i + 4)) % 3) - 1, ty = y - 7 - ((h >>> (i + 6)) % 5);
      g.moveTo(x + i * 0.8, y); g.lineTo(tx, ty);
      g.moveTo((x + tx) / 2, (y + ty) / 2); g.lineTo((x + tx) / 2 + i * 1.5, (y + ty) / 2 - 3);
    }
    g.stroke();
    g.strokeStyle = 'rgba(214, 232, 250, 0.5)'; g.lineWidth = 0.7; g.stroke();
  }

  /** Жаровня руин: каменная чаша на ножках, в ней тлеют угли, вокруг тёплый отсвет. */
  private brazier(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    g.fillStyle = 'rgba(2, 2, 5, 0.55)';
    g.beginPath(); g.ellipse(x + 2, y + 1, 9, 3, 0, 0, TAU); g.fill();
    g.strokeStyle = '#2b2830'; g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x - 3, y - 6); g.moveTo(x + 5, y); g.lineTo(x + 3, y - 6); g.moveTo(x, y + 1); g.lineTo(x, y - 6); g.stroke();
    g.fillStyle = '#3c3946';
    g.beginPath(); g.moveTo(x - 8, y - 9); g.lineTo(x + 8, y - 9); g.lineTo(x + 5, y - 5); g.lineTo(x - 5, y - 5); g.closePath(); g.fill();
    g.fillStyle = '#6a2a14';
    g.beginPath(); g.ellipse(x, y - 9, 7, 2, 0, 0, TAU); g.fill();
    g.fillStyle = '#ff8a3a';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x - 4 + i * 2.6, y - 9.3 + (i % 2) * 0.6, 0.9, 0, TAU); g.fill(); }
    glows.push({ x: wx, y: wy - 11, r: 22, color: h % 3 ? '#ff7a2a' : '#ffa040', seed: h % 100 });
  }

  /** Низкая осока на кочках. */
  private sedge(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.strokeStyle = h % 2 ? '#233a30' : '#1c2f28';
    g.lineWidth = 1.3; g.lineCap = 'round';
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(x + i * 1.5, y);
      g.lineTo(x + i * 3.2 + ((h >>> (i + 4)) % 3) - 1, y - 6 - ((h >>> (i + 6)) % 4));
    }
    g.stroke();
  }

  /** Камыш с бурыми шишками рогоза — высокий вертикальный акцент Топи. */
  private reeds(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const count = 3 + (h % 4);
    g.fillStyle = 'rgba(2, 4, 5, 0.45)';
    g.beginPath(); g.ellipse(x, y + 1, 8, 2.5, 0, 0, TAU); g.fill();
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const sx = x + (i - count / 2) * 2.6 + ((h >>> i) % 3) - 1;
      const top = y - 14 - ((h >>> (i + 3)) % 9);
      const bend = (((h >>> (i + 7)) % 5) - 2) * 1.2;
      g.strokeStyle = i % 2 ? '#2a4034' : '#223629'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(sx, y); g.quadraticCurveTo(sx + bend * 0.3, (y + top) / 2, sx + bend, top); g.stroke();
      if ((h >>> (i + 11)) % 2) {
        g.fillStyle = '#3a2a1e';
        g.beginPath(); g.ellipse(sx + bend * 0.85, top + 4, 1.6, 3.4, bend * 0.05, 0, TAU); g.fill();
      }
    }
  }

  /** Кувшинки на тёмной воде: круглые листья с вырезом, изредка бледный цветок. */
  private lilyPads(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.fillStyle = 'rgba(2, 7, 9, 0.55)';
    g.beginPath(); g.ellipse(x, y, 15, 8, 0, 0, TAU); g.fill();
    const count = 2 + (h % 3);
    for (let i = 0; i < count; i++) {
      const px = x + ((h >>> (i * 3)) % 17) - 8, py = y + ((h >>> (i * 3 + 2)) % 9) - 4;
      const r = 3 + ((h >>> (i + 5)) % 3);
      const notch = ((h >>> (i + 9)) % 6) * 1.05;
      g.fillStyle = i % 2 ? '#20382c' : '#284433';
      g.beginPath(); g.moveTo(px, py); g.ellipse(px, py, r, r * 0.6, 0, notch + 0.45, notch + TAU - 0.45); g.closePath(); g.fill();
    }
    if (h % 5 === 0) {
      g.fillStyle = '#9aa69a';
      g.beginPath(); g.arc(x + 2, y - 1, 1.6, 0, TAU); g.fill();
    }
  }

  /** Круги на воде от поднявшихся пузырей. */
  private bubbles(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.fillStyle = 'rgba(2, 7, 9, 0.5)';
    g.beginPath(); g.ellipse(x, y, 11, 5.5, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(140, 180, 165, 0.16)'; g.lineWidth = 0.8;
    for (let i = 0; i < 2 + (h % 2); i++) {
      g.beginPath(); g.ellipse(x + ((h >>> i) % 7) - 3, y + ((h >>> (i + 3)) % 3) - 1, 2 + i * 2.5, 1 + i * 1.2, 0, 0, TAU); g.stroke();
    }
  }

  /** Гнилой пень с обломанной макушкой. */
  private stump(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.fillStyle = 'rgba(2, 3, 6, 0.55)';
    g.beginPath(); g.ellipse(x + 2, y + 1, 10, 3.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#2a231e';
    g.beginPath();
    g.moveTo(-6 + x, y); g.lineTo(-5 + x, y - 8); g.lineTo(-2 + x, y - 11 - (h % 3));
    g.lineTo(1 + x, y - 7); g.lineTo(4 + x, y - 10); g.lineTo(6 + x, y);
    g.closePath(); g.fill();
    g.fillStyle = '#3a3029';
    g.fillRect(x - 4, y - 7, 1.4, 6);
    // Корни уходят в воду.
    g.strokeStyle = '#231d19'; g.lineWidth = 1.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x - 10, y + 2); g.moveTo(x + 5, y); g.lineTo(x + 9, y + 2.5); g.stroke();
  }

  /** Гнилушки с болотными огнями: тусклое зелёное свечение над кочкой. */
  private swampLights(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    g.fillStyle = '#243128';
    g.beginPath(); g.ellipse(x, y, 6, 3, 0, 0, TAU); g.fill();
    g.fillStyle = '#7fb08a';
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + i * 2.5 - 2.5, y - 1 - (i % 2), 0.9, 0, TAU); g.fill(); }
    glows.push({ x: wx, y: wy - 3, r: 15, color: h % 3 === 0 ? '#9ac27a' : '#5fae86', seed: h % 100 });
  }

  /** Покосившийся крест, наполовину ушедший в трясину. */
  private sunkenCross(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const lean = (((h >>> 6) % 5) - 2) * 0.12;
    g.fillStyle = 'rgba(2, 7, 9, 0.5)';
    g.beginPath(); g.ellipse(x, y, 7, 2.5, 0, 0, TAU); g.fill();
    g.save();
    g.translate(x, y); g.rotate(lean);
    g.fillStyle = '#2c2a28';
    g.fillRect(-1.2, -11, 2.4, 11);
    g.fillRect(-4.5, -8.5, 9, 2.2);
    g.restore();
  }

  /** Трещина в плите: ломаная, расходящаяся от центра. */
  private crack(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.strokeStyle = 'rgba(4, 4, 8, 0.6)'; g.lineWidth = 0.8;
    g.beginPath();
    const a = ((h >>> 5) % 12) * 0.52;
    g.moveTo(x - Math.cos(a) * 9, y - Math.sin(a) * 9);
    g.lineTo(x + ((h >>> 9) % 5) - 2, y + ((h >>> 11) % 5) - 2);
    g.lineTo(x + Math.cos(a + 0.6) * 10, y + Math.sin(a + 0.6) * 10);
    g.stroke();
  }

  /** Щебень: несколько угловатых обломков. */
  private rubble(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const count = 3 + (h % 4);
    for (let i = 0; i < count; i++) {
      const px = x + ((h >>> (i * 2)) % 15) - 7, py = y + ((h >>> (i * 2 + 1)) % 9) - 4;
      const s = 1.6 + ((h >>> (i + 4)) % 3);
      g.fillStyle = 'rgba(2, 2, 5, 0.5)';
      g.fillRect(px - s + 1, py + s * 0.4, s * 2, s * 0.8);
      g.fillStyle = i % 2 ? '#3a3742' : '#45414e';
      g.beginPath();
      g.moveTo(px - s, py); g.lineTo(px - s * 0.3, py - s); g.lineTo(px + s, py - s * 0.4); g.lineTo(px + s * 0.6, py + s * 0.5);
      g.closePath(); g.fill();
    }
  }

  /** Обломок колонны: каннелированный барабан с отбитой макушкой. */
  private columnStump(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const r = 7 + (h % 3), height = 8 + ((h >>> 4) % 10);
    g.fillStyle = 'rgba(2, 2, 5, 0.55)';
    g.beginPath(); g.ellipse(x + 3, y + 1, r + 4, r * 0.4 + 1, 0, 0, TAU); g.fill();
    // Квадратное основание.
    g.fillStyle = '#2d2b34';
    g.fillRect(x - r - 2, y - 3, (r + 2) * 2, 5);
    // Ствол.
    const body = g.createLinearGradient(x - r, 0, x + r, 0);
    body.addColorStop(0, '#4a4656'); body.addColorStop(0.6, '#3a3744'); body.addColorStop(1, '#25232c');
    g.fillStyle = body;
    g.fillRect(x - r, y - height - 2, r * 2, height);
    g.strokeStyle = 'rgba(10, 10, 16, 0.5)'; g.lineWidth = 0.8;
    g.beginPath();
    for (let i = -1; i <= 1; i++) { g.moveTo(x + i * r * 0.5, y - height); g.lineTo(x + i * r * 0.5, y - 3); }
    g.stroke();
    // Отбитый верх: неровный скол.
    g.fillStyle = '#56526a';
    g.beginPath();
    g.moveTo(x - r, y - height - 2);
    g.lineTo(x - r * 0.3, y - height - 4 - (h % 3));
    g.lineTo(x + r * 0.4, y - height - 1);
    g.lineTo(x + r, y - height - 3);
    g.lineTo(x + r, y - height);
    g.lineTo(x - r, y - height);
    g.closePath(); g.fill();
  }

  /** Поваленный кусок колонны лежит на плитах. */
  private fallenColumn(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const len = 14 + (h % 8), r = 4.5;
    const a = (((h >>> 3) % 7) - 3) * 0.18;
    g.save();
    g.translate(x, y); g.rotate(a);
    g.fillStyle = 'rgba(2, 2, 5, 0.5)';
    g.fillRect(-len, r * 0.6, len * 2, 3);
    g.fillStyle = '#3c3946';
    g.fillRect(-len, -r, len * 2, r * 2);
    g.fillStyle = '#4c4858';
    g.fillRect(-len, -r, len * 2, 1.5);
    g.fillStyle = '#2b2933';
    g.beginPath(); g.ellipse(len, 0, 2, r, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(10, 10, 16, 0.5)'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(-len * 0.2, -r); g.lineTo(-len * 0.1, r); g.stroke();
    g.restore();
  }

  /** Камень с руной: знак тлеет фиолетовым поверх темноты. */
  private runeStone(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    g.fillStyle = 'rgba(2, 2, 5, 0.55)';
    g.beginPath(); g.ellipse(x + 2, y + 1, 8, 2.8, 0, 0, TAU); g.fill();
    g.fillStyle = '#34313d';
    g.beginPath();
    g.moveTo(x - 5, y); g.lineTo(x - 4, y - 11); g.lineTo(x + 1, y - 13); g.lineTo(x + 5, y - 10); g.lineTo(x + 5, y);
    g.closePath(); g.fill();
    g.strokeStyle = '#8f7ad6'; g.lineWidth = 1; g.lineCap = 'round';
    g.beginPath();
    const kind = h % 3;
    if (kind === 0) { g.moveTo(x, y - 10); g.lineTo(x, y - 3); g.moveTo(x - 2.5, y - 8); g.lineTo(x + 2.5, y - 5); }
    else if (kind === 1) { g.moveTo(x - 2, y - 9); g.lineTo(x + 2, y - 6.5); g.lineTo(x - 2, y - 4); }
    else { g.arc(x, y - 6.5, 2.4, 0, TAU); g.moveTo(x, y - 10); g.lineTo(x, y - 3); }
    g.stroke();
    glows.push({ x: wx, y: wy - 6, r: 14, color: '#8f7ad6', seed: h % 100 });
  }

  private grass(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.strokeStyle = h % 2 ? '#26352f' : '#202c28';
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
    g.strokeStyle = '#27342e'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y + 7); g.quadraticCurveTo(x - 2, y + 3, x, y); g.stroke();
    g.fillStyle = color;
    const rot = (h % 10) * 0.3;
    // Поникшие лепестки: часть опала, оставшиеся смотрят вниз.
    for (let i = 0; i < 5; i++) {
      if ((h >>> (i + 9)) % 3 === 0) continue;
      const a = rot + (i * TAU) / 5;
      g.beginPath(); g.ellipse(x + Math.cos(a) * 2.4, y + 1 + Math.sin(a) * 2.2, 2, 1.2, a, 0, TAU); g.fill();
    }
    g.fillStyle = '#2a241e';
    g.beginPath(); g.arc(x, y, 1.3, 0, TAU); g.fill();
  }

  /** Куст увядших цветов: над одним едва теплится холодный отсвет. */
  private flowerPatch(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    const color = FLOWERS[(h >>> 2) % FLOWERS.length]!;
    for (let i = 0; i < 4; i++) this.flower(g, x + ((h >>> i) % 13) - 6, y + ((h >>> (i + 4)) % 11) - 5, color, h >>> i);
    glows.push({ x: wx, y: wy, r: 12, color: '#6f8296', seed: h % 100 });
  }

  private stone(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    g.fillStyle = 'rgba(2, 3, 6, 0.5)';
    g.beginPath(); g.ellipse(x + 1, y + r * 0.5, r * 1.3, r * 0.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#2f353c';
    g.beginPath(); g.ellipse(x, y, r * 1.2, r * 0.85, 0, 0, TAU); g.fill();
    g.fillStyle = '#454d55';
    g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.35, -0.3, 0, TAU); g.fill();
  }

  /** Бледные поганки: тускло светятся мертвенным светом, изредка — кроваво-красным. */
  private mushrooms(g: CanvasRenderingContext2D, x: number, y: number, h: number, wx: number, wy: number, glows: GlowPoint[]): void {
    const count = 1 + (h % 3);
    for (let i = 0; i < count; i++) {
      const mx = x + i * 6 - count * 2, my = y + (i % 2) * 3;
      const s = 0.8 + ((h >>> (i + 2)) % 4) * 0.15;
      g.fillStyle = '#8f877a';
      g.fillRect(mx - 1 * s, my - 5 * s, 2 * s, 5 * s);
      g.fillStyle = h % 4 === 0 ? '#5a1418' : '#4a5654';
      g.beginPath(); g.ellipse(mx, my - 5 * s, 3.6 * s, 2.6 * s, 0, Math.PI, TAU); g.fill();
      g.fillStyle = 'rgba(217, 211, 195, 0.35)';
      g.beginPath(); g.arc(mx - 1.2 * s, my - 5.5 * s, 0.7 * s, 0, TAU); g.fill();
    }
    glows.push({ x: wx, y: wy - 4, r: 13, color: h % 4 === 0 ? HORROR.blood : '#5f7a72', seed: h % 100 });
  }

  /** Сухие ветки: кривые сучья на земле. */
  private twigs(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    g.strokeStyle = '#342d27'; g.lineWidth = 1.4; g.lineCap = 'round';
    const a = ((h >>> 4) % 12) * 0.26;
    const len = 9 + (h % 6);
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len * 0.5;
    g.beginPath();
    g.moveTo(x - Math.cos(a) * len, y - Math.sin(a) * len * 0.5);
    g.lineTo(x, y + 1);
    g.lineTo(ex, ey);
    g.moveTo(x + Math.cos(a) * len * 0.3, y + Math.sin(a) * len * 0.15);
    g.lineTo(x + Math.cos(a + 0.9) * len * 0.8, y + Math.sin(a + 0.9) * len * 0.4 - 3);
    g.stroke();
  }

  /** Покосившийся безымянный надгробный камень. */
  private grave(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
    const lean = (((h >>> 6) % 5) - 2) * 0.08;
    g.fillStyle = 'rgba(2, 3, 6, 0.55)';
    g.beginPath(); g.ellipse(x + 2, y + 1, 9, 3, 0, 0, TAU); g.fill();
    g.save();
    g.translate(x, y);
    g.rotate(lean);
    g.fillStyle = '#30363d';
    g.beginPath();
    g.moveTo(-5, 0); g.lineTo(-5, -10); g.arc(0, -10, 5, Math.PI, 0); g.lineTo(5, 0);
    g.closePath(); g.fill();
    g.fillStyle = '#414952';
    g.fillRect(-4, -12, 2, 11);
    g.strokeStyle = '#121518'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-2, -9); g.lineTo(2, -9); g.moveTo(0, -11); g.lineTo(0, -5); g.stroke();
    g.restore();
  }
}
