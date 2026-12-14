import type { GameEvent, GameState, Vec } from '../../core/types';
import { BOSS_NAMES, ENEMIES } from '../../core/config';
import { orbitBladePosition } from '../../core/systems/weapons';
import type { Joystick } from '../../input/input';
import { HERO_TIERS, heroGear, heroScale, runOrbs } from '../hero-tiers';
import { enemyRadius } from '../../core/systems/elites';
import { archmage } from './archmage';
import { guardian } from './guardian';
import type { Skin } from './skeleton';
import { drawFireRing } from '../fire-ring';
import { WorldGPU } from './gpu';
import { enemyModel, heroModel } from './cast';
import { landscape } from './lands';

const sin = .743145, cos = .66913, tau = Math.PI*2;
type Effect = { event: GameEvent; remaining: number; duration: number };
const life = { enemyHit:.56, enemyKilled:.44, playerHit:.42, frostPulse:.66, lightning:.2, bossSpawn:2.5 };

function firefly() {
  const tile=document.createElement('canvas');
  tile.width=tile.height=48;
  const ctx=tile.getContext('2d')!;
  const glow=ctx.createRadialGradient(24,24,0,24,24,24);
  glow.addColorStop(0,'#ffffe4');
  glow.addColorStop(.095,'#fbffae');
  glow.addColorStop(.15,'#cdf86488');
  glow.addColorStop(.4,'#a5e54d38');
  glow.addColorStop(1,'#80e04500');
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,48,48);
  return tile;
}

export function camera(width:number,height:number) {
  const scale=Math.min(1.38,Math.max(.84,Math.min(width,height)/410));
  return { scale, w:width/scale, h:height/(scale*sin) };
}

/** Отдельный прозрачный холст сохраняет резкость текста при ограниченном разрешении 3D. */
export class Scene {
  private gpu:WorldGPU;
  private g:CanvasRenderingContext2D;
  private effects:Effect[]=[];
  private width=1;
  private height=1;
  private dpr=1;
  private previous={ x:0,y:0,time:0 };
  private walk=0;
  private run=0;
  private tier=0;
  private level=0;
  private pulse=-10;
  private look=-10;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private lastFrame=-1;
  private mote=firefly();
  private robes:Skin[]=[];
  private sentinel?:Skin;
  private slam=0;
  constructor(private canvas:HTMLCanvasElement, overlay:HTMLCanvasElement) {
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
    if (!gl) throw Error('WebGL 2 unavailable');
    this.gpu=new WorldGPU(gl);
    this.g=overlay.getContext('2d')!;
  }

  resize(w:number,h:number) {
    this.lastFrame=-1;
    this.width=Math.max(1,w); this.height=Math.max(1,h);
    const resolution=Math.min(devicePixelRatio,1.6,Math.sqrt(1200000/(this.width*this.height)));
    this.canvas.width=Math.round(this.width*resolution);
    this.canvas.height=Math.round(this.height*resolution);
    this.dpr=Math.min(devicePixelRatio,2);
    this.g.canvas.width=Math.round(this.width*this.dpr);
    this.g.canvas.height=Math.round(this.height*this.dpr);
    const v=camera(this.width,this.height);
    return {w:v.w,h:v.h};
  }

  reset(s:GameState) {
    this.lastFrame=-1;
    this.effects=[];
    this.previous={x:s.player.x,y:s.player.y,time:s.time};
    this.walk=this.run=0;
    this.slam=0;
    this.tier=heroGear(s).tier;
    this.level=s.player.level;
    this.pulse=this.look=-10;
  }
  handleEvents(events:GameEvent[]) {
    for (const event of events) {
      if(event.type==='bossShot') this.slam=1;
      const duration=life[event.type as keyof typeof life];
      if (duration) this.effects.push({event,duration,remaining:duration});
    }
  }
  updateEffects(dt:number) {
    this.slam=Math.max(0,this.slam-dt/.42);
    this.effects=this.effects.filter(f=>(f.remaining-=dt)>0);
  }

