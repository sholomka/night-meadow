import type { Enemy, Vec } from '../core/types';

export interface Tension {
  hpFraction: number;
  danger: number;
}

export function nearbyDanger(player: Vec, enemies: readonly Enemy[], swarmPending: boolean): number {
  let danger = swarmPending ? 0.6 : 0;
  let crowd = 0;
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const squared = dx * dx + dy * dy;
    if (squared < 320 ** 2) crowd++;
    // Между предупреждением и подлётом роя враги ещё могут быть за экраном.
    if (enemy.swarm && dx * enemy.swarm.vx + dy * enemy.swarm.vy > 0) danger = Math.max(danger, 0.6);
    if (enemy.kind !== 'boss' && !enemy.elite && !enemy.swarm) continue;
    danger = Math.max(danger, 1 - Math.sqrt(squared) / 800);
  }
  return Math.max(danger, Math.min(1, Math.max(0, crowd - 2) / 10));
}

/** Разные пороги входа и выхода удерживают ритм при колебаниях размера толпы. */
export function rushActive(danger: number, active: boolean): boolean {
  return danger >= (active ? 0.35 : 0.6);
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
