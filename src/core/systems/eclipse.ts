import { BALANCE } from '../config';
import type { EnemyKind, GameEvent, GameState } from '../types';
import { makeElite } from './elites';
import { spawnEnemy } from './spawning';

// Углы в градусах по часовой стрелке от востока. Первым идёт вожак.
export const ECLIPSE = {
  eliteEvery: 3,
  stages: {
    'meadow-4': {
      hint: 'Rotcaps rush in a tight fan!',
      first: 26, interval: 38, turn: 180,
      pack: [['rotcap', 0], ['rotcap', -16], ['rotcap', 16], ['rotcap', -32], ['rotcap', 32]],
    },
    'meadow-5': {
      hint: 'Bat pincers switch axes!',
      first: 33, interval: 42, turn: 90,
      pack: [['bat', -12], ['bat', 12], ['bat', 168], ['bat', 192]],
    },
    'meadow-6': {
      hint: 'Bats sweep behind the rotcaps!',
      first: 39, interval: 54, turn: 120,
      pack: [['rotcap', 90], ['rotcap', 65], ['rotcap', 115], ['bat', 270]],
    },
    'marsh-4': {
      hint: 'Lurkers close a half circle!',
      first: 25, interval: 36, turn: 90,
      pack: [['lurker', 180], ['slime', 135], ['slime', 225], ['lurker', 90], ['lurker', 270]],
    },
    'marsh-5': {
      hint: 'Ghost pairs spiral clockwise!',
      first: 28, interval: 24, turn: 45,
      pack: [['ghost', -15], ['ghost', 15]],
    },
    'marsh-6': {
      hint: 'A lurking triangle hides a ghost!',
      first: 44, interval: 52, turn: 60,
      pack: [['lurker', 0], ['lurker', 120], ['lurker', 240], ['ghost', 20]],
    },
    'ruins-4': {
      hint: 'Gargoyles dive from four corners!',
      first: 29, interval: 40, turn: 0,
      pack: [['gargoyle', 45], ['gargoyle', 135], ['gargoyle', 225], ['gargoyle', 315]],
    },
    'ruins-5': {
      hint: 'Golems guard a rotating bat lane!',
      first: 32, interval: 45, turn: 90,
      pack: [['bat', 270], ['bat', 285], ['golem', 235], ['golem', 320]],
    },
    'ruins-6': {
      hint: 'Gargoyles flank a lone golem!',
      first: 36, interval: 56, turn: 180,
      pack: [['gargoyle', 90], ['gargoyle', 270], ['golem', 0]],
    },
    'peaks-4': {
      hint: 'Wraiths chase bats down one flank!',
      first: 25, interval: 32, turn: 180,
      pack: [['wraith', 45], ['wraith', 75], ['bat', 30], ['bat', 60], ['bat', 90]],
    },
    'peaks-5': {
      hint: 'Wraiths leave one side open!',
      first: 40, interval: 32, turn: -90,
      pack: [['wraith', 0], ['wraith', 90], ['wraith', 180]],
    },
    'peaks-6': {
      hint: 'Twin wraiths drive you toward ice!',
      first: 42, interval: 64, turn: 135,
      pack: [['wraith', -22], ['wraith', 22], ['iceGolem', 180]],
    },
  },
} as const;

interface Ambush {
  hint: string;
  first: number;
  interval: number;
  turn: number;
  pack: readonly (readonly [Exclude<EnemyKind, 'boss'>, number])[];
}

const stages = new Map<string, Ambush>(Object.entries(ECLIPSE.stages));

export function eclipseHint(id: string): string {
  return stages.get(id)?.hint ?? '';
}

export function eclipseWaves(state: GameState, dt: number, events: GameEvent[]): void {
  if (state.story || state.endless || state.adventure || state.bossSpawnIndex > 0 || dt <= 0) return;
  const stage = stages.get(state.levelId);
  if (!stage || state.time < stage.first) return;

  // Время уже обновлено. Левая граница шага принадлежит предыдущему кадру.
  const wave = Math.floor((state.time - stage.first) / stage.interval);
  if (state.time - dt >= stage.first + wave * stage.interval) return;

  const radius = Math.hypot(state.view.w, state.view.h) / 2 + BALANCE.enemySpawnPadding;
  for (const [index, [kind, degrees]] of stage.pack.entries()) {
    const angle = (degrees + wave * stage.turn) * Math.PI / 180;
    const enemy = spawnEnemy(state, kind, {
      x: state.player.x + Math.cos(angle) * radius,
      y: state.player.y + Math.sin(angle) * radius,
    });
    if (index === 0 && (wave + 1) % ECLIPSE.eliteEvery === 0) {
      makeElite(enemy);
      events.push({ type: 'eliteSpawn', x: enemy.x, y: enemy.y });
    }
  }
}