  draw(s:GameState,stick:Joystick|null,joyRadius:number) {
    const {w,h,scale}=camera(this.width,this.height);
    const {player:p,time:t}=s;
    const gpu=this.gpu, emit=gpu.emit;
    const visible=(v:Vec)=>Math.abs(v.x-p.x)<w/2+68 && Math.abs(v.y-p.y)<h/2+105;
    const dist=Math.hypot(p.x-this.previous.x,p.y-this.previous.y);
    const dt=t-this.previous.time;
    if (dt>0) {
      this.run+=(Math.min(1,dist/(dt*p.speed))-this.run)*Math.min(1,dt*14);
      this.walk+=dist*.1;
      this.previous={x:p.x,y:p.y,time:t};
    }
    const gear=heroGear(s);
    if (gear.tier>this.tier) this.look=t;
    if (p.level>this.level) this.pulse=t;
    this.level=p.level; this.tier=gear.tier;
    // Заставки, пауза и выбор карт останавливают симуляцию. Повторно рисуем только интерфейс.
    if (t===this.lastFrame) {
      this.overlay(s,scale,stick,joyRadius);
      return;
    }
    this.lastFrame=t;
    gpu.begin(p.x,p.y,w/2,h/2);
    landscape(emit,s,w/2,h/2);
    for (const gem of s.gems) if (visible(gem)) {
      emit('gem',gem.value>=5?0xff95ef:0x50fce6,gem.x,7+Math.sin(t*3+gem.x),gem.y,4,7,4,t,0,0,.72);
    }
    for (const c of s.chests) if (visible(c)) {
      emit('box',0x773021,c.x,6,c.y,10,6,7);
      emit('box',0xffb335,c.x,12,c.y,11,2,8,0,0,0,.4);
      emit('gem',0xffe994,c.x,23+Math.sin(t*3)*3,c.y,4,6,4,t,0,0,1);
    }
    for (const e of s.enemies) if (visible(e)) {
      if(e.kind==='boss' && s.chapterId==='meadow') {
        const model=this.sentinel??=guardian();
        const turn=.5*Math.tanh((p.x-e.x)/70);
        const angles=model.pose(t,t*4+e.phase,.82,this.slam);
        gpu.skins.add(model,angles,e.x-p.x,e.y-p.y,enemyRadius(e)/10,turn,1,e.flash>0 ? .65 : 0);
      } else enemyModel(emit,e,s);
    }
    if(s.heroId==='mage') {
      const model=this.robes[gear.tier]??=archmage(gear.tier);
      const elapsed=s.stats.cooldown-s.fireTimer;
      const cast=s.fireTimer>0 ? Math.max(0,1-Math.max(0,elapsed)/.32) : 0;
      const pose=model.pose(t,this.walk,this.run,cast);
      const flash=p.invuln>0 && Math.cos(t*32)>0 ? .42 : 0;
      gpu.skins.add(model,pose,0,0,heroScale(gear.tier,p.level),p.facing*.21,p.facing,flash);
    } else heroModel(emit,s,this.walk,this.run);
    const count=runOrbs(p.level);
    for (let i=0;i<count;i++) {
      const a=i*tau/count+(this.reduced.matches?0:t*1.35);
      emit('gem',gear.solar?0xffbb39:0xffe695,p.x+Math.cos(a)*32,10+Math.sin(t*3+i)*3,p.y+Math.sin(a)*31,2,4,2,a,0,0,.95);
    }
    for (let i=0;i<s.stats.orbitBlades;i++) {
      const b=orbitBladePosition(s,i);
      emit('gem',gear.lunar?0xffdc66:0xb6efff,b.x,17,b.y,6,3,14,-b.angle,0,0,.86);
    }
    for (const q of s.projectiles) emit('orb',0xffb64c,q.x,18,q.y,4,4,4,0,0,0,1);
    for (const q of s.bossProjectiles) emit('rock',0xff324d,q.x,13,q.y,8,8,8,t*4,t,0,.9);
    gpu.render(s.chapterId,t,w/2,h*sin/2);
    this.overlay(s,scale,stick,joyRadius);
  }

