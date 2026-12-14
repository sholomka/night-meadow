import { getLevel, type Stage } from '../../core/levels';
import type { GameState } from '../../core/types';

type Emit = (
  shape: import('./geometry').Shape, color: number,
  x: number, y: number, z: number, rx: number, ry: number, rz: number,
  yaw?: number, pitch?: number, roll?: number, glow?: number,
) => void;

const lands = {
  meadow: { base: 0x233d38, blade: 0x467354, tip: 0x95ac66, stone: 0x515164, rim: 0x888198, light: 0xffb655, flower: 0xc481cf },
  marsh: { base: 0x183939, blade: 0x426658, tip: 0xa39a55, stone: 0x354b51, rim: 0x708375, light: 0x73ffd3, flower: 0xef946e },
  ruins: { base: 0x422f39, blade: 0x78444a, tip: 0xc87549, stone: 0x554958, rim: 0xa38577, light: 0xff783a, flower: 0xe9bf82 },
  peaks: { base: 0x263e5a, blade: 0x557597, tip: 0xacd7eb, stone: 0x445470, rim: 0x98bcd5, light: 0x86eeff, flower: 0xe1eafa },
};
type Palette = typeof lands.meadow;
const bark = 0x493138, iron = 0x252031, brass = 0xb47c47, snow = 0xcadbea;

// Каждый участок имеет собственную последовательность, включая отрицательные координаты.
function noise(i: number, j: number, salt: number) {
  let n = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(salt, 83492791);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function lantern(e: Emit, p: Palette, x: number, y: number, z: number) {
  if (p === lands.meadow) {
    e('drum', brass, x, y - 9, z, 9, 1.5, 9);
    e('drum', 0xffc262, x, y, z, 7.5, 8, 7.5, 0, 0, 0, 1);
    e('orb', 0xffefac, x, y, z + 6, 3, 6, 2, 0, 0, 0, 1);
    for (const s of [-1, 1]) e('box', iron, x + s * 6, y, z + 4, .9, 9, .9);
    e('cone', iron, x, y + 12, z, 11, 5, 11);
    e('gem', brass, x, y + 17, z, 2.5, 4, 2.5);
    return;
  }
  e('drum', brass, x, y - 7, z, 7, 1.6, 7);
  e('drum', p.light, x, y, z, 5, 6, 5, 0, 0, 0, .93);
  for (const s of [-1, 1]) e('box', iron, x + s * 4, y, z + 3, .8, 7, .8);
  e('cone', iron, x, y + 10, z, 9, 5, 9);
  e('gem', brass, x, y + 15, z, 2, 4, 2);
}

function lampPost(e: Emit, p: Palette) {
  e('rock', p.stone, -8, 3, 0, 16, 10, 13);
  e('box', bark, -8, 32, 0, 3, 32, 3);
  e('box', bark, 2, 60, 0, 17, 2.5, 3);
  e('box', bark, -1, 52, 0, 2, 11, 2, 0, 0, -.77);
  e('box', brass, -8, 15, 0, 4, 2, 4);
  e('drum', iron, 13, 54, 0, 1, 6, 1);
  lantern(e, p, 13, 33, 0);
}

function tree(e: Emit, p: Palette) {
  for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + .4;
    e('cone', bark, 9 * Math.sin(a), 5, 9 * Math.cos(a), 5, 15, 5, a, -.93);
  }
  e('drum', bark, -3, 17, 0, 8, 19, 7, 0, 0, .17);
  e('cone', bark, 2, 53, 0, 9, 30, 7, 0, 0, -.36);
  for (const s of [-1, 1]) {
    const y = 41 - s * 6;
    e('drum', bark, s * 14 - 3, y, s * 3, 3.6, 17, 3.6, 0, s * .18, -s * .98);
    e('cone', bark, s * 30 - 3, y + 20, s * 6, 4, 15, 4, 0, 0, -s * .23);
    e('cone', bark, s * 34 - 3, y + 11, s * 6, 3, 12, 3, 0, 0, -s * 1.32);
    if (p === lands.marsh) {
      for (let i = 0; i < 3; i++)
        e('cone', p.blade, s * (33 + i * 4) - 3, y + 4, s * 6, 2, 8 + i * 2, 2, 0, Math.PI);
    }
  }
}

