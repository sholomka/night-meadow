import { enemyRadius } from '../../core/systems/elites';
import type { Enemy, GameState, Vec } from '../../core/types';
import { heroScale, runTier } from '../hero-tiers';

type Emit = (
  shape: import('./geometry').Shape, color: number,
  x: number, y: number, z: number, rx: number, ry: number, rz: number,
  yaw?: number, pitch?: number, roll?: number, glow?: number,
) => void;

const sides = [-1, 1];
const ink = 0x160f26;
const gold = 0xffc465;
const bone = 0xffedc7;
const steel = 0xb9d8ea;
const { sin, cos, PI } = Math;

// Один поворот для всей фигуры. При попадании сохраняем тёмные прорези масок.
function actor(emit: Emit, origin: Vec, scale: number, turn: number, flash: boolean): Emit {
  const c = cos(turn) * scale, s = sin(turn) * scale;
  return (shape, color, x, y, z, rx, ry, rz, yaw = 0, pitch = 0, roll = 0, glow = 0) => {
    const lit = flash && color !== ink;
    emit(shape, lit ? 0xfff3e7 : color, origin.x + c*x + s*z, y*scale, origin.y + c*z - s*x,
      rx*scale, ry*scale, rz*scale, yaw + turn, pitch, roll, lit ? 0.88 : glow);
  };
}

// Наклоняем голову целиком к камере. Детали лица вращаются в плоскости маски.
function mask(draw: Emit, height: number, depth: number, tilt: number) {
  const c = cos(tilt), s = sin(tilt);
  return (shape: Parameters<Emit>[0], color: number, x: number, y: number, z: number,
    rx: number, ry: number, rz: number, roll = 0, glow = 0) =>
    draw(shape, color, x, height + c*y + s*z, depth + c*z - s*y, rx, ry, rz, 0, -tilt, roll, glow);
}

const midnight = 0x121939, indigo = 0x293d86, silk = 0x506ed1, cyan = 0x27ecff;

