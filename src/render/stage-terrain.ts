import type { ChapterId } from '../core/campaign';
import type { Stage } from '../core/levels';

type Brush = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const ARENA_X = 204, ARENA_Y = 148;

export const STAGE_LOOKS = {
  4: { landscape: 'interior', decorStride: 2, dusk: true, arena: false },
  5: { landscape: 'outskirts', decorStride: 1, dusk: true, arena: false },
  6: { landscape: 'interior', decorStride: 2, dusk: true, arena: true },
  1: { landscape: 'outskirts', decorStride: 2, dusk: true, arena: false },
  2: { landscape: 'interior', decorStride: 1, dusk: false, arena: false },
  3: { landscape: 'interior', decorStride: 1, dusk: false, arena: true },
} as const satisfies Record<Stage, object>;

export const TERRAIN_PALETTES = {
  meadow: { dusk: '#ab806a', stone: '#69655d', face: '#393940', floor: '#31262b', light: '#c7806b', sides: 5 },
  marsh: { dusk: '#849a7b', stone: '#546a60', face: '#2d4944', floor: '#172e2d', light: '#78c6aa', sides: 3 },
  ruins: { dusk: '#bf9478', stone: '#807073', face: '#49404a', floor: '#342a30', light: '#e9a474', sides: 4 },
  peaks: { dusk: '#99b2c3', stone: '#91b2bd', face: '#465c74', floor: '#233345', light: '#9ad9ef', sides: 6 },
} satisfies Record<ChapterId, object>;

function polygon(g: Brush, color: string, ...points: number[]) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.closePath();
  g.fill();
}

function line(g: Brush, color: string, width: number, ...points: number[]) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.stroke();
}

function pool(g: Brush, color: string, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = color;
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
}

function halo(g: Brush, color: string, x: number, y: number, r: number) {
  const glow = g.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color + '99');
  glow.addColorStop(0.42, color + '42');
  glow.addColorStop(1, color + '00');
  g.fillStyle = glow;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// Силуэт с тёмной боковой гранью: от низкого камня до ледяной иглы.
function monolith(g: Brush, chapter: ChapterId, x: number, y: number, w: number, h: number) {
  const look = TERRAIN_PALETTES[chapter];
  pool(g, '#0f141a80', x + 5, y + 2, w * 1.5, 5);
  polygon(g, look.face, x - w, y - 3, x - w * .7, y - h * .8, x + w * .25, y - h, x + w * .9, y - h * .55, x + w, y - 2, x + 2, y + 2);
  polygon(g, look.stone, x - w, y - 3, x - w * .7, y - h * .8, x + w * .25, y - h, x + 1, y - h * .42, x - 2, y);
}

