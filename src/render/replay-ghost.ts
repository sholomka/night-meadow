import type { GameState, Vec } from '../core/types';

const COLOR = '#a9d8ff';
const ALPHA = 0.5;
/** След: время жизни силуэта и пауза между ними, секунды забега. */
const TRAIL = { life: 0.6, every: 0.1, alpha: 0.22 };
/** Ближе этого расстояния призрак тускнеет, чтобы не закрывать живого героя. */
const NEAR = 48;

interface Print extends Vec { facing: number; time: number }

/** Полупрозрачный силуэт мага из лучшего забега дня. Время берём из симуляции: пауза его замораживает. */
export class ReplayGhostView {
  private trail: Print[] = [];
  reset(): void { this.trail = []; }

  draw(g: CanvasRenderingContext2D, state: GameState, x: (v: Vec) => number, y: (v: Vec) => number,
    scale: number): void {
    const { ghost, time, player } = state;
    if (!ghost) return;
    const { x: gx, y: gy, facing } = ghost.run.player;
    this.trail = this.trail.filter((print) => time - print.time < TRAIL.life);
    const last = this.trail[this.trail.length - 1];
    if (ghost.active && (!last || time - last.time >= TRAIL.every)) this.trail.push({ x: gx, y: gy, facing, time });

    g.save();
    g.fillStyle = COLOR;
    const put = (at: Vec, side: number, alpha: number) => {
      g.globalAlpha = alpha * Math.min(1, 0.25 + Math.hypot(at.x - player.x, at.y - player.y) / NEAR);
      silhouette(g, x(at), y(at), scale, side);
    };
    for (const print of this.trail) put(print, print.facing, TRAIL.alpha * (1 - (time - print.time) / TRAIL.life));
    if (ghost.active) put({ x: gx, y: gy }, facing, ALPHA);
    g.restore();
  }
}

/** Шляпа, мантия и посох одним контуром: полупрозрачные части не темнеют на стыках. */
function silhouette(g: CanvasRenderingContext2D, x: number, y: number, scale: number, side: number): void {
  const px = (v: number) => x + v * scale * side;
  const py = (v: number) => y + v * scale;
  g.beginPath();
  g.moveTo(px(-3), py(-30));
  g.lineTo(px(6), py(-13));
  g.lineTo(px(13), py(-10));
  g.lineTo(px(6), py(-9));
  g.lineTo(px(5), py(-3));
  g.lineTo(px(11), py(14));
  g.lineTo(px(-11), py(14));
  g.lineTo(px(-5), py(-3));
  g.lineTo(px(-6), py(-9));
  g.lineTo(px(-13), py(-10));
  g.lineTo(px(-6), py(-13));
  g.closePath();
  g.moveTo(px(14), py(-16));
  g.lineTo(px(16), py(-16));
  g.lineTo(px(16), py(14));
  g.lineTo(px(14), py(14));
  g.closePath();
  g.fill();
}
