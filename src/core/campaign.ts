import { RUN_LENGTH } from './config';

export const CHAPTERS = [
  { id: 'meadow', name: 'Meadow', description: 'Out in the open meadow, beware of night bat raids.' },
  { id: 'marsh', name: 'Marsh', description: 'Ghosts drift out of the fog and surround the hero.' },
  { id: 'ruins', name: 'Ruins', description: 'Two lines of golems advance from opposite sides.' },
  { id: 'peaks', name: 'Frost Peaks', description: 'Blizzards hide the creatures of the high pass.' },
] as const;

export const HEROES = [
  { id: 'mage', name: 'Mage', description: 'Fires sparks at the nearest enemy.' },
  { id: 'warden', name: 'Warden', description: 'Besides sparks, wields a lunar blade for close combat.' },
  { id: 'seer', name: 'Seer', description: 'Backs up her sparks with chain lightning that strikes groups of enemies.' },
  { id: 'knight', name: 'Frost Knight', description: 'Fires sparks and periodically slows nearby enemies with a pulse of frost.' },
  { id: 'sovereign', name: 'AI Sovereign', description: 'Two robots fire at nearby foes. Chain lightning keeps its full power.' },
] as const;

export type ChapterId = typeof CHAPTERS[number]['id'];
export type HeroId = typeof HEROES[number]['id'];
export interface CampaignProgress {
  completed: ChapterId[];
}

export function nextChapter(id: ChapterId): ChapterId | null {
  return CHAPTERS[CHAPTERS.findIndex(chapter => chapter.id === id) + 1]?.id ?? null;
}

export function isChapterUnlocked(progress: CampaignProgress, id: ChapterId): boolean {
  const index = CHAPTERS.findIndex(chapter => chapter.id === id);
  return index === 0 || progress.completed.includes(CHAPTERS[index - 1]!.id);
}

export function isHeroUnlocked(progress: CampaignProgress, id: HeroId): boolean {
  if (id === 'sovereign') return true;
  const index = HEROES.findIndex(hero => hero.id === id);
  return isChapterUnlocked(progress, CHAPTERS[index]!.id);
}

export function completeChapter(progress: CampaignProgress, id: ChapterId): CampaignProgress {
  if (!isChapterUnlocked(progress, id) || progress.completed.includes(id)) return progress;
  return { completed: [...progress.completed, id] };
}

export function parseCampaign(raw: string | null, legacyBest: number): CampaignProgress {
  let completed: unknown;
  try {
    completed = JSON.parse(raw ?? 'null')?.completed;
  } catch {
    // При повреждённой записи старый рекорд всё ещё можно восстановить.
  }
  const progress: CampaignProgress = { completed: [] };
  for (const { id } of CHAPTERS) {
    const legacyWin = id === 'meadow' && Number.isFinite(legacyBest) && legacyBest >= RUN_LENGTH;
    if (!legacyWin && !(Array.isArray(completed) && completed.includes(id))) break;
    progress.completed.push(id);
  }
  return progress;
}
