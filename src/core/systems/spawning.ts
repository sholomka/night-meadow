import { BALANCE, ENEMIES, enemyHpMultiplier, enemyPool, extraSpawnChance, spawnInterval } from '../config';
import type { Enemy, EnemyKind, GameState, Vec } from '../types';

/** Создаёт врага. Без координат — на окружности чуть за краем экрана. */
export function spawnEnemy(state: GameState, kind?: EnemyKind, at?: Vec): Enemy {
  const k = kind ?? state.rng.pick(enemyPool(state.time));
  let pos = at;
  if (!pos) {
    const angle = state.rng.range(0, Math.PI * 2);
    const dist = Math.hypot(state.view.w, state.view.h) / 2 + BALANCE.enemySpawnPadding;
    pos = { x: state.player.x + Math.cos(angle) * dist, y: state.player.y + Math.sin(angle) * dist };
  }
  const hp = ENEMIES[k].hp * enemyHpMultiplier(state.time);
  const enemy: Enemy = {
    id: state.nextId++,
    kind: k,
    x: pos.x,
    y: pos.y,
    hp,
    maxHp: hp,
    flash: 0,
    bladeCooldown: 0,
    phase: state.rng.range(0, Math.PI * 2),
    dead: false,
  };
  state.enemies.push(enemy);
  return enemy;
}

export function updateSpawning(state: GameState, dt: number): void {
  state.spawnTimer -= dt;
  while (state.spawnTimer <= 0) {
    state.spawnTimer += spawnInterval(state.time);
    spawnEnemy(state);
    if (state.rng.next() < extraSpawnChance(state.time)) spawnEnemy(state);
  }
}