type Joint = [number, number, number];

function timber(e: Emit, from: Joint, to: Joint, radius: number) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  // Небольшой нахлёст закрывает просветы на изломах ствола.
  e('timber', radius > 5 ? 0x392c30 : 0x493637,
    from[0] + dx / 2, from[1] + dy / 2, from[2] + dz / 2,
    radius, Math.hypot(dx, dy, dz) / 2 + radius * .4, radius * .88,
    Math.atan2(dx, dz), Math.atan2(Math.hypot(dx, dz), dy));
}

function groveTree(e: Emit, n: number) {
  const lean = n < .75 ? -1 : 1;
  const twist = Math.sin(n * 37), rise = 9 * Math.cos(n * 29);
  const base: Joint = [0, 0, 0];
  const knee: Joint = [-7 * lean, 27, twist * 5];
  const fork: Joint = [3 * lean, 52 + rise, -3];
  const leader: Joint = [lean, 75 + rise, -9];
  const top: Joint = [(10 + twist * 7) * lean, 98 + rise, -6];

  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + n * 9;
    timber(e, [23 * Math.sin(a), -3, 23 * Math.cos(a)], [-3 * lean, 12, 0], 5 - k * .6);
  }
  timber(e, base, knee, 9);
  timber(e, knee, fork, 6.7);
  timber(e, fork, leader, 4.8);
  timber(e, leader, top, 2.9);

  // Тёмная изнанка, освещённый край и отдельная прядь листвы.
  function crown([x, y, z]: Joint, s: number, width: number) {
    width*=1.24+.12*twist;
    e('foliage', 0x132f32, x, y, z, width, 10, width * .8, n * 5, .15, -.17 * s);
    e('foliage', n > .8 ? 0x28544a : 0x254942, x - 6 * s, y + 8, z - 4,
      width * .83, 9, width * .65, -n, -.21, .29 * s);
    e('foliage', 0x39634f, x + width * .64 * s, y + 5 + twist * 4, z + 6,
      width * .49, 5, 9, n, .24, -.35 * s);
  }

  for (const side of [-1, 1]) {
    const s = side * lean, start = side < 0 ? knee : fork;
    const h = start[1] + 14 + side * twist * 6;
    const elbow: Joint = [24 * s, h, side * 10];
    const tip: Joint = [(32 + twist * 6) * s, h + 24, side * 14];
    const spur: Joint = [42 * s, h + 5, side * 4];
    timber(e, start, elbow, 3.9);
    timber(e, elbow, tip, 2.4);
    timber(e, elbow, spur, 2);
    timber(e, spur, [49 * s, h + 16, side * 7], 1.1);
    if (side > 0 || n > .63) crown(tip, s, 19 + twist * 3);
  }
  timber(e, leader, [-17 * lean, 88 + rise, 3], 2.1);
  e('foliage', 0x1b403b, -16 * lean, 89 + rise, 3, 16, 8, 13, twist, .2, .38 * lean);
  crown(top, lean, 23);
}

function fir(e: Emit, x: number, z: number, h: number) {
  e('drum', bark, x, h * .2, z, 4, h * .2, 4);
  for (let i = 0; i < 3; i++) {
    const y = (.39 + i * .19) * h, r = (.29 - i * .06) * h;
    e('cone', 0x214054, x, y, z, r, h * .23, r, i);
    e('cone', i === 2 ? snow : lands.peaks.rim, x, y + h * .07, z, r * .88, h * .2, r * .88, i);
  }
}

function crag(e: Emit, p: Palette) {
  for (let i = -1; i <= 1; i++) {
    const h = i === 0 ? 23 : 11 + i * 3;
    e('rock', p.stone, i * 19, h * .38, i * 5, 18, h, 15, i, 0, -.25);
    e('rock', p === lands.meadow ? p.blade : p.rim, i * 19 + 3, h, i * 5, 14, h * .43, 13, i);
    e('rock', p.stone, i * 15 - 5, 2, 17, 7, 5, 6, i);
    if (p === lands.peaks)
      e('gem', p.light, i * 12, h * .72, 13, 5, h, 6, 0, .18, -i * .45, .26);
  }
}

