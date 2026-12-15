import type { GameState, Vec } from '../../core/types';
import type { Shape } from './geometry';

import { sagaObstacle, sagaScatter, storySetting } from './saga-land';

export type Emit = (shape: Shape, color: number, x: number, y: number, z: number,
  rx: number, ry: number, rz: number, yaw?: number, pitch?: number, roll?: number, glow?: number) => void;
import type { Area, Zone, Site, Rect } from '../../core/areas';

const colors = {
  village: { stone: 0x605766, trim: 0xb18a68, road: 0x624739, light: 0xffb54b, leaf: 0x668751 },
  forest:  { stone: 0x435361, trim: 0x779578, road: 0x73563f, light: 0x6fffcb, leaf: 0x30886b },
  bridge:  { stone: 0x505872, trim: 0x98a6bb, road: 0x795044, light: 0xff9842, leaf: 0x559483 },
  crypt:   { stone: 0x39354c, trim: 0x756987, road: 0x51485e, light: 0x6ff7ff, leaf: 0x589390 },
  temple:  { stone: 0x847787, trim: 0xffc465, road: 0x956884, light: 0xffdc86, leaf: 0xc681bc },
  lair:    { stone: 0x372535, trim: 0x965056, road: 0x683339, light: 0xff5020, leaf: 0xd95329 },
};
type Palette = typeof colors.village;
const iron = 0x272235, wood = 0x593638, gold = 0xe7a446, ivory = 0xffedb5;
const sides = [-1, 1];

function noise(x: number, z: number) {
  const n = Math.sin(x * 13.41 + z * 71.9) * 43758.54;
  return n - Math.floor(n);
}

function flame(e: Emit, p: Palette, x: number, y: number, z: number, time: number) {
  const flicker = Math.sin(time * 6 + x + z);
  e('drum', iron, x, y, z, 8, 3, 8);
  e('drum', gold, x, y + 3, z, 9, 1, 9);
  e('gem', p.light, x, y + 11, z, 6, 11 + flicker * 2, 6, time, 0, flicker * .16, 1);
  e('cone', ivory, x, y + 9, z + 4, 3, 6, 3, 0, 0, 0, 1);
}

const clay = [0x863e36, 0x984737, 0xa65740, 0x76343a];
const slate = [0x39435b, 0x47546c, 0x536378, 0x34394d];

