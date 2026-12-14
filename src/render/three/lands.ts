import { getLevel, type Stage } from '../../core/levels';
import type { GameState } from '../../core/types';

type Emit = (
  shape: 'box' | 'orb' | 'cone' | 'drum' | 'gem' | 'rock', color: number,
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

function groveTree(e: Emit, n: number) {
  const lean = n < .75 ? -1 : 1;
  const leaves = n > .83 ? 0x34716a : 0x386553;
  // Извилистый ствол и расходящиеся у земли корни.
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + n;
    e('cone', bark, 11 * Math.sin(a), 6, 11 * Math.cos(a), 7, 18, 7, a, -.99);
  }
  e('drum', bark, -4 * lean, 16, 0, 10, 18, 9, 0, 0, .24 * lean);
  e('drum', 0x57393c, -lean, 44, 0, 7, 17, 7, 0, 0, -.49 * lean);
  e('cone', bark, 3 * lean, 72, 0, 7, 20, 6, 0, 0, .21 * lean);
  for (const side of [-1, 1]) {
    const s = side * lean, h = 43 - side * 8;
    const x = side === 1 ? -6 * lean : 3 * lean;
    e('drum', bark, x + 14 * s, h + 5, 0, 4, 16, 4, 0, 0, -s * 1.22);
    e('cone', bark, x + 31 * s, h + 20, 0, 5, 15, 4, 0, 0, -s * .28);
    e('cone', bark, x + 37 * s, h + 13, 0, 3, 12, 3, 0, 0, -s * 1.3);
    // У старых деревьев одна ветка остаётся голой.
    if (side === 1 && n < .63) continue;
    e('rock', 0x193e40, x + 32 * s, h + 26, 0, 24, 14, 21, n);
    e('rock', leaves, x + 38 * s, h + 33, -3, 18, 12, 16, s);
    e('cone', 0x26554c, x + 44 * s, h + 15, 6, 4, 13, 4, 0, Math.PI);
  }
  e('rock', 0x183a40, 0, 84, -5, 32, 21, 28, n);
  e('rock', leaves, 8 * lean, 94, -4, 26, 17, 24, -n);
  e('rock', 0x51846a, -9 * lean, 99, 5, 17, 10, 15, n);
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
      for (const s of [-1, 1]) {
        column(e, p, s * 35, 44);
        e('box', p.stone, s * 24, 70, 0, 22, 8, 11, 0, 0, -s * .5);
        e('cone', brass, s * 40, 69, 0, 5, 12, 5);
      }
      e('gem', p.rim, 0, 79, 0, 12, 16, 15);
      e('gem', p.light, 0, 79, 14, 4, 7, 3, 0, 0, 0, .8);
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
function clearance(x: number, z: number, ax: number, az: number) {
  const dx = x - ax, dz = z - az;
  const gap = Math.max(0, -dz, dz - 86);
  return dx * dx + gap * gap;
}

function scaleAt(state: GameState, x: number, z: number) {
  let d = clearance(x, z, state.player.x, state.player.y);
  for (const enemy of state.enemies) {
    if (!enemy.dead) d = Math.min(d, clearance(x, z, enemy.x, enemy.y) * 2.4);
  }
  const t = Math.min(1, Math.max(0, (Math.sqrt(d) - 20) / 78));
  return .09 + .91 * t * t * (3 - 2 * t);
}

function undergrowth(e: Emit, x: number, z: number, n: number, a: number, time: number) {
  if (n < .12) {
    for (let i = 0; i < 2; i++) {
      e('drum', 0xffdbab, x + 10 * i, 5 - i, z + 5 * i, 2, 5 - i, 2);
      e('orb', i ? 0xf18a46 : 0xd44546, x + 10 * i, 10 - 3 * i, z + 5 * i, 8 - 3 * i, 5 - 2 * i, 8 - 3 * i, 0, 0, -.16, .15);
    }
    e('orb', 0xffe6bc, x - 2, 14, z + 3, 2, 1, 2);
    return;
  }
  const wind = .19 * Math.sin(time * 2.3 + x * .027 + z * .017);
  const fern = n > .69;
  if (fern) e('rock', 0x183630, x, .5, z, 10, 1, 7, a);
  for (let k = -1; k <= 1; k++) {
    const angle = a + k * 2.1, h = 6 + n * 6 - Math.abs(k);
    const tilt = .54 + k * .21 + wind * Math.cos(angle);
    const reach = h * Math.sin(tilt);
    e(fern ? 'gem' : 'cone', k === 1 ? 0x80a568 : k ? 0x305d51 : 0x49845d,
      x + reach * Math.sin(angle), h * Math.cos(tilt), z + reach * Math.cos(angle),
      fern ? 4 : 2.3, h, 1.6, angle, tilt);
  }
  if (n > .91) e('rock', lands.meadow.flower, x, 9, z, 4, 4, 4, a, 0, 0, .25);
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
  const { x: cx, y: cz } = state.player;
  const p = lands[state.chapterId], stage = getLevel(state.levelId).stage;
  const cell = 180, spacing = p === lands.meadow ? 60 : 63;
  const left = cx - halfWidth, right = cx + halfWidth, far = cz - halfDepth, near = cz + halfDepth;
  // Передний край расширен на высоту деревьев в проекции.
  for (let j = Math.floor((far - 55) / cell); j <= Math.floor((near + 130) / cell); j++) {
    for (let i = Math.floor((left - 70) / cell); i <= Math.floor((right + 70) / cell); i++) {
      const special = (i + 2) % 4 === 0 && (j + 1) % 3 === 0;
      const shift = p === lands.meadow && j === -1 && (i === 0 || i === -1) ? (i === 0 ? 52 : -46) : 0;
      const x = (i + .5 + (noise(i, j, 1) - .5) * .55) * cell + shift;
      const z = (j + (special ? .25 : .5) + (noise(i, j, 2) - .5) * .5) * cell;
      if (x < left - 70 || x > right + 70 || z < far - 55 || z > near + 130) continue;
      const size = scaleAt(state, x, z) * (special ? 1 : .68 + .46 * noise(i, j, 3));
      const angle = (noise(i, j, 4) - .5) * (special ? .53 : 1.6);
      const c = Math.cos(angle) * size, s = Math.sin(angle) * size;
      const local: Emit = (shape, color, u, h, v, w, r, d, yaw = 0, pitch, roll, glow) =>
        emit(shape, color, x + u * c + v * s, h * size, z + v * c - u * s,
          w * size, r * size, d * size, angle + yaw, pitch, roll, glow);
      if (special) landmark(local, p, stage);
      // Два фонаря по диагонали обрамляют стартовую поляну.
      else if (p === lands.meadow && ((i === -1 && j === 0) || (i === 1 && j === -1))) lampPost(local, p);
      else prop(local, p, noise(i, j, 5));
    }
  }
  for (let j = Math.floor((far - 24) / spacing); j <= Math.floor((near + 30) / spacing); j++) {
    for (let i = Math.floor((left - 24) / spacing); i <= Math.floor((right + 24) / spacing); i++) {
      const x = (i + noise(i, j, 6)) * spacing, z = (j + noise(i, j, 7)) * spacing;
      if (x < left - 24 || x > right + 24 || z < far - 24 || z > near + 30) continue;
      // Открытая площадка у старта оставляет видимыми руны и силуэт мага.
      if (p === lands.meadow && x*x + z*z < 113*113) continue;
      litter(emit, p, x, z, noise(i, j, 8), noise(i, j, 9) * 6.28, state.time);
    }
  }
}
