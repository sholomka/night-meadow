import { FIRE_RING } from '../core/config';
import type { FireRingWave } from '../core/types';

export function drawFireRing(g: CanvasRenderingContext2D, wave: FireRingWave | undefined,
  ox: number, oy: number): void {
  if (!wave) return;
  const burning = wave.radius === wave.maxRadius;
  const width = burning ? FIRE_RING.burnHalfWidth * 2 : Math.min(wave.radius, FIRE_RING.width);
  const radius = burning ? wave.radius : wave.radius - width / 2;
  g.save();
  g.globalAlpha = burning ? Math.min(1, wave.burnRemaining * 3) : 1;
  g.beginPath();
  g.arc(wave.x + ox, wave.y + oy, radius, 0, Math.PI * 2);
  g.shadowColor = '#ff6a17';
  g.shadowBlur = 12;
  g.lineWidth = width;
  g.strokeStyle = '#ff692770';
  g.stroke();
  g.lineWidth = Math.min(width, 2.5);
  g.strokeStyle = burning ? '#ffbd58' : '#ffe3a2';
  g.stroke();
  g.restore();
}
