import type { HeroId } from '../campaign';
import { ACHIEVEMENT_TARGETS as targets, ENEMIES } from '../config';
import type { EnemyKind, GameEvent, GameState, SynergyId } from '../types';
import { SYNERGIES } from './synergy';
import { ULTIMATES } from './ultimate';

type Metric =
  | 'kills' | 'survivalSeconds' | 'level' | 'wins' | 'dailyWins' | 'chests'
  | 'synergiesInRun' | 'ultimateKinds'
  | `kills.${EnemyKind}` | `synergy.${SynergyId}` | `ultimate.${HeroId}`;

type Group = 'Hunting' | 'Survival & Levels' | 'Synergies' | 'Ultimates' | 'Victories & Treasure';

interface Achievement {
  id: string;
  group: Group;
  title: string;
  description: string;
  metric: Metric;
  target: number;
}

export interface AchievementProgress {
  counts: Partial<Record<Metric, number>>;
  unlocked: readonly string[];
}

export interface AchievementRun {
  progress: AchievementProgress;
  daily: boolean;
  synergies: SynergyId[];
}

function tiers(
  group: Group, metric: Metric, milestones: readonly number[],
  title: (target: number) => string, description: (target: number) => string,
): Achievement[] {
  return milestones.map((target, index) => ({
    id: `${metric}-${index + 1}`, group, title: title(target), description: description(target), metric, target,
  }));
}

const enemyKinds = Object.keys(targets.enemyKills) as EnemyKind[];
const heroes = Object.keys(ULTIMATES) as HeroId[];

export const ACHIEVEMENTS: readonly Achievement[] = [
  ...tiers('Hunting', 'kills', targets.kills,
    n => `Night Hunter · ${n}`, n => `Defeat ${n} enemies across your runs.`),
  ...enemyKinds.flatMap(kind => {
    const name = kind === 'boss' ? 'Boss' : ENEMIES[kind].name;
    return tiers('Hunting', `kills.${kind}`, targets.enemyKills[kind],
      n => `${name} Hunter · ${n}`, n => `Defeat ${n} of this enemy kind across your runs.`);
  }),
  ...tiers('Survival & Levels', 'survivalSeconds', targets.survivalSeconds,
    n => `Survive ${n / 60} min`, n => `Stay alive for ${n / 60} min in one run.`),
  ...tiers('Survival & Levels', 'level', targets.level,
    n => `Level ${n}`, n => `Reach level ${n} in one run.`),
  ...SYNERGIES.flatMap(({ id, name }) => tiers('Synergies', `synergy.${id}`, [targets.synergy],
    () => name, () => `Unlock the ${name} synergy.`)),
  ...tiers('Synergies', 'synergiesInRun', [targets.synergiesInRun],
    () => 'Triple Synergy', n => `Collect all ${n} synergies in one run.`),
  ...heroes.flatMap(hero => tiers('Ultimates', `ultimate.${hero}`, [targets.ultimate],
    () => ULTIMATES[hero].name, () => `Cast ${ULTIMATES[hero].name}.`)),
  ...tiers('Ultimates', 'ultimateKinds', [targets.ultimateKinds],
    () => 'Master of Ultimates', n => `Use ${n} different heroes’ ultimates across your runs.`),
  ...tiers('Victories & Treasure', 'wins', targets.wins,
    n => `Victories · ${n}`, n => `Win ${n} ${n === 1 ? 'run' : 'runs'}.`),
  ...tiers('Victories & Treasure', 'dailyWins', targets.dailyWins,
    n => `Daily Victories · ${n}`, n => `Win ${n} Daily Challenge ${n === 1 ? 'run' : 'runs'}.`),
  ...tiers('Victories & Treasure', 'chests', targets.chests,
    n => `Treasure Hunter · ${n}`, n => `Open ${n} ${n === 1 ? 'chest' : 'chests'} across your runs.`),
];

export function achievementProgress(achievement: Achievement, progress: AchievementProgress) {
  const { id, metric, target } = achievement;
  const unlocked = progress.unlocked.includes(id);
  return { unlocked, value: unlocked ? target : Math.min(target, progress.counts[metric] ?? 0), target };
}

export function evaluateAchievements(
  state: Pick<GameState, 'phase' | 'time' | 'player'>, run: AchievementRun, events: readonly GameEvent[],
): AchievementRun {
  const previous = run.progress;
  let counts = previous.counts;
  let synergies = run.synergies;

  function record(metric: Metric, value: number): void {
    if (value <= (counts[metric] ?? 0)) return;
    if (counts === previous.counts) counts = { ...counts };
    counts[metric] = value;
  }

  function increment(metric: Metric): void {
    record(metric, Math.min(Number.MAX_SAFE_INTEGER, (counts[metric] ?? 0) + 1));
  }

  if (state.phase !== 'dead') record('survivalSeconds', Math.floor(state.time));
  record('level', state.player.level);
  if (state.phase === 'won') {
    increment('wins');
    if (run.daily) increment('dailyWins');
  }
  for (const event of events) {
    switch (event.type) {
      case 'enemyKilled':
        increment('kills');
        increment(`kills.${event.kind}`);
        break;
      case 'chestOpened':
        increment('chests');
        break;
      case 'ultimate':
        record(`ultimate.${event.hero}`, targets.ultimate);
        record('ultimateKinds', heroes.filter(hero => counts[`ultimate.${hero}`]).length);
        break;
      case 'synergyUnlocked':
        record(`synergy.${event.id}`, targets.synergy);
        if (!synergies.includes(event.id)) synergies = [...synergies, event.id];
        record('synergiesInRun', synergies.length);
        break;
    }
  }
  if (counts === previous.counts) return synergies === run.synergies ? run : { ...run, synergies };

  const unlocked = ACHIEVEMENTS.filter(({ id, metric, target }) =>
    (counts[metric] ?? 0) >= target && !previous.unlocked.includes(id),
  );
  return {
    ...run,
    synergies,
    progress: {
      counts,
      unlocked: unlocked.length ? [...previous.unlocked, ...unlocked.map(({ id }) => id)] : previous.unlocked,
    },
  };
}

export function updateAchievements(state: GameState, events: GameEvent[]): GameEvent[] {
  const run = state.achievements;
  if (!run) return events;
  const updated = evaluateAchievements(state, run, events);
  if (updated === run) return events;

  state.achievements = updated;
  for (const id of updated.progress.unlocked.slice(run.progress.unlocked.length)) {
    events.push({ type: 'achievementUnlocked', id });
  }
  return events;
}
