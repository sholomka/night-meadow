/**
 * Отрисовка на canvas. Читает GameState, но никогда его не меняет.
 * Визуальные эффекты (цифры урона, частицы, тряска) живут только здесь.
 *
 * Слои кадра: земля → туман → враги и маг → темнота ночи (светлее у мага) →
 * аддитивный свет (огонёк посоха, грибы, светлячки, снаряды, клинки, кристаллы, молния) →
 * цифры урона → виньетка → рассвет → снаряды стража, надписи, джойстик.
 */
import { BOSS, ELITE, ENEMIES, LUNAR_EVOLUTION, RUN_LENGTH } from '../core/config';
import { enemyRadius } from '../core/systems/elites';
import type { Enemy, GameEvent, GameState } from '../core/types';
import { orbitBladePosition } from '../core/systems/weapons';
import { hasLunarEvolution } from '../core/systems/evolution';
import { drawEliteEffects } from './elites';
import type { Joystick } from '../input/input';
import { CreatureSprites } from './creatures';
import { Effects } from './effects';
import { drawHero } from './hero';
import { Meadow } from './meadow';
import { GlowCache, makeLayer, type Layer } from './sprites';

import { drawFireRing } from './fire-ring';

interface FloatText { x: number; y: number; text: string; life: number }
/** Разряд молнии: ломаная с заранее выбранными изломами, чтобы не дрожала каждый кадр. */
interface Bolt { points: { x: number; y: number }[]; life: number }

const BOLT_LIFE = 0.15;
const BOSS_ANNOUNCEMENT_LIFE = 2.5;
/** За сколько секунд до рассвета небо начинает светлеть (чисто визуально). */
const DAWN_GLOW = 30;
/** Запас за краем экрана, в котором враги ещё рисуются (тени и крылья выступают за радиус). */
const CULL_MARGIN = 70;
/** Темнота ночи: цвет и насколько она плотная у края светового круга мага. */
const NIGHT = { color: '6, 9, 30', inner: 70, outerAlpha: 0.66 } as const;
const WARM_LIGHT = '#ffa040';
/** Шрифт надписей на canvas: Pixelify Sans плохо читает кириллицу мелким кеглем. */
const CANVAS_FONT = '"Philosopher", "Inter", sans-serif';

export class Renderer {
  private g: CanvasRenderingContext2D;
  private w = 800;
  private h = 500;
  private dpr = 1;
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private bossAnnouncement = 0;
  private texts: FloatText[] = [];
  private bolts: Bolt[] = [];
  private effects = new Effects();
  private glow!: GlowCache;
  private creatures!: CreatureSprites;
  private meadow!: Meadow;
  private gemSprites = new Map<string, Layer>();
  /** Анимация бега мага: считаем по смещению между кадрами, логика об этом не знает. */
  private hero = { x: 0, y: 0, time: 0, walk: 0, run: 0 };

  constructor(private canvas: HTMLCanvasElement) {
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Canvas 2D недоступен');
    this.g = g;
    this.buildCaches();
  }

  /** Спрайты зависят от devicePixelRatio: пересобираем их, когда он меняется. */
  private buildCaches(): void {
    this.glow = new GlowCache(this.dpr);
    this.creatures = new CreatureSprites(this.dpr);
    this.meadow = new Meadow(this.dpr, this.glow);
    this.gemSprites.clear();
  }

  /** Подгоняет canvas под размер контейнера; возвращает размер в CSS-пикселях. */
  resize(width: number, height: number): { w: number; h: number } {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (dpr !== this.dpr) {
      this.dpr = dpr;
      this.buildCaches();
    }
    this.w = width;
    this.h = height;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    return { w: width, h: height };
  }

  reset(state: GameState): void {
    this.camX = state.player.x;
    this.camY = state.player.y;
    this.texts = [];
    this.effects.clear();
    this.bolts = [];
    this.shake = 0;
    this.bossAnnouncement = 0;
    this.hero = { x: state.player.x, y: state.player.y, time: state.time, walk: 0, run: 0 };
  }

