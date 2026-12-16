import { LEGACY } from './config';
import { area } from './areas';
import { BOSS, HERO_PROGRESS, SENTINELS, STORY } from './config';
import { blowFrom } from './systems/death';
import { spawnEnemy } from './systems/spawning';
import type { Enemy, GameEvent, GameState, Vec } from './types';

const bonus = HERO_PROGRESS.perLevel;
export const nightmareHp = STORY.campHp;
const rewards = {
  vitality: { label: `+${bonus.hp} HP`, apply(s: GameState) {
    s.player.maxHp += bonus.hp;
    s.player.hp += bonus.hp;
  } },
  reach: { label: `+${bonus.magnet} pickup range`, apply(s: GameState) { s.stats.magnet += bonus.magnet; } },
  vigor: { label: `+${bonus.regen} HP/s`, apply(s: GameState) { s.stats.regen += bonus.regen; } },
  haste: { label: `+${bonus.speed * 100}% speed`, apply(s: GameState) { s.player.speed *= 1 + bonus.speed; } },
  focus: { label: `+${bonus.crit * 100}% critical chance`, apply(s: GameState) { s.stats.critChance += bonus.crit; } },
  power: { label: `+${bonus.damage * 100}% damage`, apply(s: GameState) { s.stats.damage *= 1 + bonus.damage; } },
  quickcast: { label: `−${bonus.cooldown * 100}% attack delay`, apply(s: GameState) { s.stats.cooldown *= 1 - bonus.cooldown; } },
};

export const goals = [
  { id: 'hunt', title: 'Defeat 20 enemies', event: 'enemyKilled', target: LEGACY.hunt, daily: true, reward: rewards.vitality },
  { id: 'surge', title: 'Use 3 ultimates', event: 'ultimate', target: LEGACY.surge, daily: true, reward: rewards.reach },
  { id: 'trail', title: 'Finish a stage', event: 'levelComplete', target: LEGACY.trail, daily: true, reward: rewards.vigor },
  { id: 'cache', title: 'Treasure seeker · Open 5 chests', event: 'chestOpened', target: LEGACY.cache, daily: false, reward: rewards.haste },
  { id: 'slayer', title: 'Kingsbane · Slay 3 bosses', event: 'bossKill', target: LEGACY.slayer, daily: false, reward: rewards.focus },
  { id: 'dawn', title: 'Daybreak · Win on Nightmare', event: 'nightmareWin', target: LEGACY.dawn, daily: false, reward: rewards.power },
] as const;

export const secrets = [
  { zone: 'village', name: 'Briar King', kind: 'golem', relic: 'Thorn Crown', reward: rewards.quickcast,
    spec: SENTINELS['meadow-1'], warning: 'Dodge the thorn fan' },
  { zone: 'forest', name: 'Moth Queen', kind: 'wraith', relic: 'Moon Silk', reward: rewards.vigor,
    spec: SENTINELS['meadow-2'], warning: 'Slip between the rings' },
] as const;

type Secret = typeof secrets[number];
export function cacheFor(secret: Secret) {
  return area(secret.zone).sites.find(site => site.kind === 'chest')!;
}

export interface Legacy {
  day: string;
  nightmare: boolean;
  counts: Partial<Record<typeof goals[number]['id'], number>>;
  relics: Secret['relic'][];
}

export function readLegacy(raw: unknown, day: string): Legacy {
  const data = raw as Partial<Legacy> | null;
  const counts: Legacy['counts'] = {};
  for (const goal of goals) {
    const n = data?.counts?.[goal.id];
    if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && (!goal.daily || day === data?.day))
      counts[goal.id] = Math.min(n, goal.target);
  }
  const relics = secrets.map(b => b.relic).filter(r => Array.isArray(data?.relics) && data.relics.includes(r));
  return { day, nightmare: data?.nightmare === true, counts, relics };
}

export interface LegacyRun {
  nightmare: boolean;
  nextId: number;
  invitation?: Secret;
  fight?: { boss: Enemy; secret: Secret; timer: number };
}

export function startLegacy(s: GameState, data: Legacy, completed: boolean): LegacyRun {
  for (const goal of goals) if (data.counts[goal.id] === goal.target) goal.reward.apply(s);
  for (const b of secrets) if (data.relics.includes(b.relic)) b.reward.apply(s);
  return { nightmare: completed && data.nightmare, nextId: 0 };
}

