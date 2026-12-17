import type { WorldGPU } from './three/gpu';
import { SynergyEffects } from './synergy-effects';
import type { GameEvent, GameState, Vec } from '../core/types';

type Burst = Extract<GameEvent, {type:'ultimate'|'bossImpact'|'meteorImpact'}>;
const colors = { mage:'#70edff', knight:'#b0cfff', warden:'#ffd472', seer:'#ed96ff', sovereign:'#64eaff' };
const tau = Math.PI * 2;

/** Одинаковые границы попадания в обеих проекциях. Время берём из симуляции, чтобы пауза замораживала прицел. */
export class CombatEffects {
  private bursts: {event:Burst; start:number}[] = [];
  private synergies = new SynergyEffects();
  reset() { this.bursts.length = 0; this.synergies.reset(); }
  handle(events: GameEvent[]) {
    this.synergies.handle(events);
    for (const event of events) if (event.type === 'ultimate' || event.type === 'bossImpact' || event.type === 'meteorImpact') {
      this.bursts.push({event, start:-1});
      if (this.bursts.length > 16) this.bursts.shift();
    }
  }

  illuminate(gpu:WorldGPU, time:number, lights:number) {
    for (const burst of this.bursts) {
      if (burst.start < 0) burst.start = time;
      const e = burst.event;
      const hero = e.type === 'ultimate' ? e.hero : null;
      const age = (time - burst.start) / (hero ? .78 : .4);
      if (age >= 1) continue;
      const hue = e.type === 'meteorImpact' ? 0xffa040 : hero ? parseInt(colors[hero].slice(1),16) : 0xff4630;
      const light = !hero ? 'danger' : hero === 'knight' ? 'ice' : hero === 'warden' ? 'fire' : 'arc';
      gpu.spell(e.x,e.y,light,(1-age)*(hero ? .66 : .88),lights);
      const pieces = hero ? 18 : 6;
      for (let j=0;j<pieces;j++) {
        const a=tau*j/pieces+(hero==='sovereign'?age*5:hero==='warden'?age*2:0);
        const r=e.radius*(hero==='sovereign'?1-age:1-(1-age)**4)*(.56+.1*(j%4));
        const lift=Math.sin(age*Math.PI)*(hero?32:16);
        const h=(hero==='knight'?22:7)*(1-age);
        gpu.emit('gem',hue,e.x+r*Math.cos(a),lift+h,e.y+r*Math.sin(a),3,h,3,-a,0,hero==='knight' ? .32 : age*6,.96);
      }
    }
  }

  draw(g:CanvasRenderingContext2D, state:GameState, x:(v:Vec)=>number, y:(v:Vec)=>number,
       scale:number, tilt:number, reduced:boolean) {
    this.synergies.draw(g, state, x, y, scale, tilt);
    const boss = state.enemies.find(e => e.kind === 'boss' && !e.dead);
    if (!boss && !this.bursts.length) return;
    g.save();
    g.lineCap='round';
    const circle = (r:number, a=0, b=tau) => {
      g.beginPath();
      g.ellipse(0,0,r,r*tilt,0,a,b);
      g.stroke();
    };
    for(let i=this.bursts.length-1;i>=0;i--) {
      const burst=this.bursts[i]!;
      if(burst.start<0) burst.start=state.time;
      const e=burst.event;
      const hero=e.type==='ultimate'?e.hero:null;
      const t=(state.time-burst.start)/(hero ? .78 : .4);
      if(t>=1) { this.bursts.splice(i,1); continue; }
      const color=e.type==='meteorImpact'?'#ffac55':hero?colors[hero]:'#ff613f';
      const r=e.radius*scale;
      const wave=reduced?r:r*(hero==='sovereign'?1-t:1-(1-t)**4);
      g.save();
      g.translate(x(e),y(e));
      g.strokeStyle=color;
      g.globalAlpha=(1-t)*.88;
      g.lineWidth=2;
      circle(wave);
      if(!reduced) {
        g.globalCompositeOperation='lighter';
        g.lineWidth=hero?9:5;
        g.globalAlpha=(1-t)*.18;
        circle(wave);
        if (hero && wave>32) {
          // Свет концентрируется на фронте волны, оставляя героя в центре читаемым.
          g.save();
          g.scale(1,tilt);
          const halo=g.createRadialGradient(0,0,wave*.67,0,0,wave*1.07);
          halo.addColorStop(0,color+'00');
          halo.addColorStop(.76,color+'b0');
          halo.addColorStop(.83,'#fffefa');
          halo.addColorStop(1,color+'00');
          g.fillStyle=halo;
          g.globalAlpha=(1-t)*.48;
          g.fillRect(-wave*1.07,-wave*1.07,wave*2.14,wave*2.14);
          g.restore();
          g.lineWidth=1.5;
          g.globalAlpha=(1-t)*.68;
          for(let k=0;k<12;k++) {
            const start=k*tau/12+t*.65;
            circle(wave*.91,start,start+.38);
          }
        }
        g.globalAlpha=(1-t)*.84;
        g.lineWidth=1.6;
        const rays=hero?28:10;
        for(let j=0;j<rays;j++) {
          const a=tau*j/rays, d=wave*(.51+.46*((j*13)%17)/17);
          const px=Math.cos(a)*d, py=Math.sin(a)*d*tilt;
          const lift=Math.sin(t*Math.PI)*(hero?42:25)*scale;
          g.beginPath();
          g.moveTo(px,py);
          if(hero==='sovereign') {
            g.strokeStyle=j%3 ? color : '#ffd790';
            g.quadraticCurveTo(px*.65-py*.5/tilt,py*.65+px*.5*tilt,px*.18-py*.52/tilt,py*.18+px*.52*tilt);
          } else if(hero==='warden') {
            g.quadraticCurveTo(px-py*.65,py+px*.45,px*.62-py,py*.62+px*tilt);
          } else if(hero==='knight' || !hero) {
            g.lineTo(px+4,py-lift*.54);
            g.lineTo(px+px*.09,py-lift*(1+j%3*.45));
            g.lineTo(px-4,py-lift*.46);
            g.closePath();
          } else if(hero==='seer') {
            g.lineTo(px+8,py-lift*.44);
            g.lineTo(px-3,py-lift*.56);
            g.lineTo(px+6,py-lift*1.6);
          } else {
            g.lineTo(px*.8,py*.8);
            g.moveTo(px-3,py); g.lineTo(px+3,py);
            g.moveTo(px,py-5); g.lineTo(px,py+5);
          }
          g.stroke();
        }
      }
      g.restore();
    }
    // Опасность всегда поверх магии. Белая дуга показывает время до удара.
    for(const zone of boss?.hazards ?? []) {
      const r=zone.radius*scale;
      const progress=1-zone.remaining/zone.duration;
      g.save();
      g.translate(x(zone),y(zone));
      g.strokeStyle='#370617'; g.lineWidth=4; circle(r);
      g.strokeStyle='#ff534d'; g.lineWidth=2.3; circle(r);
      g.fillStyle='rgba(233,25,48,'+(.07+.11*progress)+')';
      g.fill();
      g.strokeStyle='#ffe2aa'; g.lineWidth=2;
      circle(r*.89,-tau/4,tau*(progress-.25));
      if(Math.hypot(zone.x-state.player.x,zone.y-state.player.y)>15) {
        g.beginPath();
        g.moveTo(-4,-4);g.lineTo(4,4);g.moveTo(-4,4);g.lineTo(4,-4);
        g.stroke();
      }
      g.restore();
    }
    g.restore();
  }
}
