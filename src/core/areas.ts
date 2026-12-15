import type { LevelId } from './levels';
import { sagaMaps } from './sagaMaps';
import type { Vec } from './types';

export type Zone = 'village' | 'forest' | 'bridge' | 'crypt' | 'temple' | 'lair';

export interface Rect extends Vec {
  w: number;
  h: number;
  kind: 'house' | 'tree' | 'rock' | 'wall' | 'water' | 'pillar';
}

export interface Site extends Vec {
  dialogue?: string;
  kind: 'npc' | 'key' | 'lever' | 'rune' | 'chest' | 'gate' | 'shrine';
  name: string;
}

export interface Area {
  brief?: string;
  zone: Zone;
  name: string;
  start: Vec;
  width: number;
  height: number;
  blocks: readonly Rect[];
  path: readonly Vec[];
  sites: readonly Site[];
  packs: readonly Vec[];
}

// Планы в сотнях пикселей. У препятствий указаны центр и полные размеры.
const p = (x: number, y: number): Vec => ({ x: x * 100, y: y * 100 });
const site = (kind: Site['kind'], name: string, x: number, y: number): Site =>
  ({ kind, name, ...p(x, y) });
const block = (kind: Rect['kind']) => (x: number, y: number, w: number, h: number): Rect =>
  ({ kind, ...p(x, y), w: w * 100, h: h * 100 });

const house = block('house');
const tree = block('tree');
const rock = block('rock');
const wall = block('wall');
const water = block('water');
const pillar = block('pillar');

const village: Area = {
  zone: 'village', name: 'Lantern Village', width: 4800, height: 2600,
  start: p(2, 14),
  sites: [
    site('npc', 'The Lamplighter', 10, 12), site('key', 'Mill Key', 30, 18),
    site('chest', 'Orchard Cache', 17, 3), site('gate', 'Forest Road', 46, 10),
  ],
  path: [
    p(2, 14), p(6, 14), p(10, 12), p(13, 9), p(21, 9), p(22, 12),
    p(22, 16), p(25, 18), p(30, 18), p(34, 16), p(38, 10), p(46, 10),
  ],
  blocks: [
    house(5, 9, 4, 3), tree(8, 4, 2, 2), house(11, 6, 3, 3),
    house(6, 19, 5, 4), tree(11, 22, 2, 3), house(13, 16, 3, 4),
    tree(15, 4, 1, 3), tree(18, 6, 7, 1), tree(21, 4, 1, 3),
    house(18, 13, 4, 4), house(18, 21, 5, 3),
    water(26, 7, 3, 14), water(26, 23, 3, 6), house(31, 13, 4, 4),
    tree(31, 5, 3, 2), house(35, 7, 3, 3), house(35, 21, 4, 4),
    wall(41, 4, 1, 8), wall(41, 17, 1, 10), tree(45, 19, 2, 3),
  ],
  packs: [
    p(7, 12), p(13, 20), p(14, 10), p(19, 2), p(22, 18),
    p(29, 8), p(30, 22), p(34, 14), p(39, 6), p(44, 13),
  ],
};

const forest: Area = {
  zone: 'forest', name: 'Whispering Wood', width: 5000, height: 2800,
  start: p(2, 9),
  sites: [
    site('shrine', 'Root Shrine', 13, 21), site('shrine', 'Canopy Shrine', 31, 6),
    site('chest', 'Hollow Oak', 27, 24), site('gate', 'River Pass', 46, 14),
  ],
  path: [
    p(2, 9), p(6, 11), p(6, 16), p(10, 21), p(13, 21), p(18, 18),
    p(20, 13), p(24, 11), p(27, 6), p(31, 6), p(35, 9), p(38, 14), p(46, 14),
  ],
  blocks: [
    tree(4, 4, 4, 3), tree(10, 11, 4, 10), tree(13, 14, 2, 4),
    tree(3, 21, 4, 5), rock(8, 25, 3, 2), tree(17, 24, 3, 6),
    water(18, 7, 6, 5), water(17, 11, 3, 3), tree(24, 4, 2, 6),
    tree(24, 16, 5, 4), tree(22, 20, 2, 4), tree(26, 21, 6, 2),
    tree(30, 23, 2, 5), rock(29, 13, 3, 4), tree(33, 17, 2, 7),
    tree(35, 3, 5, 4), tree(39, 6, 3, 3), water(39, 23, 5, 4),
    tree(46, 25, 3, 3), rock(45, 4, 3, 2),
  ],
  packs: [
    p(5, 14), p(12, 4), p(10, 19), p(15, 18), p(21, 11), p(20, 24),
    p(26, 9), p(31, 3), p(35, 12), p(35, 22), p(42, 8),
  ],
};

