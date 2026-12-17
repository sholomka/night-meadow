/**
 * Прокачка героев между уровнями: опыт героя, очки талантов, применение к новому забегу.
 * Чистые функции без DOM; числа баланса лежат в HERO_PROGRESS (config.ts).
 */
import { HEROES, type HeroId } from './campaign';
import { FROST_PULSE, HERO_PROGRESS, WAYPOINT_XP } from './config';
import type { GameState } from './types';

export const HERO_PROGRESS_KEY = 'night-meadow-heroes';

export type TalentId = typeof HERO_PROGRESS.talents[number]['id'];
export type TalentBranch = keyof typeof HERO_PROGRESS.branches;

export interface HeroRecord {
  xp: number;
  talents: Record<TalentId, number>;
  /** Уровни кампании, которые этот герой уже проходил: повторный проход даёт меньше опыта. */
  cleared: string[];
}
export type HeroProgress = Record<HeroId, HeroRecord>;

export interface TalentInfo {
  id: TalentId;
  branch: TalentBranch;
  name: string;
  description: string;
  maxLevel: number;
}

export interface HeroAward {
  progress: HeroProgress;
  heroId: HeroId;
  xp: number;
  levelBefore: number;
  levelAfter: number;
  /** Сколько очков талантов получено за эту награду. */
  points: number;
  firstClear: boolean;
}

const TALENT_IDS = HERO_PROGRESS.talents.map((t) => t.id) as TalentId[];

function emptyRecord(): HeroRecord {
  const talents = {} as Record<TalentId, number>;
  for (const id of TALENT_IDS) talents[id] = 0;
  return { xp: 0, talents, cleared: [] };
}

export function createHeroProgress(): HeroProgress {
  const progress = {} as HeroProgress;
  for (const hero of HEROES) progress[hero.id] = emptyRecord();
  return progress;
}

/** Названия и эффекты фирменных талантов зависят от героя. */
export function talentInfo(heroId: HeroId, id: TalentId): TalentInfo {
  const talent = HERO_PROGRESS.talents.find((t) => t.id === id)!;
  const { name, description } = id === 'signature' || id === 'mastery' ? HERO_PROGRESS[id][heroId] : talent;
  return { id, branch: talent.branch, name, description, maxLevel: talent.maxLevel };
}

export function heroTalents(heroId: HeroId): TalentInfo[] {
  return TALENT_IDS.map((id) => talentInfo(heroId, id));
}

/** Учитываем только обычные таланты своей ветви. */
export function capstoneProgress(record: HeroRecord, id: TalentId) {
  const talent = HERO_PROGRESS.talents.find((t) => t.id === id);
  if (!talent || !('capstone' in talent)) return null;
  const required = HERO_PROGRESS.capstoneRequirement;
  let invested = 0;
  for (const node of HERO_PROGRESS.talents) {
    if (node.branch === talent.branch && !('capstone' in node)) invested += record.talents[node.id];
  }
  return { invested, required, locked: invested < required };
}

/** Опыт, нужный для перехода с уровня `level` на следующий. */
export function xpForLevel(level: number): number {
  return HERO_PROGRESS.xpBase + HERO_PROGRESS.xpPerLevel * (level - 1);
}

export function heroLevel(record: Pick<HeroRecord, 'xp'>): number {
  let level = 1;
  let xp = record.xp;
  while (level < HERO_PROGRESS.maxLevel && xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
  }
  return level;
}

/** Опыт внутри текущего уровня и сколько нужно до следующего (на максимуме need = 0). */
export function heroLevelXp(record: Pick<HeroRecord, 'xp'>): { level: number; into: number; need: number } {
  const level = heroLevel(record);
  let into = record.xp;
  for (let l = 1; l < level; l++) into -= xpForLevel(l);
  return level >= HERO_PROGRESS.maxLevel ? { level, into: 0, need: 0 } : { level, into, need: xpForLevel(level) };
}

export function spentPoints(record: HeroRecord): number {
  return TALENT_IDS.reduce((sum, id) => sum + record.talents[id], 0);
}