function cottage(e: Emit, x: number, z: number, w: number, d: number, t: number, scale: number) {
  const tiles = noise(x,z) > .5 ? clay : slate;
  const front = z + d;
  e('box', 0xb58d72, x, 27, z, w, 23, d);
  e('box', 0x49404a, x, 7, z, w+1, 4, d+1);
  e('box', wood, x, 48, z, w + 2, 3, d + 2);
  e('box', wood, x, 20, front, w * .17, 18, 2);
  e('box', 0x885036, x, 19, front + 2, w * .13, 15, 1);
  e('orb', gold, x + w * .09, 18, front + 4, 1.8, 1.8, 1.8);
  const rise = Math.min(42, d * .83);
  const pitch = Math.atan2(rise * scale, d);
  const slope = Math.hypot(d, rise * scale);
  const rows = Math.min(6, Math.ceil(d/30)), cols = Math.min(10, Math.ceil(w/24));
  const pane = Math.min(22,w*.17);
  for (const sign of sides) {
    const u = x + w * .58 * sign;
    e('box', wood, x + sign * (w - 2), 26, front, 3, 23, 3);
    e('box', wood, u, 27, front, pane+4, 13, 2);
    e('box', 0xffaa44, u, 27, front + 2, pane, 10, 1, 0, 0, 0, .94);
    e('box', wood, u, 27, front + 3, 1, 10, 1);
    e('box', wood, u, 27, front + 3, pane, 1, 1);
    e('box', wood, u, 14, front+3, pane+6, 2, 4);
    e('box', wood, x+sign*w*.31, 26, front, 3, 22, 3);
    e('box', iron, x, 50 + rise / 2, z + sign * d / 2, w + 5, 4, slope/2 + 5, 0, sign * pitch);
    // У края ската неполные плитки замыкают каждый второй ряд.
    for (let row=0; row<rows; row++) {
      const offset = (row%2)*.5, f = (row+.5)/rows;
      for (let col=0; col<cols+offset; col++) {
        const a = Math.max(0,col-offset), b = Math.min(cols,col+1-offset);
        const n = noise(x+col,z+sign*(row+1));
        e('box', tiles[Math.floor(n*tiles.length)]!, x+(w+4)*((a+b)/cols-1),
          55+rise*(1-f)+n, z+sign*d*f, (w+4)*(b-a)/cols*.978, 1.8, slope*.49/rows,
          0, sign*(pitch+.045*scale));
      }
    }
    if (w>=100 && d>=90) {
      const dx = x+sign*w*.44, dz = z+d*.72;
      e('box', wood, dx, 78, dz-19, 20, 17, 19);
      e('box', 0xffad52, dx, 83, dz, 13, 9, 1, 0, 0, 0, .85);
      e('box', iron, dx, 83, dz+1, 1.5, 10, 1);
      for (const side of sides)
        e('box', tiles[3]!, dx+side*12, 96, dz-20, Math.hypot(12,10*scale), 3, 26,
          0, 0, -side*Math.atan2(10*scale,12));
      e('foliage', 0x405636, x+sign*w*.84, 10, front+2, 18, 13, 6);
    }
  }
  e('box', wood, x, 54 + rise, z, w + 7, 6, 6);
  const chimney = x + w * .62;
  e('box', 0x635360, chimney, 58 + rise / 2, z, 7, 16 + rise / 2, 7);
  e('box', iron, chimney, 74 + rise, z, 9, 3, 9);
  for (let i=0; i<3; i++)
    e('box', 0x916858, chimney, 58+rise+i*5, z, 7.5, 1.8, 7.5);
  for (let i = 0; i < 3; i++) {
    const f = (t * .27 + i / 3 + noise(x,z)) % 1;
    const r = 9 * Math.sin(f * Math.PI) + .1;
    e('rock', 0x888198, chimney + f * 24, 78 + rise + f * 36, z, r, r * .8, r);
  }
}

