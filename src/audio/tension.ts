import type { Enemy, Vec } from '../core/types';

export interface Tension {
  hpFraction: number;
  danger: number;
}

export function nearbyDanger(player: Vec, enemies: readonly Enemy[], swarmPending: boolean): number {
  let danger = swarmPending ? 0.6 : 0;
  for (const enemy of enemies) {
    if (enemy.kind !== 'boss' && !enemy.elite && !enemy.swarm) continue;
    const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    danger = Math.max(danger, 1 - distance / 800);
  }
  return danger;
}

export function tensionParameters({ hpFraction, danger }: Tension) {
  const hp = Number.isFinite(hpFraction) ? Math.min(1, Math.max(0, hpFraction)) : 1;
  const threat = Number.isFinite(danger) ? Math.min(1, Math.max(0, danger)) : 0;
  return {
    cutoffHz: 860 - 460 * threat,
    lowGain: 0.025 * threat,
    beatInterval: hp < 0.4 ? 0.46 + hp * 1.4 : 0,
  };
}