function outskirts(g: Brush, chapter: ChapterId, left: number, top: number, size: number) {
  const middle = (x: number) => x * 0.19 + 39 * Math.sin(x / 177) + 32;
  // Тропы повторяются поперёк мира. Шаг вдоль них отсчитывается от мирового нуля.
  const first = Math.floor((top - middle(left + size) - 170) / 420);
  const last = Math.ceil((top + size - middle(left) + 170) / 420);
  for (let lane = first; lane <= last; lane++) {
    const yAt = (x: number) => middle(x) + lane * 420;
    const points: number[] = [];
    for (let x = left - 48; x <= left + size + 48; x += 16) points.push(x, yAt(x));
    if (chapter === 'meadow') {
      line(g, '#55473491', 43, ...points);
      line(g, '#54473366', 29, ...points);
    } else if (chapter === 'marsh') {
      line(g, '#0a191b', 60, ...points);
    }
    for (let x = Math.floor((left - 80) / 12) * 12; x < left + size + 80; x += 12) {
      const y = yAt(x);
      if (chapter === 'marsh') {
        polygon(g, x % 36 ? '#4b4037' : '#56493c', x - 5, y - 19, x + 7, y - 17, x + 4, y + 17, x - 7, y + 14);
        line(g, '#776349', 1, x - 3, y - 17, x - 5, y + 9);
      }
      if (x % 60 !== 0) continue;
      if (chapter === 'meadow' || chapter === 'marsh') {
        const offset = chapter === 'meadow' ? -30 : -18;
        if (x % 420 !== 0) {
          line(g, '#655446', 3, x, y + offset - 12, x + 60, yAt(x + 60) + offset - 12);
          line(g, '#514436', 2, x, y + offset - 5, x + 60, yAt(x + 60) + offset - 5);
        }
        polygon(g, '#76624c', x - 3, y + offset, x - 4, y + offset - 19, x, y + offset - 22, x + 2, y + offset - 1);
      } else if (chapter === 'ruins' && x % 300 !== 0) {
        for (let row = 0; row < 3; row++) for (let brick = 0; brick < 2; brick++) {
          const bx = x + brick * 28 + (row % 2) * 4, by = y - row * 9;
          polygon(g, row === 2 ? '#645b60' : '#49434a', bx, by, bx + 26, by + 3, bx + 26, by + 11, bx, by + 8);
          line(g, '#817578', 1, bx, by, bx + 26, by + 3);
        }
      } else if (chapter === 'peaks') {
        const height = 13 + 19 * Math.abs(Math.sin(x * 0.03));
        polygon(g, '#354451', x - 32, y + 4, x - 12, y - height * .8, x + 4, y - height, x + 33, y + 5);
        polygon(g, '#8398a4', x - 18, y - height * .57, x - 12, y - height * .8, x + 4, y - height, x + 17, y - height * .5, x + 4, y - height * .7, x - 4, y - height * .56);
      }
    }
  }
}

function deepLandmark(g: Brush, chapter: ChapterId, seed: number) {
  if (chapter === 'meadow') {
    for (let i = 0; i < 5; i++) {
      const x = (i % 3) * 30 - 30, y = Math.floor(i / 3) * 30 + Math.sin(i + seed) * 4;
      pool(g, '#39352f', x, y + 7, 9, 15);
      if (i === 0 || i === 3) {
        polygon(g, '#656365', x - 3, y, x - 4, y - 15, x - 10, y - 15, x - 10, y - 19, x - 4, y - 19, x - 5, y - 25, x, y - 25, x + 1, y - 20, x + 7, y - 20, x + 7, y - 16, x + 1, y - 16, x + 2, y);
      } else {
        monolith(g, chapter, x, y, 8, 18);
        line(g, '#29282b', 1, x - 4, y - 9, x + 2, y - 9);
      }
    }
  } else if (chapter === 'marsh') {
    pool(g, '#0d2226', 0, 5, 50, 17);
    g.rotate(Math.sin(seed) * .32);
    polygon(g, '#59473a', -44, -6, -25, -15, 17, -13, 43, -2, 20, 9, -23, 7);
    polygon(g, '#192929', -38, -6, -18, -11, 16, -9, 35, -2, 14, 4, -22, 3);
    for (const x of [-21, -7, 14]) line(g, '#74604c', 3, x, -10, x - 3, 4);
    line(g, '#574a3b', 3, 5, 0, 11, -28);
    halo(g, '#82c6a9', 34, -10, 20);
    pool(g, '#a8d7b7', 34, -10, 2, 3);
  } else if (chapter === 'ruins') {
    for (const x of [-40, 40]) {
      polygon(g, '#514953', x - 15, 8, x + 13, 8, x + 18, 15, x - 18, 15);
      polygon(g, '#6d646a', x - 12, 1, x + 12, 1, x + 13, 8, x - 13, 8);
      polygon(g, '#635c68', x - 9, 1, x - 5, -19, x - 8, -22, x - 3, -31, x + 5, -30, x + 9, -21, x + 6, -16, x + 11, 1);
      polygon(g, '#888188', x - 6, -30, x - 7, -39, x - 2, -44, x + 5, -41, x + 5, -33, x, -30);
      line(g, '#46424a', 2, x + 2, -25, x - 2, -15, x + 1, -2);
    }
  } else {
    g.rotate(Math.sin(seed) * .17);
    polygon(g, '#0e1624', -83, -24, -48, -12, -29, -17, 4, -3, 25, -5, 79, 16, 42, 12, 17, 20, -7, 11, -31, 10, -55, -6);
    polygon(g, '#435d72', -83, -24, -48, -12, -29, -17, 4, -3, 25, -5, 79, 16, 26, 0, 4, 3, -30, -9, -47, -7);
    line(g, '#7a97a8', 2, -78, -23, -48, -12, -29, -17, 4, -3, 25, -5, 68, 12);
    line(g, '#4e677a', 2, -55, -6, -31, 10, -7, 11, 17, 20, 42, 12);
    for (let i = 0; i < 3; i++) monolith(g, chapter, -56 + i * 18, -17 + Math.sin(i + seed) * 5, 8, 12 + 18 * Math.abs(Math.sin(seed + i)));
  }
}

