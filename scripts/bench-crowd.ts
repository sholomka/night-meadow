/**
 * Замер стоимости одного step() при большой толпе врагов — чистая логика
 * core/game.ts в Node, без Canvas и остального браузера (рендер, звук, HUD).
 *
 * Запуск: npm run bench:crowd
 */
import { createGame, step } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { GameState, Input } from '../src/core/types';

const SEED = 20261209;
const VIEW = { w: 800, h: 500 } as const;
/** Условное время сценария: в пуле уже голем и призрак, враги крепче (enemyHpMultiplier). */
const SCENARIO_TIME = 150;
const DT = 1 / 60;
const WARMUP_STEPS = 120;
const MEASURE_STEPS = 600;
const ENEMY_COUNTS = [100, 500, 1000];
const idle: Input = { moveX: 0, moveY: 0 };

/** Враги появляются как обычно — по кольцу за краем экрана — и идут на героя в (0, 0). */
function refill(state: GameState, target: number): void {
  while (state.enemies.length < target) spawnEnemy(state);
}

function buildScenario(enemyCount: number): GameState {
  const state = createGame({ seed: SEED, view: VIEW });
  state.time = SCENARIO_TIME;
  // Своя подкачка врагов вместо обычного таймера: нужна точная толпа заданного размера.
  state.spawnTimer = Infinity;
  // Включаем снаряды с пробиванием, орбитальные клинки и цепную молнию.
  state.stats.projectiles = 3;
  state.stats.pierce = 2;
  state.stats.cooldown = 0.25;
  state.stats.damage = 3;
  state.stats.orbitBlades = 3;
  state.stats.lightningLevel = 3;
  // Бессмертный герой без уровней: толпа не редеет из-за смерти или паузы выбора улучшения.
  state.player.maxHp = 1e6;
  state.player.hp = 1e6;
  state.player.xpToNext = Infinity;
  refill(state, enemyCount);
  return state;
}

function percentile(sorted: readonly number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)]!;
}

function benchmark(enemyCount: number): { median: number; p95: number } {
  const state = buildScenario(enemyCount);

  // Прогрев: не замеряем — даём толпе разъехаться после расталкивания и прогреваем JIT.
  for (let i = 0; i < WARMUP_STEPS; i++) {
    step(state, idle, DT);
    refill(state, enemyCount);
  }

  const durations: number[] = [];
  for (let i = 0; i < MEASURE_STEPS; i++) {
    const start = performance.now();
    step(state, idle, DT);
    durations.push(performance.now() - start);
    // Подкачка — вне замера: держит толпу на уровне enemyCount весь замер.
    refill(state, enemyCount);
  }

  if (state.phase !== 'playing') {
    throw new Error('Симуляция остановилась до окончания замера.');
  }
  durations.sort((a, b) => a - b);
  return { median: percentile(durations, 50), p95: percentile(durations, 95) };
}

function main(): void {
  console.log('Замер core/game.ts: step() в Node, без Canvas и остального браузера.');
  console.log(
    `Сценарий: seed=${SEED}, время сценария t=${SCENARIO_TIME}с, снаряды×3 с пробиванием 2, ` +
      '3 орбитальных клинка, цепная молния ур.3, герой неубиваем и не копит уровни.',
  );
  console.log(
    `Враги появляются по кольцу за краем экрана и идут к герою в (0,0); после каждого шага ` +
      `недостающие до цели добавляются тем же способом — толпа держится ровно на заданном размере.`,
  );
  console.log(`${WARMUP_STEPS} шагов прогрева без замера, затем ${MEASURE_STEPS} шагов под замером.`);
  console.log('');
  console.log('враги\tмедиана, мс\tp95, мс');
  for (const count of ENEMY_COUNTS) {
    const { median, p95 } = benchmark(count);
    console.log(`${count}\t${median.toFixed(3)}\t${p95.toFixed(3)}`);
  }
}

main();
