import { MAGIC } from '../config';
import type { HeroId } from '../campaign';
import { CLASS_MAGIC } from '../config';
import type { Enemy, GameEvent, GameState, Input, Vec } from '../types';
import { terrain } from '../areas';
import { clearPath } from '../navigation';
import { damageEnemy } from './combat';
import { enemyRadius } from './elites';
import { isOnScreen, nearestEnemy } from './weapons';

export function spellsFor(hero: HeroId) {
  return CLASS_MAGIC.spells[hero];
}

export function resistance(e: Enemy): string {
  const table: Partial<Record<Enemy['kind'], string>> = CLASS_MAGIC.resistances;
  return table[e.kind] ?? '';
}

export function initMagic(s:GameState) {
  const maxMana = MAGIC.mana + MAGIC.perRank * ((s.heroRank ?? 1) - 1);
  s.magic = { mana:maxMana, maxMana, cooldowns:spellsFor(s.heroId).map(() => 0) };
  s.stats.critChance = Math.min(1, s.stats.critChance + MAGIC.crit);
}

export function spellCost(m:NonNullable<GameState['magic']>, slot:number, hero:HeroId = 'mage') {
  return Math.ceil(spellsFor(hero)[slot]!.cost * (m.efficiency?.[slot] ?? 1));
}

function direction(s:GameState, aim?:Vec) {
  if (!aim) {
    const target = nearestEnemy(s);
    if (!target) return;
    aim = { x:target.x-s.player.x, y:target.y-s.player.y };
  }
  const angle = Math.atan2(aim.y,aim.x);
  s.player.facing = Math.cos(angle) >= 0 ? 1 : -1;
  return angle;
}

