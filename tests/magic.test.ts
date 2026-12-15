import { describe, it, expect } from 'vitest';
import { createGame, step } from '../src/core/game';
import { terrain } from '../src/core/areas';
import { MAGIC, SPELLS, HERO_PROGRESS } from '../src/core/config';
import { spawnEnemy } from '../src/core/systems/spawning';
import { updateMagic } from '../src/core/systems/magic';
import type { GameEvent } from '../src/core/types';

const idle = {moveX:0,moveY:0};
function fixture() {
  const s = createGame({story:true,seed:42});
  s.enemies = [];
  const enemy = (x:number,y=0) => spawnEnemy(s,'golem',{x:s.player.x+x,y:s.player.y+y});
  const cast = (spell:number) => {
    const events:GameEvent[] = [];
    updateMagic(s,{...idle,spell},0,events);
    return events;
  };
  return {s,enemy,cast,m:s.magic!};
}

describe('Story magic', () => {
  it('charges once, respects pause and replenishes mana', () => {
    const {s,m} = fixture();
    const press = {...idle,spell:1};
    expect(step(s,press,0)).toContainEqual(expect.objectContaining({type:'spell'}));
    expect(m.mana).toBe(m.maxMana-SPELLS[1].cost);
    expect(step(s,press,0).some(e=>e.type==='spell')).toBe(false);
    s.phase='paused';
    step(s,idle,.05);
    expect(m.cooldowns[1]).toBe(SPELLS[1].cooldown);
    s.phase='playing';
    step(s,idle,.05);
    expect(m.mana).toBeCloseTo(m.maxMana-SPELLS[1].cost+.05*MAGIC.regen);
    m.mana=0;
    expect(step(s,{...idle,attack:true,spell:0},0).some(e=>e.type==='spell')).toBe(false);
    expect(s.projectiles.length).toBeGreaterThan(0);
    expect(createGame().magic).toBeUndefined();
  });
  it('pierces in the aimed direction and labels double damage', () => {
    const {s,enemy,cast} = fixture();
    expect(s.stats.critChance).toBe(MAGIC.crit);
    s.stats.critChance=1;
    s.story!.aim={x:1,y:0};
    enemy(25); enemy(55); const behind=enemy(-25);
    const hits=cast(0).filter(e=>e.type==='enemyHit');
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({critical:true,amount:s.stats.damage*SPELLS[0].power*HERO_PROGRESS.critMultiplier});
    expect(behind.hp).toBe(behind.maxHp);
  });
  it('slows nearby enemies and chains once per target', () => {
    const {enemy,cast} = fixture();
    const a=enemy(24), b=enemy(-24);
    cast(1);
    expect(a.frostTime).toBe(SPELLS[1].slow);
    expect(b.frostTime).toBe(SPELLS[1].slow);
    expect(cast(2).filter(e=>e.type==='enemyHit')).toHaveLength(2);
  });
  it('uses the same rune multipliers for mana, damage and healing', () => {
    const {s,m,cast,enemy} = fixture();
    m.power=[1,1.5,1,1.5];
    m.efficiency=[1,.75,1,1];
    s.stats.critChance=0;
    const foe=enemy(30);
    cast(1);
    expect(foe.maxHp-foe.hp).toBeCloseTo(SPELLS[1].power*s.stats.damage*1.5);
    expect(m.mana).toBe(m.maxMana-Math.ceil(SPELLS[1].cost*.75));
    s.player.hp=1;
    cast(3);
    expect(s.player.hp).toBeCloseTo(1+s.player.maxHp*SPELLS[3].heal*1.5);
  });
  it('blocks the lance and lightning at a house', () => {
    const {s,enemy,cast} = fixture();
    const house = terrain(s.story!).blocks.find(b=>b.kind==='house')!;
    s.player.x=house.x-house.w/2-25;
    s.player.y=house.y;
    s.story!.aim={x:1,y:0};
    const foe=enemy(house.w+50);
    const ray=cast(0).find(e=>e.type==='spell');
    expect(ray?.points[0]!.x).toBeLessThanOrEqual(house.x-house.w/2+1);
    expect(cast(2)).toEqual([]);
    expect(foe.hp).toBe(foe.maxHp);
  });
  it('saves mana for unavailable targets and caps healing', () => {
    const {s,m,cast} = fixture();
    for (const i of [0,2,3,4,-1]) expect(cast(i)).toEqual([]);
    expect(m.mana).toBe(m.maxMana);
    s.player.hp--;
    cast(3);
    expect(s.player.hp).toBe(s.player.maxHp);
    expect(m.mana).toBe(m.maxMana-SPELLS[3].cost);
  });
});