function column(e: Emit, p: Palette, x: number, h: number) {
  e('box', p.stone, x, 4, 0, 16, 4, 16);
  e('drum', p.rim, x, 10, 0, 14, 3, 14);
  e('drum', p.stone, x, 11 + h / 2, 0, 11, h / 2, 11);
  e('drum', brass, x, h + 9, 0, 12, 2, 12);
  e('box', p.rim, x, h + 14, 0, 15, 3, 15);
}

function grave(e: Emit, p: Palette) {
  e('box', p.stone, 0, 2, 12, 14, 3, 24, 0, .06);
  e('box', p.rim, 0, 18, -5, 5, 19, 4);
  e('box', p.rim, 0, 26, -5, 13, 4, 4);
  e('gem', brass, 0, 26, 0, 4, 5, 2);
  for (let i = 0; i < 3; i++) {
    e('drum', 0xc9a583, i * 5, 7 + i, 6, 2, 3 + i, 2);
    e('gem', p.light, i * 5, 12 + i * 2, 6, 1.5, 3, 1.5, 0, 0, 0, 1);
  }
}

function temple(e: Emit, p: Palette, broken: boolean) {
  // На каждой ступени две борозды сходятся к ромбу.
  for (let k = 0; k < 3; k++) {
    const w = 59 - k * 5, y = 4 * (k + 1), z = 41 - k * 9;
    e('box', k === 1 ? p.rim : p.stone, 0, y - 2, z - 32, w, 2, 32);
    for (const s of [-1, 1])
      e('box', iron, s * w / 2, y, z - 4, w / 2 - 6, .35, 1);
    e('box', brass, 0, y, z - 4, 3, .45, 3, Math.PI / 4);
  }
  for (const s of [-1, 1]) {
    const x = s * 35;
    const stump = broken && s === 1;
    e('box', p.rim, x, 15, 0, 14, 3, 14);
    for (let k = 0; k < (stump ? 1 : 3); k++)
      e('drum', p.stone, x, 24 + 12 * k, 0, 11 - k * .5, 5.9, 11 - k * .5, .2 * k);
    if (stump) {
      e('rock', p.rim, x, 30, 0, 11, 6, 10, .45);
      e('drum', p.stone, 53, 10, 24, 10, 20, 10, .58, 1.65);
      e('box', p.rim, 66, 12, 41, 13, 4, 13, .58, 1.74);
      continue;
    }
    e('drum', brass, x, 54, 0, 11, 2, 11);
    e('box', p.rim, x, 59, 0, 14, 3, 13);
    // Клинчатая кладка с обломанным наружным краем.
    for (let k = 0; k < (broken ? 2 : 5); k++) {
      const a = (k + .5) * Math.PI / 11;
      const chipped = k === (s < 0 ? 1 : 3);
      const r = chipped ? 32 : 35;
      e('box', k % 2 ? p.rim : p.stone, s * r * Math.cos(a), 62 + r * Math.sin(a),
        0, chipped ? 6 : 9, 5.3, 10, 0, 0, s * a);
    }
    e('rock', p.blade, x - 3, 64, 8, 12, 4, 7);
    e('rock', p.blade, x - 8, 56, 11, 3, 10, 3, 0, 0, .17);
  }
  e('box', p.stone, -50, 8, 29, 10, 6, 8, .45, .2, -.34);
  e('rock', p.rim, -39, 6, 38, 7, 5, 6);
  if (broken) {
    e('box', p.stone, 0, 21, 0, 13, 9, 11);
    e('box', p.rim, 0, 32, 0, 18, 3, 14, .09);
    lantern(e, p, 0, 44, 0);
  } else {
    e('box', p.rim, 0, 98, 0, 6, 13, 13);
    e('gem', brass, 0, 98, 13, 8, 12, 4);
    e('gem', p.light, 0, 98, 16, 4, 7, 2, 0, 0, 0, .9);
    e('drum', iron, 0, 80, 0, 1, 6, 1);
    lantern(e, p, 0, 58, 0);
  }
}

