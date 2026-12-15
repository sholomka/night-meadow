import { MAGIC, SPELLS } from '../config';
import type { Enemy, GameEvent, GameState, Input, Vec } from '../types';
import { terrain } from '../areas';
import { clearPath } from '../navigation';
import { damageEnemy } from './combat';
import { enemyRadius } from './elites';
import { isOnScreen, nearestEnemy } from './weapons';

export function initMagic(s:GameState) {
  const maxMana = MAGIC.mana + MAGIC.perRank * ((s.heroRank ?? 1) - 1);
  s.magic = { mana:maxMana, maxMana, cooldowns:SPELLS.map(() => 0) };
  s.stats.critChance = Math.min(1, s.stats.critChance + MAGIC.crit);
}

export function spellCost(m:NonNullable<GameState['magic']>, slot:number) {
  return Math.ceil(SPELLS[slot]!.cost * (m.efficiency?.[slot] ?? 1));
}

export function updateMagic(s:GameState, input:Input, dt:number, events:GameEvent[]) {
  const m = s.magic, q = s.story, p = s.player, slot = input.spell;
  if (!m || !q) return;
  m.mana = Math.min(m.maxMana, m.mana + dt * MAGIC.regen);
  m.cooldowns.forEach((v,i) => m.cooldowns[i] = Math.max(0, v - dt));
  if (slot === undefined || !Number.isInteger(slot) || m.cooldowns[slot] !== 0) return;
  const spell = SPELLS[slot]!;
  const cost = spellCost(m,slot);
  if (m.mana < cost) return;
  const potency = m.power?.[slot] ?? 1;
  const area = terrain(q), points:Vec[] = [];
  const hit = (e:Enemy, power:number) => damageEnemy(s,e,s.stats.damage * power * potency,events);
  if (slot === 0) {
    const { range, radius, power } = SPELLS[0];
    const target = q.aim ? undefined : nearestEnemy(s);
    const aim = q.aim ?? (target && { x:target.x-p.x, y:target.y-p.y });
    if (!aim) return;
    const angle = Math.atan2(aim.y,aim.x), dx = Math.cos(angle), dy = Math.sin(angle);
    const end = (d:number) => ({x:p.x+d*dx, y:p.y+d*dy});
    // Находим первое препятствие на луче без скольжения вдоль стены.
    let length:number = range;
    if (!clearPath(area,p,end(range))) {
      let lo = 0, hi:number = range;
      while (hi-lo > .5) {
        const mid = (lo+hi)/2;
        if (clearPath(area,p,end(mid))) lo = mid;
        else hi = mid;
      }
      length = lo;
    }
    points.push(end(length));
    p.facing = dx >= 0 ? 1 : -1;
    for (const e of s.enemies) {
      const x = e.x-p.x, y = e.y-p.y, d = x*dx+y*dy;
      if (!e.dead && d >= 0 && d <= length && Math.abs(x*dy-y*dx) <= radius+enemyRadius(e)
          && clearPath(area,p,e)) hit(e,power);
    }
  } else if (slot === 1) {
    const { radius, slow, power } = SPELLS[1];
    for (const e of s.enemies) {
      if (e.dead || Math.hypot(e.x-p.x,e.y-p.y)>radius || !clearPath(area,p,e)) continue;
      e.frostTime = Math.max(e.frostTime ?? 0, slow);
      hit(e,power);
    }
  } else if (slot === 2) {
    const { radius, targets, jump, power } = SPELLS[2];
    const struck = new Set<Enemy>();
    let from:Vec = p;
    while (points.length < targets) {
      let best:Enemy|undefined, distance:number = points.length ? jump : radius;
      for (const e of s.enemies) {
        if (e.dead || struck.has(e) || (!points.length && !isOnScreen(s,e))) continue;
        const d = Math.hypot(e.x-from.x,e.y-from.y);
        if (d <= distance && clearPath(area,from,e)) { best = e; distance = d; }
      }
      if (!best) break;
      struck.add(best);
      from = { x:best.x, y:best.y };
      points.push(from);
      hit(best,power);
    }
    if (!points.length) return;
  } else {
    if (p.hp >= p.maxHp) return;
    p.hp = Math.min(p.maxHp,p.hp + p.maxHp * SPELLS[3].heal * potency);
  }
  m.mana -= cost;
  m.cooldowns[slot] = spell.cooldown;
  events.push({ type:'spell', slot, x:p.x, y:p.y, radius:spell.radius, points });
}
