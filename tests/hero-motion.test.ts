import { it,expect } from 'vitest';
import { HeroMotion } from '../src/render/three/hero-motion';

it('recoils, lands on either side, and resets on the next run',()=>{
  const pose=()=>new Float32Array(9);
  const motion=new HeroMotion();
  expect(motion.advance(.1)).toBe(false);
  motion.hurt();
  motion.advance(.1);
  const hit=pose();
  motion.apply(hit,1);
  expect(hit[3]).toBeLessThan(0);
  motion.advance(.3);
  expect(motion.apply(pose(),1)).toBeUndefined();
  motion.fall();
  expect(motion.advance(1)).toBe(true);
  expect(motion.apply(pose(),1)!.roll).toBeCloseTo(-motion.apply(pose(),-1)!.roll);
  expect(motion.advance(.05)).toBe(false);
  motion.clear();
  expect(motion.apply(pose(),1)).toBeUndefined();
});
