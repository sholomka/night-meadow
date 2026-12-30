import { expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { AdaptiveResolution } from '../src/render/three/adaptive';
import { profiles, renderBudget } from '../src/render/three/quality';
import { drawSpells } from '../src/render/three/spells';

it('caps Ultra on touch screens and skips the reflected skin pass', () => {
  const desktop=renderBudget('3d-ultra',false,1);
  const mobile=renderBudget('3d-ultra',true,1);
  expect(desktop).toMatchObject({ ...profiles['3d-ultra'], reflectActors:true });
  expect(mobile).toMatchObject({ pixels:2_700_000, dpr:2.5, detail:96, lights:5, reflectActors:false });
  for(const key of ['pixels','dpr','detail','lights'] as const) {
    expect(desktop[key]).toBeGreaterThan(profiles['3d-high'][key]);
    expect(mobile[key]).toBeGreaterThan(renderBudget('3d-high',true,1)[key]);
    expect(mobile[key]).toBeLessThanOrEqual(desktop[key]);
  }
});

it('sheds expensive passes under sustained pressure and restores Ultra gradually', () => {
  const adaptive=new AdaptiveResolution();
  const run=(fps:number,seconds:number) => {
    for(let i=0;i<fps*seconds;i++) adaptive.sample(1/fps);
    return renderBudget('3d-ultra',false,adaptive.scale);
  };
  expect(run(20,3).quality).toBe('3d-high');
  expect(renderBudget('3d-ultra',true,adaptive.scale).quality).toBe('3d-high');
  expect(run(20,3)).toMatchObject({quality:'3d-lite',reflectActors:false,lights:1,tails:8});
  expect(run(60,4).quality).toBe('3d-lite');
  expect(run(60,14).quality).toBe('3d-ultra');
});

it('ignores pauses but still downscales when every frame exceeds 200 ms', () => {
  const adaptive=new AdaptiveResolution();
  for(let i=0;i<20;i++) adaptive.sample(3);
  expect(adaptive.scale).toBe(1);
  for(let i=0;i<14;i++) adaptive.sample(.3);
  expect(adaptive.scale).toBe(.85);
});

it('limits magical trails without losing projectile markers or hostile shots', () => {
  const state=createGame({seed:11});
  const shot={x:state.player.x+80,y:state.player.y,vx:50,vy:0,life:1};
  for(let i=0;i<20;i++) state.projectiles.push({...shot,pierce:0,hit:new Set()});
  state.bossProjectiles.push(shot);
  const calls:string[]=[];
  const g=new Proxy({} as CanvasRenderingContext2D,{
    get:(_,name)=>()=>calls.push(String(name)),
  });
  drawSpells(g,state,[],v=>v.x,v=>v.y,1,false,8);
  expect(calls.filter(c=>c==='translate')).toHaveLength(21);
  expect(calls.filter(c=>c==='bezierCurveTo')).toHaveLength(16);
  expect(calls.filter(c=>c==='stroke')).toHaveLength(10);
});
