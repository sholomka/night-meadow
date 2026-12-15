import { expect, it } from 'vitest';
import { createGame, step } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import { updateWeapons } from '../src/core/systems/weapons';

const still = {moveX:0,moveY:0};

it('Story waits for an attack and stops firing on release without freezing projectiles',()=>{
  const s = createGame({story:true,seed:42});
  const p = s.player;
  spawnEnemy(s,'slime',{x:p.x+100,y:p.y});
  s.stats.lightningLevel=1;
  expect(step(s,still,.05)).not.toContainEqual(expect.objectContaining({type:'lightning'}));
  expect(s.projectiles).toHaveLength(0);
  step(s,{...still,attack:{x:-1,y:0}},.05);
  expect(s.projectiles[0]!.vx).toBeLessThan(0);
  expect(p.facing).toBe(-1);
  const x = s.projectiles[0]!.x;
  s.fireTimer=0;
  step(s,still,.05);
  expect(s.story?.aim).toBeUndefined();
  expect(s.projectiles).toHaveLength(1);
  expect(s.projectiles[0]!.x).toBeLessThan(x);
  expect(step(s,{...still,attack:true},.05)).toContainEqual(expect.objectContaining({type:'lightning'}));
  expect(s.projectiles.at(-1)!.vx).toBeGreaterThan(0);
});

it('aim follows a directed cast even with no target and respects the cooldown',()=>{
  const s = createGame({story:true});
  for (let i=0;i<3;i++) updateWeapons(s,.01,[],{x:0,y:1});
  expect(s.projectiles).toHaveLength(1);
  expect(s.projectiles[0]!.vy).toBeGreaterThan(0);
  updateWeapons(s,s.stats.cooldown,[],{x:1,y:1});
  expect(s.projectiles.at(-1)!.vx).toBeCloseTo(s.projectiles.at(-1)!.vy);
});

it.each([true,false])('keeps auto-fire outside Story (adventure %s)',adventure=>{
  const s=createGame({adventure});
  spawnEnemy(s,'slime',{x:120,y:0});
  updateWeapons(s,.01,[],{x:-1,y:0});
  expect(s.projectiles[0]!.vx).toBeGreaterThan(0);
});
