import { clearPath } from './navigation';
import { area, terrain, constrain, type Site, type Zone } from './areas';
import { HAMLET, BALANCE, nextXpRequirement, PLAYER_START, STORY } from './config';
import { starsFor, type LevelId } from './levels';
import type { GameEvent, GameState, Input, Vec } from './types';
import { availableUpgrades, rollUpgradeChoices, UPGRADES, type UpgradeId } from './upgrades';
import { summonBoss } from './systems/boss';
import { updatePlayer } from './systems/movement';
import { createPatrol, updatePatrol, type Patrol } from './systems/patrol';
import { spawnEnemy } from './systems/spawning';

const chapters: Partial<Record<LevelId, readonly [Zone, Zone]>> = {
  'meadow-1': ['village', 'forest'], 'meadow-2': ['bridge', 'crypt'], 'meadow-3': ['temple', 'lair'],
};
export function journey(id: LevelId) { return chapters[id]; }

interface VillageRewards { tempered?: boolean; charm?: boolean }
export interface Checkpoint extends VillageRewards { skills: UpgradeId[]; level: number; xp: number }
export interface Story extends VillageRewards {
  aim?: Vec;
  zone: Zone;
  used: number[];
  patrol: Patrol;
  watches: Map<number, number[]>;
  guard?: number;
  defeated: boolean;
  skills: UpgradeId[];
  dash: number;
  cooldown: number;
  direction: Vec;
  elapsed: number;
}

function enter(s: GameState, zone: Zone, skills: UpgradeId[]): void {
  const a = area(zone);
  s.story = { zone, used: [], skills, watches: new Map(), patrol: createPatrol(), defeated: false, elapsed: 0,
    cooldown: 0, dash: 0, direction: { x: 1, y: 0 } };
  s.player.x = a.start.x;
  s.player.y = a.start.y;
  s.objective = { type: 'boss', current: 0, target: a.sites.filter(site => site.kind !== 'chest').length };
  s.enemies = []; s.projectiles = []; s.bossProjectiles = []; s.chests = []; s.gems = [];
  s.bossSpawnIndex = 0;
  s.fireRing = undefined;
  s.player.hp = s.player.maxHp;
}

export function startStory(s: GameState, checkpoint?: Checkpoint): void {
  const pair = journey(s.levelId)!;
  s.adventure = undefined;
  const skills: UpgradeId[] = [];
  if (checkpoint && Array.isArray(checkpoint.skills) && Number.isInteger(checkpoint.level)
    && checkpoint.level > 0 && checkpoint.level <= checkpoint.skills.length + 1
    && checkpoint.skills.length <= 64 && Number.isFinite(checkpoint.xp)) {
    for (const id of checkpoint.skills) {
      if (!availableUpgrades(s).includes(id)) continue;
      UPGRADES[id].apply(s);
      s.upgradeLevels[id] = (s.upgradeLevels[id] ?? 0) + 1;
      skills.push(id);
    }
    while (s.player.level < Math.min(checkpoint.level, skills.length + 1)) {
      s.player.level++;
      s.player.xpToNext = nextXpRequirement(s.player.xpToNext);
    }
    s.player.xp = Math.max(0, Math.min(checkpoint.xp, s.player.xpToNext - 1));
    if (pair[0] === 'village') {
      if (checkpoint.tempered === true) s.stats.damage += HAMLET.damage;
      if (checkpoint.charm === true) s.player.maxHp += HAMLET.vitality;
    }
    enter(s, pair[1], skills);
  } else enter(s, pair[0], skills);
}

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export function nextSite(q: Story): Site {
  const sites = area(q.zone).sites;
  return sites.find((site, i) => site.kind !== 'chest' && !q.used.includes(i)) ?? sites[sites.length - 1]!;
}

export function nearby(s: GameState, q: Story): Site | undefined {
  const sites = area(q.zone).sites;
  let best: Site | undefined;
  for (const [i, site] of sites.entries()) {
    if (q.used.includes(i) || distance(s.player, site) > STORY.reach || !clearPath(terrain(q),s.player,site)) continue;
    if (!best || distance(s.player, site) < distance(s.player, best)) best = site;
  }
  return best;
}

export const verbs = { npc: 'Talk to', shrine: 'Cleanse', chest: 'Open', gate: 'Enter',
  key: 'Take', lever: 'Pull', rune: 'Touch' };

export function traps(q: Story) {
  if (q.zone !== 'crypt' || q.used.includes(1)) return [];
  return area(q.zone).path.slice(1,-1).map((point, i) => ({
    ...point, remaining: STORY.trapPeriod - (q.elapsed + i) % STORY.trapPeriod,
  }));
}

