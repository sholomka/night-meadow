import { difficultyTime } from '../levels';
import { ELITE, ENEMIES, SWARM, eliteChance } from '../config';
import { rollUpgradeChoices } from '../upgrades';
import type { Enemy, GameEvent, GameState } from '../types';

/** Радиус врага с учётом элитности. */
export function enemyRadius(e: Enemy): number {
  const base = ENEMIES[e.kind].radius;
  return e.elite ? base * ELITE.radiusMultiplier : base;
}

/** Опыт за врага: элитные и мыши роя дают больше. */
export function enemyXp(e: Enemy): number {
  let xp = ENEMIES[e.kind].xp;
  if (e.elite) xp *= ELITE.xpMultiplier;
  if (e.swarm) xp *= SWARM.xpMultiplier;
  return xp;
}

/** Делает свежесозданного врага элитным: крупнее и крепче. */
export function makeElite(e: Enemy): void {
  e.elite = true;
  e.hp *= ELITE.hpMultiplier;
  e.maxHp = e.hp;
}

/** Бросает кубик элитности; вызывать только для врагов из обычного пула. */
export function rollElite(state: GameState, e: Enemy): void {
  const chance = eliteChance(difficultyTime(state));
  if (chance <= 0 || e.kind === 'boss') return;
  if (state.rng.next() >= chance) return;
  makeElite(e);
}

/** Элитный враг роняет сундук на месте смерти. */
export function dropChest(state: GameState, e: Enemy, events: GameEvent[]): void {
  state.chests.push({ x: e.x, y: e.y, collected: false });
  events.push({ type: 'chestDropped', x: e.x, y: e.y });
}

/**
 * Касание сундука: бесплатный выбор улучшения через фазу levelUp, опыт не тратится.
 * Если улучшать нечего — лечит героя.
 */
export function updateChests(state: GameState, dt: number, events: GameEvent[]): void {
  if (state.chests.length === 0 || state.phase !== 'playing') return;
  const p = state.player;
  for (const c of state.chests) {
    if (state.phase !== 'playing') break;
    // Сундук летит к герою, как кристалл: иначе он теряется среди толпы, которая гонится за магом.
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d > 0 && d < ELITE.chestMagnetRadius) {
      const move = Math.min(d, ELITE.chestMagnetSpeed * dt);
      c.x += ((p.x - c.x) / d) * move;
      c.y += ((p.y - c.y) / d) * move;
    }
    if (Math.hypot(p.x - c.x, p.y - c.y) >= ELITE.chestPickupRadius) continue;
    c.collected = true;
    const choices = rollUpgradeChoices(state);
    if (choices.length === 0) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * ELITE.chestHealFraction);
      events.push({ type: 'chestOpened', x: c.x, y: c.y, reward: 'heal' });
      continue;
    }
    state.upgradeChoices = choices;
    state.phase = 'levelUp';
    events.push({ type: 'chestOpened', x: c.x, y: c.y, reward: 'upgrade' });
    events.push({ type: 'levelUp' });
  }
  state.chests = state.chests.filter((c) => !c.collected);
}
