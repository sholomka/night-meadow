import { spellsFor } from '../../core/systems/magic';
import type { GameState } from '../../core/types';
import type { WorldGPU } from './gpu';

const casts = [
  ['fire', .46], ['ice', .78], ['arc', .43], ['heal', .95],
] as const;

// Вспышка на руках героя. Время восстановления останавливается вместе с симуляцией.
export function illuminateStory(gpu:WorldGPU, s:GameState, remaining:number):void {
  if (!s.story || !s.magic || remaining <= 0) return;
  let best = 0, slot = 0;
  for (let i = 0; i < casts.length; i++) {
    const age = spellsFor(s.heroId)[i]!.cooldown - (s.magic.cooldowns[i] ?? 0);
    const intensity = 1 - age / casts[i]![1];
    if (age >= 0 && intensity > best) {
      best = intensity;
      slot = i;
    }
  }
  if (!best) return;
  const p = s.player;
  gpu.spell(p.x, p.y, casts[slot]![0], best * 1.65, remaining);
}
