import type { HeroId } from '../core/campaign';
import type { GameState } from '../core/types';
import type { WorldGPU } from './three/gpu';

export type Ornament = {
  slot: import('../core/equipment').Slot;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  color: string;
};

type Emit = WorldGPU['emit'];
const rank = { common: 0, rare: 1, epic: 2, legendary: 3 };
const sides = [-1, 1];
const ink = '#100d20';
const light = '#fff6db';
const { sin, cos, PI } = Math;

// Длинные перья мага, широкие пластины Стражницы, ленты Провидицы и ледяные пики рыцаря.
const styles = {
  sovereign: { metal: '#ffdc91', brow: 17, width: 5, shoulder: 8, rise: 1, tilt: .54, breath: .7, rate: 2 },
  mage:   { metal: '#edb76e', brow: 16, width: 6, shoulder: 7, rise: 2, tilt: .71, breath: .7, rate: 2.2 },
  warden: { metal: '#ffda91', brow: 18, width: 5, shoulder: 9, rise: 4, tilt: .54, breath: .5, rate: 2 },
  seer:   { metal: '#c4f6ed', brow: 18, width: 4.5, shoulder: 6, rise: -3, tilt: .54, breath: 1.2, rate: 2.4 },
  knight: { metal: '#bbddff', brow: 15, width: 6, shoulder: 8, rise: 6, tilt: .54, breath: .8, rate: 2.4 },
};

function facet(g: CanvasRenderingContext2D, color: string, ...points: number[]): void {
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i+1]!);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function jewel(g: CanvasRenderingContext2D, color: string, w: number, h: number): void {
  facet(g, ink, 0,-h-.7, w+.7,0, 0,h+.7, -w-.7,0);
  facet(g, color, 0,-h, w,0, 0,h, -w,0);
  facet(g, light, 0,-h, 0,.3, -w,0);
  facet(g, '#130a3066', 0,h, 0,.3, w,0);
}

export function drawAdornments(
  g: CanvasRenderingContext2D, items: readonly Ornament[], hero: HeroId, time: number, facing: number,
): void {
  const { metal, brow, width, shoulder, rise, breath, rate } = styles[hero];
  for (const { slot, rarity, color } of items) {
    const r = rank[rarity];
    g.save();
    g.scale(facing, 1);
    g.translate(0, sin(time * rate) * breath);
    if (slot === 'crown') {
      g.translate(1, -brow);
      for (const side of sides) {
        g.save();
        g.scale(side, 1);
        const tip = width + r * .8;
        const y = -3 - r - rise * .35;
        facet(g, ink, 0,1.3, width+.6,0, tip+.7,y-1, width-2,-2, 0,-3);
        facet(g, metal, 0,.6, width,-.5, tip,y, width-1.6,-2, 0,-1);
        if (r >= 1) facet(g, color, 1,-1, 3,-2, 3+r*.4,-4-r, width-1,-1.7);
        if (r >= 2) facet(g, light, tip,y-2, tip+.8,y-.6, tip,y+.6, tip-.8,y-.6);
        g.restore();
      }
      g.translate(0, -1.6-r*.45);
      jewel(g, color, 1.6 + r*.2, 2 + r*.45);
      if (r === 3) {
        g.translate(0, -5.8 + .5*sin(time*3));
        jewel(g, metal, .9, 1.4);
      }
    } else if (slot === 'mantle') {
      for (const side of sides) {
        g.save();
        g.scale(side, 1);
        g.translate(shoulder, -4);
        for (let i = r; i >= 0; i--) {
          const x = 4 + r*1.6 - i*.8;
          const y = -rise + i*2.7 + sin(time*3-i*.6)*.65;
          facet(g, ink, -2,0, x+1,y-1, x-1,y+3, 0,4);
          facet(g, i % 2 ? metal : color, -2,0, x,y, x-1.6,y+2, 0,3.5);
          facet(g, '#130e32aa', 0,1, x,y, x-1.6,y+2, 0,3.5);
        }
        facet(g, metal, -3,0, 0,-2.8, 3,-1, 1,4);
        jewel(g, color, 1.4, 1.8);
        g.restore();
      }
    } else if (slot === 'armor') {
      for (const side of sides) {
        facet(g,ink,side*4,0,side*12,1,side*14,7,side*7,6);
        facet(g,color,side*4,1,side*11,2,side*13,6,side*7,5);
        facet(g,metal,side*7,2,side*11,2,side*13,6);
      }
    } else if (slot === 'weapon') {
      g.translate(-10,6); g.rotate(-.53);
      facet(g,metal,-1,6,-2,-12,0,-18-r,2,-12,1,6);
      facet(g,color,0,0,0,-18-r,2,-12,1,0);
      facet(g,metal,-5,0,0,-2,5,0,0,2);
      jewel(g,color,1.6,2);
    } else if (slot === 'amulet') {
      g.translate(0,6);
      facet(g,metal,-5,-4,0,0,5,-4,0,2);
      jewel(g,color,2,3);
    } else if (slot === 'ring') {
      g.translate(10,9);
      g.beginPath(); g.arc(0,0,2.4,0,2*PI); g.strokeStyle=metal; g.stroke();
      jewel(g,color,1.4,1.8);
    } else {
      g.translate(-18 + .6*cos(time*2), -16 + sin(time*2.6)*1.8);
      const halo = g.createRadialGradient(0,0,0, 0,0,6);
      halo.addColorStop(0, color);
      halo.addColorStop(1, color+'00');
      g.fillStyle = halo;
      g.fillRect(-6,-6,12,12);
      if (r >= 1) {
        g.save();
        g.rotate(.45*sin(time*2));
        g.strokeStyle = metal;
        g.lineWidth = .85;
        g.beginPath();
        g.ellipse(0,0,4,5,0,-.3,PI+.3);
        g.stroke();
        if (r >= 2) {
          facet(g, metal, -4,0, -3,-5, -2,-1, 0,-3, 2,-1, 3,-5, 4,0);
        }
        g.restore();
      }
      jewel(g, color, 2 + .5*cos(time*3), 3 + .3*r);
      if (r === 3) {
        g.rotate(time*1.6);
        for (const side of sides) {
          g.save();
          g.translate(0, side*5.5);
          jewel(g, light, .7, 1.2);
          g.restore();
        }
      }
    }
    g.restore();
  }
}

