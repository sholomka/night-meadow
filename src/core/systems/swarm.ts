import { SWARM } from '../config';
import type { GameEvent, GameState, SwarmSide } from '../types';
import { spawnEnemy } from './spawning';

const SIDES: readonly SwarmSide[] = ['left', 'right', 'top', 'bottom'];

/** Время вылета роя номер index: раз в минуту, с небольшим случайным сдвигом (первый — точно в срок). */
export function scheduleSwarm(state: GameState, index: number): number {
  const base = SWARM.firstAt + index * SWARM.interval;
  return index === 0 ? base : base + state.rng.range(-SWARM.jitter, SWARM.jitter);
}

/** Единичный вектор полёта для стороны, с которой налетает рой. */
function flightDirection(side: SwarmSide): { x: number; y: number } {
  switch (side) {
    case 'left': return { x: 1, y: 0 };
    case 'right': return { x: -1, y: 0 };
    case 'top': return { x: 0, y: 1 };
    default: return { x: 0, y: -1 };
  }
}

function spawnSwarm(state: GameState, side: SwarmSide, offset: number, events: GameEvent[]): void {
  const dir = flightDirection(side);
  // Ось поперёк полёта и расстояние от героя до точки старта (чуть за краем экрана).
  const perp = { x: -dir.y, y: dir.x };
  const half = dir.x !== 0 ? state.view.w / 2 : state.view.h / 2;
  const start = half + SWARM.depth / 2 + 40;
  for (let i = 0; i < SWARM.count; i++) {
    const across = offset + state.rng.range(-SWARM.bandWidth / 2, SWARM.bandWidth / 2);
    const back = start + state.rng.range(0, SWARM.depth);
    const bat = spawnEnemy(state, 'bat', {
      x: state.player.x - dir.x * back + perp.x * across,
      y: state.player.y - dir.y * back + perp.y * across,
    });
    bat.swarm = { vx: dir.x * SWARM.speed, vy: dir.y * SWARM.speed };
  }
  events.push({ type: 'swarmSpawn', side, count: SWARM.count });
}

/** Предупреждение за несколько секунд, затем вылет роя по расписанию. */
export function updateSwarm(state: GameState, events: GameEvent[]): void {
  const sw = state.swarm;
  if (sw.nextAt > SWARM.lastAt) return;
  if (!sw.pending && state.time >= sw.nextAt - SWARM.warningLead) {
    const side = state.rng.pick(SIDES);
    const across = side === 'left' || side === 'right' ? state.view.h : state.view.w;
    const limit = (across / 2) * SWARM.maxOffsetFraction;
    sw.pending = { side, offset: state.rng.range(-limit, limit) };
    events.push({
      type: 'swarmWarning',
      side,
      offset: sw.pending.offset,
      delay: Math.max(0, sw.nextAt - state.time),
    });
  }
  if (sw.pending && state.time >= sw.nextAt) {
    spawnSwarm(state, sw.pending.side, sw.pending.offset, events);
    sw.pending = null;
    sw.index += 1;
    sw.nextAt = scheduleSwarm(state, sw.index);
  }
}
