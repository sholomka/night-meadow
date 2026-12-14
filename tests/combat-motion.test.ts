import { expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { damageEnemy } from '../src/core/systems/combat';
import { spawnEnemy } from '../src/core/systems/spawning';
import { enemyRadius } from '../src/core/systems/elites';
import type { GameEvent } from '../src/core/types';
import { CombatMotion, falling } from '../src/render/three/combat-motion';

const player={x:0,y:0};
const kill={type:'enemyKilled',kind:'bat',x:10,y:0} as const;

it('tracks recoil by id and retains elite scale after death',()=>{
  const s=createGame({seed:11});
  const e=spawnEnemy(s,'golem',{x:100,y:0});
  e.elite=true;
  const events:GameEvent[]=[];
  damageEnemy(s,e,1,events);
  const motion=new CombatMotion();
  motion.recoil(e,player,false);
  motion.advanceHits(.05);
  e.flash=0;
  expect(motion.recoil(e,player,false)?.roll).toBeLessThan(0);
  expect(motion.recoil(e,player,true)).toBeUndefined();
  expect(motion.recoil({...e,id:e.id+1},player,false)).toBeUndefined();
  events.length=0;
  damageEnemy(s,e,e.hp,events);
  for(const event of events) motion.record(event,player,'3d');
  expect(motion.falls[0]?.event).toMatchObject({radius:enemyRadius(e),phase:e.phase});
  motion.advanceHits(.3);
  expect(motion.recoil({...e,flash:0},player,false)).toBeUndefined();
});

it('bounds crowd deaths, prioritizes bosses and expires all poses',()=>{
  const motion=new CombatMotion();
  for(let i=0;i<600;i++) motion.record(kill,player,'3d-lite');
  motion.record({...kill,kind:'boss'},player,'3d-lite');
  expect(motion.falls).toHaveLength(4);
  expect(motion.falls.some(f=>f.event.kind==='boss')).toBe(true);
  motion.advance(.15,'3d-lite');
  const fall=motion.falls[0]!;
  expect(falling(fall,false).lift).toBeGreaterThan(6);
  motion.advance(.3,'3d-lite');
  expect(falling(fall,false).roll).toBeLessThan(-1);
  expect(falling(fall,false).dissolve).toBeGreaterThan(0);
  expect(falling(fall,true)).toMatchObject({x:10,z:0,lift:0,roll:0,pitch:0});
  expect(falling(fall,true).dissolve).toBeGreaterThan(0);
  motion.advance(.2,'3d-lite');
  expect(motion.falls).toHaveLength(0);
});
