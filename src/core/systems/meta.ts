import { META_BALANCE } from '../config';
import type { GameState } from '../types';

export type MetaUpgradeId = keyof typeof META_BALANCE.upgrades;
export interface MetaProgress {
  gold: number;
  levels: Record<MetaUpgradeId, number>;
}

export function createMetaProgress(): MetaProgress {
  return { gold: 0, levels: { heart: 0, speed: 0 } };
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
    return {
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

export function goldForRun(state: Pick<GameState, 'kills' | 'time'>): number {
  return state.kills + Math.floor(state.time / META_BALANCE.secondsPerGold);
}

export function metaUpgradeCost(progress: MetaProgress, id: MetaUpgradeId): number {
  return META_BALANCE.upgrades[id].baseCost * (progress.levels[id] + 1);
}

export function buyMetaUpgrade(progress: MetaProgress, id: MetaUpgradeId): MetaProgress {
  const cost = metaUpgradeCost(progress, id);
  if (progress.levels[id] >= META_BALANCE.upgrades[id].maxLevel || progress.gold < cost) return progress;
  return { gold: progress.gold - cost, levels: { ...progress.levels, [id]: progress.levels[id] + 1 } };
}

export function applyMetaUpgrades(state: GameState, progress: MetaProgress): void {
  const player = state.player;
  player.maxHp += progress.levels.heart * META_BALANCE.upgrades.heart.hpPerLevel;
  player.hp = player.maxHp;
  player.speed *= 1 + progress.levels.speed * META_BALANCE.upgrades.speed.speedPerLevel;
}
