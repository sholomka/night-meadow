import { baseLevel, type BaseLevelId } from '../../core/levels';
import type { GameState } from '../../core/types';
import type { Shape } from './geometry';

type Emit = (
  shape: Shape, color: number, x: number, y: number, z: number,
  rx: number, ry: number, rz: number, yaw?: number, pitch?: number, roll?: number, glow?: number,
) => void;

export type Point = {
  x: number; y: number; radius: number; kind: 'hold' | 'visit' | 'hunt' | 'boss'; name: string;
};

const tau = Math.PI * 2;
const sides = [-1, 1];
const palette = (base: number, trim: number, light: number, accent: number) => ({ base, trim, light, accent });
const stages = {
  'meadow-1': palette(0x414458, 0xb18a54, 0xffdc83, 0x84e8c0),
  'meadow-2': palette(0x352943, 0x805699, 0xf396eb, 0x999cff),
  'meadow-3': palette(0x463537, 0xb88642, 0xaaff80, 0xffc553),
  'marsh-1': palette(0x354956, 0x608498, 0x8beedb, 0xff956c),
  'marsh-2': palette(0x293f4b, 0xb17f54, 0x62eaff, 0xffeda4),
  'marsh-3': palette(0x254942, 0x6d9959, 0xff8eba, 0xffdc71),
  'ruins-1': palette(0x594351, 0xb0765e, 0xff9556, 0xffda83),
  'ruins-2': palette(0x484255, 0xc3ac91, 0x94dfff, 0xf99864),
  'ruins-3': palette(0x492c3c, 0xd69547, 0xff5d57, 0xffec8d),
  'peaks-1': palette(0x334a60, 0x397778, 0x9fffe7, 0xe6faff),
  'peaks-2': palette(0x484b72, 0x859ecd, 0xe3faff, 0x85cbff),
  'peaks-3': palette(0x383668, 0x7163bd, 0x62edff, 0xf6a7ff),
} satisfies Record<BaseLevelId, ReturnType<typeof palette>>;

