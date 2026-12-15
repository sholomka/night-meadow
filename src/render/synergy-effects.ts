import { SYNERGY } from '../core/config';
import type { GameEvent, GameState, SynergyId, Vec } from '../core/types';

/** Оглушение рисуем по самим врагам: их отбрасывает, и метка на месте удара отстала бы. */
type MarkId = Exclude<SynergyId, 'stormLock'>;
type Mark = { id: MarkId; point: Vec; start: number };
const STUN = { color: '#b79bff', radius: 18 };
const LOOK: Record<MarkId, { color: string; radius: number; life: number }> = {
  moonTrail: { color: '#bcd4ff', radius: SYNERGY.moonTrail.radius, life: SYNERGY.moonTrail.life },
  emberDew: { color: '#8dffb0', radius: 26, life: 0.5 },
};
const MAX_MARKS = 96;

/** Короткие метки связок. Время берём из симуляции, чтобы пауза их замораживала. */
export class SynergyEffects {
  private marks: Mark[] = [];
  reset(): void { this.marks = []; }

  handle(events: GameEvent[]): void {
    for (const event of events) if (event.type === 'synergy') {
      const { id } = event;
      if (id === 'stormLock') continue;
      for (const point of event.points) this.marks.push({ id, point, start: -1 });
    }
    if (this.marks.length > MAX_MARKS) this.marks = this.marks.slice(-MAX_MARKS);
  }

  draw(g: CanvasRenderingContext2D, state: GameState, x: (v: Vec) => number, y: (v: Vec) => number,
    scale: number, tilt: number): void {
    const stunned = state.enemies.filter((enemy) => !enemy.dead && enemy.stunTime);
    if (!this.marks.length && !stunned.length) return;
    this.marks = this.marks.filter((mark) => {
      if (mark.start < 0) mark.start = state.time;
      return state.time - mark.start < LOOK[mark.id].life;
    });
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = 2;
    for (const { id, point, start } of this.marks) {
      const { color, radius, life } = LOOK[id];
      const left = 1 - (state.time - start) / life;
      const r = radius * scale;
      g.strokeStyle = g.fillStyle = color;
      g.beginPath();
      g.ellipse(x(point), y(point), r, r * tilt, 0, 0, Math.PI * 2);
      if (id === 'moonTrail') {
        g.globalAlpha = left * 0.3;
        g.fill();
      } else {
        g.globalAlpha = left * 0.75;
        g.stroke();
      }
    }
    // Пунктир читается как разряд вокруг оглушённого врага.
    g.strokeStyle = STUN.color;
    g.setLineDash([5, 4]);
    for (const enemy of stunned) {
      g.globalAlpha = 0.35 + 0.5 * Math.min(1, enemy.stunTime! / SYNERGY.stormLock.stun);
      g.beginPath();
      g.ellipse(x(enemy), y(enemy), STUN.radius * scale, STUN.radius * scale * tilt, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }
}
