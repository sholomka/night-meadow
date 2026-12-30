import { expect, it } from 'vitest';
import { AdaptiveResolution } from '../src/render/three/adaptive';

it('adapts mobile world resolution gradually without oscillating at 40 fps', () => {
  const adaptive = new AdaptiveResolution();
  const run = (fps:number,seconds:number) => {
    for(let i=0;i<fps*seconds;i++) adaptive.sample(1/fps);
    return adaptive.scale;
  };
  expect(run(45,3)).toBe(.85);
  expect(run(60,12)).toBe(1);
  expect(run(20,1)).toBe(1);
  expect(run(20,2)).toBe(.85);
  expect(run(20,7)).toBe(.7);
  expect(run(40,8)).toBe(.7);
  expect(run(60,4)).toBe(.7);
  expect(run(60,19)).toBe(1);
});
