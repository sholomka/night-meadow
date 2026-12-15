import { describe, expect, it } from 'vitest';
import { HEROES, type HeroId } from '../src/core/campaign';
import { createGame } from '../src/core/game';
import { resistance, spellCost, spellsFor, updateMagic } from '../src/core/systems/magic';
import { spawnEnemy } from '../src/core/systems/spawning';
import type { EnemyKind, GameEvent, Vec } from '../src/core/types';

const right = {x:1,y:0};
function fixture(heroId:HeroId) {
  const s = createGame({story:true,heroId,seed:42});
  s.enemies = [];
  s.stats.critChance = 0;
  const p = s.player, m = s.magic!;
  function enemy(x:number, y=0, kind:EnemyKind='golem') {
    const e = spawnEnemy(s,kind,{x:p.x+x,y:p.y+y});
    e.hp = e.maxHp = 1000;
    return e;
  }
  function cast(spell:number, attack?:Vec) {
    const events:GameEvent[] = [];
    updateMagic(s,{moveX:0,moveY:0,spell,attack},0,events);
    return events.find(e=>e.type==='spell');
  }
  return {s,p,m,enemy,cast};
}

describe('Class spells', () => {
  it('offers four unique spells per hero', () => {
    const names = HEROES.flatMap(({id})=>spellsFor(id).map(v=>v.name));
    expect(new Set(names).size).toBe(4*HEROES.length);
  });
  for (const {id} of HEROES) {
    it(id+' applies runes and cooldowns to all four slots', () => {
      const {p,m,enemy,cast} = fixture(id);
      p.hp = 1;
      enemy(30);
      m.efficiency = [.75,.75,.75,.75];
      m.power = [1.5,1.5,1.5,1.5];
      spellsFor(id).forEach((spell,i) => {
        m.mana = m.maxMana;
        expect(cast(i,right)).toMatchObject({slot:i,radius:spell.radius});
        expect(m.cooldowns[i]).toBe(spell.cooldown);
        expect(m.mana).toBe(m.maxMana-Math.ceil(spell.cost*.75));
        expect(m.mana).toBe(m.maxMana-spellCost(m,i,id));
        expect(cast(i,right)).toBeUndefined();
      });
      const ward = spellsFor(id)[3];
      if ('guard' in ward) expect(p.invuln).toBeCloseTo(ward.guard*1.5);
      if ('heal' in ward) expect(p.hp).toBeCloseTo(1+p.maxHp*ward.heal*1.5);
    });
    it(id+' shatters frost once on the selected side', () => {
      const {enemy,cast,m} = fixture(id);
      const behind = enemy(-15), front = enemy(35);
      cast(1,right);
      expect(front.frostTime).toBeGreaterThan(0);
      const chilledHp = front.hp;
      expect(cast(2,right)?.points[0]?.x).toBe(front.x);
      expect(front.frostTime).toBe(0);
      const shattered = chilledHp-front.hp;
      m.cooldowns[2] = 0;
      const before = front.hp;
      cast(2,right);
      expect(shattered).toBeGreaterThan(before-front.hp);
      expect(front.hp).toBeLessThan(before);
      if (id==='knight') expect(behind.hp).toBe(behind.maxHp);
    });
  }

  it('cleaves a wide front and guards during the warden frost pulse', () => {
    const {p,enemy,cast} = fixture('warden');
    const side = enemy(25,55), behind = enemy(-25);
    cast(0,right);
    expect(side.hp).toBeLessThan(side.maxHp);
    expect(behind.hp).toBe(behind.maxHp);
    cast(1);
    expect(p.invuln).toBeGreaterThan(0);
    expect(behind.frostTime).toBeGreaterThan(0);
  });

  it('splits the seer shot without triple damage and centers frost on the target', () => {
    const {s,enemy,cast} = fixture('seer');
    const e = enemy(30);
    expect(cast(0,right)?.points).toHaveLength(3);
    expect(e.maxHp-e.hp).toBeCloseTo(s.stats.damage*spellsFor('seer')[0].power);
    expect(cast(1,right)).toMatchObject({x:e.x,y:e.y});
  });

  it('stops the knight strike at the first foe and chills all sides with the ward', () => {
    const {enemy,cast} = fixture('knight');
    const far = enemy(55), near = enemy(25), behind = enemy(-30);
    expect(cast(0,right)?.points[0]?.x).toBe(near.x);
    expect(far.hp).toBe(far.maxHp);
    expect(near.hp).toBeLessThan(near.maxHp);
    cast(3);
    expect(behind.frostTime).toBeGreaterThan(0);
  });

  it.each([[0,'rotcap','FIRE'],[1,'iceGolem','ICE'],[2,'ghost','BOLT']] as const)(
    'reduces matching slot %i damage for %s', (slot,kind,label) => {
      const {enemy,cast} = fixture('mage');
      const normal = enemy(30), resistant = enemy(45,0,kind);
      expect(resistance(normal)).toBe('');
      expect(resistance(resistant)).toBe(label);
      cast(slot,right);
      expect(resistant.hp).toBeGreaterThan(normal.hp);
      expect(resistant.hp).toBeLessThan(resistant.maxHp);
    });
});
