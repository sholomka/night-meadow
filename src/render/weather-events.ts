/**
 * Оверлей погодных событий ночи: пелена тумана, багровое свечение кровавой луны,
 * и зоны удара метеоритов в обеих проекциях.
 */
import { WEATHER } from '../core/config';
import type { GameState, Vec } from '../core/types';

/** Насколько туман сжимает круг света героя. Без тумана — 1. */
export function fogLightScale(state: GameState): number {
  return state.weather?.active?.kind === 'fog' ? 1 - WEATHER.fog.lightShrink : 1;
}

export function drawWeatherEvents(
  g: CanvasRenderingContext2D,
  state: GameState,
  w: number,
  h: number,
  x: (point: Vec) => number,
  y: (point: Vec) => number,
  scale: number,
  tilt: number,
  reduced: boolean,
): void {
  const active = state.weather?.active;
  if (!active) return;
  const t = state.time;

  if (active.kind === 'fog') {
    // Ровная пелена плюс виньетка: края кадра слепнут, видимость падает.
    g.fillStyle = `rgba(148, 158, 178, ${WEATHER.fog.tintAlpha * 0.4})`;
    g.fillRect(0, 0, w, h);
    const fog = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.15, w / 2, h / 2, Math.max(w, h) * 0.6);
    fog.addColorStop(0, 'rgba(148, 158, 178, 0)');
    fog.addColorStop(1, `rgba(120, 130, 152, ${WEATHER.fog.vignetteAlpha})`);
    g.fillStyle = fog;
    g.fillRect(0, 0, w, h);
    return;
  }

  if (active.kind === 'bloodMoon') {
    // Багровое свечение у краёв кадра, пульсирует в такт ночи.
    const pulse = reduced ? 1 : 0.75 + 0.25 * Math.sin(t * 2.2);
    const glow = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    glow.addColorStop(0, 'rgba(150, 22, 32, 0)');
    glow.addColorStop(1, `rgba(150, 22, 32, ${0.3 * pulse})`);
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    return;
  }

  // Метеоритный дождь: круги-телеграфы, заполняющиеся к моменту удара, и шлейф.
  for (const m of state.weather?.meteors ?? []) {
    const sx = x(m);
    const sy = y(m);
    const radius = m.radius * scale;
    const progress = Math.min(1, Math.max(0, 1 - (m.landsAt - t) / WEATHER.meteor.telegraph));
    g.strokeStyle = 'rgba(255, 150, 64, 0.9)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(sx, sy, radius, radius * tilt, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(255, 122, 40, 0.28)';
    g.beginPath();
    g.ellipse(sx, sy, radius * progress, radius * tilt * progress, 0, 0, Math.PI * 2);
    g.fill();
    // Шлейф падающего метеора: тает по мере заполнения круга.
    if (reduced) continue;
    const fall = (1 - progress) * 220 * scale;
    g.strokeStyle = 'rgba(255, 190, 110, 0.8)';
    g.beginPath();
    g.moveTo(sx + fall * 0.4, sy - fall);
    g.lineTo(sx, sy);
    g.stroke();
  }
}