/** Свободные очки талантов: по одному за каждый уровень героя сверх первого. */
export function talentPoints(record: HeroRecord): number {
  return Math.max(0, heroLevel(record) - 1 - spentPoints(record));
}

function boundedInt(value: unknown, limit: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(limit, Math.floor(value)))
    : 0;
}

export function awardWaypoint(progress: HeroProgress, hero: HeroId): HeroProgress {
  const record = progress[hero];
  const xp = Math.min(MAX_XP, record.xp + WAYPOINT_XP);
  return { ...progress, [hero]: { ...record, xp } };
}

const MAX_XP = Array.from({ length: HERO_PROGRESS.maxLevel - 1 }, (_, i) => xpForLevel(i + 1)).reduce((a, b) => a + b, 0);

/** Повреждённые и пропущенные поля заменяются начальными; потраченное не превышает очков уровня. */
export function parseHeroProgress(raw: string | null): HeroProgress {
  const progress = createHeroProgress();
  let saved: unknown;
  try { saved = JSON.parse(raw ?? 'null'); } catch { return progress; }
  if (typeof saved !== 'object' || saved === null) return progress;
  for (const hero of HEROES) {
    const entry = (saved as Record<string, unknown>)[hero.id];
    if (typeof entry !== 'object' || entry === null) continue;
    const { xp, talents, cleared } = entry as Record<string, unknown>;
    const record = progress[hero.id];
    record.xp = boundedInt(xp, MAX_XP);
    if (Array.isArray(cleared)) {
      record.cleared = [...new Set(cleared.filter((id): id is string => typeof id === 'string'))].slice(0, 64);
    }
    if (typeof talents === 'object' && talents !== null) {
      const budget = heroLevel(record) - 1;
      let spent = 0;
      for (const info of HERO_PROGRESS.talents) {
        if (capstoneProgress(record, info.id)?.locked) continue;
        const level = Math.min(boundedInt((talents as Record<string, unknown>)[info.id], info.maxLevel), budget - spent);
        record.talents[info.id] = Math.max(0, level);
        spent += record.talents[info.id];
      }
    }
  }
  return progress;
}

export function serializeHeroProgress(progress: HeroProgress): string {
  return JSON.stringify(progress);
}

/** Опыт за прохождение уровня: звёзды и убийства повышают награду, повтор уменьшает. */
export function heroXpForClear(stars: number, kills: number, firstClear: boolean): number {
  const safeStars = boundedInt(stars, 3);
  const base = HERO_PROGRESS.clearXp + safeStars * HERO_PROGRESS.starXp + Math.floor(boundedInt(kills, 1e6) / HERO_PROGRESS.killsPerXp);
  return Math.max(1, Math.round(firstClear ? base : base * HERO_PROGRESS.repeatMultiplier));
}

export interface AwardOptions {
  stars: number;
  kills: number;
  /** Если не задано, определяется по `levelId` и списку пройденных уровней героя. */
  firstClear?: boolean;
  levelId?: string;
}

export function awardHeroXp(progress: HeroProgress, heroId: HeroId, options: AwardOptions): HeroAward {
  const record = progress[heroId];
  const firstClear = options.firstClear ?? (options.levelId === undefined || !record.cleared.includes(options.levelId));
  const xp = heroXpForClear(options.stars, options.kills, firstClear);
  const levelBefore = heroLevel(record);
  const next: HeroRecord = {
    ...record,
    xp: Math.min(MAX_XP, record.xp + xp),
    cleared: options.levelId !== undefined && !record.cleared.includes(options.levelId)
      ? [...record.cleared, options.levelId]
      : record.cleared,
  };
  const levelAfter = heroLevel(next);
  return {
    progress: { ...progress, [heroId]: next },
    heroId, xp, levelBefore, levelAfter, firstClear,
    points: levelAfter - levelBefore,
  };
}

