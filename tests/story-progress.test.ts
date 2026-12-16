import { expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { storyGoal, storyProgress } from '../src/ui/story-progress';
import type { LevelProgress } from '../src/core/levels';

const levels: LevelProgress = { stars: { 'meadow-1': 1, 'meadow-2': 1, 'meadow-3': 1 } };
const slot = { levelId: 'meadow-1', heroId: 'warden' } as const;
const checkpoint = { level: 1, skills: [], xp: 3 };

function fixture() {
  const data = new Map<string, string>();
  const open = () => storyProgress(() => ({
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  }));
  return { data, open };
}

it('resumes the newest passage across heroes and levels after reopening', () => {
  const { data, open } = fixture();
  data.set('nightMeadow.story.1.meadow-2.mage', JSON.stringify({ ...checkpoint, savedAt: 100 }));
  expect(open().savePassage(slot, checkpoint)).toBe(true);
  expect(open().latestPassage(levels)).toMatchObject({
    ...slot, summary: 'Warden · Whispering Wood · Cleanse Root Shrine',
  });
  const game = createGame({ ...slot, story: true, checkpoint: open().passage(slot.levelId, slot.heroId) });
  expect(game.story?.zone).toBe('forest');
  expect(game.player.xp).toBe(3);
  game.story!.used.push(0);
  expect(storyGoal(game.levelId, game.story!)).toBe('Cleanse Canopy Shrine');
  open().savePassage(slot, null);
  expect(open().latestPassage(levels)?.levelId).toBe('meadow-2');
  open().savePassage({ levelId: 'meadow-2', heroId: 'mage' }, null);
  expect(open().latestPassage(levels)).toBeUndefined();
});

it('finds undated passages and ignores corrupt or locked slots', () => {
  const { data, open } = fixture();
  const legacy = JSON.stringify(checkpoint);
  data.set('nightMeadow.story.1.meadow-1.mage', legacy);
  data.set('nightMeadow.story.1.meadow-2.mage', legacy);
  data.set('nightMeadow.story.1.meadow-3.mage', '{"level":4,"skills":[],"xp":1}');
  data.set('nightMeadow.story.1.meadow-3.warden', '{');
  data.set('nightMeadow.story.1.marsh-1.knight', legacy);
  data.set('nightMeadow.story.1.peaks-3.mage', legacy);
  expect(open().latestPassage(levels)?.levelId).toBe('meadow-2');
  expect(open().latestPassage({ stars: {} })?.levelId).toBe('meadow-1');
});

it('keeps new games available when storage is disabled', () => {
  const saves = storyProgress(() => { throw Error('disabled'); });
  expect(saves.latestPassage(levels)).toBeUndefined();
  expect(saves.savePassage(slot, checkpoint)).toBe(false);
});
