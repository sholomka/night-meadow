import { expect, it } from 'vitest';
import { area } from '../src/core/areas';
import { PLAYER_START, STORY } from '../src/core/config';
import { createGame } from '../src/core/game';
import { HAMLET, hamletAction, hamletSites, updateHamlet, type HamletSite } from '../src/core/hamlet';
import type { GameEvent, GameState } from '../src/core/types';

const village = () => createGame({ story: true, seed: 42 });
const use = { moveX: 0, moveY: 0, interact: true };

function visit(s: GameState, kind: HamletSite['kind']) {
  const site = hamletSites(s).find(t => t.kind === kind)!;
  s.player.x = site.x;
  s.player.y = site.y;
  expect(hamletAction(s)).toBeTruthy();
  const events: GameEvent[] = [];
  updateHamlet(s, use, events);
  return events;
}

it('offers unowned equipment and prevents double spending',()=>{
  const s=village();
  s.ownedGear=['thorn'];
  visit(s,'barrel');
  visit(s,'barrel');
  expect(visit(s,'rack')[0]).toMatchObject({type:'purchase',item:{id:'mail'}});
  expect(visit(s,'rack')[0]).toMatchObject({type:'dialogue'});
  expect(s.ownedGear).toEqual(['thorn','mail']);
});

it('restores village rewards once at the forest checkpoint',()=>{
  const s=village();
  const checkpoint={skills:[],level:1,xp:0,charm:true,tempered:true};
  const resumed=createGame({story:true,checkpoint});
  expect(resumed.stats.damage).toBe(s.stats.damage+HAMLET.damage);
  expect(resumed.player.hp).toBe(s.player.hp+HAMLET.vitality);
  expect(createGame({story:true,levelId:'meadow-2',checkpoint}).stats.damage).toBe(s.stats.damage);
});

function checkSites(s: GameState) {
  const map = area(s.story!.zone);
  for (const point of hamletSites(s)) {
    for (const b of map.blocks) {
      expect(Math.max(Math.abs(point.x-b.x)-b.w/2, Math.abs(point.y-b.y)-b.h/2),
        point.name).toBeGreaterThan(PLAYER_START.radius);
    }
    for (const t of map.sites)
      expect(Math.hypot(point.x-t.x, point.y-t.y), point.name).toBeGreaterThan(STORY.reach*2);
  }
}

it('keeps trading and the seal quest independent of each other and the main story', () => {
  const s = village();
  checkSites(s);
  const hp = s.player.maxHp, damage = s.stats.damage;
  expect(visit(s,'keeper')[0]).toMatchObject({ type: 'dialogue' });
  visit(s,'smith');
  expect(s.stats.damage).toBe(damage);
  visit(s,'barrel');
  expect(hamletAction(s)).toBeUndefined();
  visit(s,'merchant');
  s.player.hp--;
  s.magic!.mana = 0;
  visit(s,'merchant');
  expect(s.player.hp).toBe(hp);
  expect(s.magic!.mana).toBe(s.magic!.maxMana);
  visit(s,'barrel');
  visit(s,'smith');
  expect(s.stats.damage).toBe(damage);
  visit(s,'barrel');
  visit(s,'smith');
  visit(s,'smith');
  expect(s.stats.damage).toBe(damage + HAMLET.damage);
  visit(s,'keeper');
  visit(s,'keeper');
  expect(s.player.maxHp).toBe(hp + HAMLET.vitality);
  expect(s.story!.used).toEqual([]);
  expect(s.objective.current).toBe(0);
  expect(hamletSites(village()).filter(t => t.kind === 'barrel')).toHaveLength(3);
});

it('counts seals found before meeting Nell and requires explicit interaction', () => {
  const s = village();
  visit(s,'barrel');
  visit(s,'barrel');
  const hp = s.player.maxHp;
  visit(s,'keeper');
  expect(s.player.maxHp).toBe(hp + HAMLET.vitality);
  const t = hamletSites(s).find(point => point.kind === 'barrel')!;
  s.player.x = t.x;
  s.player.y = t.y;
  updateHamlet(s, { ...use, interact: false }, []);
  expect(hamletSites(s)).toContain(t);
  expect(hamletAction(createGame())).toBeUndefined();
});

it.each(['meadow-1','meadow-2','meadow-3'] as const)('opens a two-way passage with one hoard in %s', levelId => {
  const s = createGame({ story: true, levelId, checkpoint: { skills: [], level: 1, xp: 0 } });
  checkSites(s);
  expect(hamletSites(s).map(t => t.kind)).toEqual(['barrel']);
  visit(s,'barrel');
  checkSites(s);
  const start = { x: s.player.x, y: s.player.y };
  visit(s,'entrance');
  expect(hamletAction(s)).toContain('Return');
  s.player.hp--;
  expect(visit(s,'treasure')).toEqual([expect.objectContaining({ type: 'chestOpened', reward: 'heal' })]);
  expect(s.player.hp).toBe(s.player.maxHp);
  visit(s,'return');
  expect(s.player).toMatchObject(start);
  visit(s,'entrance');
  expect(hamletSites(s).some(t => t.kind === 'treasure')).toBe(false);
  expect(s.story!.used).toEqual([]);
});