// Локальная модель на постаменте. Вдоль тропы те же мотивы повторяются в миниатюре.
function monument(e: Emit, id: BaseLevelId, t: number) {
  const { base, trim, light, accent } = stages[id];
  const bob = Math.sin(t * 2) * 2;
  e('rock', base, 0, 3, 0, 33, 8, 24);
  e('drum', trim, 0, 10, 0, 21, 2, 17);
  switch (id) {
    case 'meadow-1': // Полумесяц с подвесной звездой
      for (let i = -5; i <= 5; i++) {
        const a = i * .38, r = 8 - Math.abs(i);
        e('box', trim, -30*Math.cos(a), 43+30*Math.sin(a), 0, r, 6.5, r, 0, 0, -a);
        e('gem', light, -30*Math.cos(a), 43+30*Math.sin(a), r, 2, 4, 2, 0, 0, -a, .9);
      }
      e('gem', light, 6, 43+bob, 0, 7, 19, 7, t, 0, 0, 1);
      e('gem', accent, 6, 43+bob, 0, 16, 5, 5, 0, 0, 0, .8);
      break;
    case 'meadow-2': // Крылатый тотем
      e('timber', base, 0, 34, 0, 5, 24, 5);
      e('gem', light, 0, 54, 0, 9, 16, 8, 0, 0, 0, .85);
      for (const d of sides) {
        e('cone', accent, d*6, 68, 0, 4, 9, 4, 0, 0, -d*.3);
        for (let i = 0; i < 3; i++) {
          e('gem', trim, d*(14+11*i), 48+6*i, 0, 10, 17+i*3, 5, 0, 0, -d*.35);
          e('box', base, d*(16+11*i), 61+7*i, 0, 8, 3, 6, 0, 0, d*.58);
        }
      }
      break;
    case 'meadow-3': // Рогатый страж
      e('timber', base, 0, 29, 0, 12, 21, 10);
      e('gem', trim, 0, 46, 7, 17, 26, 13);
      for (const d of sides) {
        e('gem', light, d*7, 49, 16, 5, 2, 3, 0, 0, d*.4, 1);
        e('timber', trim, d*22, 61, 0, 4, 19, 4, 0, 0, -d*.91);
        for (let i = 0; i < 3; i++)
          e('cone', accent, d*(16+10*i), 68+8*i, 0, 4, 13, 4, 0, 0, -d*.16);
      }
      break;
    case 'marsh-1': // Семейство светящихся грибов
      for (const d of [0, ...sides]) {
        const x = d*23, h = d ? 29+d*5 : 57, r = d ? 14 : 26;
        e('drum', trim, x, h/2, 0, 5, h/2, 5);
        e('drum', light, x, h, 0, r, 2, r, 0, 0, 0, .9);
        e('orb', accent, x, h+4, 0, r, r*.52, r);
        for (const k of sides) e('orb', light, x+k*r*.45, h+4+r*.39, r*.42, 3, 2, 3, 0, 0, 0, .7);
      }
      break;
    case 'marsh-2': // Маяк с блуждающим огнём
      e('drum', base, 0, 24, 0, 12, 16, 12);
      for (const h of [39, 72]) e('drum', trim, 0, h, 0, 21, 3, 21);
      for (const d of sides) e('box', trim, d*15, 55, 0, 2, 16, 2);
      e('orb', light, 0, 54+bob, 0, 10, 10, 10, 0, 0, 0, 1);
      e('cone', base, 0, 84, 0, 24, 10, 24);
      e('gem', accent, 0, 95, 0, 4, 7, 4, 0, 0, 0, 1);
      break;
    case 'marsh-3': // Двойной венчик лотоса
      for (let i = 0; i < 12; i++) {
        const a = i*tau/12, r = i%2 ? 14 : 22;
        e('gem', i%2 ? light : trim, r*Math.sin(a), i%2 ? 32 : 20, r*Math.cos(a),
          10, 24, 8, a, i%2 ? .5 : 1.18, 0, i%2 ? .4 : 0);
      }
      e('gem', accent, 0, 54+bob, 0, 10, 19, 10, t, 0, 0, 1);
      break;
    case 'ruins-1': // Треснувшие ворота
      for (const d of sides) {
        e('box', base, d*26, 31, 0, 9, 29, 10);
        for (const h of [14, 58]) e('box', trim, d*26, h, 0, 12, 4, 13);
        e('box', light, d*26, 36, 11, 2, 13, 1, 0, 0, 0, .85);
        e('box', base, d*23, 69, 0, 19, 7, 12, 0, 0, d*.13);
      }
      e('gem', accent, 0, 60+bob, 0, 7, 12, 7, 0, 0, 0, 1);
      break;
    case 'ruins-2': // Каменный рыцарь с мечом
      e('cone', base, 0, 39, 0, 23, 30, 18);
      e('box', trim, 0, 55, 0, 23, 9, 11);
      e('rock', trim, 0, 76, 0, 13, 16, 13);
      e('box', light, 0, 76, 11, 9, 2, 2, 0, 0, 0, .9);
      e('gem', light, 0, 33, 17, 6, 25, 4, 0, 0, 0, .5);
      e('box', accent, 0, 49, 17, 15, 2, 4);
      for (const d of sides) e('rock', trim, d*14, 54, 12, 9, 7, 8);
      break;
    case 'ruins-3': // Зубцы короны
      e('drum', base, 0, 24, 0, 22, 13, 22);
      e('drum', trim, 0, 39, 0, 28, 5, 28);
      for (let i = 0; i < 8; i++) {
        const a = i*tau/8;
        e('cone', trim, 25*Math.sin(a), 53, 25*Math.cos(a), 10, i%2 ? 13 : 20, 7, a, .31);
        e('gem', light, 29*Math.sin(a), 41, 29*Math.cos(a), 4, 6, 4, a, 0, 0, .9);
      }
      e('gem', accent, 0, 78+bob, 0, 9, 16, 9, t, 0, 0, .9);
      break;
    case 'peaks-1': // Заснеженная ель
      e('timber', base, 0, 21, 0, 7, 12, 7);
      for (let i = 0; i < 3; i++) {
        const h = 40+i*21, r = 34-i*7;
        e('cone', trim, 0, h, 0, r, 21, r);
        e('cone', accent, 0, h+7, 0, r*.84, 19, r*.84);
        for (const d of sides) e('orb', light, d*r*.6, h-14, r*.56, 3, 3, 3, 0, 0, 0, .9);
      }
      break;
    case 'peaks-2': // Снежинка на ветру
      e('drum', base, 0, 27, 0, 4, 18, 4);
      for (let i = 0; i < 6; i++) {
        const a = i*tau/6 + t*.18;
        e('box', trim, 18*Math.cos(a), 56+18*Math.sin(a), 0, 18, 2, 3, 0, 0, a);
        for (const d of sides) {
          const b = a+d*.8;
          e('box', light, 20*Math.cos(a)+7*Math.cos(b), 56+20*Math.sin(a)+7*Math.sin(b), 0,
            8, 1.6, 2, 0, 0, b, .75);
        }
      }
      e('gem', accent, 0, 56, 0, 10, 10, 8, 0, 0, t*.18, 1);
      break;
    case 'peaks-3': // Расколотый ледник
      for (const d of sides) {
        for (let i = 0; i < 3; i++)
          e('gem', i === 1 ? light : trim, d*(18+9*i), 41-i*9, i*9-10,
            11, 49-i*12, 12, 0, 0, -d*(.23+i*.25), .25);
        e('gem', accent, d*7, 61+bob, 6, 10, 19, 9, 0, 0, -d*.48, .95);
      }
      e('gem', light, 0, 48+bob, 6, 11, 17, 9, t, 0, 0, .95);
  }
}

