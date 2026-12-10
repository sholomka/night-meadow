/**
 * Частицы рендерера: искры попаданий, осколки и вспышки смерти. Живут только здесь,
 * в GameState их нет. Math.random допустим: это украшение, а не логика.
 */
import { GlowCache, shade } from './sprites';

const TAU = Math.PI * 2;
/** Предел частиц: при бойне на 500+ врагов новые просто не добавляются. */
const MAX_PARTICLES = 900;
/** Цвет «души», которая покидает врага: лунный, холодный. */
const SOUL = '#9fb3c8';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number;
  size: number; grow: number;
  color: string;
  /** Светящаяся частица рисуется аддитивно спрайтом свечения, обычная — квадратиком. */
  glow: boolean;
  gravity: number;
}

/** Расходящееся кольцо — «выдох» на месте смерти врага. */
interface Ring { x: number; y: number; r: number; life: number; maxLife: number; color: string }

export class Effects {
  private particles: Particle[] = [];
  private rings: Ring[] = [];

  clear(): void {
    this.particles = [];
    this.rings = [];
  }

  private add(p: Omit<Particle, 'maxLife'>): void {
    if (this.particles.length < MAX_PARTICLES) this.particles.push({ ...p, maxLife: p.life });
  }

  /** Короткие искры в месте попадания. */
  hit(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * TAU, v = 60 + Math.random() * 90;
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.22, size: 5, grow: -12, color: '#ffc27a', glow: true, gravity: 0 });
    }
  }

  /**
   * Смерть: бледный «выдох», кольцо и холодные искры-души, медленно уходящие вверх,
   * плюс тёмные осколки цвета врага.
   */
  death(x: number, y: number, color: string, radius: number): void {
    const light = SOUL;
    this.add({ x, y, vx: 0, vy: 0, life: 0.28, size: radius * 2.2, grow: radius * 3, color: light, glow: true, gravity: 0 });
    if (this.rings.length < 80) this.rings.push({ x, y, r: radius * 0.6, life: 0.4, maxLife: 0.4, color: light });
    const sparks = radius > 18 ? 14 : 7;
    for (let i = 0; i < sparks; i++) {
      const a = Math.random() * TAU, v = 30 + Math.random() * 110;
      this.add({
        x: x + Math.cos(a) * radius * 0.4, y: y + Math.sin(a) * radius * 0.4,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
        life: 0.5 + Math.random() * 0.5, size: 3 + Math.random() * 3, grow: -3,
        color: light, glow: true, gravity: -40,
      });
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * TAU, v = 70 + Math.random() * 110;
      this.add({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0.45 + Math.random() * 0.2, size: 2 + Math.random() * 2.5, grow: 0,
        color: shade(color, -0.55), glow: false, gravity: 320,
      });
    }
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - 2.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size = Math.max(0, p.size + p.grow * dt);
    }
    for (const r of this.rings) { r.life -= dt; r.r += 90 * dt; }
    this.particles = this.particles.filter((p) => p.life > 0 && p.size > 0);
    this.rings = this.rings.filter((r) => r.life > 0);
  }

  /** Обычные частицы (осколки) — до затемнения, как часть мира. */
  drawSolid(g: CanvasRenderingContext2D, ox: number, oy: number): void {
    for (const p of this.particles) {
      if (p.glow) continue;
      g.globalAlpha = Math.min(1, (p.life / p.maxLife) * 2);
      g.fillStyle = p.color;
      g.fillRect(p.x + ox - p.size / 2, p.y + oy - p.size / 2, p.size, p.size);
    }
    g.globalAlpha = 1;
  }

  /** Светящиеся частицы и кольца — вызывать в режиме 'lighter'. */
  drawGlow(g: CanvasRenderingContext2D, glow: GlowCache, ox: number, oy: number): void {
    for (const p of this.particles) {
      if (!p.glow) continue;
      g.globalAlpha = Math.min(1, (p.life / p.maxLife) * 1.6);
      glow.draw(g, p.color, p.x + ox, p.y + oy, p.size * 1.6);
    }
    g.lineWidth = 2;
    for (const r of this.rings) {
      g.globalAlpha = (r.life / r.maxLife) * 0.6;
      g.strokeStyle = r.color;
      g.beginPath(); g.arc(r.x + ox, r.y + oy, r.r, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
  }
}