/** Тексты наград для карточки итогов уровня и уведомления. */
export function heroAwardLines(award: HeroAward): string[] {
  const name = HEROES.find((h) => h.id === award.heroId)!.name;
  const lines = [`${name} +${award.xp} XP`];
  if (award.levelAfter > award.levelBefore) {
    lines.push(`Hero level up! ${name} is level ${award.levelAfter}`);
    lines.push(`+${award.points} talent point${award.points === 1 ? '' : 's'}`);
  }
  return lines;
}

/** Короткое уведомление о повышении уровня героя; null — уровень не вырос. */
export function heroLevelUpNotice(award: HeroAward): string | null {
  if (award.levelAfter <= award.levelBefore) return null;
  return `Hero level up! +${award.points} talent point${award.points === 1 ? '' : 's'}`;
}

/** Тратит одно очко таланта; если нельзя (нет очков, максимум, мусор), возвращает тот же объект. */
export function spendTalent(progress: HeroProgress, heroId: HeroId, talent: TalentId): HeroProgress {
  const record = progress[heroId];
  const info = HERO_PROGRESS.talents.find((t) => t.id === talent);
  if (!record || !info || talentPoints(record) < 1 || record.talents[talent] >= info.maxLevel) return progress;
  if (capstoneProgress(record, talent)?.locked) return progress;
  return { ...progress, [heroId]: { ...record, talents: { ...record.talents, [talent]: record.talents[talent] + 1 } } };
}

/** Сбрасывает таланты героя: очки возвращаются, опыт остаётся. */
export function resetTalents(progress: HeroProgress, heroId: HeroId): HeroProgress {
  const record = progress[heroId];
  if (!record || spentPoints(record) === 0) return progress;
  return { ...progress, [heroId]: { ...record, talents: emptyRecord().talents } };
}

/** Применяет таланты героя к новому забегу. Вызывается из createGame после мета-улучшений. */
export function applyHeroProgress(state: GameState, progress: HeroProgress): void {
  const record = progress[state.heroId];
  if (!record) return;
  state.heroRank = heroLevel(record);
  const t = record.talents;
  const { perLevel: per, deadeye, evergreen, mastery } = HERO_PROGRESS;
  const { player, stats } = state;
  stats.damage *= 1 + t.might * per.damage;
  stats.critChance = Math.min(1, stats.critChance + t.precision * per.crit);
  stats.cooldown *= 1 - t.quickcast * per.cooldown;
  if (t.deadeye) {
    stats.critChance = Math.min(1, stats.critChance + deadeye.crit);
    stats.cooldown *= 1 - deadeye.cooldown;
  }
  player.maxHp += t.vigor * per.hp + (t.evergreen ? evergreen.hp : 0);
  player.hp = player.maxHp;
  player.speed *= 1 + t.stride * per.speed;
  stats.regen += t.mending * per.regen + (t.evergreen ? evergreen.regen : 0);
  stats.magnet += t.gatherer * per.magnet;
  switch (state.heroId) {
    case 'mage':
      stats.pierce += t.signature + (t.mastery ? mastery.mage.pierce : 0);
      if (t.mastery) stats.critChance = Math.min(1, stats.critChance + mastery.mage.crit);
      break;
    case 'warden':
      stats.orbitBlades += t.signature + (t.mastery ? mastery.warden.blades : 0);
      if (t.mastery) player.speed *= 1 + mastery.warden.speed;
      break;
    case 'seer':
      stats.lightningLevel += t.signature + (t.mastery ? mastery.seer.lightning : 0);
      if (t.mastery) stats.magnet += mastery.seer.magnet;
      break;
    case 'sovereign':
      stats.lightningLevel += t.signature + (t.mastery ? mastery.sovereign.lightning : 0);
      if (t.mastery) stats.critChance = Math.min(1, stats.critChance + mastery.sovereign.crit);
      break;
    case 'knight':
      stats.frostDuration += t.signature * FROST_PULSE.extraSeconds + (t.mastery ? mastery.knight.duration : 0);
      if (t.mastery) stats.regen += mastery.knight.regen;
      break;
  }
}
