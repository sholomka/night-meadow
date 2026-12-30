import { BOSS_BY_CHAPTER, BOSS_NAMES, ENCOUNTERS, FORMATION, SENTINELS } from '../config';
import { route } from '../adventure';
import { baseLevel, getLevel, type LevelId } from '../levels';
import type { EnemyKind, GameState } from '../types';
import { spawnEnemy } from './spawning';

export function expeditionEnemy(state: GameState, index: number): EnemyKind {
  const { pool, reinforcements } = ENCOUNTERS[baseLevel(state.levelId)];
  const unlocked = Math.min(index, reinforcements.length);
  const slot = state.rng.int(pool.length + unlocked);
  return pool[slot] ?? reinforcements[slot - pool.length]!;
}

/** Вызывается один раз при переходе к промежуточной цели. */
export function arrival(state: GameState, index: number): void {
  if (index <= 0 || index >= route(state.levelId).length - 1) return;
  const angle = state.rng.range(0, Math.PI * 2);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Весь отряд подходит с одной стороны, оставляя путь для отступления.
  for (const [kind, row, column] of ENCOUNTERS[baseLevel(state.levelId)].squad) {
    const forward = FORMATION.distance + row * FORMATION.spacing;
    const side = column * FORMATION.spacing;
    spawnEnemy(state, kind, {
      x: state.player.x + forward * cos - side * sin,
      y: state.player.y + forward * sin + side * cos,
    });
  }
}

export function sentinel(id: LevelId): {
  name: string;
  hp: number;
  cooldown: number;
  angles: readonly number[];
  speed: number;
} {
  if (id in SENTINELS) return SENTINELS[id as keyof typeof SENTINELS];
  const { chapterId } = getLevel(id);
  return { name: BOSS_NAMES[chapterId], ...BOSS_BY_CHAPTER[chapterId] };
}
