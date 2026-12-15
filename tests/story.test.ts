import { LEVELS } from '../src/core/levels';
import { expect, it } from 'vitest';
import { area, terrain } from '../src/core/areas';
import { chooseUpgrade, createGame, step } from '../src/core/game';
import { nearestEnemy } from '../src/core/systems/weapons';
import { bearing, clearPath } from '../src/core/navigation';
import { startStory, nextSite, traps, updateStory } from '../src/core/story';
import { initMagic } from '../src/core/systems/magic';
import type { UpgradeId } from '../src/core/upgrades';

const order: UpgradeId[] = ['damage','multishot','fireRate','fireRing','pierce','orbit','lightning'];
const use = {moveX:0,moveY:0,interact:true};

it.each(LEVELS.map(level => level.id))('проходит %s с нуля по земле, с уклонениями и боями', levelId => {
  const s = createGame({ levelId, seed: 42 });
  startStory(s);
  initMagic(s);
  const p = s.player;
  const seen = new Set<string>();
  const signals: string[] = [];
  while (s.time < 600 && s.phase === 'playing') {
    const q = s.story!, goal = nextSite(q);
    seen.add(q.zone);
    const dest = bearing(terrain(q),p,goal,12,true);
    const d = Math.hypot(goal.x-p.x,goal.y-p.y);
    const near = s.enemies.filter(e=>Math.hypot(e.x-p.x,e.y-p.y)<165)
      .sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
    let moveX = dest.x-p.x, moveY = dest.y-p.y;
    if (near) {
      moveX = p.x-near.x+(p.y-near.y)*.65;
      moveY = p.y-near.y-(p.x-near.x)*.65;
    }
    const danger = s.bossProjectiles.find(b=>Math.hypot(b.x-p.x,b.y-p.y)<75);
    if (danger) { moveX=-danger.vy; moveY=danger.vx; }
    const spell = p.hp < p.maxHp * .75 ? 3 : near ? 1 : undefined;
    const events = step(s, {
      attack: nearestEnemy(s) ? true : undefined, dash: !!danger, moveX, moveY, interact: d < 78, ultimate: true, spell,
    }, .05);
    for (const e of events) if (['passage','bossSpawn','victory','levelComplete'].includes(e.type)) signals.push(e.type);
    if (s.upgradeChoices.length) chooseUpgrade(s,order.find(id=>s.upgradeChoices.includes(id))??s.upgradeChoices[0]!);
  }
  expect(s.phase, nextSite(s.story!).name).toBe('won');
  expect(seen.size).toBe(2);
  expect(signals).toEqual(['passage','bossSpawn','victory','levelComplete']);
  expect(s.kills).toBeGreaterThan(10);
},20000);

it('не даёт пропустить задания или выиграть по таймеру',()=>{
  const s = createGame({story:true,seed:2});
  s.time = 700;
  Object.assign(s.player,area('village').sites.at(-1));
  expect(step(s,use,.05)).toContainEqual(expect.objectContaining({type:'dialogue'}));
  expect(s.story?.zone).toBe('village');
  expect(s.phase).toBe('playing');
  expect(s.bossSpawnIndex).toBe(0);
});

it('неправильная руна сбрасывает загадку, сундук остаётся открытым',()=>{
  const s = createGame({story:true,levelId:'meadow-3'});
  const q = s.story!;
  for (const i of [3,0,2]) {
    const v = area(q.zone).sites[i]!;
    s.player.x = v.x; s.player.y = v.y;
    updateStory(s,q,use,[]);
  }
  expect(q.used).toEqual([3]);
  expect(s.objective.current).toBe(0);
});

it('заслонка перекрывает проход, ловушки гаснут после снятия печати',()=>{
  const s = createGame({story:true,levelId:'meadow-2'});
  const q = s.story!;
  const from = { x:1600,y:500 }, to = { x:1900,y:500 };
  expect(clearPath(terrain(q),from,to)).toBe(false);
  q.used.push(0);
  expect(clearPath(terrain(q),from,to)).toBe(true);
  q.zone = 'crypt';
  expect(traps(q).length).toBeGreaterThan(0);
  q.used.push(1);
  expect(traps(q)).toHaveLength(0);
});

it('контрольная точка восстанавливает навыки, но не переносит противников',()=>{
  const saved = createGame({story:true,checkpoint:{skills:['damage','orbit'],level:2,xp:3}});
  expect(saved.story?.zone).toBe('forest');
  expect(saved.enemies).toHaveLength(0);
  expect(saved.player).toMatchObject({level:2,xp:3});
  expect(saved.upgradeLevels).toEqual({damage:1,orbit:1});
});