function landmark(e: Emit, p: Palette, stage: Stage) {
  // У каждого хранителя свой алтарь с парой огней.
  if (stage === 3) {
    for (let k = 0; k < 3; k++) {
      const r = 43 - k * 8;
      e('drum', k === 1 ? p.rim : p.stone, 0, 3 + k * 6, 0, r, 3, r, .39);
    }
    for (const s of [-1, 1]) {
      lantern(e, p, s * 31, 20, 12);
      if (p === lands.meadow) {
        for (let k = 0; k < 3; k++) {
          e('drum', bark, s * (10 + 10 * k), 27 + k * 13, -5, 4 - k, 10, 4 - k, 0, 0, -.65 * s);
          e('cone', 0xe7cc9d, s * (6 + 10 * k), 40 + k * 13, -5, 3, 10, 3, 0, 0, s * .18);
        }
      } else if (p === lands.marsh) {
        for (let k = 0; k < 3; k++) {
          e('drum', p.blade, s * (8 + 5 * k), 22 + k * 4, k * 8 - 7, 11, 3, 9);
          e('orb', p.light, s * (8 + 5 * k), 28 + k * 4, k * 8 - 7, 4, 6, 4, 0, 0, 0, .48);
        }
      } else if (p === lands.ruins) {
        e('box', p.stone, s * 16, 29, 0, 5, 12, 14);
        e('box', brass, s * 16, 42, 0, 6, 2, 15);
        e('box', p.stone, s * 10, 43, -13, 11, 29, 6);
        for (let i = 0; i < 2; i++) e('cone', brass, s * (6 + i * 11), 74, -13, 6, 11 - i * 4, 6);
      } else {
        for (let k = 0; k < 3; k++)
          e('gem', k === 1 ? snow : p.rim, s * (11 + k * 6), 36, k * 8 - 12, 9, 33 - k * 5, 8, 0, 0, -s * (.27 + k * .2));
      }
    }
    e('gem', p.light, 0, 52, 0, 10, 17, 10, .45, 0, 0, .8);
    return;
  }
  if (p === lands.ruins) {
    if (stage === 1) {
      temple(e, p, false);
    } else {
      column(e, p, 0, 13);
      e('cone', p.stone, 0, 55, 0, 18, 30, 14);
      e('rock', p.rim, 0, 73, 0, 10, 13, 10);
      e('rock', iron, 0, 72, 6, 7, 8, 5);
      for (const s of [-1, 1]) {
        e('gem', p.rim, s * 21, 64, -6, 11, 30, 7, 0, 0, -s * .47);
        e('drum', p.rim, s * 7, 59, 9, 4, 10, 4, 0, -.7, s * .55);
      }
      lantern(e, p, 0, 51, 17);
    }
  } else if (p === lands.marsh) {
    for (let k = -4; k <= 4; k++)
      e('box', k % 2 ? bark : 0x684944, k * 11, 4, 0, 5, 2, 20 + k % 3, 0, .04 * k);
    for (const s of [-1, 1]) {
      e('drum', bark, s * 37, 17, -15, 4, 18, 4);
      if (stage === 2) lantern(e, p, s * 37, 43, -15);
      else e('box', bark, s * 20, 23, -15, 22, 2, 2, 0, 0, s * .35);
    }
  } else if (p === lands.peaks) {
    if (stage === 1) {
      for (let i = 0; i < 5; i++)
        e('rock', i === 4 ? snow : p.stone, i % 2 * 4, 5 + i * 10, 0, 24 - i * 3, 8, 20 - i * 3, i);
      lantern(e, p, 0, 60, 0);
    } else {
      fir(e, -30, -10, 76);
      for (let k = -2; k <= 2; k++)
        e('gem', k % 2 ? p.light : snow, 10 + k * 10, 24, k * 6, 10, 50 - Math.abs(k) * 10, 11, 0, .1, -.4 - k * .18, .16);
    }
  } else if (stage === 1) {
    lampPost(e, p);
    for (const s of [-1, 1]) {
      e('box', bark, s * 44, 13, 0, 3, 14, 3, 0, 0, -.13 * s);
      for (const h of [9, 20]) e('box', 0x785044, s * 23, h, -3, 25, 2, 2);
    }
  } else {
    tree(e, p);
    for (const s of [-1, 1]) {
      e('drum', iron, s * 27 - 3, 44 - s * 6, s * 6, 1, 9, 1);
      lantern(e, p, s * 27 - 3, 20 - s * 6, s * 6);
    }
  }
}

