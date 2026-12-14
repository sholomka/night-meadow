import { describe, expect, it } from 'vitest';
import { HEROES } from '../src/core/campaign';
import { introFor, INTRO_MS, TRANSITION_MS } from '../src/ui/level-intro';

describe('chapter hero introduction', () => {
  it.each(HEROES)('shows the chosen $name and current rank in any chapter', hero => {
    const view = introFor('marsh-1', 'meadow', hero.id, 9);
    expect(view.hero).toEqual({ ...hero, rank: 9 });
    expect(view.ms).toBe(TRANSITION_MS);
  });

  it('introduces a new hero at rank one on the first run', () => {
    expect(introFor('meadow-1', null, HEROES[0].id).hero).toEqual({ ...HEROES[0], rank: 1 });
  });

  it('keeps the short intro between stages and omits an unspecified hero', () => {
    const stage = introFor('marsh-2', 'marsh', HEROES[0].id, 6);
    expect(stage.hero).toBeUndefined();
    expect(stage.ms).toBe(INTRO_MS);
    expect(introFor('marsh-1', 'meadow').hero).toBeUndefined();
  });
});
