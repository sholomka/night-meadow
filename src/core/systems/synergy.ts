import { BALANCE, SYNERGY } from '../config';
import type { Enemy, GameEvent, GameState, SynergyId, SynergyState, Vec } from '../types';
import { UPGRADES, type UpgradeId } from '../upgrades';
import { damageEnemy } from './combat';
import { enemyRadius } from './elites';
import { orbitBladePosition } from './weapons';

export interface SynergyDef {
  id: SynergyId;
  name: string;
  /** Короткий текст эффекта для карточки и баннера. */
  description: string;
  /** Карточка, которая даёт оружие. */
  weapon: UpgradeId;
  /** Оружие есть у героя — неважно, из карточки, таланта или снаряжения. */
  armed(state: GameState): boolean;
  passive: UpgradeId;
  /** Нужный уровень пассивного улучшения, взятого в этом забеге. */
  passiveLevel: number;
  /** Вызывается каждый шаг, пока связка активна. */
  update(state: GameState, memory: SynergyState, dt: number, events: GameEvent[]): void;
}

export const SYNERGIES: readonly SynergyDef[] = [
  {
    id: 'moonTrail',
    name: 'Moon Trail',
    description: 'blades leave cutting afterimages',
    weapon: 'orbit',
    armed: (s) => s.stats.orbitBlades > 0,
    passive: 'speed',
    passiveLevel: SYNERGY.moonTrail.passiveLevel,
    update: updateMoonTrail,
  },
  {
    id: 'stormLock',
    name: 'Storm Lock',
    description: 'lightning stuns its targets',
    weapon: 'lightning',
    armed: (s) => s.stats.lightningLevel > 0,
    passive: 'pierce',
    passiveLevel: SYNERGY.stormLock.passiveLevel,
    update: updateStormLock,
  },
  {
    id: 'emberDew',
    name: 'Ember Dew',
    description: 'enemies hit by the fire wave heal you',
    weapon: 'fireRing',
    armed: (s) => s.stats.fireRingLevel > 0,
    passive: 'regen',
    passiveLevel: SYNERGY.emberDew.passiveLevel,
    update: updateEmberDew,
  },
];

const passiveLevel = (state: GameState, def: SynergyDef): number => state.upgradeLevels[def.passive] ?? 0;

/** Талант Moonlit Lore снижает требование, но хотя бы один уровень нужен всегда. */
const requiredLevel = (state: GameState, def: SynergyDef): number =>
  Math.max(1, def.passiveLevel - (state.talents?.synergyDiscount ?? 0));

export function hasSynergy(state: GameState, id: SynergyId): boolean {
  const def = SYNERGIES.find((synergy) => synergy.id === id)!;
  return def.armed(state) && passiveLevel(state, def) >= requiredLevel(state, def);
}

/** Подпись на карточке: только когда одна половина пары уже собрана, чтобы не засорять выбор. */
export function synergyHint(state: GameState, id: UpgradeId): string | null {
  for (const def of SYNERGIES) {
    if ((id !== def.weapon && id !== def.passive) || hasSynergy(state, def.id)) continue;
    const armed = def.armed(state);
    const level = passiveLevel(state, def);
    if (id === def.passive ? !armed : level === 0) continue;
    const completes = id === def.passive
      ? level + 1 >= requiredLevel(state, def)
      : !armed && level >= requiredLevel(state, def);
    return completes
      ? `Unlocks ${def.name}: ${def.description}`
      : `${def.name}: ${UPGRADES[def.weapon].name} and ${UPGRADES[def.passive].name} ${level}/${requiredLevel(state, def)}`;
  }
  return null;
}

/**
 * Связки «оружие + улучшение». Вызывается после всего оружия: читает его события и волны
 * этого шага. Активность каждый раз выводится из состояния, поэтому потеря половины пары
 * сразу выключает эффект.
 */
export function updateSynergies(state: GameState, dt: number, events: GameEvent[]): void {
  for (const def of SYNERGIES) {
    const memory = state.synergy;
    if (!hasSynergy(state, def.id)) {
      if (memory?.active.includes(def.id)) deactivate(memory, def.id);
      continue;
    }
    const current = memory ?? (state.synergy = { active: [], trailTimer: 0, afterimages: [], healed: 0 });
    if (!current.active.includes(def.id)) {
      current.active.push(def.id);
      events.push({ type: 'synergyUnlocked', id: def.id });
    }
    def.update(state, current, dt, events);
  }
}

