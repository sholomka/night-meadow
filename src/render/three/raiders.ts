import { enemyRadius } from '../../core/systems/elites';
import { RAIDERS, raiderCast, role } from '../../core/systems/raiders';
import type { Enemy, GameState } from '../../core/types';
import type { enemyModel } from './cast';

type Emit = Parameters<typeof enemyModel>[0];
const colors = {
  archer: 0xffc04b, necromancer: 0x83ffae, summoner: 0xc481ff,
  werewolf: 0xff6248, miniboss: 0xff913c, boss: 0xff3973,
};

export function drawRaider(emit: Emit, e: Enemy, s: GameState): void {
  const kind = role(s,e);
  if (!kind || e.dead) return;
  const {x,y:z} = e, r = enemyRadius(e), color = colors[kind];
  const cast = raiderCast(e);
  const glow = cast ? 1 : .45;
  const bone = 0xffebc3;
  switch (kind) {
    case 'archer':
      for (const sign of [-1,1]) {
        emit('box',color,x+r, r*(1+sign*.43),z+r*.6,1.6,r*.54,1.7,0,0,sign*.55,glow);
      }
      emit('box',bone,x+r*.73,r,z+r*.6,.5,r,.5);
      break;
    case 'necromancer':
      emit('drum',0x512d56,x-r,r,z,r*.1,r,r*.1);
      emit('orb',bone,x-r,2*r,z,r*.46,r*.44,r*.41);
      for (const side of [-1,1]) {
        emit('gem',color,x-r+side*r*.18,2*r,z+r*.34,1.7,2,1.5,0,0,0,glow);
      }
      break;
    case 'summoner':
      for (let i=0;i<3;i++) {
        const a = i*Math.PI*2/3+s.time;
        emit('gem',color,x+Math.cos(a)*r*1.16,r*1.85,z+Math.sin(a)*r*1.16,
          r*.22,r*.48,r*.22,a,0,0,glow);
      }
      break;
    case 'werewolf':
      for (const side of [-1,1]) {
        emit('cone',0x48354b,x+side*r*.5,r*1.86,z,r*.36,r*.58,r*.32,0,0,-side*.29);
        emit('gem',color,x+side*r*.31,r*1.43,z+r*.84,r*.22,r*.08,2,0,0,side*.35,glow);
        emit('cone',bone,x+side*r*.28,r*.92,z+r*.94,2,r*.31,2,0,0,Math.PI);
      }
      break;
    case 'miniboss':
    case 'boss':
      for (const side of [-1,1]) {
        emit('gem',color,x+side*r,r*1.56,z,r*.23,r*.76,r*.23,0,0,-side*.48,glow);
      }
      emit('gem',color,x,r*2.7,z,r*.25,r*.41,r*.25,0,0,0,glow);
  }
  if (!cast) return;
  const progress = 1-cast.remaining/cast.duration;
  const radius = RAIDERS[kind].radius;
  for (const target of cast.targets) {
    const dx = target.x-x, dz = target.y-z;
    if (kind === 'archer' || kind === 'werewolf') {
      emit('box',color,x+dx/2,2,z+dz/2,1+progress,1,Math.hypot(dx,dz)/2,
        Math.atan2(dx,dz),0,0,.9);
    }
    // Сегменты загораются по часовой стрелке до момента удара.
    if (radius) for (let i=0;i<16;i++) {
      const a = i*Math.PI/8;
      emit('box',i/16<progress ? bone : color,target.x+radius*Math.sin(a),2,
        target.y+radius*Math.cos(a),radius*.18,1,2,a,0,0,.9);
    }
    emit('gem',color,target.x,4+12*(1-progress),target.y,3,6,3,0,0,0,1);
  }
}
