/**
 * Элитные враги, сундуки и предупреждение о рое. Рисуется поверх обычных врагов,
 * ничего не меняет в состоянии.
 */
import { enemyRadius } from '../core/systems/elites';
import type { GameState } from '../core/types';

/** Золотистая аура и корона над каждым элитным врагом. */
function drawEliteAura(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, phase: number): void {
  const pulse = 1 + Math.sin(t * 4 + phase) * 0.06;
  const glow = g.createRadialGradient(x, y, r * 0.5, x, y, r * 1.5 * pulse);
  glow.addColorStop(0, '#ffd45a00');
  glow.addColorStop(0.7, '#ffd45a55');
  glow.addColorStop(1, '#ffd45a00');
  g.fillStyle = glow;
  g.beginPath(); g.arc(x, y, r * 1.5 * pulse, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffd45acc'; g.lineWidth = 2;
  g.beginPath(); g.arc(x, y, r * pulse, 0, Math.PI * 2); g.stroke();

  // Корона над врагом.
  const cy = y - r - 4;
  g.fillStyle = '#ffd45a'; g.strokeStyle = '#8a5a00'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x - 8, cy); g.lineTo(x - 8, cy - 8); g.lineTo(x - 4, cy - 4); g.lineTo(x, cy - 10);
  g.lineTo(x + 4, cy - 4); g.lineTo(x + 8, cy - 8); g.lineTo(x + 8, cy); g.closePath();
  g.fill(); g.stroke();
}

function drawChest(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const bob = Math.sin(t * 3 + x) * 2;
  g.save(); g.translate(x, y + bob);
  g.shadowColor = '#ffd45a'; g.shadowBlur = 14;
  g.fillStyle = '#a8671f'; g.fillRect(-11, -6, 22, 14);
  g.fillStyle = '#c98a35'; g.fillRect(-11, -10, 22, 6);
  g.shadowBlur = 0;
  g.fillStyle = '#ffd45a'; g.fillRect(-12, -2, 24, 3); g.fillRect(-2, -4, 4, 7);
  g.restore();
}

/** Стрелка у края экрана: с какой стороны и на какой полосе налетит рой. */
function drawSwarmWarning(
  g: CanvasRenderingContext2D, state: GameState, w: number, h: number, t: number,
): void {
  const pending = state.swarm.pending;
  if (!pending) return;
  const blink = 0.55 + Math.sin(t * 12) * 0.35;
  const margin = 28;
  let x = w / 2, y = h / 2, angle = 0;
  if (pending.side === 'left') { x = margin; y = h / 2 + pending.offset; angle = 0; }
  else if (pending.side === 'right') { x = w - margin; y = h / 2 + pending.offset; angle = Math.PI; }
  else if (pending.side === 'top') { x = w / 2 + pending.offset; y = margin; angle = Math.PI / 2; }
  else { x = w / 2 + pending.offset; y = h - margin; angle = -Math.PI / 2; }
  g.save(); g.translate(x, y); g.rotate(angle);
  g.globalAlpha = blink;
  g.fillStyle = '#ff5a5a';
  for (let i = 0; i < 3; i++) {
    const o = i * 12;
    g.beginPath(); g.moveTo(o, -12); g.lineTo(o + 14, 0); g.lineTo(o, 12); g.lineTo(o + 4, 0); g.fill();
  }
  g.restore();
}

/** Ауры элит, сундуки и предупреждение роя. Вызывается после отрисовки врагов. */
export function drawEliteEffects(
  g: CanvasRenderingContext2D, state: GameState, ox: number, oy: number, w: number, h: number,
): void {
  const t = state.time;
  for (const c of state.chests) drawChest(g, c.x + ox, c.y + oy, t);
  for (const e of state.enemies) {
    if (e.elite) drawEliteAura(g, e.x + ox, e.y + oy, enemyRadius(e), t, e.phase);
  }
  drawSwarmWarning(g, state, w, h, t);
}