function prop(e: Emit, p: Palette, n: number) {
  if (p === lands.marsh) {
    e('drum', 0x11292f, 4, .18, 5, 43, .22, 27);
    e('drum', 0x193b40, 19, .23, 12, 31, .26, 19, -.44);
    if (n < .5) e('rock', 0x507578, 23, .5, 21, 12, .22, 1.2, -.28);
  } else if (p === lands.ruins) {
    for (let k = -1; k <= 1; k++)
      e('box', k ? 0x3e3442 : 0x493c47, 21 * k, .1, 16, 10, 1.5, 15, k * .06, -.06);
  } else if (p === lands.peaks) {
    e('rock', 0x7192b1, -6, .3, -6, 42, 4, 25, .48);
  }
  if (p === lands.meadow && n >= .49) groveTree(e, n);
  else if (n < .22) crag(e, p);
  else if (n < (p === lands.meadow ? .42 : .36)) lampPost(e, p);
  else if (p === lands.peaks) {
    fir(e, 0, 0, 91);
    fir(e, 25, 12, 48);
  } else if (p === lands.ruins) {
    if (n < .56) grave(e, p);
    else {
      column(e, p, -13, 22 + (n - .56) * 80);
      e('drum', p.stone, 16, 9, 10, 10, 22, 10, .53, 1.58);
      e('drum', p.rim, 25, 9, 25, 12, 3, 12, .53, 1.58);
      e('rock', p.stone, 3, 4, 17, 9, 6, 8);
    }
  } else if (n < .53) grave(e, p);
  else tree(e, p);
}

// Расстояние до проекции кроны на землю вдоль луча камеры.
function clearance(x: number, z: number, ax: number, az: number, width: number) {
  const dx = Math.max(0, Math.abs(x - ax) - width), dz = z - az;
  const gap = Math.max(0, -dz, dz - 86);
  return dx * dx + gap * gap;
}

function scaleAt(state: GameState, x: number, z: number, width = 0) {
  let d = clearance(x, z, state.player.x, state.player.y, width);
  for (const enemy of state.enemies) {
    if (!enemy.dead) d = Math.min(d, clearance(x, z, enemy.x, enemy.y, width) * 2.4);
  }
  const t = Math.min(1, Math.max(0, (Math.sqrt(d) - 20) / 78));
  return .09 + .91 * t * t * (3 - 2 * t);
}

function undergrowth(e: Emit, x: number, z: number, n: number, a: number, time: number) {
  if (n < .1) {
    for (let i = 0; i < 2; i++) {
      const u = x + i * 7 * Math.sin(a), v = z + i * 7 * Math.cos(a);
      const h = 5 + 15 * n - 2 * i, r = h * .74;
      e('drum', 0xbfa586, u, h / 2, v, r * .24, h / 2, r * .24);
      e('orb', i ? 0xb57244 : 0x914932, u, h, v, r, r * .49, r * .91, a, .18 - i * .4);
    }
    return;
  }
  const wind = .16 * Math.sin(time * 2.3 + x * .027 + z * .017);
  for (let k = -1; k <= 1; k++) {
    const angle = a + k * (1.4 + n), h = 4 + n * 6 - Math.abs(k) * 1.5;
    const tilt = .25 + Math.abs(k) * .38 + k * .16 + wind * Math.cos(angle);
    const reach = 1 + h * Math.sin(tilt);
    e('cone', k < 0 ? 0x284837 : k ? 0x647950 : 0x406347,
      x + reach * Math.sin(angle), h * Math.cos(tilt), z + reach * Math.cos(angle),
      1 + n * .6, h, .67, angle, tilt);
  }
}