function moonMage(draw: Emit, f: number, tier: number, t: number, walk: number, run: number) {
  const bronze = 0xcf8849, silver = 0x9ca8be, skin = 0xb46e51;
  const stride = sin(walk)*run;
  const bob = 0.4*sin(t*3) + 1.4*run*cos(2*walk);
  const pulse = 0.88 + 0.12*sin(t*5);
  const hand = 32 + bob, reach = 9 - f*stride*3;
  const leanBody = run*3;
  type Joint = [number, number, number];

  // Локальную ось Y направляем от нижнего сустава к верхнему.
  function limb(a: Joint, b: Joint, radius: number, color: number) {
    const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2];
    draw('orb', color, a[0]+x/2, a[1]+y/2, a[2]+z/2, radius, Math.hypot(x,y,z)/2 + 1.5,
      radius, 0, Math.atan2(z,y), Math.atan2(-x, Math.hypot(y,z)));
  }

  for (const s of sides) {
    const swing = s*stride;
    const lift = Math.max(0, s*cos(walk))*run;
    const x = s*3.4;
    const ankle: Joint = [x, 3 + lift*6, swing*11 - lift*3];
    const knee: Joint = [x, 14 + bob + lift*3, 1 + swing*5 + lift*6];
    limb(knee, [x, 27 + bob, 0], 2.8, midnight);
    limb(ankle, knee, 2.1, 0x39263a);
    draw('orb', ink, x, ankle[1]-1, ankle[2]+1.6, 2.3, 2, 4.3, 0, lift*0.48);

    // Полы плаща закреплены у плеч и отстают от шага.
    const sweep = 0.27 + run*0.55 + 0.08*sin(t*4 + s) + 0.09*s*stride;
    const flare = s*(0.21 + 0.14*run) - f*run*0.13;
    const fold = (offset: number, color: number, width: number, length: number) => {
      const angle = flare + s*offset;
      const drop = length*cos(angle);
      draw('gem', color, s*4 + length*sin(angle), 42 + bob - drop*cos(sweep), leanBody-3 - drop*sin(sweep),
        width, length + 2, 2, 0, sweep, angle);
    };
    fold(0, midnight, 9, 19);
    fold(0.19, indigo, 5, 18);
    fold(0.32, bronze, 1, 17);
    if (tier >= 1) fold(0.4, silk, 2, 15);

    // Передние складки поднимаются над коленом.
    const hem = 5 + lift*5 + Math.max(0, swing)*3;
    const trail = swing*5 - run*3;
    const pitch = Math.atan2(-trail, 29 + bob - hem);
    draw('robe', indigo, s*4, (29 + bob + hem)/2, trail/2, 6, Math.hypot(29 + bob - hem, trail)/2,
      8, 0, pitch);
    draw('drum', bronze, s*4, hem, trail, 6.1, 0.55, 8.1, 0, pitch);

    const elbow: Joint = [s*10, 32 + bob, leanBody - swing*4];
    const palm: Joint = s === f ? [s*16, hand, reach] : [s*11, 24 + bob + swing*2, 4 - swing*9];
    limb(elbow, [s*7, 41 + bob, leanBody], 3.1, indigo);
    limb(palm, elbow, 2.7, midnight);
    limb(palm, [palm[0]*0.8 + elbow[0]*0.2, palm[1]*0.8 + elbow[1]*0.2,
      palm[2]*0.8 + elbow[2]*0.2], 2.3, bronze);
    draw('orb', 0x59383a, ...palm, 1.9, 2.5, 2);
    draw('orb', midnight, s*6, 41 + bob, leanBody, 4.8, 3, 5, 0, 0, -s*0.32);
    draw('gem', bronze, s*7, 40 + bob, leanBody+4, 1, 4, 1, 0, 0, s*0.55);
    if (tier >= 2) {
      draw('gem', gold, s*9, 43 + bob, leanBody, 2, 5, 2, 0, -0.4, -s*0.65);
      draw('gem', cyan, s*10, 44 + bob, leanBody+1, 1, 3, 1, 0, -0.4, -s*0.65, pulse);
    }
    if (tier >= 3) {
      for (let i = 0; i < 3; i++) {
        draw('gem', i === 1 ? gold : silk, s*(11 + i*2), 41 + bob - i*3, leanBody-6,
          1.9, 10 - i, 2, 0, -0.6, -s*(0.62 + i*0.27));
      }
    }
  }

  draw('cone', midnight, 0, 24 + bob, -run*2, 11, 20, 8, 0, run*0.2);
  draw('orb', indigo, 0, 35 + bob, leanBody/2, 7.3, 10, 5, 0, run*0.23);
  draw('drum', ink, 0, 29 + bob, 0, 6.5, 1.6, 5);
  draw('gem', bronze, 0, 29 + bob, 5, 2.6, 2.6, 1);
  draw('gem', cyan, 0, 29 + bob, 5.8, 1.3, 1.6, 0.6, 0, 0, 0, pulse);
  draw('drum', skin, 0, 45 + bob, leanBody, 2.4, 3, 2.4);

  const face = mask(draw, 49 + bob, leanBody+1, 0.79 + 0.04*sin(t*2));
  face('orb', 0x8596b2, 0, 0, -1, 4.6, 5, 4.1);
  face('orb', skin, 0, -0.3, 1, 3.9, 4.8, 3.6);
  face('orb', silver, 0, -5, 2.7, 3.5, 4.5, 2.2);
  face('gem', silver, -stride, -8, 3, 2.8, 5, 1.7, -0.14*stride);
  const blink = Math.pow(Math.max(0, cos(t*1.9 + 2)), 150);
  for (const s of sides) {
    face('orb', silver, s*3.5, -2, 0, 1.1, 4.6, 2.5, s*0.12);
    face('orb', ink, s*1.55, 0, 4.42, 0.74, 0.54*(1 - blink*0.95), 0.38);
    face('orb', 0x534855, s*1.65, 0.89, 4.24, 1.45, 0.4, 0.46, s*0.19);
    face('orb', 0xc3c4c6, s*1.35, -2.65, 4.55, 1.85, 0.68, 0.75, -s*0.42);
    if (tier >= 4) {
      face('gem', gold, s*7, 9, 2, 1.5, 6, 1.5, -s*0.54);
      face('gem', cyan, s*10, 14, 2, 1.2, 2.4, 1.2, -s*0.54, 1);
    }
  }
  face('orb', 0xc38260, 0, -1, 4.55, 0.69, 1.4, 0.86);
  // Кончик шляпы свисает с противоположной от посоха стороны.
  face('orb', midnight, 0, 3.9, 0, 13, 1.35, 11, f*0.09);
  face('drum', bronze, 0, 3.9, 0, 12.6, 0.27, 10.6, f*0.09);
  face('cone', indigo, -f*2.7, 11, 0, 7.9, 8.7, 7, f*0.36);
  face('drum', midnight, -f*0.6, 5.6, 0, 7.2, 1.25, 6.5, f*0.09);
  face('gem', bronze, 0, 5.8, 6.5, 2.4, 2.9, 1);
  face('gem', cyan, 0, 5.8, 7.3, 1.25, 1.8, 0.7, 0, pulse);
  const bend = 1.92 + 0.14*sin(t*3) + 0.16*f*stride;
  face('orb', indigo, -f*5, 15, 0, 4, 3.3, 3.3, f*0.5);
  face('cone', indigo, -f*(6 + 5*sin(bend)), 15 + 5*cos(bend), 0, 3.2, 5, 3, f*bend);
  face('gem', bronze, -f*(6 + 10*sin(bend)), 14 + 10*cos(bend), 0, 1.3, 2, 1.3);

  // Серп и кристалл поворачиваются вместе с древком вокруг ладони.
  const lean = 0.32 + 0.04*sin(t*3) + 0.07*f*stride;
  const staff = (shape: Parameters<Emit>[0], color: number, x: number, y: number,
    radius: number, height: number, roll = 0, glow = 0) =>
    draw(shape, color, f*(16 + y*sin(lean) + x*cos(lean)), hand + y*cos(lean) - x*sin(lean),
      reach, radius, height, radius, 0, 0, f*(roll - lean), glow);
  staff('drum', 0x573552, 0, -5, 1.1, 23);
  for (const h of [-26, -5, 5, 17]) staff('drum', bronze, 0, h, 1.6, 0.95);
  staff('gem', cyan, 0, -27, 2, 3, 0, pulse);
  for (const s of sides) {
    staff('gem', bronze, s*3.6, 20, 2.5, 6, -s*0.96);
    staff('cone', bronze, s*6.8, 27, 2.1, 5, s*0.26);
  }
  staff('gem', cyan, 0, 28 + sin(t*4), 5, 8, 0, pulse);
  staff('orb', 0xdfffff, 0, 38 + sin(t*4), 1.6, 1.6, 0, 1);
}