function deactivate(memory: SynergyState, id: SynergyId): void {
  memory.active = memory.active.filter((active) => active !== id);
  if (id === 'moonTrail') {
    memory.afterimages = [];
    memory.trailTimer = 0;
  } else if (id === 'emberDew') {
    memory.wave = undefined;
    memory.healed = 0;
  }
}

/** Клинки роняют остаточные образы; каждый образ ранит врага не больше одного раза. */
function updateMoonTrail(state: GameState, memory: SynergyState, dt: number, events: GameEvent[]): void {
  const { interval, life, radius, damageShare } = SYNERGY.moonTrail;
  for (const image of memory.afterimages) image.life -= dt;
  memory.afterimages = memory.afterimages.filter((image) => image.life > 0);

  memory.trailTimer -= dt;
  if (memory.trailTimer <= 0) {
    memory.trailTimer = interval;
    const points: Vec[] = [];
    for (let i = 0; i < state.stats.orbitBlades; i++) {
      const { x, y } = orbitBladePosition(state, i);
      points.push({ x, y });
      memory.afterimages.push({ x, y, life, hit: new Set() });
    }
    events.push({ type: 'synergy', id: 'moonTrail', points });
  }

  const damage = state.stats.damage * BALANCE.orbitDamageMul * damageShare;
  for (const image of memory.afterimages) {
    for (const enemy of state.enemies) {
      if (enemy.dead || image.hit.has(enemy.id)) continue;
      const reach = enemyRadius(enemy) + radius;
      if ((enemy.x - image.x) ** 2 + (enemy.y - image.y) ** 2 >= reach * reach) continue;
      image.hit.add(enemy.id);
      damageEnemy(state, enemy, damage, events);
    }
  }
}

/** Выжившие цели молнии замирают. Босса оглушить нельзя, элиту — на меньшее время. */
function updateStormLock(state: GameState, _memory: SynergyState, _dt: number, events: GameEvent[]): void {
  const { stun, eliteStun } = SYNERGY.stormLock;
  const struck = new Set(events.flatMap((event) => event.type === 'lightning' ? event.targets ?? [] : []));
  if (!struck.size) return;
  const points: Vec[] = [];
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.kind === 'boss' || !struck.has(enemy.id)) continue;
    enemy.stunTime = Math.max(enemy.stunTime ?? 0, enemy.elite ? eliteStun : stun);
    points.push({ x: enemy.x, y: enemy.y });
  }
  if (points.length) events.push({ type: 'synergy', id: 'stormLock', points });
}

/** Каждый враг, задетый фронтом волны, лечит героя; за волну не больше предела. */
function updateEmberDew(state: GameState, memory: SynergyState, _dt: number, events: GameEvent[]): void {
  // Ссылка на волну остаётся и на шаге, где огненный круг её уже убрал: последние попадания не теряются.
  if (state.fireRing && state.fireRing !== memory.wave) {
    memory.wave = state.fireRing;
    memory.healed = 0;
  }
  if (!memory.wave) return;
  const { healPerHit, maxPerWave } = SYNERGY.emberDew;
  const earned = Math.min(maxPerWave, memory.wave.hit.size * healPerHit);
  const heal = earned - memory.healed;
  memory.healed = earned;
  const p = state.player;
  if (heal <= 0 || p.hp >= p.maxHp) return;
  p.hp = Math.min(p.maxHp, p.hp + heal);
  events.push({ type: 'synergy', id: 'emberDew', points: [{ x: p.x, y: p.y }] });
}

/** Доля шага, когда враг может двигаться; заодно отсчитывает оглушение. */
export function stunMovementShare(enemy: Enemy, dt: number): number {
  if (!enemy.stunTime || dt <= 0) return 1;
  const stunned = Math.min(dt, enemy.stunTime);
  enemy.stunTime -= stunned;
  return 1 - stunned / dt;
}
