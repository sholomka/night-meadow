import type { Enemy, GameEvent, Vec } from '../../core/types';
import type { Quality } from './quality';

type Kill = Extract<GameEvent,{type:'enemyKilled'}>;
type Impact = { dx:number; dz:number; age:number };
type Fall = Impact & { event:Kill; turn:number };
export type Motion = { pitch:number; roll:number; lift:number; dissolve:number };
const limits = { '3d-lite':4, '3d':10, '3d-high':20, '3d-ultra':24 };
const recoilTime=.22, fallTime=.56;

function impact(at:Vec, player:Vec):Impact {
  const x=at.x-player.x,z=at.y-player.y,d=Math.hypot(x,z);
  return {dx:d?x/d:1,dz:d?z/d:0,age:0};
}

export class CombatMotion {
  private hits=new Map<number,Impact & {flash:number}>();
  falls:Fall[]=[];

  clear() {
    this.hits.clear();
    this.falls.length=0;
  }

  record(event:GameEvent, player:Vec, quality:Quality) {
    if(event.type!=='enemyKilled') return;
    if(this.falls.length>=limits[quality]) {
      if(event.kind!=='boss') return;
      this.falls.pop();
    }
    this.falls.push({...impact(event,player),event,turn:-.52*Math.tanh((event.x-player.x)/60)});
  }

  advanceHits(dt:number) {
    for(const [id,hit] of this.hits) if((hit.age+=dt)>=recoilTime) this.hits.delete(id);
  }

  advance(dt:number,quality:Quality) {
    const active=this.falls.length>0;
    let count=0;
    for(const fall of this.falls) {
      if((fall.age+=dt)<fallTime && count<limits[quality]) this.falls[count++]=fall;
    }
    this.falls.length=count;
    return active;
  }

  recoil(e:Enemy,player:Vec,reduced:boolean):Motion|undefined {
    if(reduced) return;
    let hit=this.hits.get(e.id);
    if(e.flash>(hit?.flash??0) && (hit || this.hits.size<600)) {
      hit={...impact(e,player),flash:e.flash};
      this.hits.set(e.id,hit);
    }
    if(!hit) return;
    hit.flash=e.flash;
    const u=hit.age/recoilTime;
    const angle=(e.kind==='boss' ? .17 : .38)*Math.sin(u*Math.PI*1.35)*(1-u)**2*2;
    return {pitch:angle*hit.dz,roll:-angle*hit.dx,lift:0,dissolve:0};
  }
}

export function falling(f:Fall,reduced:boolean) {
  const u=f.age/fallTime;
  if(reduced) return {x:f.event.x,z:f.event.y,pitch:0,roll:0,lift:0,dissolve:u};
  // Сначала баллистическая дуга, затем короткий отскок и скольжение.
  const heavy=['boss','golem','iceGolem'].includes(f.event.kind);
  const t=Math.min(1,u/.58), bounce=Math.max(0,1-((u-.69)/.11)**2);
  const angle=(heavy?1.48:1.9)*t-.18*bounce;
  const slide=(heavy?8:18)*(1-(1-u)**3);
  return {x:f.event.x+slide*f.dx,z:f.event.y+slide*f.dz,
    pitch:angle*f.dz,roll:-angle*f.dx,
    lift:(heavy?14:35)*t*(1-t)+6*t+1.8*bounce,
    dissolve:Math.max(0,(u-.54)/.46)};
}