export function secretName(enemy: Enemy): string | undefined {
  return (enemy as Enemy & { secretName?: string }).secretName;
}

function volley(s: GameState, boss: Enemy, secret: Secret) {
  const aim = Math.atan2(s.player.y - boss.y, s.player.x - boss.x);
  const enraged = boss.hp <= boss.maxHp * BOSS.enrageHpFraction;
  const blow = blowFrom(s, boss, secret.kind === 'golem' ? 'volley' : 'ring');
  const shoot = (angle: number) => s.bossProjectiles.push({
    x: boss.x, y: boss.y, life: BOSS.projectileLife, blow,
    vx: Math.cos(angle) * secret.spec.speed, vy: Math.sin(angle) * secret.spec.speed,
  });
  if (secret.kind === 'golem') {
    for (const offset of STORY.fan) shoot(aim + offset);
    if (enraged) for (const offset of secret.spec.angles) shoot(aim + offset / 2);
  } else {
    const spokes = enraged ? LEGACY.enraged : LEGACY.spokes;
    for (let i = 0; i < spokes; i++) shoot(aim + i * Math.PI * 2 / spokes);
  }
  return secret.spec.cooldown * (enraged ? BOSS.enrageCooldownMultiplier : 1);
}

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

export function advanceLegacy(s: GameState, events: readonly GameEvent[], dt: number,
  data: Legacy, run: LegacyRun, day: string) {
  let changed = day !== data.day;
  if (changed) Object.assign(data, readLegacy(data, day));
  const messages: string[] = [];
  function count(key: typeof goals[number]['event']) {
    for (const goal of goals) {
      if (goal.event !== key) continue;
      const current = data.counts[goal.id] ?? 0;
      if (current >= goal.target) continue;
      changed = true;
      data.counts[goal.id] = current + 1;
      if (current + 1 === goal.target)
        messages.push(`${goal.daily ? 'Daily' : 'Achievement'} · ${goal.reward.label} from next run`);
    }
  }

  // Ссылка на конкретного врага отличает смерть от очистки карты при переходе.
  if (run.fight) {
    const { boss, secret } = run.fight;
    if (boss.dead) {
      count('bossKill');
      if (!data.relics.includes(secret.relic)) {
        data.relics.push(secret.relic);
        changed = true;
        messages.unshift(`${secret.relic} · Permanent ${secret.reward.label} from next run`);
      }
      run.fight = undefined;
    } else if (s.story?.zone !== secret.zone || !s.enemies.includes(boss)) run.fight = undefined;
    else if (s.phase === 'playing' && (run.fight.timer -= dt) <= 0)
      run.fight.timer = volley(s, boss, secret);
  }
  if (run.invitation?.zone !== s.story?.zone) run.invitation = undefined;
  for (const e of events) {
    if (e.type === 'enemyKilled' || e.type === 'ultimate' || e.type === 'levelComplete' || e.type === 'chestOpened')
      count(e.type);
    if (e.type === 'enemyKilled' && e.kind === 'boss') count('bossKill');
    if (e.type === 'levelComplete' && run.nightmare) count('nightmareWin');
    if (e.type === 'chestOpened' && !run.fight) {
      const b = secrets.find(b => s.chapterId === 'meadow' && b.zone === s.story?.zone && distance(cacheFor(b), e) === 0);
      if (b) {
        run.invitation = b;
        messages.unshift('Secret duel · Step back and hit the cache with your ultimate');
      }
    }
    if (e.type === 'ultimate' && run.invitation && s.phase === 'playing') {
      const secret = run.invitation;
      const cache = cacheFor(secret);
      const d = distance(cache, e);
      if (d > e.radius || d < STORY.reach) continue;
      const boss = spawnEnemy(s, secret.kind, cache);
      Object.assign(boss, { elite: true, secretName: secret.name, hp: secret.spec.hp, maxHp: secret.spec.hp });
      run.fight = { secret, boss, timer: BOSS.firstShotDelay };
      run.invitation = undefined;
      messages.unshift(`${secret.name} · ${secret.warning}`);
    }
  }
  // Нумерация сквозная для всех зон. Уже раненым врагам сохраняем долю здоровья.
  if (run.nightmare && run.nextId !== s.nextId) {
    for (const e of s.enemies) if (e.id >= run.nextId) {
      e.maxHp *= nightmareHp;
      e.hp *= nightmareHp;
    }
    run.nextId = s.nextId;
  }
  return { changed, message: messages.length ? messages.join(' · ') : undefined };
}
