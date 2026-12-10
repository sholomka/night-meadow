import { describe, expect, it } from 'vitest';
import { hasIcon, iconSvg } from '../src/ui/icons';
import { RunStats } from '../src/ui/stats';
import { ALL_UPGRADE_IDS } from '../src/core/upgrades';

describe('RunStats', () => {
  it('считает убийства по видам и суммарный урон', () => {
    const s = new RunStats();
    s.record([
      { type: 'enemyHit', x: 0, y: 0, amount: 3 },
      { type: 'enemyKilled', x: 0, y: 0, kind: 'slime' },
      { type: 'enemyHit', x: 0, y: 0, amount: 2.5 },
      { type: 'enemyKilled', x: 0, y: 0, kind: 'slime' },
      { type: 'enemyKilled', x: 0, y: 0, kind: 'bat' },
      { type: 'levelUp' },
    ]);
    expect(s.kills).toEqual({ slime: 2, bat: 1 });
    expect(s.damage).toBe(5.5);
    s.reset();
    expect(s.kills).toEqual({});
    expect(s.damage).toBe(0);
  });
});

describe('иконки улучшений', () => {
  it('есть у каждого улучшения', () => {
    for (const id of ALL_UPGRADE_IDS) expect(hasIcon(id), id).toBe(true);
  });
  it('для неизвестного id возвращают запасную иконку', () => {
    expect(hasIcon('nope')).toBe(false);
    expect(hasIcon('toString')).toBe(false);
    expect(iconSvg('nope')).toContain('<svg');
  });
});
