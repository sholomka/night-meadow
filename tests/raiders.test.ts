import { drawRaider } from '../src/render/three/raiders';
import { expect, it } from 'vitest';
import { area } from '../src/core/areas';
import { createGame } from '../src/core/game';
import { raiderCast, role, updateRaiders } from '../src/core/systems/raiders';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { EnemyKind, GameEvent, GameState } from '../src/core/types';

function setup(kind: EnemyKind) {
  const s: GameState = createGame({story:true,seed:42});
  const e = spawnEnemy(s,kind,{x:s.player.x+150,y:s.player.y});
  const events: GameEvent[] = [];
  const tick = () => updateRaiders(s,.05,events);
  const finish = () => { for (let i=0;i<32;i++) tick(); };
  return {s,e,tick,finish,events};
}

it('locks an arrow before the player dodges and keeps the render pass read-only',()=>{
  const {s,e,tick,finish} = setup('rotcap');
  expect(role(s,e)).toBe('archer');
  tick();
  expect(s.bossProjectiles).toHaveLength(0);
  const snapshot = JSON.stringify(e);
  const shapes: string[] = [];
  drawRaider(shape=>shapes.push(shape),e,s);
  expect(shapes).toContain('gem');
  expect(JSON.stringify(e)).toBe(snapshot);
  const target = {x:s.player.x,y:s.player.y};
  s.player.y += 80;
  finish();
  expect(s.bossProjectiles).toHaveLength(1);
  const shot = s.bossProjectiles[0]!;
  expect(shot.y+shot.vy*(target.x-shot.x)/shot.vx).toBeCloseTo(target.y);
});

it('warns before a curse and respects invulnerability and lethal damage',()=>{
  for (const protectedPlayer of [true,false]) {
    const {s,e,tick,finish,events} = setup('ghost');
    s.player.invuln = protectedPlayer ? 1 : 0;
    s.player.hp = 1;
    tick();
    expect(role(s,e)).toBe('necromancer');
    expect(raiderCast(e)).toBeDefined();
    expect(events).toHaveLength(0);
    finish();
    expect(s.phase).toBe(protectedPlayer ? 'playing' : 'dead');
    expect(events.filter(v=>v.type==='gameOver')).toHaveLength(protectedPlayer ? 0 : 1);
  }
});

it('limits summons and never turns a summoned bat into another caster',()=>{
  const {s,e,finish} = setup('golem');
  expect(role(s,e)).toBe('summoner');
  for (let i=0;i<20;i++) finish();
  expect(s.enemies.map(enemy=>enemy.kind)).toEqual(['golem','bat','bat']);
  expect(role(s,s.enemies[1]!)).toBeUndefined();
});

it('pounces at the advertised position even if the player moves',()=>{
  const {s,e,tick,finish,events} = setup('lurker');
  expect(role(s,e)).toBe('werewolf');
  tick();
  const target = {...raiderCast(e)!.targets[0]!};
  s.player.y += 100;
  finish();
  expect(e).toMatchObject(target);
  expect(events.map(v=>v.type)).toEqual(['bossImpact']);
});

it('promotes watch leaders and bridge guards without changing their base kind',()=>{
  const {s,e,tick} = setup('golem');
  s.story!.watches.set(1,[e.id]);
  expect(role(s,e)).toBe('miniboss');
  s.story!.watches.clear();
  s.story!.guard = e.id;
  tick();
  expect(role(s,e)).toBe('miniboss');
  expect(raiderCast(e)?.targets).toHaveLength(1);
});

it('skips idle patrols, blocked sight lines, dead attackers and non-story games',()=>{
  const {s,e,tick,finish} = setup('rotcap');
  const patrol = s.story!.patrol;
  patrol.idle.set(e.id,{enemy:e,pack:0,next:e,back:e});
  tick();
  expect(raiderCast(e)).toBeUndefined();
  patrol.idle.clear();
  s.story!.zone = 'bridge';
  Object.assign(e,{x:1600,y:500});
  Object.assign(s.player,{x:1900,y:500});
  tick();
  expect(raiderCast(e)).toBeUndefined();
  s.story!.used.push(0);
  tick();
  expect(raiderCast(e)).toBeDefined();
  e.dead = true;
  finish();
  expect(s.bossProjectiles).toHaveLength(0);
  e.dead = false;
  s.story = undefined;
  finish();
  expect(role(s,e)).toBeUndefined();
  expect(s.bossProjectiles).toHaveLength(0);
});

it.each([['forest',3],['crypt',3],['lair',5]] as const)(
  'adds the %s attack without replacing boss phase hazards',(zone,count)=>{
  const {s,e,tick,finish,events} = setup('boss');
  s.story!.zone = zone;
  const gate = area(zone).sites.at(-1)!;
  Object.assign(e,{x:gate.x,y:gate.y});
  Object.assign(s.player,{x:gate.x-150,y:gate.y});
  e.hazards = [];
  tick();
  expect(role(s,e)).toBe('boss');
  expect(raiderCast(e)?.targets).toHaveLength(count);
  finish();
  expect(events.filter(v=>v.type==='bossImpact')).toHaveLength(count);
  expect(e.hazards).toEqual([]);
});