function obstacle(e: Emit, b: Rect, zone: Zone, t: number, scale: number) {
  const { x, y: z } = b, w = b.w / 2, d = b.h / 2, p = colors[zone];
  const n = noise(x,z);
  switch (b.kind) {
    case 'house':
      cottage(e,x,z,w,d,t,scale);
      break;
    case 'tree': {
      const h = 63 + 32 * n;
      e('timber', wood, x, h * .33, z, w * .26, h * .35, d * .26);
      for (const sign of sides) {
        e('timber', wood, x + sign * w * .25, h * .43, z, 4, w * .43, 4, 0, 0, -sign * .83);
        e('rock', 0x284943, x + sign * w * .54, 6, z, w * .48, 9, d * .75);
      }
      if (zone === 'forest' || zone === 'bridge') {
        for (let i = 0; i < 3; i++) {
          const r = 1.12 - i * .21;
          const shade = [0x193e40,0x236052,p.leaf][i]!;
          const top = h * (.59 + i * .23);
          // Смещение кроны общее для отражения, силуэта и карты теней.
          const sway = Math.sin(t*1.35+x*.016+z*.009) * (i+1)*1.3;
          e('cone', shade, x+sway, top, z, w*r, h*.32, d*r, n+i);
          for (let j=0;j<6;j++) {
            const variation = noise(x+j,z+i);
            const angle = j*1.047 + n*4 + i + variation*.37;
            e('foliage',j%3 ? shade : p.leaf,x+sway+Math.sin(angle)*w*r*.55,top-h*(.1+variation*.12),z+Math.cos(angle)*d*r*.55,
              w*r*.37,h*(.12+variation*.09),d*r*.45,angle,.12,.1);
          }
        }
      } else {
        // Несколько крон вдоль длинной стороны рощи, без разворота вытянутых веток поперёк пути.
        const nx = Math.ceil(w/120), nz = Math.ceil(d/120);
        const rx = w/nx, rz = d/nz;
        for (let i=0; i<nx; i++) for (let j=0; j<nz; j++) {
          const u = x-w+(2*i+1)*rx, v = z-d+(2*j+1)*rz;
          const height = h*(.82+.18*noise(u,v));
          e('rock', 0x203e36, u, height*.67, v, rx*.93, height*.33, rz*.93);
          for (let k=0; k<7; k++) {
            const f = noise(u+k,v), a = k*2.4+n*5, reach = Math.sqrt(k/6)*.58;
            const size = .56-reach*.36+f*.08;
            e('foliage', k<2 ? p.leaf : f>.5 ? 0x416b46 : 0x305847,
              u+Math.cos(a)*rx*reach, height*(1-reach*.55+f*.1), v+Math.sin(a)*rz*reach,
              rx*size, height*(.24+f*.1), rz*size, f*6, .1*Math.cos(a), .1*Math.sin(a));
          }
        }
      }
      break;
    }
    case 'rock':
      e('rock', p.trim, x - .22*w, 8, z, .7*w, 16 + 17*n, .92*d, 0, .14, .2);
      e('rock', p.stone, x + .49*w, 6, z + d*.15, .55*w, 16, .69*d);
      if (zone === 'lair' || zone === 'crypt')
        e('gem', p.light, x + .28*w, 22, z, 5, 17, 6, t*.2, 0, -.32, .78);
      break;
    case 'pillar':
      e('drum', p.stone, x, 37, z, w*.72, 32, d*.72);
      for (const y of [10,62]) e('drum', p.trim, x, y, z, w*.85, 3, d*.85);
      e('box', p.stone, x, 69, z, w, 4, d);
      if (zone === 'temple') e('gem', p.light, x, 89 + Math.sin(t+x)*3, z, 9, 15, 9, t, 0, 0, .85);
      else flame(e,p,x,74,z,t);
      break;
    case 'wall': {
      e('box', p.stone, x, 21, z, w, 17, d);
      e('box', p.trim, x, 36, z, w+1, 2, d+1);
      const horizontal = w >= d;
      const count = Math.min(16, Math.ceil(Math.max(w,d)/22));
      for (let i=0; i<count; i++) {
        const f = (2*i+1)/count - 1;
        const u = horizontal ? x+w*f : x, v = horizontal ? z : z+d*f;
        e('box', i%2 ? p.stone : p.trim, u, 41, v, horizontal ? .96*w/count : w, 3, horizontal ? d : .96*d/count);
        if (zone === 'lair') e('cone', 0x201c2b, u, 53, v, 9, 15+8*Math.sin(i), 9, 0, 0, .17);
        if (zone === 'temple' && i%3 === 0) e('gem', gold, u, 45, v, 8, 12, 8);
        if (zone === 'crypt' && i%3 === 0) {
          e('box', iron, u, 53, v, 4, 14, 4);
          e('box', iron, u, 57, v, 11, 3, 3);
        }
      }
      break;
    }
  }
}