export function storyStep(s: GameState, q: Story, input: Input, dt: number, events: GameEvent[]): void {
  const a = terrain(q), p = s.player, from = { x: p.x, y: p.y };
  q.cooldown = Math.max(0, q.cooldown - dt);
  if (input.dash && !q.cooldown) {
    const length = Math.hypot(input.moveX, input.moveY);
    q.direction = length ? { x: input.moveX / length, y: input.moveY / length } : { x: p.facing, y: 0 };
    q.dash = STORY.dashDuration;
    q.cooldown = STORY.dashCooldown;
    p.invuln = Math.max(p.invuln, q.dash + dt);
  }
  updatePlayer(s, input, dt);
  if (q.dash > 0) {
    const step = Math.min(q.dash, dt) * STORY.dashSpeed;
    p.x = from.x + q.direction.x * step;
    p.y = from.y + q.direction.y * step;
    q.dash = Math.max(0, q.dash - dt);
  }
  const pos = constrain(a, from, p, PLAYER_START.radius);
  p.x = pos.x; p.y = pos.y;
  for (const t of traps(q)) if (t.remaining <= dt && distance(t,p) < STORY.trapRadius && !p.invuln) {
    p.hp = Math.max(0, p.hp - STORY.trapDamage);
    p.invuln = BALANCE.contactInvuln;
    events.push({ type: 'playerHit', amount: STORY.trapDamage });
    if (!p.hp) { s.phase = 'dead'; events.push({type:'gameOver'}); return; }
  }
  q.elapsed += dt;
  const id = s.nextId;
  updatePatrol(s, q.patrol, a, dt, events);
  for (const e of s.enemies) if (e.id >= id) e.hp = e.maxHp = Math.ceil(e.hp * STORY.campHp);
  for (const [i,site] of a.sites.entries()) {
    if (site.kind === 'gate' || site.kind === 'npc' || site.kind === 'rune' ||
      q.watches.has(i) || distance(site,p) > STORY.alert) continue;
    const ids = STORY.watch[q.zone].map((kind,j) => {
      const e = spawnEnemy(s,kind,{x:site.x+(j-1)*52,y:site.y+46});
      e.hp = e.maxHp = Math.ceil(e.hp * (j===0 ? STORY.sentryHp : STORY.campHp));
      return e.id;
    });
    q.watches.set(i,ids);
  }
  for (const [i,ids] of q.watches) {
    const captain = s.enemies.find(e => e.id === ids[0]);
    if (!captain || distance(captain,p)>STORY.sight || !clearPath(a,captain,p)) continue;
    captain.shotTimer = (captain.shotTimer ?? STORY.windup) - dt;
    if (captain.shotTimer > 0) continue;
    captain.shotTimer = STORY.reload;
    const aim = Math.atan2(p.y-captain.y,p.x-captain.x);
    for (const offset of a.sites[i]!.kind==='shrine' ? STORY.fan : [0]) {
      s.bossProjectiles.push({x:captain.x,y:captain.y,life:STORY.lifetime,
        vx:Math.cos(aim+offset)*STORY.bolt,vy:Math.sin(aim+offset)*STORY.bolt});
    }
  }
}

function gatekeeper(s: GameState, q: Story, gate: Site, events: GameEvent[]) {
  if (q.zone === 'bridge') {
    const troll = spawnEnemy(s, 'golem', { x:gate.x, y:gate.y });
    troll.elite = true;
    troll.hp = troll.maxHp = STORY.bridgeHp;
    q.guard = troll.id;
    events.push({type:'dialogue', text:'The Toll Keeper bars the crossing!'});
  } else {
    summonBoss(s, events, gate);
    const boss = s.enemies[s.enemies.length - 1]!;
    boss.hp = boss.maxHp = Math.round(boss.hp * STORY.bossScale);
    q.guard = boss.id;
  }
}

export function updateStory(s: GameState, q: Story, input: Input, events: GameEvent[]): void {
  const a = terrain(q), pair = journey(s.levelId)!;
  const target = nextSite(q);
  const say = (text: string) => events.push({type:'dialogue', text});
  if (q.guard !== undefined && !s.enemies.some(e => e.id === q.guard && !e.dead)) {
    q.defeated = true;
    q.guard = undefined;
    say('The way is clear. Enter ' + target.name + '.');
  }
  if (target.kind === 'gate' && (q.zone === pair[1] || q.zone === 'bridge') && !q.defeated
    && q.guard === undefined && distance(target,s.player) <= STORY.arena) {
    gatekeeper(s, q, target, events);
    return;
  }
  if (!input.interact) return;
  const site = nearby(s, q);
  if (!site) return;
  const index = a.sites.indexOf(site);
  if (s.enemies.some(e => q.watches.get(index)?.includes(e.id))) {
    say('Defeat the sentries to secure ' + site.name + '.');
    return;
  }
  if (site.kind === 'chest') {
    q.used.push(index);
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + s.player.maxHp * STORY.heal);
    events.push({ type: 'chestOpened', reward: 'heal', x: site.x, y: site.y });
    return;
  }
  if (site !== target) {
    if (site.kind === 'rune') {
      q.used = q.used.filter(i => a.sites[i]!.kind !== 'rune');
      s.objective.current = 0;
      say('The stones go dark. Read the sky from dawn to night.');
    } else say('Locked · ' + verbs[target.kind] + ' ' + target.name + ' first.');
    return;
  }
  if (site.kind === 'gate') {
    if (q.guard !== undefined) { say('Defeat the guardian first.'); return; }
    if (q.zone === pair[0]) {
      enter(s, pair[1], q.skills);
      if (s.story) {
        s.story.tempered = q.tempered;
        s.story.charm = q.charm;
      }
      events.push({ type: 'passage' });
    } else {
      s.objective.current = s.objective.target;
      s.phase = 'won';
      events.push({ type:'victory' }, { type:'levelComplete', levelId:s.levelId,
        stars:starsFor(s.player.hp,s.player.maxHp) });
    }
    return;
  }
  if (site.kind === 'shrine' && s.enemies.some(e => distance(e,site) < STORY.guardRange)) {
    say('Clear the creatures guarding this shrine.');
    return;
  }
  q.used.push(index);
  s.objective.current++;
  if (site.kind === 'npc') {
    say('“The stag took the road. Find the key, then break its two curses in the woods.”');
    return;
  }
  if (site.kind === 'rune' && nextSite(q).kind === 'rune') { say(site.name + ' awakens.'); return; }
  events.push({type:'waypoint', index:s.objective.current});
  s.upgradeChoices = rollUpgradeChoices(s);
  if (s.upgradeChoices.length) s.phase = 'levelUp';
}
