import { getLevel } from '../../core/levels';
import { HeroMotion } from './hero-motion';
import { SpellEffects } from '../grimoire';
import type { EnemyKind, GameEvent, GameState, Vec } from '../../core/types';
import { emitAdornments } from '../adornments';
import { CombatEffects } from '../combat-effects';
import { CombatMotion, falling } from './combat-motion';
import { terrain } from '../../core/areas';
import { villageModels } from './villagers';
import { drawRaider } from './raiders';
import { drawHamlet } from '../hamlet';
import { drawWeather } from '../weather';
import { drawWeatherEvents } from '../weather-events';
import { storyGuide } from '../story-guide';
import { storyLand } from './story-land';
import { route } from '../../core/adventure';
import { sentinel } from '../../core/systems/encounters';
import { drawGuide } from '../route-guide';
import { monarch } from './monarchs';
import { expedition } from './expedition';
import { BOSS_NAMES, ENEMIES } from '../../core/config';
import { orbitBladePosition } from '../../core/systems/weapons';
import type { Joystick } from '../../input/input';
import { drawMovement } from '../movement';
import { HERO_TIERS, heroGear, heroScale, runOrbs } from '../hero-tiers';
import { enemyRadius } from '../../core/systems/elites';
import { glbHero } from './glb';
import { illuminateStory } from './radiance';
import { archmage } from './archmage';
import { champion } from './champions';
import { sovereign } from './sovereign';
import { creature } from './bestiary';
import { overlord } from './overlords';
import { drawSpells } from './spells';
import { guardian } from './guardian';
import type { Skin } from './skeleton';
import { drawFireRing } from '../fire-ring';
import { ReplayGhostView } from '../replay-ghost';
import { WorldGPU } from './gpu';
import { enemyModel } from './cast';
import { landscape } from './lands';
import { AdaptiveResolution } from './adaptive';
import { Crowd, renderBudget, type Quality } from './quality';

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
  private spells = new SpellEffects();
  private heroMotion = new HeroMotion();
  private combat = new CombatEffects();
  private replayGhost = new ReplayGhostView();
  private requested:Quality='3d';
  private coarse=matchMedia('(pointer: coarse)').matches;
  private budget=renderBudget(this.requested,this.coarse,1);
  private lastSample=0;
  get quality() { return this.requested; }
  set quality(value:Quality) {
    if(value===this.requested) return;
    this.requested=value;
    this.adaptive=new AdaptiveResolution();
    this.lastSample=0;
    this.resizeWorld();
  }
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
  private heroes=new Map<string,Skin>();
  private monsters=new Map<string,Skin>();
  private crowd=new Crowd();
  private motion=new CombatMotion();
  private slam=0;
  private gesture=0;
  private guard=0;
  constructor(private canvas:HTMLCanvasElement, overlay:HTMLCanvasElement) {
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
    if (!gl) throw Error('WebGL 2 unavailable');
    this.gpu=new WorldGPU(gl);
    this.g=overlay.getContext('2d')!;
  }

  private adaptive = new AdaptiveResolution();
  adapt(dt:number) {
    if (this.adaptive.sample(dt)) this.resizeWorld();
  }
  private resizeWorld() {
    this.lastFrame=-1;
    const profile=this.budget=renderBudget(this.quality,this.coarse,this.adaptive.scale);
    const resolution=this.adaptive.scale*Math.min(devicePixelRatio,profile.dpr,Math.sqrt(profile.pixels/(this.width*this.height)));
    const w=Math.max(1,Math.round(this.width*resolution)), h=Math.max(1,Math.round(this.height*resolution));
    if(this.canvas.width!==w) this.canvas.width=w;
    if(this.canvas.height!==h) this.canvas.height=h;
  }
  resize(w:number,h:number) {
    this.lastFrame=-1;
    this.width=Math.max(1,w); this.height=Math.max(1,h);
    this.resizeWorld();
    this.dpr=Math.min(devicePixelRatio,2);
    this.g.canvas.width=Math.round(this.width*this.dpr);
    this.g.canvas.height=Math.round(this.height*this.dpr);
    const v=camera(this.width,this.height);
    return {w:v.w,h:v.h};
  }

  reset(s:GameState) {
    this.lastFrame=-1;
    this.effects=[];
    this.combat.reset();
    this.replayGhost.reset();
    this.spells.reset();
    this.motion.clear();
    this.heroMotion.clear();
    this.previous={x:s.player.x,y:s.player.y,time:s.time};
    this.walk=this.run=0;
    this.slam=this.gesture=this.guard=0;
    this.tier=heroGear(s).tier;
    this.level=s.player.level;
    this.pulse=this.look=-10;
  }
  handleEvents(events:GameEvent[]) {
    this.combat.handle(events);
    for (const e of events) if (e.type === 'spell') this.spells.add(e);
    for (const event of events) {
      if (!this.reduced.matches && event.type==='playerHit') this.heroMotion.hurt();
      if (!this.reduced.matches && event.type==='gameOver') this.heroMotion.fall();
      this.motion.record(event,this.previous,this.budget.quality);
      if(event.type==='bossShot'||event.type==='bossImpact') this.slam=1;
      if(event.type==='lightning'||event.type==='frostPulse'||event.type==='ultimate'||event.type==='spell') this.gesture=1;
      const duration=life[event.type as keyof typeof life];
      if (!duration) continue;
      if (this.effects.length>=128 && (event.type==='enemyHit'||event.type==='enemyKilled')) continue;
      this.effects.push({event,duration,remaining:duration});
    }
  }
  updateEffects(dt:number) {
    this.spells.update(dt);
    if(this.heroMotion.advance(dt)) this.lastFrame=-1;
    if(this.motion.advance(dt,this.budget.quality)) this.lastFrame=-1;
    this.slam=Math.max(0,this.slam-dt/.42);
    this.gesture=Math.max(0,this.gesture-dt/.35);
    this.effects=this.effects.filter(f=>(f.remaining-=dt)>0);
  }

  // Для движения важна точка касания без доводки прицела к ближайшему врагу.
  movementDirection(x: number, y: number) {
    return { x: x - this.width / 2, y: (y - this.height / 2) / sin };
  }

  aim(s:GameState,x:number,y:number,drag:boolean) {
    if (drag) return { x, y:y/sin };
    const {scale} = camera(this.width,this.height);
    // В проекции целимся в корпус, а не в точку контакта с землёй.
    const u = (x-this.width/2)/scale;
    const v = (y-this.height/2)/scale;
    let best = Infinity, direction = {x:u,y:v/sin};
    for (const e of s.enemies) {
      if (e.dead) continue;
      const dx=e.x-s.player.x, dy=e.y-s.player.y, r=enemyRadius(e);
      const gap=Math.hypot(u-dx,v-(dy*sin+14-r*cos));
      if (gap < r*1.35 && gap < best) { best=gap; direction={x:dx,y:dy}; }
    }
    return direction;
  }

  private monster(kind:EnemyKind,s:GameState) {
    const special=kind==='boss' && (s.adventure || s.story) && !s.levelId.endsWith('-3');
    const key=special?s.levelId:kind==='boss'?s.chapterId:kind;
    let model=this.monsters.get(key);
    if(!model) {
      model=kind!=='boss' ? creature(kind) : special ? monarch(s.levelId) :
        s.chapterId==='meadow' ? guardian() : overlord(s.chapterId);
      this.monsters.set(key,model);
    }
    return model;
  }

  draw(s:GameState,stick:Joystick|null,joyRadius:number) {
    const {w,h,scale}=camera(this.width,this.height);
    const {player:p,time:t}=s;
    const gpu=this.gpu, emit=gpu.emit;
    const visible=(v:Vec)=>Math.abs(v.x-p.x)<w/2+68 && Math.abs(v.y-p.y)<h/2+105;
    const dist=Math.hypot(p.x-this.previous.x,p.y-this.previous.y);
    const dt=t-this.previous.time;
    if (dt>0) {
      this.motion.advanceHits(dt);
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
    // На сенсорных устройствах интервал уже передаёт основной цикл.
    if(!this.coarse && this.quality==='3d-ultra' && s.phase==='playing') {
      const now=performance.now();
      if(this.lastSample) this.adapt((now-this.lastSample)/1000);
      this.lastSample=now;
    }
    this.lastFrame=t;
    gpu.begin(p.x,p.y,w/2,h/2);
    if (s.story) storyLand(emit,s,terrain(s.story),s.story.used,w/2,h/2);
    else landscape(emit,s,w/2,h/2);
    if (s.story) villageModels(emit,s,w/2,h/2,this.reduced.matches);
    if (s.adventure) expedition(emit,s,route(s.levelId),s.adventure.index,w/2,h/2);
    for (const gem of s.gems) if (visible(gem)) {
      emit('gem',gem.value>=5?0xff95ef:0x50fce6,gem.x,7+Math.sin(t*3+gem.x),gem.y,4,7,4,t,0,0,.72);
    }
    for (const c of s.chests) if (visible(c)) {
      emit('box',0x773021,c.x,6,c.y,10,6,7);
      emit('box',0xffb335,c.x,12,c.y,11,2,8,0,0,0,.4);
      emit('gem',0xffe994,c.x,23+Math.sin(t*3)*3,c.y,4,6,4,t,0,0,1);
    }
    const profile=this.budget;
    for(const e of this.crowd.collect(s.enemies,p,w,h,profile.detail)) {
      if(s.story) drawRaider(emit,e,s);
      const recoil=this.motion.recoil(e,p,this.reduced.matches);
      if(!this.crowd.detailed(e)) {
        // У дальних моделей наклоняем центры деталей вокруг основания.
        if(!recoil) enemyModel(emit,e,s);
        else enemyModel((shape,color,x,y,z,rx,ry,rz,yaw,pitch=0,roll=0,glow)=>
          emit(shape,color,x-y*recoil.roll,y+(x-e.x)*recoil.roll-(z-e.y)*recoil.pitch,
            z+y*recoil.pitch,rx,ry,rz,yaw,pitch+recoil.pitch,roll+recoil.roll,glow),e,s);
        continue;
      }
      const boss=e.kind==='boss';
      const model=this.monster(e.kind,s);
      const dx=e.x-p.x, dz=e.y-p.y, r=enemyRadius(e);
      const turn=-.52*Math.tanh(dx/60);
      const pace=boss ? 4 : Math.min(15,ENEMIES[e.kind].speed*.13);
      const attack=boss ? this.slam : Math.max(0,1-(Math.hypot(dx,dz)-r-8)/28);
      const angles=model.pose(t+e.phase,t*pace+e.phase,e.frostTime ? .44 : .86,attack);
      gpu.skins.add(model,angles,dx,dz,r/10,turn,1,e.flash>0 ? .65 : 0,recoil);
      if(e.elite) {
        const height=r*2.35+Math.sin(t*5+e.phase);
        for(const i of [-1,0,1]) emit('gem',i===0?0xffefac:0xffae33,e.x+i*r*.3,
          height-Math.abs(i)*2,e.y,2,4,2,0,0,-i*.45,.9);
      }
    }
    for(const fall of this.motion.falls) {
      const e=fall.event;
      if(!visible(e)) continue;
      const model=this.monster(e.kind,s), phase=e.phase??0;
      const pose=model.pose(phase,phase,0,0);
      const m=falling(fall,this.reduced.matches);
      gpu.skins.add(model,pose,m.x-p.x,m.z-p.y,(e.radius??ENEMIES[e.kind].radius)/10,
        fall.turn,1,Math.max(0,.7-fall.age*6),m);
    }
    const key=s.heroId+gear.tier;
    let hero=glbHero(s.heroId,gear.tier) ?? this.heroes.get(key);
    if(!hero) {
      hero=s.heroId==='sovereign' ? sovereign(gear.tier)
        : s.heroId==='mage' ? archmage(gear.tier) : champion(s.heroId,gear.tier);
      this.heroes.set(key,hero);
    }
    const elapsed=s.stats.cooldown-s.fireTimer;
    const cast=s.fireTimer>0 ? Math.max(0,1-Math.max(0,elapsed)/.32) : 0;
    const attack=Math.min(1,Math.max(cast,this.gesture));
    if(hero.avatar && dt>0) {
      const alert=attack>0 || s.enemies.some(visible);
      this.guard+=((alert?1:0)-this.guard)*Math.min(1,dt*(alert?8:3));
    }
    const pose=hero.pose(t,this.walk,this.run,attack,this.guard);
    const flash=p.invuln>0 && Math.cos(t*32)>0 ? .42 : 0;
    const scale3d=heroScale(gear.tier,p.level);
    const aim=s.story?.aim;
    const yaw=aim ? Math.atan2(aim.x,aim.y) : p.facing*.21;
    const reaction=this.heroMotion.apply(pose,p.facing);
    // Сфера остаётся в правой руке при смене направления.
    const mirror=s.heroId==='sovereign' ? 1 : p.facing;
    const row=gpu.skins.add(hero,pose,0,0,scale3d,yaw,mirror,flash,reaction);
    if (!reaction && s.equipment.length) emitAdornments(emit,s.equipment,s,scale3d,row.subarray(12),yaw);
    const count=runOrbs(p.level);
    for (let i=0;i<count;i++) {
      const a=i*tau/count+(this.reduced.matches?0:t*1.35);
      emit('gem',gear.solar?0xffbb39:0xffe695,p.x+Math.cos(a)*32,10+Math.sin(t*3+i)*3,p.y+Math.sin(a)*31,2,4,2,a,0,0,.95);
    }
    for (let i=0;i<s.stats.orbitBlades;i++) {
      const b=orbitBladePosition(s,i);
      emit('gem',gear.lunar?0xffdc66:0xb6efff,b.x,17,b.y,6,3,14,-b.angle,0,0,.86);
    }
    const lights=this.reduced.matches ? 0 : profile.lights;
    if(hero.avatar && attack>0 && !this.reduced.matches && !reaction) {
      // Вспышка привязана к центру сферы после всех поворотов руки.
      const {globe,center}=hero.avatar;
      const base=12+16*globe;
      const axis=(i:number)=>scale3d*(row[base+i]! * center[0]! + row[base+i+4]! * center[1]!
        + row[base+i+8]! * center[2]! + row[base+i+12]!);
      const dx=axis(0), dz=axis(2);
      const ox=p.x+dx*Math.cos(yaw)+dz*Math.sin(yaw), oy=axis(1);
      const oz=p.y+dz*Math.cos(yaw)-dx*Math.sin(yaw);
      gpu.spell(ox,oz,'arc',attack,lights);
      for(let i=0;i<8;i++) {
        const a=i*tau/8+attack, radius=(6+13*(1-attack))*scale3d;
        emit('gem',i%2?0xa9ffff:0xffdf8d,ox+radius*Math.cos(a),oy+radius*Math.sin(a),oz,
          .73*attack,4*attack,.73*attack,0,0,a-1.57,1);
      }
    }
    illuminateStory(gpu,s,lights);
    if(lights) this.combat.illuminate(gpu,t,lights);
    for(const f of this.effects) {
      const e=f.event;
      if(e.type==='frostPulse') gpu.spell(e.x,e.y,'ice',f.remaining/f.duration,lights);
      if(e.type==='lightning') for(let i=1;i<=lights && i<e.points.length;i++) {
        const v=e.points[i]!;
        if(visible(v)) gpu.spell(v.x,v.y,'arc',f.remaining/f.duration,lights);
      }
    }
    for(const q of s.bossProjectiles) if(visible(q)) {
      emit('rock',0xff324d,q.x,13,q.y,8,8,8,t*4,t,0,.9);
      gpu.spell(q.x,q.y,'danger',.85,lights);
    }
    for(const q of s.projectiles) if(visible(q)) {
      const magic=q.robot!==undefined || s.heroId==='sovereign';
      emit('orb',magic ? 0x62eaff : 0xffb64c,q.x,18,q.y,4,4,4,0,0,0,1);
      gpu.spell(q.x,q.y,magic ? 'arc' : 'fire',.8,lights);
    }
    gpu.render(s.chapterId,this.reduced.matches?0:t,w/2,h*sin/2,profile,s.adventure || getLevel(s.levelId).stage > 3 ? s.levelId : undefined,s.story?.zone);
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
    drawWeatherEvents(g,s,w,h,x,y,k,sin,this.reduced.matches);
    if (s.fireRing) {
      g.save();g.translate(x(s.fireRing),y(s.fireRing));g.scale(k,k*sin);
      drawFireRing(g,s.fireRing,-s.fireRing.x,-s.fireRing.y);g.restore();
    }
    this.replayGhost.draw(g,s,x,y,k);
    const snow=s.chapterId==='peaks';
    const tick=this.reduced.matches?0:t;
    g.fillStyle=snow?'#e1faff':s.chapterId==='ruins'?'#ffac59':'#c3ffc0';
    if (s.chapterId==='meadow' || s.chapterId==='marsh') {
      // Положение привязано к миру. Запас за краем скрывает перенос частицы.
      const wrap=(v:number,size:number)=>((v%(size+48)+size+48)%(size+48))-24;
      for (let i=0;i<(this.coarse?18:38);i++) {
        const a=i*13.9+tick*(.55+.13*(i%5));
        const fx=wrap(i*.618034*(w+48)-p.x*k+Math.cos(a)*12,w);
        const fy=wrap(i*.414214*(h+48)-p.y*k*sin+Math.sin(a*1.3)*8,h);
        const r=(6+i%9)*(.78+.36*(.5+.5*Math.sin(a)));
        if(Math.hypot(fx-w/2,fy-h/2)<34) continue;
        g.globalAlpha=.12+.76*(.5+.5*Math.sin(a*1.9))**2;
        g.drawImage(this.mote,fx-r,fy-r,2*r,2*r);
      }
    } else for (let i=0;i<(snow?110:46)/(this.coarse?2:1);i++) {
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
      if (!s.story && (e.elite || r>=16) && e.hp<e.maxHp) {
        const yy=y(e,r*2.7),xx=x(e)-r;
        g.fillStyle='#100914';g.fillRect(xx-1,yy-1,2*r+2,5);
        g.fillStyle=e.elite?'#ffcf51':'#ff6363';g.fillRect(xx,yy,2*r*e.hp/e.maxHp,3);
      }
    }
    drawSpells(g,s,this.effects,x,y,k,this.reduced.matches,this.budget.tails);
    if(s.story) {
      drawHamlet(g,s,x,y,k,sin,true);
      drawWeather(g,s,w,h,this.reduced.matches);
    }
    storyGuide(g,s,x,y,k,sin,w,h);
    drawGuide(g,s,x,y,k,sin,w,h);
    this.combat.draw(g,s,x,y,k,sin,this.reduced.matches);
    this.spells.draw(g,x,y,k,sin,this.reduced.matches);
    const labels:Vec[]=[];
    for (const f of this.effects) {
      const e=f.event,a=f.remaining/f.duration;
      g.globalAlpha=Math.min(1,a*2);
      if (e.type==='enemyHit' && labels.length<(w<480?8:16)) {
        const px=x(e), py=y(e,36)-(this.reduced.matches?0:26*(1-a));
        if(px<0 || px>w || py<0 || py>h || labels.some(v=>Math.abs(v.x-px)<28 && Math.abs(v.y-py)<16)) continue;
        labels.push({x:px,y:py});
        const amount = String(Math.round(e.amount*10)/10);
        if (e.shatter) label('SHATTER '+amount,px,py,'#87efff',17);
        else if (e.critical) label('CRIT '+amount,px,py,'#ffc347',19);
        else label(amount,px,py,'#fff5cd');
      }
      if (e.type==='enemyKilled' && !this.reduced.matches) {
        g.fillStyle='#ffd696';
        for(let i=0;i<6;i++) g.fillRect(x(e)+Math.cos(i*1.05)*24*(1-a),y(e,18)+Math.sin(i*1.05)*24*(1-a),3,3);
      }
      if (e.type==='bossSpawn' && !s.story) label(s.adventure?sentinel(s.levelId).name:BOSS_NAMES[s.chapterId],w/2,52,'#ffc397',22);
      if (e.type==='playerHit') { g.strokeStyle='#f02444';g.lineWidth=9;g.strokeRect(0,0,w,h); }
    }
    g.globalAlpha=1;
    if (t-this.pulse<.9) {
      g.globalAlpha=1-(t-this.pulse)/.9;
      ring(p,30+(t-this.pulse)*94,'#ffd680',3);g.globalAlpha=1;
    }
    if (t-this.look<1.8) label('NEW LOOK · '+HERO_TIERS[this.tier]!.name,w/2,h/2-72*k,'#ffe6a5',17);
    if (stick) drawMovement(g, stick, radius);
  }
}
