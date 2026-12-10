import { FIRE_RING } from '../config';
import type { FireRingWave, GameEvent, GameState } from '../types';
import { UPGRADES } from '../upgrades';
import { damageEnemy } from './combat';

export const SOLAR_EVOLUTION_NAME = 'Солнечная корона';
const handsRequired = UPGRADES.fireRate.maxLevel!;

export function hasSolarEvolution(state: GameState): boolean {
  return state.stats.fireRingLevel >= FIRE_RING.levels.length
    && (state.upgradeLevels.fireRate ?? 0) >= handsRequired;
}

export function solarEvolutionHint(state: GameState): string {
  return `${SOLAR_EVOLUTION_NAME}: Огненный круг ${state.stats.fireRingLevel}/${FIRE_RING.levels.length} и Быстрые руки ${state.upgradeLevels.fireRate ?? 0}/${handsRequired}`;
}

function damageBand(state: GameState, wave: FireRingWave, inner: number, outer: number,
  damage: number, events: GameEvent[], hit?: Set<number>): void {
  const minSquared = Math.max(0, inner) ** 2;
  const maxSquared = outer ** 2;
  for (const enemy of state.enemies) {
    if (enemy.dead || hit?.has(enemy.id)) continue;
    const distance = (enemy.x - wave.x) ** 2 + (enemy.y - wave.y) ** 2;
    if (distance < minSquared || distance > maxSquared) continue;
    hit?.add(enemy.id);
    damageEnemy(state, enemy, damage, events);
  }
}

export function updateFireRing(state: GameState, dt: number, events: GameEvent[]): void {
  const level = FIRE_RING.levels[state.stats.fireRingLevel - 1];
  if (!level || dt <= 0) return;
  state.fireRingTimer -= dt;
  if (state.fireRingTimer <= 0) {
    const { x, y } = state.player;
    const evolved = hasSolarEvolution(state);
    state.fireRing = {
      x, y, radius: 0, maxRadius: level.radius, damage: level.damage, hit: new Set(),
      burnRemaining: evolved ? FIRE_RING.burnDuration : 0, burnTimer: FIRE_RING.burnInterval,
    };
    state.fireRingTimer = level.cooldown;
    events.push({ type: 'fireRing', x, y, maxRadius: level.radius, evolved });
  }

  const wave = state.fireRing;
  if (!wave) return;
  if (wave.radius < wave.maxRadius) {
    const previous = wave.radius;
    wave.radius = Math.min(wave.maxRadius, previous + dt * FIRE_RING.speed);
    damageBand(state, wave, previous - FIRE_RING.width, wave.radius, wave.damage, events, wave.hit);
    if (wave.radius === wave.maxRadius && wave.burnRemaining === 0) state.fireRing = undefined;
    return;
  }

  const elapsed = Math.min(dt, wave.burnRemaining);
  wave.burnRemaining -= elapsed;
  wave.burnTimer -= elapsed;
  if (wave.burnTimer <= 1e-9) {
    wave.burnTimer += FIRE_RING.burnInterval;
    damageBand(state, wave, wave.radius - FIRE_RING.burnHalfWidth, wave.radius + FIRE_RING.burnHalfWidth,
      FIRE_RING.burnDamage, events);
  }
  if (wave.burnRemaining <= 0) state.fireRing = undefined;
}
