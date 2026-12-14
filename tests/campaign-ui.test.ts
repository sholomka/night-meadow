import { describe, expect, it } from 'vitest';
import { chapterHero, choiceViews, newlyUnlocked, validSelection } from '../src/ui/campaign-ui';

const items = [
  { id: 'a', name: 'A', description: '' },
  { id: 'b', name: 'B', description: '' },
  { id: 'c', name: 'C', description: '' },
] as const;

describe('выбор главы и героя', () => {
  it('подбирает героя главы и принимает только открытые замены', () => {
    const unlocked = { completed: ['meadow', 'marsh', 'ruins'] } satisfies import('../src/core/campaign').CampaignProgress;
    expect(chapterHero('meadow', unlocked)).toBe('mage');
    expect(chapterHero('marsh', unlocked)).toBe('warden');
    expect(chapterHero('ruins', unlocked, 'missing')).toBe('seer');
    expect(chapterHero('peaks', unlocked)).toBe('knight');
    expect(chapterHero('peaks', unlocked, 'mage')).toBe('mage');
    expect(chapterHero('marsh', { completed: ['meadow'] }, 'knight')).toBe('warden');
  });
  it('помечает закрытые и выбранные', () => {
    const v = choiceViews(items, 'a', (id) => id !== 'c');
    expect(v.map((x) => [x.locked, x.selected])).toEqual([[false, true], [false, false], [true, false]]);
  });
  it('закрытый выбор заменяется первым открытым', () => {
    expect(validSelection(items, 'c', (id) => id === 'b')).toBe('b');
    expect(validSelection(items, 'b', () => true)).toBe('b');
    expect(validSelection(items, null, () => true)).toBe('a');
  });
  it('находит только что открытое', () => {
    expect(newlyUnlocked(items, (id) => id === 'a', (id) => id !== 'c').map((x) => x.id)).toEqual(['b']);
  });
});
