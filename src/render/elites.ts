/**
 * Элитные враги, сундуки и предупреждение о рое. Рисуется поверх обычных врагов,
 * ничего не меняет в состоянии.
 */
import { enemyRadius } from '../core/systems/elites';
import type { GameState } from '../core/types';

/**
 * Элита: тёмный дым вокруг, медленно пульсирующее кровавое кольцо из обрывков
 * и чёрные рога-шипы над головой. Пульс — меньше 1 Гц, без вспышек.
 */
function drawEliteAura(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, phase: number): void {
  const pulse = 1 + Math.sin(t * 2.2 + phase) * 0.06;
  const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * 1.7 * pulse);
  glow.addColorStop(0, 'rgba(143, 29, 36, 0)');
  glow.addColorStop(0.65, 'rgba(143, 29, 36, 0.32)');
  glow.addColorStop(1, 'rgba(5, 6, 10, 0)');
  g.fillStyle = glow;
  g.beginPath(); g.arc(x, y, r * 1.7 * pulse, 0, Math.PI * 2); g.fill();
  // Рваное кольцо медленно вращается.
  g.save();
  g.translate(x, y);
  g.rotate(t * 0.6 + phase);
  g.strokeStyle = 'rgba(211, 38, 47, 0.75)'; g.lineWidth = 2;
  g.setLineDash([r * 0.5, r * 0.22, r * 0.15, r * 0.22]);
  g.beginPath(); g.arc(0, 0, r * 1.08 * pulse, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.restore();

  // Чёрные кривые шипы-рога над головой с кровавой каймой.
  const cy = y - r - 3;
  g.fillStyle = '#0b0a0e'; g.strokeStyle = '#8f1d24'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x - 9, cy); g.quadraticCurveTo(x - 12, cy - 6, x - 8, cy - 13); g.lineTo(x - 4, cy - 3);
  g.lineTo(x, cy - 9); g.lineTo(x + 4, cy - 3);
  g.lineTo(x + 8, cy - 13); g.quadraticCurveTo(x + 12, cy - 6, x + 9, cy);
  g.closePath();
  g.fill(); g.stroke();
}

function drawChest(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const bob = Math.sin(t * 3 + x) * 2;
  g.save(); g.translate(x, y + bob);
  // Старый окованный сундук: тусклое тёплое свечение изнутри, чтобы награду было видно в ночи.
  g.shadowColor = '#d8a050'; g.shadowBlur = 12;
  g.fillStyle = '#4a3422'; g.fillRect(-11, -6, 22, 14);
  g.fillStyle = '#5e4330'; g.fillRect(-11, -10, 22, 6);
  g.shadowBlur = 0;
  g.fillStyle = '#c9a45a'; g.fillRect(-12, -2, 24, 3); g.fillRect(-2, -4, 4, 7);
  g.fillStyle = 'rgba(255, 200, 120, 0.8)'; g.fillRect(-10, -4.5, 20, 1);
  g.restore();
}

/** Стрелка у края экрана: с какой стороны и на какой полосе налетит рой. */
function drawSwarmWarning(
  g: CanvasRenderingContext2D, state: GameState, w: number, h: number, t: number,
): void {
  const pending = state.swarm.pending;
  if (!pending) return;
  // Медленная пульсация (~1 Гц), без стробоскопа.
  const blink = 0.6 + Math.sin(t * 6.5) * 0.3;
  const margin = 28;
  let x = w / 2, y = h / 2, angle = 0;
  if (pending.side === 'left') { x = margin; y = h / 2 + pending.offset; angle = 0; }
  else if (pending.side === 'right') { x = w - margin; y = h / 2 + pending.offset; angle = Math.PI; }
  else if (pending.side === 'top') { x = w / 2 + pending.offset; y = margin; angle = Math.PI / 2; }
  else { x = w / 2 + pending.offset; y = h - margin; angle = -Math.PI / 2; }
  g.save(); g.translate(x, y); g.rotate(angle);
  g.globalAlpha = blink;
  g.fillStyle = '#d3262f';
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