// Кольцо из касательных отрезков оставляет землю и боевые эффекты видимыми.
function seal(e: Emit, p: Point, colors: ReturnType<typeof palette>, active: boolean, done: boolean, t: number) {
  const { x, y: z, radius: r } = p;
  const color = done ? 0x7bc7a3 : active ? colors.light : colors.trim;
  const glow = active ? .82+.16*Math.sin(t*3) : done ? .38 : .08;
  const n = active ? 32 : 20;
  for (let i = 0; i < n; i++) {
    const a = i*tau/n, dx = Math.sin(a), dz = Math.cos(a);
    e('box', color, x+r*dx, 1.2, z+r*dz, r*Math.tan(Math.PI/n)*.96, .5, active ? 2 : 1, a, 0, 0, glow);
    if (active && i%2 === 0) {
      const cardinal = i%8 === 0;
      e('gem', colors.accent, x+(r+9)*dx, 2, z+(r+9)*dz, cardinal ? 6 : 3, 1, cardinal ? 11 : 4, a, 0, 0, glow);
      e('box', color, x+(r-9)*dx, 1, z+(r-9)*dz, r*.063, .4, 1, a, 0, 0, glow);
    }
  }
  if (done) {
    e('box', color, x-9, 1, z+3, 9, .5, 2, -.8, 0, 0, glow);
    e('box', color, x+7, 1, z-2, 16, .5, 2, .88, 0, 0, glow);
    return;
  }
  const rays = { hold: 8, visit: 4, hunt: 3, boss: 6 }[p.kind];
  const size = Math.min(24, r*.45);
  for (let i = 0; i < rays; i++) {
    const a = i*tau/rays + (active ? t*.18 : 0);
    e('gem', color, x+size*Math.sin(a), 1.3, z+size*Math.cos(a), size*.25, .7, size*.64, a, 0, 0, glow);
  }
  e('gem', color, x, 1.6, z, size*.32, 1, size*.32, t*.3, 0, 0, glow);
}