const outfits = {
  warden: { cloth: 0x08605e, edge: 0x49d1ad, light: 0x89ffdf, armor: 0x518596 },
  seer:   { cloth: 0x8c225f, edge: 0xff81bc, light: 0xffb3ff, armor: 0x42174f },
  knight: { cloth: 0x2148a1, edge: 0x72caff, light: 0x89faff, armor: 0x628bc0 },
};

export function heroModel(emit: Emit, state: GameState, walk: number, run: number): void {
  const { player, heroId, time: t } = state;
  const f = player.facing;
  const tier = runTier(state.heroRank, player.level).index;
  const stride = sin(walk)*run;
  const draw = actor(emit, player, heroScale(tier,player.level), f*0.23 + stride*0.07, player.invuln > 0 && cos(t*32) > 0);
  if (heroId === 'mage') return moonMage(draw, f, tier, t, walk, run);
  const seer = heroId === 'seer', warden = heroId === 'warden';
  const armored = warden || heroId === 'knight';
  const { cloth, edge, light, armor } = outfits[heroId];
  const trim = tier >= 2 || seer ? gold : steel;
  const bob = seer ? 3 + 1.6*sin(t*3) : 0.6*sin(t*3) + 2*Math.abs(stride);
  const pulse = 0.8 + 0.18*sin(t*5);

  for (const s of sides) {
    const step = s*stride;
    if (!seer) {
      const lift = 4*Math.max(0, -s*cos(walk))*run;
      draw('drum', armor, s*5, 9 + lift, step*4, 3.6, 6, 3.6, 0, -step*0.4);
      draw('orb', ink, s*5, 3 + lift, 1.5 + step*6, 4, 3, 5.2);
    }
    // Две полы плаща расходятся при беге.
    const sweep = 0.38 + run*0.48 + 0.09*sin(t*4 + s);
    const length = seer ? 17 : 13;
    draw(seer ? 'gem' : 'box', cloth, s*8, 29 + bob - length*cos(sweep), -5 - length*sin(sweep),
      seer ? 4 : 7, length + 2, 1.8, 0, sweep, s*(seer ? 0.48 : 0.22));
    if (tier >= 1) draw('gem', edge, s*12, 22 + bob, -6 - 10*sin(sweep), 3, 13, 2, 0, sweep, s*0.45);
  }
  draw('cone', cloth, 0, 23 + bob, 0, armored ? 11 : 13, 13, 10);
  draw('drum', armor, 0, 25 + bob, 0, 9, 7, 7);
  draw('drum', ink, 0, 19 + bob, 0, 10, 2, 8);
  draw('gem', trim, 0, 19 + bob, 8, 3, 3, 1.5);
  draw('orb', cloth, 0, 31 + bob, 0, 12, 5, 9);
  draw('gem', light, 0, 28 + bob, 9, 3, 4, 2, 0, 0, 0, pulse);
  if (tier >= 1) draw('drum', trim, 0, 11 + bob, 0, armored ? 11 : 13, 1, 10);

  const hand = 23 + bob, reach = 7 - f*stride*3;
  for (const s of sides) {
    const z = 7 - s*stride*3;
    draw('orb', armor, s*13, 26 + bob, z/2, 4, 7, 4, 0, -0.6, s*0.4);
    draw('orb', ink, s*16, hand, z, 3.7, 3.7, 4);
    const width = armored ? 7 : 5;
    draw('rock', armored ? steel : cloth, s*11, 31 + bob, 0, width, 5, width);
    if (tier >= 2) {
      draw('drum', trim, s*11, 31 + bob, 0, width + 1, 1.3, width + 1, 0, 0, -s*0.28);
      draw('gem', light, s*12, 35 + bob, 3, 2, 3, 2, 0, 0, -s*0.35, pulse);
    }
    if (tier >= 3) {
      for (let i = 0; i < 3; i++) {
        draw('gem', i === 1 ? trim : edge, s*(15 + i*2), 36 + bob - i*3, -7,
          2.4, 11 - i, 2, 0, -0.55, -s*(0.42 + i*0.28));
      }
    }
  }

  const face = mask(draw, 40 + bob, 1.5, 0.58 + 0.04*sin(t*2));
  face('orb', armored ? armor : cloth, 0, 0, 0, 11, 11, 10);
  face('orb', ink, 0, -1, 6, 9, armored ? 5 : 8, 5);
  const blink = Math.pow(Math.max(0, cos(t*1.9 + 2)), 150);
  for (const s of sides) {
    face('orb', light, s*3.8, -0.3, 10.6, 1.75, (armored ? 1.4 : 2.3)*(1 - blink*0.92), 0.85, s*0.22, 1);
    if (armored) {
      face('gem', steel, s*7, -4, 8, 3.6, 6, 2, -s*0.22);
      face('box', trim, s*4.8, 2.4, 9, 5, 1, 1.2, s*0.18);
    } else {
      face('gem', edge, s*8, -4, 7, 2.4, 7, 2, s*0.13);
    }
    if (tier >= 4) {
      face('gem', gold, s*9, 9, 3, 2, 8, 2, -s*0.47);
      face('gem', light, s*12, 14, 3, 1.7, 3, 1.7, -s*0.47, 1);
    }
  }
  if (seer) {
    face('cone', cloth, 0, 10, -2, 11, 11, 9);
    for (const s of sides) {
      face('gem', trim, s*5, 6, 7, 1.6, 7, 2, s*0.88);
      face('gem', gold, s*10, -7, 6, 1.5, 4, 1.5, 0.16*sin(t*4));
    }
    face('orb', ink, 0, 7, 7, 4, 2.6, 2);
  } else {
    face('gem', steel, 0, -3, 10, 1.8, 6, 1.5);
    if (warden) {
      face('orb', edge, 0, 12, -5, 3, 5, 12);
      face('gem', cloth, 0, 10, -16, 3, 9, 5, stride*0.4);
    } else {
      for (const s of sides) {
        face('gem', steel, s*11, 6, 0, 3, 9, 4, -s*0.55);
        face('cone', edge, s*14, 13, 0, 3, 6, 3, s*0.2);
      }
    }
  }
  face('gem', trim, 0, 7, 9, 3.3, 4.5, 2);
  face('gem', light, 0, 7, 10.6, 1.9, 2.9, 1, 0, pulse);

  const x = f*16;
  if (warden) {
    draw('drum', 0x713540, x, hand + 1, reach, 1.6, 21, 1.6);
    for (const h of [-17, 12, 19]) draw('drum', trim, x, hand + h, reach, 2.3, 1.4, 2.3);
    const z = 7 + f*stride*3;
    draw('drum', trim, -x, hand, z + 2, 10, 2, 10, 0, 1);
    draw('drum', cloth, -x, hand + 1.5, z + 4, 8, 1, 8, 0, 1);
    draw('gem', light, -x, hand + 3, z + 5, 4, 6, 2, 0, -0.57, 0, pulse);
    draw('gem', steel, x + f*2, hand + 24, reach, 4, 10, 2, 0, 0, -f*0.34);
    if (tier >= 1) draw('gem', light, x + f*5, hand + 30, reach, 2.5, 8, 2, 0, 0, f*0.23, pulse);
  } else {
    const y = hand + 12 + sin(t*4);
    draw(seer ? 'orb' : 'gem', light, x + 3*f, y, reach, 5, seer ? 5 : 9, 5, t, 0, 0, pulse);
    for (let i = 0; i < 3 + tier; i++) {
      const a = i*2*PI/(3 + tier) + t*2;
      draw('gem', seer ? gold : edge, x + 3*f + 7*cos(a), y + 3*sin(a), reach + 6*sin(a), 1.3, 2, 1.3);
    }
  }
}

