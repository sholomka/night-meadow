import { SPELLS } from './config';

import { RUNE_RANKS, RUNE_POWER, RUNE_EFFICIENCY } from './config';
export { RUNE_RANKS, RUNE_POWER, RUNE_EFFICIENCY };

export type Rune = 'power' | 'efficiency';
export type RuneChoices = (Rune | null)[];

export function runeUnlocked(slot: number, rank: number): boolean {
  const required = RUNE_RANKS[slot];
  return required !== undefined && Number.isInteger(rank) && rank >= required;
}

export function parseRunes(raw: string | null): RuneChoices {
  let saved: unknown;
  try {
    saved = raw && JSON.parse(raw);
  } catch {
    saved = null;
  }
  return SPELLS.map((_, slot) => {
    const rune = Array.isArray(saved) && saved[slot];
    return rune === 'power' || rune === 'efficiency' ? rune : null;
  });
}

export function runeModifiers(choices: readonly (Rune | null)[], rank: number) {
  const active = SPELLS.map((_, slot) => runeUnlocked(slot, rank) ? choices[slot] : null);
  return {
    power: active.map(rune => rune === 'power' ? RUNE_POWER : 1),
    efficiency: active.map(rune => rune === 'efficiency' ? RUNE_EFFICIENCY : 1),
  };
}
