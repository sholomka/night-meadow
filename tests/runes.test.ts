import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../src/core/game';
import { parseRunes, runeModifiers, runeUnlocked, RUNE_EFFICIENCY, RUNE_POWER } from '../src/core/runes';
import { applyRunes } from '../src/ui/runes';

const neutral = { power: [1, 1, 1, 1], efficiency: [1, 1, 1, 1] };

describe('Spell runes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('discards malformed saves and invalid nodes without shifting spell slots', () => {
    for (const raw of [null, '{', '{}', 'true', '"power"']) {
      expect(parseRunes(raw)).toEqual([null, null, null, null]);
    }
    expect(parseRunes('["power",["power"],"efficiency",42,"power"]'))
      .toEqual(['power', null, 'efficiency', null]);
  });

  it('checks permanent rank even for previously saved choices', () => {
    const choices = parseRunes('["power","efficiency","power","efficiency"]');
    [1, 3, 5, 7].forEach((rank, slot) => {
      expect(runeUnlocked(slot, rank - 1)).toBe(false);
      expect(runeUnlocked(slot, rank)).toBe(true);
    });
    expect(runeModifiers(choices, 3)).toEqual({
      power: [RUNE_POWER, 1, 1, 1], efficiency: [1, RUNE_EFFICIENCY, 1, 1],
    });
    expect(runeModifiers(choices, 7)).toEqual({
      power: [RUNE_POWER, 1, RUNE_POWER, 1], efficiency: [1, RUNE_EFFICIENCY, 1, RUNE_EFFICIENCY],
    });
  });

  it('loads only the current hero and replaces bonuses on switch or reset', () => {
    const saves = new Map([['night-meadow-runes-mage', '[null,null,null,"power"]']]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => saves.get(key) ?? null });
    const s = createGame({ story: true, seed: 1 });
    s.heroRank = 7;
    s.heroId = 'warden';
    applyRunes(s);
    expect(s.magic).toMatchObject(neutral);
    s.heroId = 'mage';
    applyRunes(s);
    expect(s.magic).toMatchObject({ ...neutral, power: [1, 1, 1, RUNE_POWER] });
    saves.set('night-meadow-runes-mage', '[null,null,null,"efficiency"]');
    applyRunes(s);
    expect(s.magic).toMatchObject({ ...neutral, efficiency: [1, 1, 1, RUNE_EFFICIENCY] });
    saves.set('night-meadow-runes-mage', '[null,null,null,null]');
    applyRunes(s);
    expect(s.magic).toMatchObject(neutral);
  });
});