  handleEvents(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'enemyHit') {
        this.texts.push({ x: ev.x, y: ev.y - 10, text: String(Math.round(ev.amount * 10) / 10), life: 0.6 });
        this.effects.hit(ev.x, ev.y);
      } else if (ev.type === 'enemyKilled') {
        const def = ENEMIES[ev.kind];
        this.effects.death(ev.x, ev.y, def.color, def.radius);
      } else if (ev.type === 'playerHit') {
        this.shake = 0.2;
      } else if (ev.type === 'lightning') {
        this.bolts.push({ points: jagged(ev.points), life: BOLT_LIFE });
      } else if (ev.type === 'bossSpawn') {
        this.bossAnnouncement = BOSS_ANNOUNCEMENT_LIFE;
      }
    }
  }

  /** Анимация эффектов идёт и на паузе выбора улучшения, поэтому отдельно от логики. */
  updateEffects(dt: number): void {
    for (const t of this.texts) { t.life -= dt; t.y -= 30 * dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.effects.update(dt);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    this.shake = Math.max(0, this.shake - dt);
    this.bossAnnouncement = Math.max(0, this.bossAnnouncement - dt);
  }

  draw(state: GameState, joystick: Joystick | null, joyRadius: number): void {
    const g = this.g;
    const { w: W, h: H } = this;
    const p = state.player;
    const t = state.time;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    this.camX += (p.x - this.camX) * 0.15;
    this.camY += (p.y - this.camY) * 0.15;
    const sx = this.shake ? (Math.random() - 0.5) * 8 : 0;
    const sy = this.shake ? (Math.random() - 0.5) * 8 : 0;
    const ox = W / 2 - this.camX + sx;
    const oy = H / 2 - this.camY + sy;
    const hx = p.x + ox, hy = p.y + oy;
    const dawn = dawnProgress(t);

    // Мир: земля, туман, осколки, враги, маг.
    this.meadow.drawGround(g, this.camX, this.camY, ox, oy, W, H);
    this.meadow.drawFog(g, this.camX, this.camY, ox, oy, W, H, t);
    this.effects.drawSolid(g, ox, oy);
    this.drawEnemies(state, ox, oy);
    const orb = this.drawHero(state, hx, hy);

    // Ночь: всё дальше от мага тонет в холодной синеве.
    this.drawNight(hx, hy, dawn);
    // Аура элит и стрелка роя поверх ночи, чтобы не тонули в темноте.
    drawEliteEffects(g, state, ox, oy, W, H);

    // Свет: аддитивное смешивание, перекрытия складываются в яркое сияние.
    g.globalCompositeOperation = 'lighter';
    const flicker = 1 + Math.sin(t * 9) * 0.03 + Math.sin(t * 23) * 0.02;
    g.globalAlpha = 0.5;
    this.glow.draw(g, WARM_LIGHT, hx, hy - 4, 190 * flicker);
    g.globalAlpha = 0.9;
    this.glow.draw(g, '#ffcf7a', orb.x, orb.y, 16 * flicker);
    g.globalAlpha = 1;
    this.meadow.drawGlows(g, this.camX, this.camY, ox, oy, W, H, t);
    this.drawBossAura(state, ox, oy, t);
    this.drawGemGlows(state, ox, oy, t);
    this.drawBladeGlows(state, ox, oy);
    drawFireRing(g, state.fireRing, ox, oy);
    this.drawProjectiles(state, ox, oy);
    this.drawBolts(ox, oy);
    this.effects.drawGlow(g, this.glow, ox, oy);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    // Яркие предметы поверх темноты: кристаллы и клинки не теряются в ночи.
    this.drawGems(state, ox, oy);
    this.drawBlades(state, ox, oy);

    g.font = `bold 14px ${CANVAS_FONT}`; g.textAlign = 'center'; g.fillStyle = '#fff';
    for (const tx of this.texts) { g.globalAlpha = Math.min(1, tx.life * 3); g.fillText(tx.text, tx.x + ox, tx.y + oy); }
    g.globalAlpha = 1;

    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(2, 3, 14, 0)'); vg.addColorStop(1, 'rgba(2, 3, 14, 0.72)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    this.drawDawn(dawn);
    this.drawBossProjectiles(state.bossProjectiles, ox, oy);
    this.drawBossAnnouncement();

    if (joystick) {
      const len = Math.hypot(joystick.dx, joystick.dy) || 1;
      const k = Math.min(joyRadius, len) / len;
      g.strokeStyle = '#ffffff55'; g.lineWidth = 2;
      g.beginPath(); g.arc(joystick.x0, joystick.y0, joyRadius, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#ffffff44';
      g.beginPath(); g.arc(joystick.x0 + joystick.dx * k, joystick.y0 + joystick.dy * k, 16, 0, Math.PI * 2); g.fill();
    }
  }

  /** Темнота с прозрачным «окном» вокруг мага; к рассвету она рассеивается. */
  private drawNight(hx: number, hy: number, dawn: number): void {
    const g = this.g;
    const outer = Math.hypot(this.w, this.h) * 0.6;
    const k = 1 - dawn * 0.75;
    const night = g.createRadialGradient(hx, hy, NIGHT.inner, hx, hy, outer);
    night.addColorStop(0, `rgba(${NIGHT.color}, 0)`);
    night.addColorStop(0.3, `rgba(${NIGHT.color}, ${0.3 * k})`);
    night.addColorStop(1, `rgba(${NIGHT.color}, ${NIGHT.outerAlpha * k})`);
    g.fillStyle = night;
    g.fillRect(0, 0, this.w, this.h);
  }

  private drawEnemies(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    const t = state.time;
    const minX = -CULL_MARGIN, maxX = this.w + CULL_MARGIN;
    const minY = -CULL_MARGIN, maxY = this.h + CULL_MARGIN;
    const bars: Enemy[] = [];
    for (const e of state.enemies) {
      const x = e.x + ox, y = e.y + oy;
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      if (e.kind === 'boss') {
        this.drawBoss(e, x, y, ENEMIES.boss.radius, e.flash > 0 ? '#fff' : ENEMIES.boss.color, t);
        continue;
      }
      const set = this.creatures.get(e.kind);
      const frame = CreatureSprites.frameIndex(e.kind, t, e.phase);
      const sprite = (e.flash > 0 ? set.flash : set.frames)[frame]!;
      // Целые координаты: без субпиксельной фильтрации толпа рисуется быстрее.
      // Элита крупнее обычного врага: тот же спрайт, растянутый под её радиус.
      const half = e.elite ? set.half * ELITE.radiusMultiplier : set.half;
      g.drawImage(sprite, Math.round(x - half), Math.round(y - half), half * 2, half * 2);
      if ((e.kind === 'golem' || e.elite) && e.hp < e.maxHp) bars.push(e);
    }
    for (const e of bars) {
      const r = enemyRadius(e);
      const x = e.x + ox, y = e.y + oy;
      g.fillStyle = '#0b0f1c'; g.fillRect(x - r, y - r - 10, r * 2, 4);
      g.fillStyle = '#ef5350'; g.fillRect(x - r, y - r - 10, (r * 2 * Math.max(0, e.hp)) / e.maxHp, 4);
    }
  }

  private drawHero(state: GameState, x: number, y: number): { x: number; y: number } {
    const p = state.player;
    const h = this.hero;
    const dt = state.time - h.time;
    if (dt > 0 && dt < 0.25) {
      const dist = Math.hypot(p.x - h.x, p.y - h.y);
      const target = Math.min(1, dist / dt / Math.max(1, p.speed));
      h.run += (target - h.run) * Math.min(1, dt * 10);
      h.walk += dist * 0.11;
    }
    h.x = p.x; h.y = p.y; h.time = state.time;
    const pose = { walk: h.walk, run: h.run, time: state.time, facing: p.facing };
    // Мигание после удара: мага не видно через кадр, но огонёк посоха остаётся.
    if (p.invuln > 0 && Math.floor(state.time * 20) % 2) return { x: x + p.facing * 12, y: y - 17 };
    return drawHero(this.g, x, y, pose);
  }

  private drawBossAura(state: GameState, ox: number, oy: number, t: number): void {
    const g = this.g;
    for (const e of state.enemies) {
      if (e.kind !== 'boss') continue;
      const r = ENEMIES.boss.radius;
      const pulse = 0.8 + Math.sin(t * 2.4) * 0.2;
      g.globalAlpha = 0.45 * pulse;
      this.glow.draw(g, '#ff5cb8', e.x + ox, e.y + oy, r * 2.8);
      g.globalAlpha = 0.35 * pulse;
      this.glow.draw(g, '#ffc85a', e.x + ox, e.y + oy - r * 0.3, r * 1.6);
      g.globalAlpha = 0.9;
      this.glow.draw(g, '#ff9ad8', e.x + ox - r * 0.27, e.y + oy - r * 0.1, r * 0.3);
      this.glow.draw(g, '#ff9ad8', e.x + ox + r * 0.27, e.y + oy - r * 0.1, r * 0.3);
    }
    g.globalAlpha = 1;
  }

  private gemSprite(color: string): Layer {
    let sprite = this.gemSprites.get(color);
    if (!sprite) {
      const { canvas, g } = makeLayer(16, 20, this.dpr);
      g.translate(8, 10);
      g.fillStyle = color;
      g.beginPath(); g.moveTo(0, -8); g.lineTo(6, -1); g.lineTo(0, 8); g.lineTo(-6, -1); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.55)';
      g.beginPath(); g.moveTo(0, -8); g.lineTo(-6, -1); g.lineTo(0, -1); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0, 20, 60, 0.25)';
      g.beginPath(); g.moveTo(0, -1); g.lineTo(6, -1); g.lineTo(0, 8); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.fillRect(-2, -5, 1.5, 2.5);
      sprite = canvas;
      this.gemSprites.set(color, sprite);
    }
    return sprite;
  }

  private drawGemGlows(state: GameState, ox: number, oy: number, t: number): void {
    const g = this.g;
    for (const gem of state.gems) {
      const x = gem.x + ox, y = gem.y + oy;
      if (x < -20 || x > this.w + 20 || y < -20 || y > this.h + 20) continue;
      g.globalAlpha = 0.5 + Math.sin(t * 4 + gem.x * 0.05) * 0.15;
      this.glow.draw(g, gem.value > 3 ? '#ff6ad0' : '#3fb8ff', x, y + bobGem(t, gem.x), gem.value > 3 ? 16 : 12);
    }
    g.globalAlpha = 1;
  }

  private drawGems(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    const t = state.time;
    const small = this.gemSprite('#5fd4ff');
    const big = this.gemSprite('#ff8ad8');
    for (const gem of state.gems) {
      const x = gem.x + ox, y = gem.y + oy;
      if (x < -20 || x > this.w + 20 || y < -20 || y > this.h + 20) continue;
      g.drawImage(gem.value > 3 ? big : small, x - 8, y - 10 + bobGem(t, gem.x), 16, 20);
    }
  }

  private bladeStyle(state: GameState): { lunar: boolean; scale: number; glow: string; fill: string } {
    const lunar = hasLunarEvolution(state);
    return {
      lunar,
      scale: lunar ? LUNAR_EVOLUTION.bladeRadiusMultiplier : 1,
      glow: lunar ? '#ffb547' : '#5fd4ff',
      fill: lunar ? '#ffe4a8' : '#bfefff',
    };
  }

  /** Сияние клинков и короткий шлейф за ними (позиции в прошлом — та же формула орбиты). */
  private drawBladeGlows(state: GameState, ox: number, oy: number): void {
    const n = state.stats.orbitBlades;
    if (n <= 0) return;
    const g = this.g;
    const style = this.bladeStyle(state);
    for (let i = 0; i < n; i++) {
      for (let k = 3; k >= 0; k--) {
        const o = orbitBladePosition(k ? { ...state, time: state.time - k * 0.025 } : state, i);
        g.globalAlpha = k ? 0.28 - k * 0.06 : 0.75;
        this.glow.draw(g, style.glow, o.x + ox, o.y + oy, (k ? 11 : 20) * style.scale);
      }
    }
    g.globalAlpha = 1;
  }

  private drawBlades(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    const style = this.bladeStyle(state);
    for (let i = 0; i < state.stats.orbitBlades; i++) {
      const o = orbitBladePosition(state, i);
      g.save(); g.translate(o.x + ox, o.y + oy); g.rotate(o.angle + Math.PI / 2);
      if (style.lunar) g.scale(style.scale, style.scale);
      g.fillStyle = style.fill;
      g.beginPath(); g.moveTo(0, -12); g.lineTo(5, 0); g.lineTo(0, 12); g.lineTo(-5, 0); g.fill();
      g.fillStyle = '#ffffffcc';
      g.beginPath(); g.moveTo(0, -10); g.lineTo(1.5, 0); g.lineTo(0, 10); g.lineTo(-1.5, 0); g.fill();
      g.restore();
    }
  }

  /** Огненные шарики мага: тёплое ядро и хвост по направлению полёта. Рисуется в режиме 'lighter'. */
  private drawProjectiles(state: GameState, ox: number, oy: number): void {
    const g = this.g;
    for (const b of state.projectiles) {
      const x = b.x + ox, y = b.y + oy;
      if (x < -30 || x > this.w + 30 || y < -30 || y > this.h + 30) continue;
      const v = Math.hypot(b.vx, b.vy) || 1;
      const dx = -b.vx / v, dy = -b.vy / v;
      for (let k = 3; k >= 1; k--) {
        g.globalAlpha = 0.5 - k * 0.12;
        this.glow.draw(g, '#ff9a3c', x + dx * k * 6, y + dy * k * 6, 10 - k * 1.5);
      }
      g.globalAlpha = 0.85;
      this.glow.draw(g, '#ffb547', x, y, 16);
      g.globalAlpha = 1;
      this.glow.draw(g, '#fff4d6', x, y, 6);
    }
    g.globalAlpha = 1;
  }

  private drawBossProjectiles(projectiles: GameState['bossProjectiles'], ox: number, oy: number): void {
    if (projectiles.length === 0) return;
    const g = this.g;
    const r = BOSS.projectileRadius;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.7;
    for (const shot of projectiles) this.glow.draw(g, '#ff4ab8', shot.x + ox, shot.y + oy, r * 2.6);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#aa286e';
    g.strokeStyle = '#ffd2ec';
    g.lineWidth = 2;
    for (const shot of projectiles) {
      const x = shot.x + ox, y = shot.y + oy;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x - r * 0.4, y); g.lineTo(x + r * 0.4, y);
      g.moveTo(x, y - r * 0.4); g.lineTo(x, y + r * 0.4); g.stroke();
    }
    g.restore();
  }

  private drawBossAnnouncement(): void {
    if (this.bossAnnouncement <= 0) return;
    const g = this.g;
    const x = this.w / 2, y = Math.max(24, this.h * 0.15);
    const title = 'Страж поляны';
    g.save();
    g.globalAlpha = Math.min(1, this.bossAnnouncement / 0.5);
    g.font = `bold 24px ${CANVAS_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const halfWidth = g.measureText(title).width / 2 + 16;
    g.fillStyle = '#1f1326'; g.fillRect(x - halfWidth, y - 18, halfWidth * 2, 36);
    g.fillStyle = '#ec80bc'; g.fillRect(x - halfWidth, y + 16, halfWidth * 2, 2);
    g.fillStyle = '#ffe4f2'; g.fillText(title, x, y);
    g.restore();
  }

  /** Последние секунды перед рассветом небо понемногу светлеет; состояние не меняется. */
  private drawDawn(k: number): void {
    if (k <= 0) return;
    const g = this.g;
    const sky = g.createLinearGradient(0, 0, 0, this.h);
    sky.addColorStop(0, `rgba(255, 196, 120, ${0.35 * k})`);
    sky.addColorStop(1, `rgba(140, 170, 220, ${0.12 * k})`);
    g.fillStyle = sky; g.fillRect(0, 0, this.w, this.h);
  }

  /** Молния в режиме 'lighter': широкое голубое сияние, белая сердцевина, вспышки в изломах. */
  private drawBolts(ox: number, oy: number): void {
    if (this.bolts.length === 0) return;
    const g = this.g;
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const b of this.bolts) {
      const a = Math.min(1, (b.life / BOLT_LIFE) * 1.5);
      g.beginPath();
      b.points.forEach((pt, i) => (i ? g.lineTo(pt.x + ox, pt.y + oy) : g.moveTo(pt.x + ox, pt.y + oy)));
      g.globalAlpha = a * 0.35; g.strokeStyle = '#4fa8ff'; g.lineWidth = 12; g.stroke();
      g.globalAlpha = a * 0.8; g.strokeStyle = '#7fd8ff'; g.lineWidth = 5; g.stroke();
      g.globalAlpha = a; g.strokeStyle = '#f4fbff'; g.lineWidth = 2; g.stroke();
      g.globalAlpha = a * 0.6;
      const last = b.points[b.points.length - 1];
      if (last) this.glow.draw(g, '#9fe2ff', last.x + ox, last.y + oy, 26);
    }
    g.restore();
  }

  private drawBoss(e: Enemy, x: number, y: number, r: number, color: string, t: number): void {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.fillStyle = 'rgba(4, 6, 18, 0.5)';
    g.beginPath(); g.ellipse(0, r * 0.85, r * 1.05, r * 0.32, 0, 0, Math.PI * 2); g.fill();
    // Тяжёлое дыхание и шаг: корпус приподнимается и оседает.
    const breath = 1 + Math.sin(t * 2.4) * 0.035;
    g.translate(0, -Math.abs(Math.sin(t * 3)) * 3);
    g.scale(1 / breath, breath);

    g.strokeStyle = '#f1ccac';
    g.lineWidth = r * 0.12;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    for (const side of [-1, 1]) {
      g.moveTo(side * r * 0.45, -r * 0.45);
      g.lineTo(side * r * 0.86, -r * 0.95);
      g.lineTo(side * r * 0.95, -r * 1.27);
      g.moveTo(side * r * 0.86, -r * 0.95);
      g.lineTo(side * r * 0.55, -r * 1.16);
    }
    g.stroke();

    const body = g.createLinearGradient(0, -r * 0.86, 0, r * 0.88);
    body.addColorStop(0, color === '#fff' ? '#fff' : '#e8c766');
    body.addColorStop(1, color === '#fff' ? '#fff' : '#8a6a22');
    g.fillStyle = body; g.strokeStyle = '#211829'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-r, r * 0.2); g.lineTo(-r * 0.74, -r * 0.45); g.lineTo(0, -r * 0.86);
    g.lineTo(r * 0.74, -r * 0.45); g.lineTo(r, r * 0.2);
    g.lineTo(r * 0.54, r * 0.88); g.lineTo(-r * 0.54, r * 0.88);
    g.closePath(); g.fill(); g.stroke();

    g.fillStyle = '#211829';
    g.beginPath();
    g.moveTo(-r * 0.54, -r * 0.32); g.lineTo(r * 0.54, -r * 0.32);
    g.lineTo(r * 0.32, r * 0.36); g.lineTo(0, r * 0.62); g.lineTo(-r * 0.32, r * 0.36);
    g.fill();
    g.fillStyle = '#ffd2ec';
    g.fillRect(-r * 0.38, -r * 0.16, r * 0.23, r * 0.11);
    g.fillRect(r * 0.15, -r * 0.16, r * 0.23, r * 0.11);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.translate(x, y);

    const health = Math.max(0, Math.min(1, e.hp / e.maxHp));
    const barY = -r * 1.27 - 16;
    g.fillStyle = '#160f1d'; g.fillRect(-r - 2, barY, r * 2 + 4, 9);
    g.fillStyle = '#63364d'; g.fillRect(-r, barY + 2, r * 2, 5);
    g.fillStyle = '#ff77ac'; g.fillRect(-r, barY + 2, r * 2 * health, 5);
    g.restore();
  }
}

/** Доля рассвета 0…1 за последние DAWN_GLOW секунд забега. */
function dawnProgress(time: number): number {
  return Math.min(1, Math.max(0, (time - (RUN_LENGTH - DAWN_GLOW)) / DAWN_GLOW));
}

/** Кристаллы чуть покачиваются над травой, каждый в своей фазе. */
function bobGem(t: number, seed: number): number {
  return Math.sin(t * 3 + seed * 0.13) * 1.5;
}

/** Разбивает каждый отрезок цепочки на несколько зигзагов со случайным сдвигом поперёк. */
function jagged(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const last = points[points.length - 1];
  if (!last) return out;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const segs = Math.max(2, Math.round(len / 22));
    out.push(a);
    for (let k = 1; k < segs; k++) {
      const t = k / segs;
      const off = (Math.random() - 0.5) * Math.min(18, len * 0.25);
      out.push({ x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off });
    }
  }
  out.push(last);
  return out;
}
