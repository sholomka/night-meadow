import type { HeroId } from '../campaign';
import { KNOCKBACK, ULTIMATE_CHARGE, ULTIMATE_POWER } from '../config';
import type { GameEvent, GameState, Input } from '../types';
import { damageEnemy } from './combat';

export const ULTIMATES = {
  mage: { name: 'Arcane Nova', ...ULTIMATE_POWER.mage },
  warden: { name: 'Lunar Surge', ...ULTIMATE_POWER.warden },
  seer: { name: 'Storm Bloom', ...ULTIMATE_POWER.seer },
  sovereign: { name: 'Singularity', ...ULTIMATE_POWER.sovereign },
  knight: { name: 'Deep Frost', ...ULTIMATE_POWER.knight },
} satisfies Record<HeroId, { name: string; radius: number; damage: number }>;

/** Убийства самой вспышкой не заряжают следующую. */
export function updateUltimate(
  state: GameState, input: Input, dt: number, kills: number, events: GameEvent[],
): void {
  state.charge = Math.min(1, state.charge + dt / ULTIMATE_CHARGE.seconds + kills * ULTIMATE_CHARGE.perKill);
  if (!input.ultimate || state.charge < 1) return;

  state.charge = 0;
  const { player, heroId: hero } = state;
  const { x, y } = player;
  const { radius, damage } = ULTIMATES[hero];
  events.push({ type: 'ultimate', hero, x, y, radius });
  if (hero === 'seer') player.hp = Math.min(player.maxHp, player.hp + ULTIMATES.seer.heal);

  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius) continue;
    damageEnemy(state, enemy, damage, events);
    if (enemy.dead) continue;
    if (hero === 'warden') {
      // Задаём скорость из требуемой дистанции, дальше работает общее затухание.
      const speed = ULTIMATES.warden.repel * KNOCKBACK.decayRate + KNOCKBACK.stopSpeed;
      enemy.knockback = {
        vx: (distance ? dx / distance : player.facing) * speed,
        vy: (distance ? dy / distance : 0) * speed,
      };
    }
    if (hero === 'sovereign') {
      const { pull, innerRadius } = ULTIMATES.sovereign;
      const travel = Math.min(pull, distance - innerRadius);
      if (travel > 0) {
        const speed = travel * KNOCKBACK.decayRate + KNOCKBACK.stopSpeed;
        enemy.knockback = { vx: -dx / distance * speed, vy: -dy / distance * speed };
      } else enemy.knockback = undefined;
    }
    if (hero === 'knight') {
      enemy.frostTime = Math.max(enemy.frostTime ?? 0, ULTIMATES.knight.frostDuration);
    }
  }
}
