import { META_BALANCE, META_TALENTS } from '../config';
import { UPGRADES, rollUpgradeChoices } from '../upgrades';
import type { GameEvent, GameState } from '../types';

export type MetaUpgradeId = keyof typeof META_BALANCE.upgrades;
export interface MetaProgress {
  gold: number;
  levels: Record<MetaUpgradeId, number>;
  /** Купленные таланты; в старых сохранениях поля нет. */
  talents?: Partial<Record<MetaTalentId, number>>;
}

export type MetaTalentId = keyof typeof META_TALENTS.talents;
export const META_TALENT_IDS = Object.keys(META_TALENTS.talents) as MetaTalentId[];

export function createMetaProgress(): MetaProgress {
  return { gold: 0, levels: { heart: 0, speed: 0 }, talents: {} };
}

function boundedCount(value: unknown, limit: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(limit, Math.floor(value)))
    : 0;
}

/** Пропущенные и повреждённые поля сохранения заменяются начальными значениями. */
export function parseMetaProgress(raw: string | null): MetaProgress {
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<MetaProgress> | null;
    const talents: MetaProgress['talents'] = {};
    for (const id of META_TALENT_IDS) {
      const level = boundedCount(saved?.talents?.[id], talentMaxLevel(id));
      if (level) talents[id] = level;
    }
    return {
      talents,
      gold: boundedCount(saved?.gold, Number.MAX_SAFE_INTEGER),
      levels: {
        heart: boundedCount(saved?.levels?.heart, META_BALANCE.upgrades.heart.maxLevel),
        speed: boundedCount(saved?.levels?.speed, META_BALANCE.upgrades.speed.maxLevel),
      },
    };
  } catch {
    return createMetaProgress();
  }
}

export function goldForRun(state: Pick<GameState, 'kills' | 'time' | 'talents'>): number {
  const base = state.kills + Math.floor(state.time / META_BALANCE.secondsPerGold);
  return Math.floor(base * (100 + (state.talents?.goldPercent ?? 0)) / 100);
}

export function metaUpgradeCost(progress: MetaProgress, id: MetaUpgradeId): number {
  return META_BALANCE.upgrades[id].baseCost * (progress.levels[id] + 1);
}

export function buyMetaUpgrade(progress: MetaProgress, id: MetaUpgradeId): MetaProgress {
  const cost = metaUpgradeCost(progress, id);
  if (progress.levels[id] >= META_BALANCE.upgrades[id].maxLevel || progress.gold < cost) return progress;
  return { ...progress, gold: progress.gold - cost, levels: { ...progress.levels, [id]: progress.levels[id] + 1 } };
}

export function applyMetaUpgrades(state: GameState, progress: MetaProgress): void {
  const player = state.player;
  player.maxHp += progress.levels.heart * META_BALANCE.upgrades.heart.hpPerLevel;
  player.hp = player.maxHp;
  player.speed *= 1 + progress.levels.speed * META_BALANCE.upgrades.speed.speedPerLevel;
  applyMetaTalents(state, progress);
}

export const talentLevel = (progress: MetaProgress, id: MetaTalentId): number => progress.talents?.[id] ?? 0;

export function talentMaxLevel(id: MetaTalentId): number {
  return META_TALENTS.talents[id].costs.length;
}

/** Цена следующего уровня; null — талант прокачан до конца. */
export function talentCost(progress: MetaProgress, id: MetaTalentId): number | null {
  return META_TALENTS.talents[id].costs[talentLevel(progress, id)] ?? null;
}

/** Невыполненные требования таланта; пустой список — путь открыт. */
export function missingRequirements(progress: MetaProgress, id: MetaTalentId): { id: MetaTalentId; level: number }[] {
  const requires: Partial<Record<MetaTalentId, number>> = META_TALENTS.talents[id].requires;
  return META_TALENT_IDS
    .filter((other) => talentLevel(progress, other) < (requires[other] ?? 0))
    .map((other) => ({ id: other, level: requires[other]! }));
}

/** Покупает уровень таланта; если нельзя, возвращает тот же объект. */
export function buyMetaTalent(progress: MetaProgress, id: MetaTalentId): MetaProgress {
  const cost = talentCost(progress, id);
  if (cost === null || progress.gold < cost || missingRequirements(progress, id).length) return progress;
  return {
    ...progress,
    gold: progress.gold - cost,
    talents: { ...progress.talents, [id]: talentLevel(progress, id) + 1 },
  };
}

/** Стартовые эффекты талантов. Вызывается из applyMetaUpgrades для нового забега. */
function applyMetaTalents(state: GameState, progress: MetaProgress): void {
  if (!META_TALENT_IDS.some((id) => talentLevel(progress, id))) return;
  const { effects } = META_TALENTS;
  const level = (id: MetaTalentId) => talentLevel(progress, id);
  state.stats.damage *= 1 + level('whetstone') * effects.damagePerLevel;
  state.stats.magnet *= 1 + level('lodestone') * effects.magnetPerLevel;
  if (level('kindled')) {
    const weapon = effects.startingWeapon[state.heroId];
    UPGRADES[weapon].apply(state);
    state.upgradeLevels[weapon] = (state.upgradeLevels[weapon] ?? 0) + 1;
  }
  state.talents = {
    pullSpeed: level('lodestone') * effects.pullSpeedPerLevel,
    goldPercent: level('scavenger') * effects.goldPercentPerLevel,
    reviveChance: level('secondWind') * effects.reviveChancePerLevel,
    synergyDiscount: level('lore') * effects.synergyDiscount,
  };
}

/**
 * Бесплатный выбор улучшения на старте (Foresight). Вызывается последним в createGame;
 * при продолжении с контрольной точки не выдаётся, чтобы выборы не копились.
 */
export function offerStartingChoice(state: GameState, progress: MetaProgress, resumed: boolean): void {
  if (resumed || !talentLevel(progress, 'foresight')) return;
  state.upgradeChoices = rollUpgradeChoices(state);
  if (state.upgradeChoices.length) state.phase = 'levelUp';
}

/** Одна попытка воскрешения за забег. Вызывается из step() после всех систем. */
export function trySecondWind(state: GameState, events: GameEvent[]): void {
  const talents = state.talents;
  if (state.phase !== 'dead' || !talents?.reviveChance) return;
  const chance = talents.reviveChance;
  talents.reviveChance = 0;
  if (state.rng.next() >= chance) return;
  const p = state.player;
  p.hp = Math.ceil(p.maxHp * META_TALENTS.effects.reviveHpShare);
  p.invuln = META_TALENTS.effects.reviveInvuln;
  state.phase = 'playing';
  state.fatalBlow = undefined;
  const death = events.findIndex((event) => event.type === 'gameOver');
  if (death >= 0) events.splice(death, 1);
  events.push({ type: 'revived', x: p.x, y: p.y });
}
