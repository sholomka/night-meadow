import { BALANCE, BOSS, CHAPTER_ENEMIES, ENEMIES, enemyHpMultiplier, enemyPool, extraSpawnChance, spawnInterval, wavePace } from '../config';
import { difficultyTime } from '../levels';
import { rollElite } from './elites';
import { expeditionEnemy } from './encounters';
import type { Enemy, EnemyKind, GameEvent, GameState, Vec } from '../types';

/** Создаёт врага. Без координат — на окружности чуть за краем экрана. */
export function spawnEnemy(state: GameState, kind?: EnemyKind, at?: Vec): Enemy {
  const time = difficultyTime(state);
  const k = kind ?? (state.adventure ? expeditionEnemy(state, state.adventure.index)
    : state.rng.pick([...enemyPool(time), ...CHAPTER_ENEMIES[state.chapterId]]));
  let pos = at;
  if (!pos) {
    const angle = state.rng.range(0, Math.PI * 2);
    const dist = Math.hypot(state.view.w, state.view.h) / 2 + BALANCE.enemySpawnPadding;
    pos = { x: state.player.x + Math.cos(angle) * dist, y: state.player.y + Math.sin(angle) * dist };
  }
  const hp = ENEMIES[k].hp * enemyHpMultiplier(time);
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
  // Элитой может стать только враг из обычного пула, не заказанный явно.
  if (!kind) rollElite(state, enemy);
  state.enemies.push(enemy);
  return enemy;
}

export function updateSpawning(state: GameState, dt: number, events?: GameEvent[]): void {
  if (state.endless) return;
  const rate = state.bossSpawnIndex > 0 ? BOSS.reinforcementRate : wavePace(state.time).spawnRate;
  state.spawnTimer -= dt * rate;
  while (state.spawnTimer <= 0) {
    const time = difficultyTime(state);
    state.spawnTimer += spawnInterval(time);
    announceElite(spawnEnemy(state), events);
    if (state.rng.next() < extraSpawnChance(time)) announceElite(spawnEnemy(state), events);
  }
}

/** Сообщает отрисовке и звуку, что появился элитный враг. */
function announceElite(enemy: Enemy, events?: GameEvent[]): void {
  if (enemy.elite) events?.push({ type: 'eliteSpawn', x: enemy.x, y: enemy.y });
}
