import { expect, it } from 'vitest';
import { previewPose, rigRegions } from '../src/render/three/sovereign-rig';

it('separates boots and sleeves across duplicate UV vertices and leaves the coat free',()=>{
  const heights=[23,27,30,30,31,34, 0,7,12, 6,14,17];
  const data=new Int16Array(14*heights.length);
  heights.forEach((y,i)=>{ data[i*14+1]=Math.round((y-27.5)*60000/55); });
  expect([...rigRegions(data,new Uint16Array(heights.map((_,i)=>i)))])
    .toEqual([1,1,1,1,1,1,2,2,2,0,0,0]);
});

it('previews a repeating cast with windup, release and recovery',()=>{
  expect([0,.53,1.1,2.63].map(t=>previewPose('cast',t,t).cast))
    .toEqual([0,1,0,expect.closeTo(1)]);
  expect(previewPose('guard',2,2)).toMatchObject({guard:1,cast:0,run:0});
  expect(previewPose('walk',1,1)).toMatchObject({guard:0,cast:0,run:1});
});