  private overlay(s:GameState,k:number,stick:Joystick|null,radius:number) {
    const g=this.g,w=this.width,h=this.height,p=s.player,t=s.time;
    const x=(v:Vec)=>w/2+(v.x-p.x)*k;
    const y=(v:Vec,up=0)=>h/2+((v.y-p.y)*sin+14-up*cos)*k;
    const ring=(v:Vec,r:number,color:string,width=2,front=false)=>{
      g.strokeStyle=color; g.lineWidth=width; g.beginPath();
      g.ellipse(x(v),y(v),r*k,r*k*sin,0,0,front?Math.PI:tau); g.stroke();
    };
    const label=(text:string,px:number,py:number,color:string,size=14)=>{
      g.font='bold '+size+'px Georgia, serif'; g.lineWidth=3; g.strokeStyle='#09091cee';
      g.strokeText(text,px,py);g.fillStyle=color;g.fillText(text,px,py);
    };
    g.setTransform(this.dpr,0,0,this.dpr,0,0);
    g.clearRect(0,0,w,h);
    g.textAlign='center';
    const shade=g.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)/2);
    shade.addColorStop(.38,'transparent');
    shade.addColorStop(1,p.hp/p.maxHp<.3?'#690915aa':'#03061596');
    g.fillStyle=shade;g.fillRect(0,0,w,h);
    if (s.fireRing) {
      g.save();g.translate(x(s.fireRing),y(s.fireRing));g.scale(k,k*sin);
      drawFireRing(g,s.fireRing,-s.fireRing.x,-s.fireRing.y);g.restore();
    }
    const snow=s.chapterId==='peaks';
    const tick=this.reduced.matches?0:t;
    g.fillStyle=snow?'#e1faff':s.chapterId==='ruins'?'#ffac59':'#c3ffc0';
    if (s.chapterId==='meadow') {
      // Положение привязано к миру. Запас за краем скрывает перенос частицы.
      const wrap=(v:number,size:number)=>((v%(size+48)+size+48)%(size+48))-24;
      for (let i=0;i<38;i++) {
        const a=i*13.9+tick*(.55+.13*(i%5));
        const fx=wrap(i*.618034*(w+48)-p.x*k+Math.cos(a)*12,w);
        const fy=wrap(i*.414214*(h+48)-p.y*k*sin+Math.sin(a*1.3)*8,h);
        const r=6+i%9;
        g.globalAlpha=.12+.76*(.5+.5*Math.sin(a*1.9))**2;
        g.drawImage(this.mote,fx-r,fy-r,2*r,2*r);
      }
    } else for (let i=0;i<(snow?110:46);i++) {
      const a=i*73.9+tick;
      g.globalAlpha=.35+.33*Math.sin(a);
      g.fillRect(((i*381.39+Math.cos(a)*8-tick*(snow?27:4))%w+w)%w,((i*97.3+tick*(snow?51:-6))%h+h)%h,1.6,snow?3:1.6);
    }
    g.globalAlpha=1;
    for (const e of s.enemies) {
      if (x(e)<-60 || x(e)>w+60 || y(e)<-60 || y(e)>h+100) continue;
      const r=ENEMIES[e.kind].radius*(e.elite?1.5:1);
      if (e.frostTime) ring(e,r,'#6befff',2,true);
      if (e.elite || e.kind==='boss') ring(e,r+3,e.elite?'#ffc454':'#ff5656',2,true);
      if ((e.elite || r>=16) && e.hp<e.maxHp) {
        const yy=y(e,r*2.7),xx=x(e)-r;
        g.fillStyle='#100914';g.fillRect(xx-1,yy-1,2*r+2,5);
        g.fillStyle=e.elite?'#ffcf51':'#ff6363';g.fillRect(xx,yy,2*r*e.hp/e.maxHp,3);
      }
    }
    for (const list of [s.projectiles,s.bossProjectiles]) {
      const danger=list===s.bossProjectiles;
      g.save();g.shadowBlur=10;g.shadowColor=danger?'#ff1855':'#ff8b22';
      g.strokeStyle=danger?'#ff304b':'#ffdf84';g.lineCap='round';g.lineWidth=danger?6:3;
      for (const q of list) {
        const px=x(q),py=y(q,danger?13:18);
        g.beginPath();g.moveTo(px,py);g.lineTo(px-q.vx*k*.04,py-q.vy*k*sin*.04);g.stroke();
        g.fillStyle='#fff9dc';g.beginPath();g.arc(px,py,danger?4:2,0,tau);g.fill();
      }
      g.restore();
    }
    for (const f of this.effects) {
      const e=f.event,a=f.remaining/f.duration;
      g.globalAlpha=Math.min(1,a*2);
      if (e.type==='enemyHit') label(String(Math.round(e.amount*10)/10),x(e),y(e,36)-26*(1-a),'#fff5cd');
      if (e.type==='enemyKilled') {
        g.fillStyle='#ffd696';
        for(let i=0;i<6;i++) g.fillRect(x(e)+Math.cos(i*1.05)*24*(1-a),y(e,18)+Math.sin(i*1.05)*24*(1-a),3,3);
      }
      if (e.type==='bossSpawn') label(BOSS_NAMES[s.chapterId],w/2,52,'#ffc397',22);
      if (e.type==='playerHit') { g.strokeStyle='#f02444';g.lineWidth=9;g.strokeRect(0,0,w,h); }
      if (e.type==='frostPulse') ring(e,e.radius*(this.reduced.matches?1:1-a**4),'#89e9ff',3*a);
      if (e.type==='lightning') {
        g.save();g.strokeStyle='#dcfaff';g.lineWidth=3;g.shadowColor='#779aff';g.shadowBlur=12;
        g.beginPath();for (const v of e.points) g.lineTo(x(v),y(v,20));g.stroke();g.restore();
      }
    }
    g.globalAlpha=1;
    if (t-this.pulse<.9) {
      g.globalAlpha=1-(t-this.pulse)/.9;
      ring(p,30+(t-this.pulse)*94,'#ffd680',3);g.globalAlpha=1;
    }
    if (t-this.look<1.8) label('NEW LOOK · '+HERO_TIERS[this.tier]!.name,w/2,h/2-72*k,'#ffe6a5',17);
    if (stick) {
      const r=Math.min(1,radius/(Math.hypot(stick.dx,stick.dy)||1));
      g.strokeStyle='#fff8';g.lineWidth=2;g.beginPath();g.arc(stick.x0,stick.y0,radius,0,tau);g.stroke();
      g.fillStyle='#fff9';g.beginPath();g.arc(stick.x0+stick.dx*r,stick.y0+stick.dy*r,15,0,tau);g.fill();
    }
  }
}