const bridge: Area = {
  zone: 'bridge', name: 'Splitwater Crossing', width: 5200, height: 2600,
  start: p(2, 13),
  sites: [
    site('lever', 'North Sluice', 16, 5), site('lever', 'South Sluice', 37, 21),
    site('chest', 'Ferryman’s Stash', 26, 3), site('gate', 'Burial Steps', 50, 13),
  ],
  path: [
    p(2, 13), p(7, 13), p(10, 8), p(13, 5), p(16, 5), p(20, 5), p(20, 9),
    p(20, 13), p(31, 13), p(33, 21), p(37, 21), p(41, 21), p(46, 13), p(50, 13),
  ],
  blocks: [
    rock(6, 6, 4, 3), tree(6, 20, 3, 5), wall(12, 13, 2, 8),
    water(16, 1.5, 4, 3), water(16, 13, 4, 12), water(16, 24.5, 4, 3),
    water(26, 5, 8, 1), water(22, 2.25, 1, 4.5),
    pillar(24, 10, 2, 2), pillar(28, 10, 2, 2),
    pillar(24, 16, 2, 2), pillar(28, 16, 2, 2), rock(26, 22, 6, 4),
    water(37, 1.5, 5, 3), water(37, 13, 5, 12), water(37, 24.5, 5, 3),
    house(44, 6, 4, 4), wall(42, 13, 1, 7), rock(48, 21, 4, 3),
  ],
  packs: [
    p(8, 10), p(11, 21), p(14, 5), p(20, 16), p(25, 7), p(26, 13),
    p(30, 20), p(33, 5), p(39, 21), p(44, 17), p(47, 10),
  ],
};

const crypt: Area = {
  zone: 'crypt', name: 'The Sunken Vaults', width: 5000, height: 2600,
  start: p(2, 18),
  sites: [
    site('key', 'Ossuary Key', 12, 6), site('lever', 'Vault Seal', 30, 21),
    site('chest', 'Buried Coffers', 4, 3), site('gate', 'Sanctum Door', 46, 13),
  ],
  path: [
    p(2, 18), p(6, 18), p(6, 12), p(12, 12), p(12, 6), p(21, 6),
    p(21, 16), p(25, 16), p(25, 21), p(30, 21), p(34, 21), p(34, 13), p(46, 13),
  ],
  blocks: [
    wall(4, 6, 8, 1), wall(8, 8, 1, 4), wall(8, 18, 1, 8),
    pillar(4, 22, 2, 2), wall(14, 15, 11, 1), wall(17, 2, 1, 4),
    wall(17, 11.5, 1, 7), pillar(13, 20, 2, 2), wall(21, 22, 1, 8),
    wall(26, 10, 8, 1), wall(28, 14, 1, 7), wall(28, 3, 1, 6),
    pillar(32, 6, 2, 2), wall(36, 5, 1, 10), wall(36, 21, 1, 10),
    pillar(42, 4, 2, 2), pillar(46, 22, 2, 2),
  ],
  packs: [
    p(5, 15), p(10, 3), p(14, 11), p(17, 20), p(19, 6), p(23, 14),
    p(25, 23), p(32, 17), p(34, 4), p(37, 13),
  ],
};