function landmark(e: Emit, site: Site, used: boolean, p: Palette, t: number) {
  const { x, y: z } = site;
  const pulse = Math.sin(t*2.7 + x);
  const light = used ? 0x517672 : p.light, glow = used ? .1 : .95;
  e('drum', iron, x, 1, z, 27, 1, 27);
  e('drum', light, x, 2, z, 24, .6, 24, 0, 0, 0, glow);
  e('drum', p.stone, x, 2.7, z, 21, .5, 21);
  switch (site.kind) {
    case 'gate':
      for (const sign of sides) {
        const u = x + sign*40;
        e('box', p.stone, u, 36, z, 9, 36, 11);
        for (const y of [6,66]) e('box', p.trim, u, y, z, 12, 5, 14);
        flame(e,p,u,72,z,t);
        e('gem', used ? 0x49ffb8 : 0xff6742, u, 39, z+11, 5, 11, 4, 0, 0, 0, .9);
      }
      if (!used) {
        for (let i=-3; i<=3; i++) {
          e('box', iron, x+i*9, 29, z, 2, 29, 3);
          e('cone', gold, x+i*9, 62, z, 4, 7, 4);
        }
        for (const y of [13,48]) e('box', iron, x, y, z, 32, 3, 4);
        e('gem', gold, x, 31, z+5, 13, 17, 5);
        e('gem', 0xff4728, x, 31, z+9, 7, 10, 4, 0, 0, 0, .9);
      }
      break;
    case 'npc':
      e('cone', 0x274275, x, 20, z, 14, 19, 11);
      e('drum', gold, x, 20, z, 8, 2, 7);
      e('orb', 0x426eb2, x, 34, z-1, 11, 12, 10);
      e('orb', iron, x, 33, z+5, 8, 8, 6);
      for (const sign of sides) {
        e('orb', ivory, x+sign*3, 34, z+11, 1.4, 2, 1, 0, 0, 0, .9);
        e('orb', 0x426eb2, x+sign*9, 22, z, 4, 8, 5, 0, 0, sign*.32);
      }
      e('timber', wood, x+14, 23, z+4, 2, 22, 2);
      e('gem', light, x+14, 47, z+4, 4, 7, 4, t, 0, 0, glow);
      if (!used) {
        e('gem', gold, x, 55+pulse*2, z, 3, 3, 3, t, 0, 0, 1);
        e('box', gold, x, 67+pulse*2, z, 2, 6, 2, 0, 0, 0, 1);
      }
      break;
    case 'key':
      if (!used) {
        const y = 28+pulse*4;
        for (let i=0; i<8; i++) {
          const a = i*Math.PI/4;
          e('box', gold, x+8*Math.cos(a), y+12+8*Math.sin(a), z, 2, 4, 2, 0, 0, a, .84);
        }
        e('box', gold, x, y-6, z, 2, 12, 2, 0, 0, 0, .84);
        for (const h of [10,16]) e('box', gold, x+4, y-h, z, 4, 2, 2, 0, 0, 0, .84);
      }
      break;
    case 'lever': {
      const sign = used ? 1 : -1;
      e('box', iron, x, 7, z, 15, 5, 9);
      e('drum', gold, x, 13, z, 7, 6, 7, 0, Math.PI/2);
      e('box', wood, x+sign*7, 23, z, 2, 13, 2, 0, 0, -sign*.61);
      e('orb', light, x+sign*14, 33, z, 6, 6, 6, 0, 0, 0, glow);
      break;
    }
    case 'chest':
      e('box', 0x98482c, x, 11, z, 17, 8, 11);
      e('box', iron, x, 19, z, 15, 1, 9);
      e('box', wood, x, used ? 29 : 23, used ? z-11 : z, 17, 4, 11, 0, used ? 1.57 : 0);
      for (const sign of sides) {
        e('box', gold, x+sign*12, 11, z, 2, 8, 12);
        e('box', gold, x+sign*12, used ? 29 : 23, used ? z-11 : z, 2, 4.5, 11.5, 0, used ? 1.57 : 0);
        e('orb', ivory, x+sign*12, 14, z+12, 1, 1, 1);
      }
      e('box', gold, x, 17, z+11, 5, 5, 2);
      e('drum', iron, x, 17, z+13, 1.8, 1, 1.8, 0, Math.PI/2);
      if (!used) e('gem', light, x, 34+pulse*3, z, 5, 8, 5, t, 0, 0, glow);
      break;
    case 'shrine':
      e('drum', p.trim, x, 6, z, 16, 3, 16);
      e('drum', p.stone, x, 16, z, 11, 8, 11);
      e('drum', gold, x, 25, z, 17, 2, 17);
      for (const sign of sides) flame(e,p,x+sign*21,5,z+8,t);
      e('gem', light, x, used ? 30 : 49+pulse*4, z, 10, 17, 10, used ? 0 : t, 0, 0, glow);
      break;
    case 'rune':
      for (let i=0; i<6; i++) {
        const a = i*Math.PI/3 + (used ? 0 : t*.45);
        e('box', light, x+9*Math.sin(a), 4, z+9*Math.cos(a), 10, .7, 1.3, a+.52, 0, 0, glow);
      }
      break;
  }
  if (!used) for (let i=0; i<5; i++) {
    const a = i*2.4+t*.6;
    e('gem', light, x+23*Math.sin(a), 5+((i*7+t*11)%34), z+23*Math.cos(a), 1.2, 2, 1.2, a, 0, 0, .9);
  }
}