export function enemyModel(emit: Emit, enemy: Enemy, state: GameState): void {
  const { kind, phase, elite } = enemy;
  const t = state.time;
  const turn = 0.35*Math.tanh((state.player.x - enemy.x)/55);
  // В локальной системе радиус всех чудовищ равен десяти.
  const draw = actor(emit, enemy, enemyRadius(enemy)/10, turn, enemy.flash > 0);
  const wave = sin(t*6 + phase);
  const eye = elite ? gold : 0xff4659;
  if (elite) {
    for (const s of sides) draw('gem', gold, s*3, 22 + wave, 0, 1.6, 3.2, 1.6, 0, 0, -s*0.52, 0.75);
    draw('gem', bone, 0, 24 + wave, 0, 1.8, 3.6, 1.8, 0, 0, 0, 1);
  }
  switch (kind) {
    case 'boss':
      boss(draw, state.chapterId, t + phase);
      break;
    case 'slime': {
      const h = 8 + wave, w = 10 - wave*0.65;
      draw('orb', 0x479847, 0, h, 0, w, h, w);
      draw('orb', 0x82d34f, 0, h*1.35, 0, w*0.89, h*0.78, w*0.89);
      draw('orb', 0xd8ff83, -3, h*2, 1, 2.4, 1, 1.6);
      draw('orb', ink, 0, h*1.18, w*0.93, 3.6, 1.6, 1);
      for (const s of sides) {
        draw('orb', ink, s*3.6, h*1.63, w*0.74, 2.3, 2.4, 1.8);
        draw('orb', eye, s*3.6, h*1.73, w*0.87, 1, 1.2, 1, 0, 0, 0, 1);
        draw('cone', bone, s*2, h*1.16, w, 0.8, 1.5, 0.8, 0, PI);
      }
      break;
    }
    case 'rotcap': {
      const h = 12 + wave;
      draw('drum', 0xb89369, 0, h/2, 0, 5, h/2, 5);
      draw('orb', ink, 0, h - 3, 4, 4.5, 3, 2);
      draw('orb', 0xfc9b58, 0, h, -1, 10, 2.2, 8);
      draw('orb', 0xba3535, 0, h + 2, -2, 10, 6, 8, 0, -0.36, wave*0.12);
      for (const s of sides) {
        draw('orb', bone, s*4, h + 7, -1 + s*2, 2, 1, 1.5);
        draw('gem', elite ? gold : 0xffed73, s*2, h - 2, 6, 1, 1.7, 1, 0, 0, s*0.2, 1);
        draw('rock', 0x73352e, s*4, 2 + Math.max(0, s*wave)*2, 2, 3, 2, 4);
      }
      break;
    }
    case 'bat':
    case 'gargoyle': {
      const stone = kind === 'gargoyle';
      const hide = stone ? 0x92857f : 0x552f79;
      const h = 13 + 1.6*wave;
      const flap = sin(t*(stone ? 8 : 16) + phase)*0.72;
      draw(stone ? 'rock' : 'orb', hide, 0, h - 3, -1, 5.5, 6, 5);
      draw('rock', stone ? 0x544d52 : ink, 0, h, 3, 6, 5, 5);
      for (const s of sides) {
        draw('cone', hide, s*4, h + 4, 2, 2.5, 5, 2.5, 0, 0, -s*0.32);
        draw('orb', eye, s*2.2, h + 2, 6.7, 1.4, 1.2, 1, 0, 0, s*0.4, 1);
        // Плечо крыла и загнутый край перепонки вращаются вокруг одного сустава.
        const x = 4 + 6*cos(flap), y = h + 6*sin(flap);
        draw(stone ? 'box' : 'gem', hide, s*x, y, -1, 7, 1.7, 5, 0, -0.38, s*flap);
        draw('gem', stone ? 0xcaba98 : 0xa262cc, s*(2*x - 4), 2*y - h, -2,
          3, 6, 2, 0, -0.5, s*(flap - 0.75));
      }
      break;
    }
    case 'golem':
    case 'iceGolem': {
      const ice = kind === 'iceGolem';
      const hide = ice ? 0x5586b9 : 0x625e68;
      const ridge = ice ? 0xb4eeff : 0xa19891;
      const h = 10 + Math.abs(wave);
      draw('rock', hide, 0, h, 0, 9, 8, 7);
      draw('box', ink, 0, h + 4, 4, 5, 4, 3, 0, -0.5);
      for (const s of sides) {
        draw('box', hide, s*4, 4, s*wave*2, 3.4, 4, 4);
        draw('rock', ridge, s*8, h, -s*wave*3, 4.3, 6, 5, 0, s*wave*0.3);
        draw(ice ? 'gem' : 'box', ridge, s*4, h + 6, 0, 4, ice ? 7 : 3.5, 5, 0, -0.24, -s*0.32);
        draw('box', ice && !elite ? 0x65ffff : eye, s*2, h + 5.8, 6.7, 1.6, 0.8, 1, 0, -0.5, s*0.28, 1);
      }
      break;
    }
    case 'lurker': {
      const h = 9 + wave;
      draw('orb', 0x386052, 0, h - 1, -2, 8, 7, 9);
      draw('orb', ink, 0, h, 5, 7, 5, 4);
      draw('orb', 0x68934c, 0, h + 3, 4, 8, 4, 5);
      draw('cone', 0xc0e953, 0, h + 7, -1, 3, 5, 3, 0, -0.55);
      for (const s of sides) {
        draw('orb', elite ? gold : 0xff9938, s*4, h + 6, 6, 2, 2, 2, 0, 0, 0, 0.9);
        draw('cone', bone, s*4, h, 8, 1.3, 3, 1.3, 0, PI);
        draw('rock', 0x5d8656, s*8, 5, 3 + s*wave*3, 3, 5, 5, 0, -0.4, s*0.26);
      }
      break;
    }
    case 'ghost':
    case 'wraith': {
      const frost = kind === 'wraith';
      const shroud = frost ? 0x469acc : 0xb2bbda;
      const h = 14 + wave*1.4;
      draw('cone', shroud, 0, h - 5, -2, 6, 7, 5, 0, PI + 0.4);
      draw(frost ? 'rock' : 'orb', shroud, 0, h, 0, 7, 7, 6);
      draw('orb', ink, 0, h + 1, 4, 5, 5, 3, 0, -0.5);
      draw('orb', 0x433452, 0, h, 7, 1.4, 2, 1);
      for (const s of sides) {
        draw('gem', frost && !elite ? 0x90ffff : eye, s*2, h + 3, 6, 1.2, 1.7, 1.2, 0, 0, s*0.34, 1);
        draw('gem', shroud, s*7, h - 3 + s*wave, 1, 2.3, 6, 2, 0, -0.7, s*0.45);
        draw('gem', frost ? 0xc4faff : shroud, s*5, h + (frost ? 4 : -7), -1, 2, 6, 2, 0, -0.5, -s*0.45);
      }
      break;
    }
  }
}