const temple: Area = {
  zone: 'temple', name: 'Temple of the Sky', width: 5200, height: 3000,
  start: p(2, 15),
  sites: [
    site('rune', 'Sun', 13, 6), site('rune', 'Moon', 26, 24), site('rune', 'Star', 39, 6),
    site('chest', 'Astronomer’s Reliquary', 26, 3), site('gate', 'Eclipse Arch', 50, 15),
  ],
  path: [
    p(2, 15), p(7, 15), p(10, 9), p(13, 6), p(17, 8), p(20, 15),
    p(22, 21), p(26, 24), p(30, 21), p(32, 15), p(35, 8), p(39, 6),
    p(42, 9), p(45, 15), p(50, 15),
  ],
  blocks: [
    pillar(6, 9, 2, 2), pillar(6, 21, 2, 2), pillar(46, 9, 2, 2), pillar(46, 21, 2, 2),
    wall(13, 2, 9, 1), wall(39, 2, 9, 1),
    water(14, 15, 6, 6), water(38, 15, 6, 6),
    pillar(13, 22, 3, 3), pillar(39, 22, 3, 3),
    wall(26, 6, 10, 1), wall(31, 3, 1, 6),
    pillar(22, 10, 2, 2), pillar(30, 10, 2, 2), pillar(26, 15, 5, 5),
    pillar(18, 22, 2, 2), pillar(34, 22, 2, 2), wall(26, 28, 14, 1),
  ],
  packs: [
    p(8, 12), p(10, 24), p(16, 5), p(19, 17), p(23, 24), p(26, 9),
    p(30, 19), p(34, 12), p(37, 26), p(40, 8), p(44, 18), p(48, 12),
  ],
};

const lair: Area = {
  zone: 'lair', name: 'Heart of the Hollow', width: 5400, height: 3000,
  start: p(2, 20),
  sites: [
    site('shrine', 'Ash Shrine', 15, 9), site('shrine', 'Ember Shrine', 34, 23),
    site('chest', 'Smuggler’s Hoard', 38, 4), site('gate', 'Heartstone', 49, 15),
  ],
  path: [
    p(2, 20), p(7, 20), p(10, 17), p(10, 12), p(15, 9), p(19, 9),
    p(23, 13), p(23, 18), p(28, 23), p(34, 23), p(39, 20), p(43, 15), p(49, 15),
  ],
  blocks: [
    rock(4, 12, 5, 7), rock(8, 6, 5, 4), rock(10, 25, 7, 5),
    rock(15, 16, 5, 6), rock(18, 21, 4, 3), rock(17, 3, 8, 4),
    water(25, 6, 4, 9), water(30, 10, 6, 3), rock(23, 26, 3, 5),
    rock(29, 17, 6, 5), rock(34, 15, 4, 3), rock(33, 27, 8, 3),
    rock(35, 4, 2, 7), rock(39, 8, 6, 2), rock(39, 13, 2, 4),
    rock(42, 25, 4, 6), rock(50, 26, 5, 3), rock(48, 4, 6, 4),
  ],
  packs: [
    p(7, 17), p(12, 10), p(15, 24), p(19, 12), p(21, 6), p(24, 16),
    p(29, 6), p(30, 22), p(36, 19), p(40, 5), p(41, 17), p(44, 10),
  ],
};

const maps: Record<Zone, Area> = { village, forest, bridge, crypt, temple, lair };

