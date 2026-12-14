import { enemyRadius } from '../../core/systems/elites';
import type { Enemy, GameState, Vec } from '../../core/types';

type Emit = (
  shape: import('./geometry').Shape, color: number,
  x: number, y: number, z: number, rx: number, ry: number, rz: number,
  yaw?: number, pitch?: number, roll?: number, glow?: number,
) => void;

const sides = [-1, 1];
const ink = 0x160f26;
const gold = 0xffc465;
const bone = 0xffedc7;
const { sin, cos, PI } = Math;

// Дальние противники рисуются из простых форм без расчёта скелета.
function actor(emit: Emit, origin: Vec, scale: number, turn: number, flash: boolean): Emit {
  const c = cos(turn) * scale, s = sin(turn) * scale;
  return (shape, color, x, y, z, rx, ry, rz, yaw = 0, pitch = 0, roll = 0, glow = 0) => {
    const lit = flash && color !== ink;
    emit(shape, lit ? 0xfff3e7 : color, origin.x + c*x + s*z, y*scale, origin.y + c*z - s*x,
      rx*scale, ry*scale, rz*scale, yaw + turn, pitch, roll, lit ? 0.88 : glow);
  };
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
