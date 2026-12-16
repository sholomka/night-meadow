import { constrain, terrain, type Area } from '../areas';
import { ENEMIES, PLAYER_START, STORY } from '../config';
import { clearPath } from '../navigation';
import type { Enemy, GameEvent, GameState, Vec } from '../types';
import { hitPlayer } from './combat';
import { blowFrom } from './death';
import { enemyRadius } from './elites';
import { spawnEnemy } from './spawning';

import { RAIDERS } from '../config';
export { RAIDERS };

export function role(s: GameState, e: Enemy) {
  if (!s.story) return;
  if (e.kind === 'boss') return 'boss';
  if (e.elite || e.id === s.story.guard) return 'miniboss';
  for (const ids of s.story.watches.values()) if (ids[0] === e.id) return 'miniboss';
  switch (e.kind) {
    case 'rotcap': return 'archer';
    case 'ghost': case 'wraith': return 'necromancer';
    case 'golem': case 'iceGolem': return 'summoner';
    case 'lurker': case 'gargoyle': return 'werewolf';
  }
}

type Role = NonNullable<ReturnType<typeof role>>;
interface Cast { targets: Vec[]; remaining: number; duration: number }
type Raider = Enemy & { cast?: Cast; recovery?: number; summons?: number };

export function raiderCast(e: Raider) { return e.cast; }

function targets(s: GameState, e: Enemy, kind: Role, map: Area): Vec[] {
  const { x, y } = s.player;
  const d = Math.hypot(x-e.x, y-e.y) || 1;
  const dx = (x-e.x)/d, dy = (y-e.y)/d;
  if (kind === 'summoner') {
    const point = { x:e.x+dx*RAIDERS.summonDistance, y:e.y+dy*RAIDERS.summonDistance };
    return clearPath(map,e,point,ENEMIES.bat.radius) ? [point] : [];
  }
  if (kind === 'werewolf') return [constrain(map,e,{x,y},enemyRadius(e))];
  const points = [{x,y}];
  if (kind === 'boss') {
    // Лес перекрывает отход, склеп — боковые уклонения, логово — оба направления.
    for (const sign of [-1,1]) {
      const offset = sign * RAIDERS.bossSpacing;
      if (s.story?.zone !== 'crypt') points.push({x:x+dx*offset,y:y+dy*offset});
      if (s.story?.zone !== 'forest') points.push({x:x-dy*offset,y:y+dx*offset});
    }
  }
  return points.filter(point => clearPath(map,e,point));
}

function release(s: GameState, e: Raider, kind: Role, cast: Cast, map: Area, events: GameEvent[]) {
  const point = cast.targets[0]!;
  if (!clearPath(map,e,point)) return;
  if (kind === 'archer') {
    const angle = Math.atan2(point.y-e.y,point.x-e.x);
    s.bossProjectiles.push({x:e.x,y:e.y,vx:Math.cos(angle)*RAIDERS.arrowSpeed,
      vy:Math.sin(angle)*RAIDERS.arrowSpeed,life:STORY.lifetime,
      blow:blowFrom(s,e,'arrow')});
    events.push({type:'bossShot',x:e.x,y:e.y});
    return;
  }
  if (kind === 'summoner') {
    spawnEnemy(s,'bat',point);
    e.summons = (e.summons ?? 0)+1;
    return;
  }
  if (kind === 'werewolf') Object.assign(e,constrain(map,e,point,enemyRadius(e)));
  const {radius, damage} = RAIDERS[kind];
  const p = s.player;
  for (const {x,y} of cast.targets) {
    events.push({type:'bossImpact',x,y,radius});
    if (p.invuln > 0 || Math.hypot(p.x-x,p.y-y) >= radius+PLAYER_START.radius ||
        !clearPath(map,{x,y},p)) continue;
    hitPlayer(s,damage,events,blowFrom(s,e,
      kind === 'necromancer' ? 'curse' : kind === 'werewolf' ? 'pounce' : 'slam'));
    if (!p.hp) return;
  }
}

export function updateRaiders(s: GameState, dt: number, events: GameEvent[]): void {
  if (!s.story || s.phase !== 'playing') return;
  const map = terrain(s.story);
  for (const e of s.enemies as Raider[]) {
    if (e.dead || s.story.patrol.idle.has(e.id)) continue;
    const kind = role(s,e);
    if (!kind || (e.summons ?? 0) >= RAIDERS.summonLimit) continue;
    const spec = RAIDERS[kind];
    const dx = s.player.x-e.x, dy = s.player.y-e.y;
    const d = Math.hypot(dx,dy);
    const visible = d <= spec.range && clearPath(map,e,s.player);
    // Компенсируем обычный шаг преследования во время прицеливания.
    if (visible && d && !e.frostTime && (kind === 'archer' && d < RAIDERS.standoff ||
        kind === 'werewolf' && e.cast)) {
      const factor = kind === 'archer' && d < RAIDERS.retreat ? RAIDERS.retreatFactor : 1;
      const back = ENEMIES[e.kind].speed*dt*factor/d;
      Object.assign(e,constrain(map,e,{x:e.x-dx*back,y:e.y-dy*back},enemyRadius(e)));
    }
    if (e.cast) {
      e.cast.remaining -= dt;
      if (e.cast.remaining > 0) continue;
      release(s,e,kind,e.cast,map,events);
      e.cast = undefined;
      e.recovery = spec.reload;
      if (!s.player.hp) return;
    } else {
      e.recovery = Math.max(0,(e.recovery ?? 0)-dt);
      if (!visible || e.recovery) continue;
      const points = targets(s,e,kind,map);
      if (points.length) e.cast = {targets:points,remaining:spec.windup,duration:spec.windup};
    }
  }
}
