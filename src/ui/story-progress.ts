import { area } from '../core/areas';
import { HEROES, isHeroUnlocked, type HeroId } from '../core/campaign';
import { LEVELS, isLevelUnlocked, toCampaign, type LevelId, type LevelProgress } from '../core/levels';
import { journey, nextSite, validCheckpoint, verbs, type Checkpoint, type Story } from '../core/story';
import { sentinel } from '../core/systems/encounters';
import type { GameEvent } from '../core/types';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Save = Checkpoint & { savedAt?: number };
const key = (level: LevelId, hero: HeroId) => 'nightMeadow.story.1.' + level + '.' + hero;

export function storyProgress(storage: () => Store) {
  function passage(level: LevelId, hero: HeroId): Save | undefined {
    try {
      const value = JSON.parse(storage().getItem(key(level, hero)) ?? 'null');
      if (validCheckpoint(value)) return value;
    } catch { /* Недоступная или повреждённая запись. */ }
  }

  function savePassage({ levelId, heroId }: { levelId: LevelId; heroId: HeroId }, checkpoint: Checkpoint | null) {
    try {
      const slot = key(levelId, heroId);
      if (checkpoint) storage().setItem(slot, JSON.stringify({ ...checkpoint, savedAt: Date.now() }));
      else storage().removeItem(slot);
      return true;
    } catch { return false; }
  }

  function latestPassage(levels: LevelProgress) {
    const campaign = toCampaign(levels);
    let latest: { levelId: LevelId; heroId: HeroId; savedAt: number; summary: string } | undefined;
    // У старых записей нет даты. При равенстве берём более дальний уровень.
    for (const { id: levelId } of LEVELS) {
      if (!isLevelUnlocked(levels, levelId)) continue;
      for (const { id: heroId, name } of HEROES) {
        if (!isHeroUnlocked(campaign, heroId)) continue;
        const save = passage(levelId, heroId);
        if (!save) continue;
        const savedAt = Number.isSafeInteger(save.savedAt) ? save.savedAt! : 0;
        if (latest && latest.savedAt > savedAt) continue;
        const zone = journey(levelId)[1];
        const goal = storyGoal(levelId, { levelId, zone, used: [] });
        latest = { levelId, heroId, savedAt, summary: [name, area(zone, levelId).name, goal].join(' · ') };
      }
    }
    return latest;
  }
  return { passage, savePassage, latestPassage };
}

export function storyGoal(level: LevelId, story: Pick<Story, 'levelId' | 'zone' | 'used' | 'guard'>) {
  if (story.guard !== undefined) {
    const guardian = level === 'meadow-2' ? 'the Toll Keeper' : 'the gate guardian';
    return 'Defeat ' + (story.zone === 'bridge' ? guardian : sentinel(level).name);
  }
  const target = nextSite(story);
  return verbs[target.kind] + ' ' + target.name;
}

export function storyEvent(level: LevelId, story: Story, event: GameEvent): string | undefined {
  switch (event.type) {
    case 'dialogue': return event.speaker ? event.speaker + ' · ' + event.text : event.text;
    case 'passage': return 'Reached ' + area(story.zone, level).name;
    case 'bossSpawn': return sentinel(level).name + ' appeared';
    case 'purchase': return 'Acquired ' + event.item.name;
    case 'chestOpened': return 'Opened a chest';
    case 'waypoint': {
      const index = story.used.at(-1);
      const site = index === undefined ? undefined : area(story.zone, level).sites[index];
      if (site) return 'Secured ' + site.name;
    }
  }
}
