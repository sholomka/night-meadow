import { expect, it } from 'vitest';
import { eligibleForReview } from '../src/ui/result-actions';
import { resultText } from '../src/ui/result-card';

it('waits for three different clears and skips replays', () => {
  expect(eligibleForReview(0, 2)).toBe(false);
  expect(eligibleForReview(0, 3)).toBe(true);
  expect(eligibleForReview(1, 4)).toBe(false);
});

it('reports the current run without claiming stars on defeat', () => {
  const run = { level: 'Glade', hero: 'Mage', time: '02:35', kills: 84, stars: 0 };
  expect(resultText(run)).toBe('Night Meadow · Mage held out in Glade · 02:35 · 84 kills');
  expect(resultText({ ...run, stars: 2 })).toContain('cleared Glade (2/3 stars)');
});
