/**
 * Отрисовка на canvas. Читает GameState, но никогда его не меняет.
 * Визуальные эффекты (цифры урона, частицы, тряска) живут только здесь.
 */
import { BOSS, ENEMIES, LUNAR_EVOLUTION, RUN_LENGTH } from '../core/config';
import type { Enemy, GameEvent, GameState } from '../core/types';
import { orbitBladePosition } from '../core/systems/weapons';
import { hasLunarEvolution } from '../core/systems/evolution';
import { drawEliteEffects } from './elites';
import type { Joystick } from '../input/input';

interface FloatText { x: number; y: number; text: string; life: number }
interface Particle { x: number; y: number; vx: number; vy: number; color: string; life: number }
/** Разряд молнии: ломаная с заранее выбранными изломами, чтобы не дрожала каждый кадр. */
interface Bolt { points: { x: number; y: number }[]; life: number }

const BOLT_LIFE = 0.15;
const BOSS_ANNOUNCEMENT_LIFE = 2.5;
/** За сколько секунд до рассвета небо начинает светлеть (чисто визуально). */
const DAWN_GLOW = 30;

const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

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
  private particles: Particle[] = [];
  private bolts: Bolt[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Canvas 2D недоступен');
    this.g = g;
  }

  /** Подгоняет canvas под размер контейнера; возвращает размер в CSS-пикселях. */
  resize(width: number, height: number): { w: number; h: number } {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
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
    this.particles = [];
    this.bolts = [];
    this.shake = 0;
    this.bossAnnouncement = 0;
  }

  handleEvents(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'enemyHit') {
        this.texts.push({ x: ev.x, y: ev.y - 10, text: String(Math.round(ev.amount * 10) / 10), life: 0.6 });
      } else if (ev.type === 'enemyKilled') {
        const color = ENEMIES[ev.kind].color;
        for (let i = 0; i < 6; i++) {
          this.particles.push({ x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, color, life: 0.4 });
        }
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
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.particles = this.particles.filter((p) => p.life > 0);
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
    this.camX += (p.x - this.camX) * 0.15;
    this.camY += (p.y - this.camY) * 0.15;
    const sx = this.shake ? (Math.random() - 0.5) * 8 : 0;
    const sy = this.shake ? (Math.random() - 0.5) * 8 : 0;
    const ox = W / 2 - this.camX + sx;
    const oy = H / 2 - this.camY + sy;

    this.drawGround(ox, oy);

    for (const gem of state.gems) {
      const x = gem.x + ox, y = gem.y + oy;
      g.fillStyle = gem.value > 3 ? '#ff8ad8' : '#5fd4ff';
      g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 5, y); g.lineTo(x, y + 7); g.lineTo(x - 5, y); g.fill();
      g.fillStyle = '#ffffff99'; g.fillRect(x - 1, y - 4, 2, 3);
    }

    for (const e of state.enemies) this.drawEnemy(e, e.x + ox, e.y + oy, t);
    drawEliteEffects(g, state, ox, oy, W, H);
    this.drawHero(state, p.x + ox, p.y + oy);

    const lunarEvolution = hasLunarEvolution(state);
    for (let i = 0; i < state.stats.orbitBlades; i++) {
      const o = orbitBladePosition(state, i);
      g.save(); g.translate(o.x + ox, o.y + oy); g.rotate(o.angle + Math.PI / 2);
      if (lunarEvolution) g.scale(LUNAR_EVOLUTION.bladeRadiusMultiplier, LUNAR_EVOLUTION.bladeRadiusMultiplier);
      g.fillStyle = lunarEvolution ? '#ffe4a8' : '#bfefff';
      g.shadowColor = lunarEvolution ? '#ffb547' : '#5fd4ff';
      g.shadowBlur = 12;
      g.beginPath(); g.moveTo(0, -12); g.lineTo(5, 0); g.lineTo(0, 12); g.lineTo(-5, 0); g.fill();
      g.restore();
    }

    g.shadowColor = '#ffb547'; g.shadowBlur = 14; g.fillStyle = '#ffe2a3';
    for (const b of state.projectiles) { g.beginPath(); g.arc(b.x + ox, b.y + oy, 5, 0, Math.PI * 2); g.fill(); }
    g.shadowBlur = 0;

    this.drawBolts(ox, oy);

    for (const pt of this.particles) {
      g.globalAlpha = Math.min(1, pt.life * 3); g.fillStyle = pt.color; g.fillRect(pt.x + ox - 2, pt.y + oy - 2, 4, 4);
    }
    g.font = 'bold 14px "Pixelify Sans", monospace'; g.textAlign = 'center'; g.fillStyle = '#fff';
    for (const tx of this.texts) { g.globalAlpha = Math.min(1, tx.life * 3); g.fillText(tx.text, tx.x + ox, tx.y + oy); }
    g.globalAlpha = 1;

    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    vg.addColorStop(0, '#0000'); vg.addColorStop(1, '#000a');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    this.drawDawn(state.time);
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

  private drawBossProjectiles(projectiles: GameState['bossProjectiles'], ox: number, oy: number): void {
    if (projectiles.length === 0) return;
    const g = this.g;
    const r = BOSS.projectileRadius;
    g.save();
    g.fillStyle = '#aa286e';
    g.strokeStyle = '#ffd2ec';
    g.shadowColor = '#ff4ab8';
    g.shadowBlur = 10;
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
    g.font = 'bold 24px "Pixelify Sans", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const halfWidth = g.measureText(title).width / 2 + 16;
    g.fillStyle = '#1f1326'; g.fillRect(x - halfWidth, y - 18, halfWidth * 2, 36);
    g.fillStyle = '#ec80bc'; g.fillRect(x - halfWidth, y + 16, halfWidth * 2, 2);
    g.fillStyle = '#ffe4f2'; g.fillText(title, x, y);
    g.restore();
  }

  /** Последние секунды перед рассветом небо понемногу светлеет; состояние не меняется. */
  private drawDawn(time: number): void {
    const k = Math.min(1, Math.max(0, (time - (RUN_LENGTH - DAWN_GLOW)) / DAWN_GLOW));
    if (k <= 0) return;
    const g = this.g;
    const sky = g.createLinearGradient(0, 0, 0, this.h);
    sky.addColorStop(0, `rgba(255, 196, 120, ${0.35 * k})`);
    sky.addColorStop(1, `rgba(140, 170, 220, ${0.12 * k})`);
    g.fillStyle = sky; g.fillRect(0, 0, this.w, this.h);
  }

  private drawBolts(ox: number, oy: number): void {
    const g = this.g;
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.shadowColor = '#7fd8ff';
    for (const b of this.bolts) {
      g.globalAlpha = Math.min(1, (b.life / BOLT_LIFE) * 1.5);
      g.beginPath();
      b.points.forEach((pt, i) => (i ? g.lineTo(pt.x + ox, pt.y + oy) : g.moveTo(pt.x + ox, pt.y + oy)));
      g.shadowBlur = 18; g.strokeStyle = '#6fc8ff'; g.lineWidth = 6; g.stroke();
      g.shadowBlur = 6; g.strokeStyle = '#f4fbff'; g.lineWidth = 2; g.stroke();
    }
    g.restore();
  }

  private drawGround(ox: number, oy: number): void {
    const g = this.g;
    g.fillStyle = '#16302a'; g.fillRect(0, 0, this.w, this.h);
    const S = 48;
    const x0 = Math.floor((this.camX - this.w / 2) / S) - 1;
    const y0 = Math.floor((this.camY - this.h / 2) / S) - 1;
    for (let y = y0; y < y0 + this.h / S + 3; y++) {
      for (let x = x0; x < x0 + this.w / S + 3; x++) {
        const h = hash(x, y), px = x * S + ox, py = y * S + oy;
        if (h % 3 === 0) { g.fillStyle = '#1d3a2c'; g.fillRect(px + (h % 30), py + ((h >> 5) % 30), 14, 8); }
        if (h % 5 === 0) {
          const bx = px + ((h >> 3) % 40), by = py + ((h >> 7) % 40);
          g.strokeStyle = '#2f5a3e'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - 3, by - 8); g.moveTo(bx + 4, by); g.lineTo(bx + 5, by - 9); g.stroke();
        }
        if (h % 23 === 0) { g.fillStyle = h % 2 ? '#e8d7ff' : '#fff1b8'; g.beginPath(); g.arc(px + 20, py + 20, 2.5, 0, Math.PI * 2); g.fill(); }
      }
    }
  }

  private drawEnemy(e: Enemy, x: number, y: number, t: number): void {
    const g = this.g;
    const def = ENEMIES[e.kind];
    const r = def.radius;
    const c = e.flash > 0 ? '#fff' : def.color;
    if (e.kind === 'boss') {
      this.drawBoss(e, x, y, r, c);
      return;
    }
    if (e.kind === 'ghost') {
      this.drawGhost(x, y, r, c, t, e.phase);
      return;
    }
    g.fillStyle = '#0005'; g.beginPath(); g.ellipse(x, y + r * 0.9, r * 0.9, r * 0.3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = c;
    if (e.kind === 'bat') {
      const wing = Math.sin(t * 18 + e.phase) * 6;
      g.beginPath();
      g.moveTo(x, y); g.lineTo(x - r * 1.8, y - 6 + wing); g.lineTo(x - r * 0.6, y + 4);
      g.moveTo(x, y); g.lineTo(x + r * 1.8, y - 6 + wing); g.lineTo(x + r * 0.6, y + 4);
      g.fill();
      g.beginPath(); g.arc(x, y, r * 0.7, 0, Math.PI * 2); g.fill();
    } else if (e.kind === 'golem') {
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.fillStyle = '#ffffff22'; g.fillRect(x - r, y - r, r * 2, 5);
      g.fillStyle = '#5a666e'; g.fillRect(x - r + 4, y + 2, 8, 6); g.fillRect(x + 3, y - r + 6, 10, 7);
    } else {
      const sq = 1 + Math.sin(t * 6 + e.phase) * 0.08;
      g.beginPath(); g.ellipse(x, y + 2, r * sq, (r / sq) * 0.85, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff35'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.3, r * 0.3, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#ff4040'; g.fillRect(x - r * 0.4, y - 3, 3, 3); g.fillRect(x + r * 0.4 - 3, y - 3, 3, 3);
    if (e.kind === 'golem' && e.hp < e.maxHp) {
      g.fillStyle = '#000'; g.fillRect(x - r, y - r - 8, r * 2, 4);
      g.fillStyle = '#ef5350'; g.fillRect(x - r, y - r - 8, (r * 2 * e.hp) / e.maxHp, 4);
    }
  }

  private drawBoss(e: Enemy, x: number, y: number, r: number, color: string): void {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.fillStyle = '#0007';
    g.beginPath(); g.ellipse(0, r * 0.85, r, r * 0.3, 0, 0, Math.PI * 2); g.fill();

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

    g.fillStyle = color; g.strokeStyle = '#211829'; g.lineWidth = 2;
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

    const health = Math.max(0, Math.min(1, e.hp / e.maxHp));
    const barY = -r * 1.27 - 13;
    g.fillStyle = '#160f1d'; g.fillRect(-r - 2, barY, r * 2 + 4, 9);
    g.fillStyle = '#63364d'; g.fillRect(-r, barY + 2, r * 2, 5);
    g.fillStyle = '#ff77ac'; g.fillRect(-r, barY + 2, r * 2 * health, 5);
    g.restore();
  }

  private drawGhost(x: number, y: number, r: number, color: string, t: number, phase: number): void {
    const g = this.g;
    const sway = Math.sin(t * 5 + phase);
    g.save();
    g.translate(x, y + sway * r * 0.15);
    g.rotate(sway * 0.12);
    g.globalAlpha *= 0.65;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-r, r * 0.75);
    g.bezierCurveTo(-r, -r * 0.45, -r * 0.65, -r, 0, -r);
    g.bezierCurveTo(r * 0.65, -r, r, -r * 0.45, r, r * 0.75);
    g.quadraticCurveTo(r * 0.65, r * 1.25, r * 0.33, r * 0.75);
    g.quadraticCurveTo(0, r * 0.25, -r * 0.33, r * 0.75);
    g.quadraticCurveTo(-r * 0.65, r * 1.25, -r, r * 0.75);
    g.closePath();
    g.fill();
    g.fillStyle = '#21243d';
    g.beginPath();
    g.ellipse(-r * 0.3, -r * 0.2, r * 0.12, r * 0.19, 0, 0, Math.PI * 2);
    g.moveTo(r * 0.42, -r * 0.2);
    g.ellipse(r * 0.3, -r * 0.2, r * 0.12, r * 0.19, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  private drawHero(state: GameState, x: number, y: number): void {
    const g = this.g;
    const p = state.player;
    const f = p.facing;
    g.fillStyle = '#ffb54722'; g.beginPath(); g.arc(x, y, 38, 0, Math.PI * 2); g.fill();
    if (p.invuln > 0 && Math.floor(state.time * 20) % 2) return; // мигание после удара
    g.fillStyle = '#0006'; g.beginPath(); g.ellipse(x, y + 14, 11, 4, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a4fa8';
    g.beginPath(); g.moveTo(x - 11, y + 13); g.lineTo(x + 11, y + 13); g.lineTo(x + 6, y - 4); g.lineTo(x - 6, y - 4); g.fill();
    g.fillStyle = '#f0c9a0'; g.beginPath(); g.arc(x, y - 8, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2c3a80';
    g.beginPath(); g.moveTo(x - 10, y - 8); g.lineTo(x + 10, y - 8); g.lineTo(x + f * 4, y - 26); g.fill();
    g.strokeStyle = '#8b5a2b'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + f * 13, y + 13); g.lineTo(x + f * 13, y - 12); g.stroke();
    g.fillStyle = '#ffb547'; g.beginPath(); g.arc(x + f * 13, y - 14, 4, 0, Math.PI * 2); g.fill();
  }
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
