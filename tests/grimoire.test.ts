import { expect, it } from 'vitest';
import { SpellEffects } from '../src/render/grimoire';

function cast(slot:number, x=10) {
  return {type:'spell' as const,slot,x,y:20,radius:14,points:[{x:60,y:70},{x:100,y:50}]};
}

function draw(fx:SpellEffects, reduced=false, camera=0) {
  const calls:unknown[][]=[];
  const g=new Proxy({globalAlpha:1}, {
    get(target,key) {
      if (key==='globalAlpha') return target.globalAlpha;
      return (...args:unknown[])=>{
        calls.push([key,...args]);
        return {addColorStop() {}};
      };
    },
  }) as unknown as CanvasRenderingContext2D;
  fx.draw(g,p=>2*p.x-camera,p=>p.y+5,2,.5,reduced);
  return calls;
}

it('anchors casts to the world and snapshots chain targets in hit order',()=>{
  const fx=new SpellEffects();
  const e=cast(2);
  fx.add(e);
  e.x=120;
  e.points[0]!.x=999;
  expect(draw(fx)).toContainEqual(['translate',20,25]);
  const calls=draw(fx,false,15);
  expect(calls).toContainEqual(['translate',5,25]);
  expect(calls).toContainEqual(['scale',2,1]);
  const hits=calls.filter(([op,x])=>op==='lineTo' && (x===50 || x===90));
  expect(hits).toEqual([['lineTo',50,50],['lineTo',90,30]]);
});

it('draws the full lance immediately with radius on either side',()=>{
  const fx=new SpellEffects();
  const e=cast(0);
  e.points[0]!.y=e.y;
  fx.add(e);
  expect(draw(fx)).toContainEqual(['fillRect',0,-14,50,28]);
});

it.each([0,1,2,3])('animates slot %i with stable reduced motion geometry and expires',slot=>{
  const fx=new SpellEffects();
  fx.add(cast(slot));
  const still=draw(fx,true);
  const initial=draw(fx);
  expect(still).toContainEqual(['stroke']);
  expect(initial.at(-1)).toEqual(['restore']);
  fx.update(.2);
  expect(draw(fx,true)).toEqual(still);
  expect(draw(fx)).not.toEqual(initial);
  fx.update(1);
  expect(draw(fx)).toEqual([]);
});

it('bounds concurrent casts and clears on reset',()=>{
  const fx=new SpellEffects();
  for(let i=0;i<40;i++) fx.add(cast(3,i));
  const origins=draw(fx).filter(([op])=>op==='translate');
  expect(origins).toHaveLength(16);
  expect(origins.at(-1)).toEqual(['translate',78,25]);
  fx.reset();
  expect(draw(fx)).toEqual([]);
});