// При взгляде сверху единица высоты закрывает примерно 0,9 единицы глубины.
// Сохраняем основание и уменьшаем только высоту перед героями и точками интереса.
function clearance(s: GameState, sites: readonly Site[], x: number, z: number, w: number, d: number) {
  let scale = 1;
  function check(v: Vec) {
    const gap = z - d - v.y;
    if (v.y > z+d+22 || gap > 160) return;
    const side = (Math.abs(v.x-x) - w - 24)/26;
    scale = Math.min(scale, Math.max(.07, side, gap/160));
  }
  check(s.player);
  for (const enemy of s.enemies) if (!enemy.dead) check(enemy);
  for (const site of sites) check(site);
  return scale;
}

export function storyLand(emit: Emit, s: GameState, a: Area, used: readonly number[],
  halfWidth: number, halfDepth: number): void {
  const { x: cx, y: cz } = s.player, t = s.time;
  const setting = storySetting(s,a.zone), p = setting ?? colors[a.zone];
  const left = cx-halfWidth-24, right = cx+halfWidth+24;
  const far = cz-halfDepth-24, near = cz+halfDepth+12;
  const visible = (x: number, z: number, w: number, d: number, height = 0) =>
    x+w >= left && x-w <= right && z+d >= far && z-d <= near+height;
  let remaining = 1500;
  const e: Emit = (shape,c,x,h,z,w,r,d,yaw,pitch,roll,glow) => {
    if (remaining <= 0) return;
    remaining--;
    emit(shape,c,x,h,z,w,r,d,yaw,pitch,roll,glow);
  };
  a.sites.forEach((site,i) => {
    const unlocked = s.story && site.kind==='gate' && (s.story?.defeated ||
      ((a.zone==='village' || a.zone==='temple') && a.sites.every((v,j)=>v.kind==='gate'||v.kind==='chest'||used.includes(j))));
    if (visible(site.x, site.y, 54, 28, 91)) landmark(e,site,!!unlocked || used.includes(i),p,t);
  });

  // Основания всех видимых препятствий важнее декора.
  const blocks = a.blocks.filter(b => visible(b.x,b.y,b.w/2+8,b.h/2+8,b.kind === 'water' ? 0 : 155));
  for (const b of blocks) {
    const water = b.kind === 'water';
    if (!setting && b.kind==='tree') {
      e('rock',p.leaf,b.x,1,b.y,b.w*.51,4,b.h*.48);
      continue;
    }
    e('box', water ? 0x18546c : p.stone, b.x, water ? .8 : 2, b.y, b.w/2, water ? .75 : 2, b.h/2);
  }

  if (setting && visible(a.start.x,a.start.y,86,86)) {
    const {x,y:z}=a.start;
    e('drum',p.trim,x,.9,z,77,.8,77);
    e('drum',p.stone,x,1.8,z,73,.8,73);
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8;
      e('box',i%4?p.trim:p.light,x+Math.cos(angle)*63,2.7,z+Math.sin(angle)*63,
        i%4?3:9,.3,2,-angle,0,0,i%4?0:.65);
    }
  }
  const outside = ['forest','village','bridge'].includes(a.zone);
  for (const sign of sides) {
    const x = sign < 0 ? -8 : a.width+8, z = sign < 0 ? -8 : a.height+8;
    if (visible(x,a.height/2,8,a.height/2,20))
      e('box', outside ? wood : p.stone, x, 9, a.height/2, 8, 9, a.height/2);
    if (visible(a.width/2,z,a.width/2,8,20))
      e('box', outside ? wood : p.stone, a.width/2, 9, z, a.width/2+16, 9, 8);
  }

  // Полотно непрерывно на поворотах, настил и брусчатка идут вдоль каждого отрезка.
  for (let i=1; i<a.path.length; i++) {
    const from = a.path[i-1]!, to = a.path[i]!;
    const dx = to.x-from.x, dz = to.y-from.y;
    const x = from.x+dx/2, z = from.y+dz/2, len = Math.hypot(dx,dz);
    if (!len || !visible(x,z,Math.abs(dx)/2+48,Math.abs(dz)/2+48)) continue;
    const angle = Math.atan2(dx,dz);
    e('box', p.road, x, .25, z, 42, .25, len/2, angle);
    e('drum', p.road, to.x, .3, to.y, 42, .25, 42);
    const dirt = !setting && (a.zone==='village' || a.zone==='forest');
    if (!dirt) for (const side of sides)
      e('box', !setting && a.zone === 'temple' ? gold : p.trim, x+side*dz/len*39, .6, z-side*dx/len*39, 2, .15, len/2, angle);
    const bridge = setting ? setting.kind==='town' || setting.kind==='mine' : a.zone==='bridge';
    if (setting?.kind==='mine') for (const side of sides)
      e('box',iron,x+side*dz/len*21,1.1,z-side*dx/len*21,2,.25,len/2,angle);
    const count = Math.ceil(len/(bridge ? 16 : 29));
    for (let j=0; j<count && remaining>(dirt ? 800 : 350); j++) {
      const f = (j+.5)/count, u = from.x+dx*f, v = from.y+dz*f;
      if (!visible(u,v,48,48)) continue;
      const n = noise(u,v), shift = bridge ? 0 : (n-.5)*36;
      if (dirt) {
        for (const side of sides) {
          const f = noise(u+side,v), track = side*(15+f*7), edge = side*(39+f*5);
          e('rock', f>.6 ? 0x967359 : 0x80604e, u+dz/len*track,.62,v-dx/len*track,
            10+n*6,.45,len/count*.49,angle+(f-.5)*.4);
          e('rock', f>.7 ? 0x52583e : 0x715342, u+dz/len*edge,.44,v-dx/len*edge,
            5+f*6,.55,13+n*8,angle);
        }
        if (n>.42) e('rock',p.trim,u,.75,v,3+n*5,.7,4,angle+n);
        continue;
      }
      const shade = setting ? (bridge ? (n>.5 ? wood : p.trim) : p.stone)
        : bridge ? (n>.5 ? 0xb47c55 : 0x996449) : outside ? 0xb48b62 : p.stone;
      if (setting?.kind==='throne') {
        if (j%3===1) e('box',gold,u,1,v,6,.2,6,angle+.785);
        continue;
      }
      e('box', shade,
        u+dz/len*shift,.65,v-dx/len*shift,bridge ? 36 : 8+n*10,.3,len/count*.44,angle);
    }
  }

  for (const b of blocks) {
    if (!remaining) return;
    if (b.kind === 'water') continue;
    const scale = clearance(s,a.sites,b.x,b.y,b.w/2,b.h/2);
    const local: Emit = (shape,c,x,h,z,w,r,d,yaw,pitch,roll,glow) =>
      e(shape,c,x,4+(h-4)*scale,z,w,r*scale,d,yaw,pitch,roll,glow);
    if (scale <= .13) continue;
    if (setting) sagaObstacle(local,b,setting,t,noise(b.x,b.y));
    else obstacle(local,b,a.zone,t,scale);
  }

  for (const b of blocks) {
    if (b.kind !== 'water') continue;
    const x0 = b.x-b.w/2, z0 = b.y-b.h/2;
    // Камыш и галька только вдоль видимого берега, без сплошной рамки.
    for (const side of sides) for (const vertical of [true,false]) {
      const length = vertical ? b.h : b.w;
      const start = vertical ? far-z0 : left-x0;
      const end = vertical ? near-z0 : right-x0;
      for (let i=Math.max(0,Math.floor(start/52)); i*52<Math.min(end,length) && remaining>220; i++) {
        const f = noise(b.x+i*side,b.y+Number(vertical));
        const along = i*52+12+f*28;
        if (along>length-8) continue;
        const x = vertical ? b.x+side*(b.w/2-5) : x0+along;
        const z = vertical ? z0+along : b.y+side*(b.h/2-5);
        if (!visible(x,z,15,15,24)) continue;
        e('rock',p.stone,x,1,z,6+f*6,3+f*4,7,f*6);
        if (setting && s.chapterId!=='marsh') {
          if (f>.45) e('rock',p.trim,x,4,z,8,4,7,f*6);
          continue;
        }
        if (!outside || f<.36) continue;
        const wind = .19*Math.sin(t*1.7+x*.016+z*.009);
        for (const k of [-1,0,1]) {
          const h = 6+f*6-Math.abs(k)*2;
          e('cone',k ? p.leaf : 0x94ab62,x+k*3,h,z+3,1.65,h,1.4,f*6,0,wind-k*.33);
        }
        e('timber',0x985e34,x-12*f*wind,12+f*12,z+3,1.5,3,1.5,0,0,wind);
      }
    }
    for (let j=Math.max(0,Math.floor((far-z0)/36)); j*36<b.h && z0+j*36<near; j++) {
      for (let i=Math.max(0,Math.floor((left-x0)/65)); i*65<b.w && x0+i*65<right; i++) {
        if (remaining<100) break;
        const n = noise(i,j), f = Math.sin(t*1.7+n*24);
        const x = x0+i*65+32+f*6, z = z0+j*36+4+n*26;
        if (x+22<x0+b.w && z+2<z0+b.h)
          e('rock', n>.74 ? 0x93e2e4 : 0x387e96, x,1.8,z,14+f*7,.4,1.5,0,0,0,.32);
      }
    }
  }

  // Столбы и светильники снаружи игровой области.
  for (const side of sides) for (const vertical of [true,false]) {
    const end = vertical ? a.height : a.width;
    const start = Math.max(0,Math.floor((vertical ? far : left)/84));
    for (let i=start; i*84<=end && remaining>10; i++) {
      const x = vertical ? (side<0 ? -9 : a.width+9) : i*84;
      const z = vertical ? i*84 : (side<0 ? -9 : a.height+9);
      if (!visible(x,z,15,15,65)) continue;
      const h = side>0 && !vertical ? 12 : 22;
      e('box',p.stone,x,h,z,11,h,11);
      e('box',p.trim,x,2*h,z,13,3,13);
      if (i%3===1 && h>12) flame(e,p,x,2*h+4,z,t);
      else if (!setting && outside) e('foliage',p.leaf,x,10,z,18,14,18,i);
    }
  }

  for (let j=Math.floor(far/58); j*58<near; j++) {
    for (let i=Math.floor(left/58); i*58<right; i++) {
      if (remaining<5) return;
      const n = noise(i,j), x = (i+n)*58, z = (j+noise(j,i))*58;
      if (x<8 || z<8 || x>a.width-8 || z>a.height-8 ||
        blocks.some(b => Math.abs(x-b.x)<b.w/2+6 && Math.abs(z-b.y)<b.h/2+6) ||
        a.sites.some(v => Math.hypot(v.x-x,v.y-z)<36)) continue;
      if (a.path.some((v,k) => {
        if (!k) return false;
        const u = a.path[k-1]!, dx = v.x-u.x, dz = v.y-u.y;
        const f = Math.max(0,Math.min(1,((x-u.x)*dx+(z-u.y)*dz)/(dx*dx+dz*dz || 1)));
        return Math.hypot(x-u.x-dx*f,z-u.y-dz*f)<47;
      })) continue;
      if (setting) sagaScatter(e,setting,x,z,n,t);
      else if (outside && n>.32) {
        if (n>.79) e('rock',0x354932,x,.1,z,6+n*3,.35,5,n*6);
        for (let k=-1; k<=1; k++)
          e('cone', k ? p.leaf : 0x90ad63,x+k*3,5,z+k*2,2,4+noise(i+k,j)*6,2,n*6,0,-k*.54+.12*Math.sin(t*2+x));
        if (n>.88) e('orb',p.light,x,14,z,3,2,3,0,0,0,.6);
      } else {
        e('rock',p.stone,x,1,z,4+n*6,2+n*3,5,n*6);
        e('rock',p.trim,x+8,1,z+4,3,2,3);
        if (!outside && n>.84) flame(e,p,x,4,z,t);
      }
    }
  }
}