function arena(g: Brush, chapter: ChapterId) {
  const { floor, light, face, sides } = TERRAIN_PALETTES[chapter];
  pool(g, face, 0, 0, ARENA_X, ARENA_Y);
  pool(g, floor, 0, 0, ARENA_X - 5, ARENA_Y - 4);
  g.save();
  g.scale(1, ARENA_Y / ARENA_X);
  for (const radius of [59, 65, 157, 177, 190]) {
    g.strokeStyle = light + '61'; g.lineWidth = radius === 177 ? 3 : 1;
    g.beginPath(); g.arc(0, 0, radius, 0, TAU); g.stroke();
  }
  for (let i = 0; i < 24; i++) {
    g.save(); g.rotate(i * TAU / 24);
    line(g, light + '65', 2, 161, -4, 171, 0, 161, 4);
    g.restore();
  }
  for (let i = 0; i < sides; i++) {
    g.save(); g.rotate(i * TAU / sides);
    polygon(g, light + '30', 0, -55, 9, -20, 0, -5, -9, -20);
    line(g, light + '73', 1, 0, -55, 0, -16);
    g.restore();
  }
  halo(g, light, 0, 0, 85);
  g.restore();
  for (let i = 0; i < 16; i++) {
    const x = ARENA_X * Math.cos(i * TAU / 16), y = ARENA_Y * Math.sin(i * TAU / 16);
    monolith(g, chapter, x, y, 10, chapter === 'peaks' ? 43 : 24);
    if (chapter === 'ruins' || chapter === 'marsh') {
      polygon(g, face, x - 13, y - 25, x + 13, y - 25, x + 7, y - 18, x - 7, y - 18);
      polygon(g, light, x - 6, y - 25, x - 3, y - 32, x, y - 29, x + 3, y - 37, x + 6, y - 25);
    }
    halo(g, light, x, y - 23, 25);
  }
}

export function bakeStageTerrain(g: Brush, chapter: ChapterId, stage: Stage, left: number, top: number, size: number) {
  g.save();
  g.translate(-left, -top);
  if (STAGE_LOOKS[stage].landscape === 'outskirts') outskirts(g, chapter, left, top, size);
  else {
    // Поля захвата включают силуэты соседних ячеек, пересекающие шов чанков.
    for (let row = Math.floor((top - 120) / 190); row <= Math.ceil((top + size + 120) / 190); row++) {
      for (let col = Math.floor((left - 220) / 305); col <= Math.ceil((left + size + 220) / 305); col++) {
        const seed = row * 17 + col * 37;
        const x = col * 305 + 83 * Math.sin(seed) + 82, y = row * 190 + 35 * Math.cos(seed) - 87;
        if (x + 90 < left || x - 90 > left + size || y + 66 < top || y - 70 > top + size) continue;
        g.save(); g.translate(x, y);
        deepLandmark(g, chapter, seed);
        g.restore();
      }
    }
    if (STAGE_LOOKS[stage].arena && left < ARENA_X + 40 && left + size > -ARENA_X - 40 && top < ARENA_Y + 40 && top + size > -ARENA_Y - 70) arena(g, chapter);
  }
  g.restore();
}