export function expedition(emit: Emit, s: GameState, stops: readonly Point[], index: number,
  halfWidth: number, halfDepth: number): void {
  const { x: cx, y: cz } = s.player;
  const p = stages[baseLevel(s.levelId)];
  const visible = (x: number, z: number, pad: number) =>
    Math.abs(x-cx) <= halfWidth+pad && Math.abs(z-cz) <= halfDepth+pad;
  const distance = (x: number, z: number) => (x-cx)**2+(z-cz)**2;
  let remaining = 350;
  const draw: Emit = (shape, color, x, y, z, rx, ry, rz, yaw, pitch, roll, glow) => {
    if (remaining <= 0) return;
    remaining--;
    emit(shape, color, x, y, z, rx, ry, rz, yaw, pitch, roll, glow);
  };

  function place(x: number, z: number, scale: number) {
    // В проекции камеры верхушка смещена к северу примерно на 0,9 высоты.
    const behind = (actor: {x: number; y: number}) =>
      Math.abs(actor.x-x) < 48*scale+22 && actor.y > z-100*scale-18 && actor.y < z+30*scale;
    if (behind(s.player) || s.enemies.some(enemy => !enemy.dead && behind(enemy))) {
      draw('rock', p.base, x, 1, z, 27*scale, 3, 18*scale);
      return;
    }
    monument((shape, color, dx, dy, dz, rx, ry, rz, yaw, pitch, roll, glow) =>
      draw(shape, color, x+dx*scale, dy*scale, z+dz*scale, rx*scale, ry*scale, rz*scale, yaw, pitch, roll, glow),
    baseLevel(s.levelId), s.time);
  }

  const nearby = stops.map((stop, i) => ({ stop, i }))
    .filter(({ stop }) => visible(stop.x, stop.y, stop.radius+165))
    .sort((a,b) => Number(b.i===index)-Number(a.i===index) ||
      distance(a.stop.x,a.stop.y)-distance(b.stop.x,b.stop.y));
  for (const { stop, i } of nearby) {
    const { x, y, radius } = stop;
    if (remaining < 32) break;
    if (visible(x, y, radius+22)) seal(draw, stop, p, i===index, i<index, s.time);
    const z = y-radius-36;
    if (visible(x, z, 148) && remaining >= 26)
      place(x, z, i<index ? .52 : stop.kind==='boss' ? 1.32 : 1);
  }

  // Шаги отсчитываются от начала отрезка, независимо от положения камеры.
  const path = [];
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i-1] ?? { x: 0, y: 0, radius: 0 }, b = stops[i]!;
    const dx = b.x-a.x, dz = b.y-a.y, length = Math.hypot(dx,dz);
    const span = length-a.radius-b.radius-44;
    if (span <= 0) continue;
    const count = Math.ceil(span/31), yaw = Math.atan2(dx,dz);
    for (let j = 0; j < count; j++) {
      const u = (j+.5)/count;
      const along = a.radius+22+span*u;
      const bend = Math.sin(u*tau)*Math.min(33,span*.065);
      const x = a.x+(dx*along+dz*bend)/length, z = a.y+(dz*along-dx*bend)/length;
      if (visible(x,z,135)) path.push({ x,z,yaw,j,i });
    }
  }
  path.sort((a,b) => distance(a.x,a.z)-distance(b.x,b.z));
  const marsh = s.levelId.startsWith('marsh');
  for (const { x,z,yaw,j,i } of path) {
    if (remaining < 3) break;
    const side = j%2 ? 1 : -1;
    const nx = Math.cos(yaw)*side, nz = -Math.sin(yaw)*side;
    if (visible(x,z,36)) {
      draw(marsh ? 'box' : 'rock', j%3 ? p.base : p.trim, x+nx*3, .25, z+nz*3,
        marsh ? 25 : 19, .85, marsh ? 9 : 13, yaw+.14*Math.sin(j*7));
      draw('rock', p.trim, x-nx*21, .5, z-nz*21, 6, 1, 8, yaw);
      if (i===index || j%4===0)
        draw('gem', i===index ? p.light : p.trim, x+nx*25, 2, z+nz*25, 3, 2, 7, yaw, 0, 0, i===index ? .95 : .18);
    }
  }
  for (const { x,z,yaw,j } of path) {
    if (remaining < 26) break;
    if (j%7 !== 3) continue;
    const offset = j%2 ? 85 : -85;
    const px = x+offset*Math.cos(yaw), pz = z-offset*Math.sin(yaw);
    if (visible(px,pz,50) && !stops.some(o => Math.hypot(o.x-px,o.y-pz) < o.radius+48))
      place(px,pz,.44);
  }
}