// Обочины следуют за поворотами дороги. Оставляем свободными перекрёстки,
// площадки патрулей и арену, чтобы за декорациями не возникало невидимых стен.
function roadside(a: Area): Rect[] {
  const blocks = [...a.blocks];
  const gate = a.sites[a.sites.length-1]!;
  const spacing = a.zone === 'forest' ? 154 : 264;
  for (let i=1; i<a.path.length; i++) {
    const start = a.path[i-1]!, end = a.path[i]!;
    const dx = end.x-start.x, dy = end.y-start.y, len = Math.hypot(dx,dy);
    for (let step=0; step<len; step+=spacing) for (const sign of [-1,1]) {
      const n = Math.abs(Math.sin(i*37+step+sign*21));
      const offset = sign * (160 + 88*n);
      const x = Math.round(start.x + (dx*step-dy*offset)/len);
      const y = Math.round(start.y + (dy*step+dx*offset)/len);
      const kind = a.zone==='temple' ? 'pillar' : a.zone==='lair' ? 'rock' :
        a.zone==='crypt' ? (n>.5?'pillar':'rock') : a.zone==='village' && n>.82 ? 'house' : 'tree';
      const size = kind==='house'?144:kind==='tree'?94:60;
      const r = size/2;
      if (x<r || y<r || x>a.width-r || y>a.height-r ||
          (Math.abs(x-gate.x+300)<600+r && Math.abs(y-gate.y)<600+r) ||
          [...a.sites,...a.packs,a.start].some(v=>Math.max(Math.abs(x-v.x),Math.abs(y-v.y))<r+100) ||
          blocks.some(b=>Math.abs(x-b.x)<b.w/2+r+65 && Math.abs(y-b.y)<b.h/2+r+65)) continue;
      if (a.path.some((v,j)=>{
        if (!j) return false;
        const u=a.path[j-1]!, ax=v.x-u.x, ay=v.y-u.y;
        const f=Math.min(1,Math.max(0,((x-u.x)*ax+(y-u.y)*ay)/(ax*ax+ay*ay)));
        return Math.hypot(x-u.x-f*ax,y-u.y-f*ay)<(r+76)*Math.SQRT2;
      })) continue;
      blocks.push({kind,x,y,w:size,h:size});
    }
  }
  return blocks;
}

for (const map of Object.values(maps)) map.blocks = roadside(map);

// Заслонки на узких протоках исчезают после включения соответствующих лебёдок.
const locks = [wall(17.65,5,.7,4), wall(39.15,21,.7,4)];
const locked = [0,1].map(i => ({ ...bridge, blocks: [...bridge.blocks,...locks.slice(i)] }));
export function terrain(q: {zone: Zone; levelId?: LevelId; used: readonly number[]}): Area {
  const map = area(q.zone, q.levelId);
  if (map !== bridge) return map;
  return locked[!q.used.includes(0) ? 0 : !q.used.includes(1) ? 1 : 2] ?? bridge;
}

export function area(zone: Zone, levelId?: LevelId): Area {
  return (levelId && sagaMaps[levelId]?.find(map => map.zone === zone)) ?? maps[zone];
}

// Пересекаем отрезок с прямоугольниками, расширенными на радиус героя.
// После первого удара остаётся движение вдоль стены, после второго — остановка.
export function constrain(area: Area, from: Vec, to: Vec, radius: number): Vec {
  let x = Math.max(radius, Math.min(area.width - radius, from.x));
  let y = Math.max(radius, Math.min(area.height - radius, from.y));
  let dx = to.x - x;
  let dy = to.y - y;

  for (let pass = 0; pass < 2 && (dx || dy); pass++) {
    let time = 1;
    let stopX = false;
    let edge = 0;
    for (const b of area.blocks) {
      const left = b.x - b.w / 2 - radius;
      const right = b.x + b.w / 2 + radius;
      const top = b.y - b.h / 2 - radius;
      const bottom = b.y + b.h / 2 + radius;
      if (Math.max(x, x + dx) <= left || Math.min(x, x + dx) >= right ||
          Math.max(y, y + dy) <= top || Math.min(y, y + dy) >= bottom) continue;

      const faceX = dx > 0 ? left : right;
      const faceY = dy > 0 ? top : bottom;
      const tx = dx ? (faceX - x) / dx : -Infinity;
      const ty = dy ? (faceY - y) / dy : -Infinity;
      const enter = Math.max(tx, ty);
      if (enter < 0 || enter >= time) continue;
      const exitX = dx ? ((dx > 0 ? right : left) - x) / dx : Infinity;
      const exitY = dy ? ((dy > 0 ? bottom : top) - y) / dy : Infinity;
      if (enter >= Math.min(exitX, exitY)) continue;
      time = enter;
      stopX = tx >= ty;
      edge = stopX ? faceX : faceY;
    }
    x = time < 1 && stopX ? edge : x + dx * time;
    y = time < 1 && !stopX ? edge : y + dy * time;
    dx = stopX ? 0 : to.x - x;
    dy = stopX ? to.y - y : 0;
    if (time === 1) break;
  }
  return {
    x: Math.max(radius, Math.min(area.width - radius, x)),
    y: Math.max(radius, Math.min(area.height - radius, y)),
  };
}
