import type { GameState } from '../../core/types';
import { hamletSites } from '../../core/hamlet';
import type { WorldGPU } from './gpu';

type Emit = WorldGPU['emit'];
const brass=0xd59f53, iron=0x343242, wood=0x74432b, leather=0x432722;

export function villageModels(emit:Emit,s:GameState,w:number,h:number,reduced:boolean) {
  for (const point of hamletSites(s)) {
    const {x,y:z,kind}=point;
    const dx=s.player.x-x, dz=s.player.y-z;
    if (Math.abs(dx)>w+90 || Math.abs(dz)>h+100 || kind==='return'||kind==='entrance') continue;
    const t=reduced ? 0 : s.time;
    const part:Emit=(shape,color,u,v,r,a,b,c,yaw,pitch,roll,glow) =>
      emit(shape,color,x+u,v,z+r,a,b,c,yaw,pitch,roll,glow);
    const barrel=(u:number,r:number)=>{
      part('drum',wood,u,13,r,12,13,12);
      for (let i=0;i<10;i++) {
        const a=i*Math.PI/5;
        part('box',i%2?0xa66636:0x98542c,u+11*Math.sin(a),13,r+11*Math.cos(a),3.3,12,1,a);
      }
      for(const y of [3,20,26]) part('drum',y===26?brass:iron,u,y,r,13,1.3,13);
      part('drum',wood,u,27,r,10,.6,10);
    };
    if (kind==='barrel') {
      barrel(0,0);
      if(s.story?.zone!=='village') part('gem',0x91e5ff,0,29,0,4,2,6,0,0,0,1);
      continue;
    }
    if(kind==='treasure') {
      part('box',leather,0,10,0,18,10,12);
      part('drum',wood,0,19,0,12,18,12,0,0,Math.PI/2);
      for(const d of [-12,12]) part('box',brass,d,15,0,1.5,15,12.5);
      part('gem',0x7affdd,0,16,13,4,5,2,0,0,0,1);
      continue;
    }
    if(kind==='rack') {
      part('box',wood,0,7,0,25,7,9);
      part('box',wood,0,25,-5,25,2,2);
      for(const u of [-21,21]) part('box',wood,u,16,-5,2,16,2);
      for(const u of [-13,0,13]) {
        part('gem',0xd6e8fd,u,30,0,3,14,2,0,0,0,.24);
        part('box',brass,u,18,0,6,1,2);
      }
      continue;
    }
    if(kind==='merchant') {
      for(const d of [-38,38]) part('drum',wood,d,34,-26,2,34,2);
      part('box',leather,0,64,-26,43,3,3);
      for(let i=-4;i<=4;i++) {
        const dye=i%2 ? 0x87283c : 0xe6b574;
        part('box',dye,9*i,65,-20,4.6,1.5,21,0,.24);
        part('cone',dye,9*i,57,0,5,5,2,0,0,Math.PI);
      }
      part('box',wood,-28,11,9,15,11,10);
      part('box',leather,-28,23,9,17,2,11);
      [0x67e3cf,0xfa6b54,0xae8dfb].forEach((dye,i)=>{
        part('orb',dye,-38+i*10,29,10,4,5,4,0,0,0,.55);
        part('drum',brass,-38+i*10,35,10,2,2,2);
      });
    } else if (kind==='keeper') barrel(-26,-3);
    else if (kind==='smith') {
      part('box',iron,-25,10,2,8,10,9);
      part('box',0x736b70,-25,22,2,14,4,10);
      part('box',0xff7936,-25,27,2,11,1,2,0,0,0,1);
    }
    // Кожаные фартуки, складки, капюшоны и швы видны сверху под углом камеры.
    const dye=kind==='smith'?0x733632:kind==='keeper'?0x813e67:kind==='merchant'?0x206664:0x456736;
    const skin=kind==='smith'?0xb27651:0xe9ac7e;
    const breath=Math.sin(t*2.7+x)*.65, gaze=Math.tanh(dx/70)*1.6;
    for(const side of [-1,1]) {
      part('orb',leather,side*4,4,2,3.8,4,6);
      part('drum',iron,side*4,12,0,3.5,7,3.5);
    }
    part('cone',dye,0,21,0,12,15,9);
    part('orb',dye,0,29+breath,0,9,11,6);
    part('drum',leather,0,24,0,9,2,7);
    part('box',brass,0,24,7,2,1.5,1);
    if(kind==='smith'||kind==='keeper') part('box',wood,0,23,6,6,10,1,0,-.17);
    for(const side of [-1,1]) {
      part('orb',dye,side*9,31+breath,0,4.5,6,5);
      part('orb',leather,side*10,26+breath,3,3,6,3,0,-.5);
      part('orb',skin,side*10,22+breath,6,2.4,3,2.6);
      part('gem',brass,side*7,34+breath,4,1.5,2,1);
    }
    const y=42+breath;
    part('orb',kind==='smith'?leather:dye,0,y,-1,7.8,9,7);
    part('orb',skin,gaze,y-1,4,5.6,6.6,4.6);
    for(const side of [-1,1]) part('orb',iron,gaze+side*2.3,y,8,1,.65,1);
    part('gem',skin,gaze,y-1,8.5,1,1.6,1.3);
    if(kind==='smith') part('gem',leather,gaze,y-5,6,5,6,3);
    else {
      part('orb',dye,0,y+4,0,8,5.6,8.5);
      part('drum',brass,0,y+3,0,8.2,.7,8.7);
      part('gem',brass,0,y+3,9,1.5,2.4,1,0,0,0,.4);
    }
  }
}