function litter(e: Emit, p: Palette, x: number, z: number, n: number, a: number, time: number) {
  if (p === lands.meadow) undergrowth(e, x, z, n, a, time);
  else if (n < .25) {
    for (let i = 0; i < 3; i++) {
      const r = 9 - i * 3;
      e(p === lands.ruins ? 'box' : 'rock', i === 2 ? p.rim : p.stone,
        x + i * 8, .6, z + Math.sin(a + i) * 6, r, r * .34, r * .62, a + i);
    }
  } else if (p === lands.marsh && n < .46) {
    for (let k = 0; k < 3; k++)
      e('drum', k ? p.blade : p.base, x + k * 8, .4 + k * .2, z + k % 2 * 7, 10 - k * 2, .4, 8 - k, a);
    e('gem', p.flower, x + 8, 3, z + 7, 4, 4, 4, a);
  } else {
    const h = (4 + 4 * n) * (p === lands.marsh ? 1.45 : .85);
    e('rock', p.base, x, .1, z, 15, 2, 8, a);
    for (let k = -1; k <= 1; k++) {
      const angle = a + k * 2;
      e('cone', k === 1 ? p.tip : p.blade, x + 4 * Math.sin(angle), h * .65, z + 4 * Math.cos(angle),
        2.4, h, 1.5, angle, .48 + k * .2);
    }
    if (n > .82) {
      e('drum', p.blade, x, h, z, .8, h, .8);
      e(p === lands.marsh ? 'drum' : 'rock', p.flower, x, h * 2, z, 2.6, p === lands.marsh ? 5 : 2, 2.6, a);
    }
  }
}

export function landscape(emit: Emit, state: GameState, halfWidth: number, halfDepth: number): void {
  let remaining = 1600;
  const { x: cx, y: cz } = state.player;
  const p = lands[state.chapterId], stage = getLevel(state.levelId).stage;
  const cell = 180, spacing = p === lands.meadow ? 64 : 63;
  const left = cx - halfWidth, right = cx + halfWidth, far = cz - halfDepth, near = cz + halfDepth;
  // Передний край расширен на высоту деревьев в проекции.
  for (let j = Math.floor((far - 55) / cell); j <= Math.floor((near + 130) / cell); j++) {
    for (let i = Math.floor((left - 70) / cell); i <= Math.floor((right + 70) / cell); i++) {
      const special = (i + 2) % 4 === 0 && (j + 1) % 3 === 0;
      const entrance = (p === lands.meadow || p === lands.ruins) && j === -1 && (i === 0 || i === -1);
      const x = entrance ? (i === 0 ? 149 : -149) : (i + .5 + (noise(i, j, 1) - .5) * .55) * cell;
      const z = entrance ? -125 : (j + (special ? .25 : .5) + (noise(i, j, 2) - .5) * .5) * cell;
      if (x < left - 70 || x > right + 70 || z < far - 55 || z > near + 130) continue;
      const wide = entrance || (special && p === lands.ruins && stage === 1);
      const size = scaleAt(state, x, z, wide ? 44 : 0) * (special || entrance ? 1 : .68 + .46 * noise(i, j, 3));
      const angle = entrance ? (i === 0 ? -.24 : .18) : (noise(i, j, 4) - .5) * (special ? .53 : 1.6);
      const c = Math.cos(angle) * size, s = Math.sin(angle) * size;
      const local: Emit = (shape, color, u, h, v, w, r, d, yaw = 0, pitch, roll, glow) => {
        remaining--;
        emit(shape, color, x + u * c + v * s, h * size, z + v * c - u * s,
          w * size, r * size, d * size, angle + yaw, pitch, roll, glow);
      };
      if (entrance) temple(local, p, i === 0);
      else if (special) landmark(local, p, stage);
      // Два фонаря по диагонали обрамляют стартовую поляну.
      else if (p === lands.meadow && ((i === -1 && j === 0) || (i === 1 && j === -1))) lampPost(local, p);
      else prop(local, p, noise(i, j, 5));
    }
  }
  // Сначала размещаем целые постройки, остаток бюджета отдаём траве и мелким камням.
  const ground: Emit = (shape, color, x, y, z, w, h, d, yaw, pitch) => {
    remaining--;
    emit(shape, color, x, y, z, w, h, d, yaw, pitch);
  };
  for (let j = Math.floor((far - 24) / spacing); j <= Math.floor((near + 30) / spacing); j++) {
    for (let i = Math.floor((left - 24) / spacing); i <= Math.floor((right + 24) / spacing); i++) {
      const x = (i + noise(i, j, 6)) * spacing, z = (j + noise(i, j, 7)) * spacing;
      if (x < left - 24 || x > right + 24 || z < far - 24 || z > near + 30) continue;
      // Открытая площадка у старта оставляет видимыми руны и силуэт мага.
      if (p === lands.meadow && x*x + z*z < 113*113) continue;
      if (remaining < 6) return;
      litter(ground, p, x, z, noise(i, j, 8), noise(i, j, 9) * 6.28, state.time);
    }
  }
}