const rgb = (color: string) => parseInt(color.slice(1), 16);

export function emitAdornments(
  emit: Emit, items: readonly Ornament[], state: GameState, scale: number,
  bones?: Float32Array, yaw = state.player.facing*.21,
): void {
  const { player, heroId, time } = state;
  const { tilt, metal, rise, shoulder } = styles[heroId];
  const trim = rgb(metal);
  const f = player.facing;
  const c = cos(yaw), s = sin(yaw);
  // Общая иерархия четырёх героев: корень, грудь, голова. Реликвия парит независимо.
  let bone = 0;
  // Отражение и поворот в том же порядке, что у скелетной модели в вершинном шейдере.
  const part: Emit = (shape, color, x,y,z, rx,ry,rz, turn=0,pitch=0,roll=0,glow=0) => {
    if (bones && bone) {
      const m = bone*16;
      const u=x, v=y, w=z;
      x=bones[m]!*u+bones[m+4]!*v+bones[m+8]!*w+bones[m+12]!;
      y=bones[m+1]!*u+bones[m+5]!*v+bones[m+9]!*w+bones[m+13]!;
      z=bones[m+2]!*u+bones[m+6]!*v+bones[m+10]!*w+bones[m+14]!;
      pitch+=Math.atan2(bones[m+6]!,bones[m+10]!);
    }
    emit(shape, color, player.x + (c*f*x+s*z)*scale, y*scale, player.y + (c*z-s*f*x)*scale,
      rx*scale,ry*scale,rz*scale, yaw+f*turn,pitch,f*roll,glow);
  };
  for (const { slot, rarity, color } of items) {
    const r = rank[rarity];
    const gem = rgb(color);
    const pulse = .72 + .15*sin(time*4);
    bone = slot==='crown' ? 2 : slot==='mantle' ? 1 : 0;
    if (slot === 'crown') {
      // Координаты относительно наклонной оси шляпы или шлема.
      const mage = heroId === 'mage';
      // У чемпионов наклон шлема уже включён в матрицу головы.
      const angle = bones && !mage ? 0 : tilt;
      const height = mage ? 49 : 47;
      const band = mage ? 6 : 4;
      const radius = mage ? 8.6 : 7.3;
      const head: Emit = (shape, paint,x,y,z,rx,ry,rz,turn=0,pitch=0,roll=0,glow=0) => {
        part(shape,paint,x,height+y*cos(angle)+z*sin(angle),1+z*cos(angle)-y*sin(angle),
          rx,ry,rz,turn,pitch-angle,roll,glow);
      };
      head('drum',trim,0,band,0,radius,.85,radius);
      for (const side of sides) {
        head('cone',trim,side*6,band+2,4,1.7,3+r,1.5,0,0,-side*.42);
        if (r >= 1) head('gem',gem,side*3.6,band+2,7,1,2+r,1,0,0,-side*.23,pulse);
        if (r >= 2) head('gem',gem,side*8.6,band+7,4,1,2,1,0,0,-side*.42,pulse);
      }
      head('gem',rgb(ink),0,band+1,radius,2.7,3.5+r*.4,1.7);
      head('gem',gem,0,band+1,radius+1,2,2.8+r*.4,1.5,0,0,0,pulse);
      if (r === 3) head('gem',trim,0,band+8+sin(time*3)*.6,radius,1.2,2,1.2,0,0,0,.9);
    } else if (slot === 'mantle') {
      for (const side of sides) {
        const x = shoulder+2;
        for (let i = 0; i <= r; i++) {
          const wave = sin(time*3-i*.6);
          part('gem',i%2 ? trim : gem,side*(x+3+r),39+rise*.6-i*2.7+wave*.6,-2-i,
            2.3,6+r,2,0,-.36,side*(-1.45+rise*.12-i*.2+wave*.07),.28);
        }
        part('orb',rgb(ink),side*x,38,1,5,3.4,5);
        part('gem',trim,side*x,40,3,5,3,4,0,0,-side*.4);
        part('gem',gem,side*x,41,5,2.4,2.5,2.4,0,0,-side*.4,pulse);
      }
    } else if (slot === 'armor') {
      bone = 1;
      for (const side of sides) {
        part('orb',rgb(ink),side*9,36,2,5.4,4,6);
        part('orb',gem,side*9,36.8,2,5.5,3.8,6.1);
        part('gem',trim,side*10,36,7,2.4,3.4,2,0,0,side*.4,.26);
      }
    } else if (slot === 'weapon') {
      bone = 1;
      // Клинок за левым плечом, чтобы не перекрывать оружие класса.
      part('gem',trim,-13,36,-6,2.5,18,1.4,0,0,.53);
      part('gem',gem,-13,36,-5,1.5,18,1,0,0,.53,pulse);
      part('box',trim,-9,29,-5,6,1,1,0,0,.53);
      part('gem',gem,-8,28,-4,2,2,1,0,0,0,pulse);
    } else if (slot === 'amulet') {
      bone = 1;
      for (const side of sides) part('box',trim,side*3,35,7,.45,4,.5,0,0,-side*.75);
      part('gem',trim,0,32,8,2.6,4,1.5);
      part('gem',gem,0,32,9,2,3.2,1,0,0,0,pulse);
    } else if (slot === 'ring') {
      const y = 28+sin(time*2.7);
      for (let i=0;i<8;i++) {
        const a=i*PI/4+time;
        part('gem',i===0?gem:trim,17+3*cos(a),y+3*sin(a),8,1.5,i===0?2:.65,.75,0,0,a+PI/2,pulse);
      }
    } else {
      const x = -24+cos(time*2), y = 62+sin(time*2.6)*2;
      part('gem',gem,x,y,3,3,4+r*.5,3,time*2,-.55,0,pulse);
      for (const side of sides) {
        if (r >= 1) part('gem',trim,x+side*3,y-2,4,1,4,1,0,-.55,-side*.65,.45);
        if (r >= 2) part('gem',trim,x+side*4,y+2,2,1,3,1,0,-.55,side*.25,.45);
        if (r === 3) {
          const dy = side*7*sin(time*1.6);
          part('gem',rgb(light),x+side*7*cos(time*1.6),y+dy*.85,3-dy*.52,1,1.7,1,0,-.55,0,1);
        }
      }
    }
  }
}