function boss(draw: Emit, chapter: GameState['chapterId'], t: number): void {
  const sway = sin(t*3);
  const h = 12 + 0.6*sway;
  const face = mask(draw, h, 5, 0.65);
  const king = chapter === 'ruins', bog = chapter === 'marsh';
  const fire = king ? 0xf38bff : bog ? 0xffc735 : 0xff4933;
  const hide = king ? 0x564465 : bog ? 0x406149 : 0x783338;
  const ridge = king ? 0xa697ae : bog ? 0x91aa43 : 0xcf9046;
  const pulse = 0.8 + 0.2*sin(t*5);
  if (chapter === 'peaks') {
    // Расколотая ледяная роза. Два венца осколков пульсируют в противофазе.
    draw('gem', 0x2a559e, 0, h - 2, 0, 9, 10, 8, t*0.4);
    for (let i = 0; i < 12; i++) {
      const a = i*PI/6 + 0.12*sway;
      const r = 7 + (i%2 ? sway : -sway)*0.7;
      face('gem', i%2 ? 0x488dcf : 0xabedff, sin(a)*r, cos(a)*r, -3,
        2.4, i%2 ? 4 : 7, 3, -a);
      face('gem', 0xd9fcff, sin(a)*r, cos(a)*r, -0.5, 0.8, 3, 1, -a, 0.45);
      face('gem', 0x28528b, sin(a)*5, cos(a)*5, 1, 2, 3, 2, -a + 0.4);
    }
    face('rock', ink, 0, 0, 2, 5, 5, 3);
    face('gem', 0x47eeff, 0, 0, 4, 4*pulse, 5*pulse, 3, 0, pulse);
    face('gem', 0xffffff, 0, 0, 6, 1.4, 3, 1.5, 0, 1);
    return;
  }
  draw(king ? 'box' : 'orb', hide, 0, 9, 0, 9, 9, 8);
  for (const s of sides) {
    draw('rock', hide, s*5, 4, s*sway, 5, 5, 5);
    draw(king ? 'box' : 'rock', ridge, s*8, h, -1, 4, 4, 5, 0, 0, -s*0.24);
    draw('rock', hide, s*10, 7 + s*sway, 3, 4, 5, 5);
    for (let i = -1; i <= 1; i++) {
      draw(king ? 'box' : 'cone', king ? gold : bone, s*10 + i*1.6, 5 + s*sway, 7, 0.85, 2.5, 1, 0, 2.3);
    }
  }
  face(king ? 'box' : 'rock', ridge, 0, 0, 0, 7.5, 7, 5);
  face('orb', ink, 0, -2.7, 4, 6, 2.8 + sway*0.4, 2);
  for (const s of sides) {
    face('orb', ink, s*3, 1.6, 4, 3.2, 2.5, 1.8, s*0.26);
    face('orb', fire, s*3, 1.6, 5.5, 1.7, 1.1, 0.7, s*0.26, 1);
    face('gem', bone, s*3, 1.6, 6, 0.4, 1, 0.4, 0, 1);
    face('gem', hide, s*3.6, 3.4, 4.7, 4.5, 1.3, 1.4, s*0.32);
    for (let i = 0; i < 3; i++) {
      face(king ? 'box' : 'cone', king ? ridge : bone, s*(1 + i*1.7), -2, 5.6,
        0.7, king ? 2 : 1 + i*0.48, 0.7, PI + s*0.12);
    }
    if (king) {
      for (let i = 0; i < 3; i++) {
        draw('box', ridge, s*9, 8 + 3*i, 0, 3.5, 1.35, 4, s*0.16);
        draw('gem', fire, s*10, 9 + 3*i, 4, 0.8, 1.6, 0.8, 0, -0.6, 0, pulse);
      }
    } else if (bog) {
      for (let i = 0; i < 4; i++) {
        const x = s*(3 + i*2);
        draw('drum', 0x86853a, x, 15 + i%2, -5, 0.35, 6, 0.35, 0, -0.25, -s*0.2 + sway*0.1);
        draw('orb', 0xb86440, x + s - sway*0.5, 20 + i%2, -6, 0.9, 2, 0.9);
        face('orb', hide, x, 5 - i*1.5, 2, 1.7, 1.7, 1.7);
        face('orb', fire, x, 5 - i*1.5, 3.5, 1, 1, 0.8, 0, pulse);
        face('gem', 0x8db642, x, -4, 2, 1, 4 + sin(t*3 + i), 1, sway*0.14);
      }
    } else {
      // Ветви костяных рогов.
      face('drum', 0xb6784c, s*8, 5, 0, 1.6, 5, 1.6, -s*0.98);
      face('cone', bone, s*12, 10, 0, 1.7, 4, 1.7, -s*0.2);
      face('cone', bone, s*9, 9, 0, 1.3, 3.5, 1.3, s*0.3);
      face('cone', bone, s*14, 9, 0, 1, 3, 1, -s*0.98);
      face('gem', bone, s*6, -1, 3, 1.8, 4, 2, -s*0.45);
    }
  }
  if (king) {
    face('box', gold, 0, 6, 2, 8, 1, 3);
    for (let i = -2; i <= 2; i++) {
      face('gem', gold, i*3.4, 8, 2, 2, 5 - Math.abs(i), 2, -i*0.15);
      face('gem', fire, i*3.4, 8, 4, 0.8, 1.6, 0.8, 0, pulse);
    }
  }
  face('gem', ink, 0, 4, 5, 2, 3, 1);
  face('gem', fire, 0, 4, 6, 1.2, 2, 1, 0, pulse);
}
