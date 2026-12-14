import { expect, it } from 'vitest';
import { skinMatrices } from '../src/render/three/skeleton';

const chain=[
  {parent:-1,x:1,y:0,z:0},
  {parent:0,x:3,y:0,z:0},
  {parent:1,x:4,y:0,z:0},
];
const point=(m:Float32Array,bone:number,x:number,y:number,z:number) =>
  [0,1,2].map(j=>{
    const k=16*bone+j;
    return m[k]!*x+m[k+4]!*y+m[k+8]!*z+m[k+12]!;
  });

it('keeps rest positions and propagates parent rotations about absolute joints',()=>{
  const m=new Float32Array(48);
  const pose=new Float32Array(9);
  skinMatrices(chain,pose,m);
  for(let i=0;i<3;i++) expect(point(m,i,1,2,3)).toEqual([1,2,3]);
  pose[2]=Math.PI/2;
  pose[5]=-Math.PI/2;
  skinMatrices(chain,pose,m);
  const joint=point(m,1,3,0,0);
  expect(joint[0]).toBeCloseTo(1);
  expect(joint[1]).toBeCloseTo(2);
  const tip=point(m,2,5,0,0);
  expect(tip[0]).toBeCloseTo(3);
  expect(tip[1]).toBeCloseTo(2);
  skinMatrices(chain,pose.fill(0),m);
  expect(point(m,2,5,0,0)).toEqual([5,0,0]);
});

it('applies local rotations in X, Y, Z order',()=>{
  const pose=new Float32Array(9);
  pose.fill(Math.PI/2,0,3);
  const m=skinMatrices(chain,pose,new Float32Array(48));
  const tip=point(m,2,1,1,0);
  expect(tip[0]).toBeCloseTo(1);
  expect(tip[1]).toBeCloseTo(1);
  expect(tip[2]).toBeCloseTo(0);
});
