import { expect, it, vi } from 'vitest';
import { SPELLS } from '../src/core/config';
import { createGame } from '../src/core/game';
import type { WorldGPU } from '../src/render/three/gpu';
import { illuminateStory } from '../src/render/three/radiance';

function probe() {
  const spell = vi.fn<WorldGPU['spell']>();
  return { gpu: { spell } as unknown as WorldGPU, spell };
}

it('keeps idle, reduced-motion and non-Story frames free of cast lights', () => {
  const { gpu, spell } = probe();
  const s = createGame({ story:true });
  illuminateStory(gpu,s,3);
  s.magic!.cooldowns[0] = SPELLS[0].cooldown;
  illuminateStory(gpu,s,0);
  illuminateStory(gpu,{ ...s, story:undefined },3);
  expect(spell).not.toHaveBeenCalled();
});

it('fades each cast at the hero and shares the scene limit', () => {
  const { gpu, spell } = probe();
  const s = createGame({ story:true });
  const timers = s.magic!.cooldowns;
  for (const [i,kind] of ['fire','ice','arc','heal'].entries()) {
    timers[i] = SPELLS[i]!.cooldown;
    illuminateStory(gpu,s,3);
    timers[i] -= .2;
    illuminateStory(gpu,s,3);
    timers[i] -= 1;
    illuminateStory(gpu,s,3);
    expect(spell).toHaveBeenCalledTimes(2);
    expect(spell.mock.calls[0]).toEqual([s.player.x,s.player.y,kind,expect.any(Number),3]);
    expect(spell.mock.calls[1]![3]).toBeLessThan(spell.mock.calls[0]![3]);
    spell.mockClear();
  }
});

it('reserves just one light for the strongest overlapping cast', () => {
  const { gpu, spell } = probe();
  const s = createGame({ story:true });
  s.magic!.cooldowns[0] = SPELLS[0].cooldown - .3;
  s.magic!.cooldowns[1] = SPELLS[1].cooldown;
  illuminateStory(gpu,s,1);
  expect(spell).toHaveBeenCalledTimes(1);
  expect(spell.mock.calls[0]![2]).toBe('ice');
});