function rayLength(area:ReturnType<typeof terrain> | undefined, p:Vec, end:(d:number)=>Vec, range:number) {
  if (!area || clearPath(area,p,end(range))) return range;
  let lo = 0, hi = range;
  while (hi-lo > .5) {
    const mid = (lo+hi)/2;
    if (clearPath(area,p,end(mid))) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function updateMagic(s:GameState, input:Input, dt:number, events:GameEvent[]) {
  const m = s.magic, q = s.story, p = s.player, slot = input.spell;
  if (!m) return;
  m.mana = Math.min(m.maxMana, m.mana + dt * MAGIC.regen);
  m.cooldowns.forEach((v,i) => m.cooldowns[i] = Math.max(0, v - dt));
  if (slot === undefined || !Number.isInteger(slot) || m.cooldowns[slot] !== 0) return;
  const spells = spellsFor(s.heroId);
  const spell = spells[slot]!;
  const cost = spellCost(m,slot,s.heroId);
  if (m.mana < cost) return;
  const potency = m.power?.[slot] ?? 1;
  const area = q && terrain(q), points:Vec[] = [];
  const reachable = (from:Vec, to:Vec) => !area || clearPath(area,from,to);
  const aim = q && (typeof input.attack === 'object' ? input.attack : q.aim);
  let origin:Vec = p;
  const hit = (e:Enemy, power:number, element:'FIRE'|'ICE'|'BOLT') => {
    const factor = resistance(e) === element ? CLASS_MAGIC.resisted : 1;
    const shatter = element === 'BOLT' && (e.frostTime ?? 0) > 0;
    const before = events.length;
    if (shatter) {
      e.frostTime = 0;
      power *= CLASS_MAGIC.shatter;
    }
    damageEnemy(s,e,s.stats.damage * power * potency * factor,events);
    const hitEvent = events[before];
    if (shatter && hitEvent?.type === 'enemyHit') hitEvent.shatter = true;
  };
  if (slot === 0) {
    const shot = spells[0];
    const angle = direction(s,aim);
    if (angle === undefined) return;
    const offsets = 'spread' in shot ? [0,-shot.spread,shot.spread] : [0];
    const struck = new Set<Enemy>();
    for (const offset of offsets) {
      const dx = Math.cos(angle+offset), dy = Math.sin(angle+offset);
      const end = (d:number) => ({x:p.x+d*dx, y:p.y+d*dy});
      let length = rayLength(area,p,end,shot.range);
      let first:Enemy|undefined;
      for (const e of s.enemies) {
        const x = e.x-p.x, y = e.y-p.y, d = x*dx+y*dy;
        if (e.dead || struck.has(e) || d < 0 || d > length ||
            Math.abs(x*dy-y*dx) > shot.radius+enemyRadius(e) || !reachable(p,e)) continue;
        if ('single' in shot) {
          first = e;
          length = d;
        } else {
          struck.add(e);
          hit(e,shot.power,'FIRE');
        }
      }
      if (first) hit(first,shot.power,'FIRE');
      points.push(end(length));
    }
  } else if (slot === 1) {
    const frost = spells[1];
    let axis:Vec|undefined;
    if ('range' in frost || 'minCos' in frost) {
      const angle = direction(s,aim);
      if (angle === undefined) return;
      axis = {x:Math.cos(angle),y:Math.sin(angle)};
      if ('range' in frost) {
        const {x:dx,y:dy} = axis;
        let range:number = frost.range;
        for (const e of s.enemies) {
          const x = e.x-p.x, y = e.y-p.y, d = x*dx+y*dy;
          if (!e.dead && d >= 0 && d < range && Math.abs(x*dy-y*dx) <= enemyRadius(e)
              && reachable(p,e)) range = d;
        }
        const end = (d:number) => ({x:p.x+d*dx,y:p.y+d*dy});
        origin = end(rayLength(area,p,end,range));
      } else points.push({x:p.x+axis.x*frost.radius,y:p.y+axis.y*frost.radius});
    }
    for (const e of s.enemies) {
      const x = e.x-origin.x, y = e.y-origin.y, d = Math.hypot(x,y);
      if (e.dead || d > frost.radius || !reachable(origin,e)) continue;
      if ('minCos' in frost && axis && x*axis.x+y*axis.y < d*frost.minCos) continue;
      e.frostTime = Math.max(e.frostTime ?? 0, frost.slow);
      hit(e,frost.power,'ICE');
    }
  } else if (slot === 2) {
    const { radius, targets, jump, power } = spells[2];
    const struck = new Set<Enemy>();
    let from:Vec = p;
    while (points.length < targets) {
      let best:Enemy|undefined, distance:number = points.length ? jump : radius;
      for (const e of s.enemies) {
        if (e.dead || struck.has(e) || (!points.length && !isOnScreen(s,e))) continue;
        if (!points.length && aim && (e.x-p.x)*aim.x+(e.y-p.y)*aim.y < 0) continue;
        const d = Math.hypot(e.x-from.x,e.y-from.y);
        if (d <= distance && reachable(from,e)) { best = e; distance = d; }
      }
      if (!best) break;
      struck.add(best);
      const point = { x:best.x, y:best.y };
      points.push(point);
      if (s.heroId === 'mage' || s.heroId === 'sovereign' || (s.heroId === 'seer' && points.length === 1)) from = point;
      hit(best,power,'BOLT');
    }
    if (!points.length) return;
  } else {
    const ward = spells[3];
    if ('heal' in ward) {
      if (p.hp >= p.maxHp && !('guard' in ward)) return;
      p.hp = Math.min(p.maxHp,p.hp + p.maxHp * ward.heal * potency);
    }
    if ('slow' in ward) {
      for (const e of s.enemies) {
        if (!e.dead && Math.hypot(e.x-p.x,e.y-p.y)<=ward.radius && reachable(p,e))
          e.frostTime = Math.max(e.frostTime ?? 0, ward.slow);
      }
    }
  }
  if ('guard' in spell) p.invuln = Math.max(p.invuln,spell.guard * potency);
  m.mana -= cost;
  m.cooldowns[slot] = spell.cooldown;
  events.push({ type:'spell', slot, x:origin.x, y:origin.y, radius:spell.radius, points });
}
