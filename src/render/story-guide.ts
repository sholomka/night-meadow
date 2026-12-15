import { RAIDERS, role, raiderCast } from '../core/systems/raiders';
import { ENEMIES } from '../core/config';
import { resistance } from '../core/systems/magic';
import { secretName } from '../core/legacy';
import { hamletAction, hamletSites } from '../core/hamlet';
import { terrain, type Area, type Zone } from '../core/areas';
import { PLAYER_START, STORY } from '../core/config';
import { bearing } from '../core/navigation';
import { nearby, nextSite, traps, verbs } from '../core/story';
import { sentinel } from '../core/systems/encounters';
import type { GameState, Vec } from '../core/types';

export const storyPalette: Record<Zone, readonly [number,number]> = {
  village:[0x63513b,0xcd956b], forest:[0x244936,0x459483], bridge:[0x394b59,0x719cb8],
  crypt:[0x33394d,0x40758b], temple:[0x685343,0xc7a975], lair:[0x502540,0xb65a83],
};
const inks = { tree:'#214738', water:'#225674', house:'#90543f', rock:'#53525b', wall:'#625968', pillar:'#927b55' };
const icons = { npc:'!', chest:'◆', key:'⚿', lever:'⚙', gate:'Ω', shrine:'✧', rune:'✴' };

function road(g:CanvasRenderingContext2D,a:Area,width:number) {
  g.strokeStyle = '#e2c09277'; g.lineWidth = width; g.lineJoin = 'round';
  g.beginPath();
  for (const pt of a.path) g.lineTo(pt.x,pt.y);
  g.stroke();
}

export function flatTown(g:CanvasRenderingContext2D,s:GameState,ox:number,oy:number) {
  if (!s.story) return;
  const a = terrain(s.story);
  g.save(); g.translate(ox,oy);
  g.fillStyle = '#' + storyPalette[a.zone][0].toString(16) + 'dd';
  g.fillRect(0,0,a.width,a.height);
  road(g,a,68);
  for (const b of a.blocks) {
    g.fillStyle = inks[b.kind]; g.strokeStyle = '#161a22';
    g.lineWidth = 3;
    g.beginPath(); g.roundRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h,b.kind==='tree'?34:4); g.fill(); g.stroke();
    if (b.kind === 'house') {
      g.strokeStyle = '#e2bc8c'; g.beginPath(); g.moveTo(b.x-b.w/2,b.y); g.lineTo(b.x+b.w/2,b.y); g.stroke();
      g.fillStyle = '#ffc67a'; g.fillRect(b.x-14,b.y+b.h/2-22,28,21);
    }
  }
  g.textAlign='center'; g.font='bold 30px Georgia, serif';
  for (const [i,pt] of a.sites.entries()) {
    g.fillStyle = s.story.used.includes(i) ? '#516267' : '#f9da8d';
    g.beginPath(); g.arc(pt.x,pt.y,24,0,Math.PI*2); g.fill();
    g.fillStyle = '#242231'; g.fillText(icons[pt.kind],pt.x,pt.y+10);
  }
  g.restore();
}

export function storyGuide(g:CanvasRenderingContext2D,s:GameState,x:(v:Vec)=>number,y:(v:Vec)=>number,
  k:number,tilt:number,w:number,h:number) {
  const q = s.story;
  if (!q) return;
  const a = terrain(q), goal = nextSite(q), p = s.player;
  const foe = q.guard === undefined ? undefined : s.enemies.find(e => e.id===q.guard);
  const watch = q.watches.get(a.sites.indexOf(goal));
  const guard = watch && s.enemies.find(e => watch.includes(e.id));
  const target = foe ?? guard ?? goal;
  const puzzle = goal.kind === 'rune';
  g.save();
  g.save();
  g.font='bold 10px system-ui'; g.textAlign='center'; g.lineWidth=3;
  const occupied=new Set<number>();
  for (const e of s.enemies) {
    if (e.dead) continue;
    const px=x(e), py=y(e)-ENEMIES[e.kind].radius*k*(tilt===1?1:2.7)*(e.elite?1.5:1)-9;
    if (px<0 || px>w || py<0 || py>h) continue;
    const secret=secretName(e), resist=resistance(e);
    if (!secret && !e.elite && e.kind!=='boss' && e.hp===e.maxHp && !resist) continue;
    const size=secret || e.kind==='boss'?82:e.elite?44:28;
    const grid=Math.round(px/42)+Math.round(py/21)*1000;
    if (!secret && occupied.has(grid)) continue;
    occupied.add(grid);
    g.fillStyle='#100914'; g.fillRect(px-size/2-1,py-1,size+2,5);
    g.fillStyle=secret?'#e186ff':e.elite?'#ffcd55':'#f46654';
    g.fillRect(px-size/2,py,size*Math.max(0,e.hp/e.maxHp),3);
    const text=secret ?? resist;
    if (text) {
      g.strokeStyle='#0a0911'; g.strokeText(text,px,py-3);
      g.fillStyle=secret?'#ffd9ff':resist==='ICE'?'#86efff':resist==='FIRE'?'#ffa375':'#ddbeff';
      g.fillText(text,px,py-3);
    }
  }
  g.restore();
  if (tilt===1) for (const e of s.enemies) {
    const cast=raiderCast(e), kind=role(s,e);
    if (!cast || !kind) continue;
    g.strokeStyle='#ff9765'; g.lineWidth=2; g.fillStyle='#ff473933';
    for (const point of cast.targets) {
      if (kind==='archer'||kind==='werewolf') {
        g.beginPath(); g.moveTo(x(e),y(e)); g.lineTo(x(point),y(point)); g.stroke();
      }
      if (!RAIDERS[kind].radius) continue;
      g.beginPath(); g.arc(x(point),y(point),RAIDERS[kind].radius*k,0,Math.PI*2); g.fill(); g.stroke();
    }
  }
  for (const t of traps(q)) if (t.remaining < STORY.trapWarning) {
    g.fillStyle='#ff493e60'; g.strokeStyle='#ff9f66'; g.lineWidth=2;
    g.beginPath(); g.ellipse(x(t),y(t),STORY.trapRadius*k,STORY.trapRadius*k*tilt,0,0,Math.PI*2);
    g.stroke(); g.fill();
  }
  if (q.aim) {
    // Пунктир показывает только направление, не обещая попадание за препятствием.
    const angle=Math.atan2(q.aim.y*tilt,q.aim.x);
    g.save();
    g.translate(x(p),y(p)-12*k);
    g.rotate(angle);
    g.strokeStyle='#ffde9a'; g.lineWidth=2;
    g.shadowColor='#461d11'; g.shadowBlur=3;
    g.beginPath(); g.moveTo(32,0); g.lineTo(45,0);
    g.moveTo(50,0); g.lineTo(57,0);
    g.moveTo(61,-5); g.lineTo(68,0); g.lineTo(61,5); g.stroke();
    g.restore();
  }
  if (!q.aim && !puzzle && Math.hypot(target.x-p.x,target.y-p.y)>STORY.reach) {
    const n = bearing(a,p,target,PLAYER_START.radius,true);
    const angle = Math.atan2(y(n)-y(p), x(n)-x(p));
    g.save(); g.translate(x(p),y(p)); g.rotate(angle);
    g.fillStyle=foe?'#ff8b79':'#ffdc8d'; g.strokeStyle='#21192b'; g.lineWidth=2;
    g.beginPath(); g.moveTo(76,0); g.lineTo(59,-10); g.lineTo(64,0); g.lineTo(59,10); g.closePath();
    g.stroke(); g.fill(); g.restore();
  }

  const width = Math.min(163,w*.32), scale = width/a.width;
  g.save(); g.translate(12,12);
  g.fillStyle='#071420da'; g.strokeStyle='#d3b87c99'; g.lineWidth=1;
  g.beginPath(); g.roundRect(-4,-4,width+8,a.height*scale+8,6); g.fill(); g.stroke();
  g.scale(scale,scale);
  road(g,a,1.7/scale);
  for (const b of a.blocks) {
    g.fillStyle=b.kind==='water'?'#317699':'#474855';
    g.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);
  }
  function dot(v:Vec,color:string,r:number) {
    g.fillStyle=color; g.beginPath(); g.arc(v.x,v.y,r/scale,0,Math.PI*2); g.fill();
  }
  for (const [i,site] of a.sites.entries()) {
    if (site.kind==='chest' && Math.hypot(site.x-p.x,site.y-p.y)>650) continue;
    dot(site,q.used.includes(i)?'#6a9381':site===goal || (puzzle && site.kind==='rune')?'#ffd36b':'#d7c6ba',3);
  }
  for (const enemy of s.enemies) if (Math.hypot(enemy.x-p.x,enemy.y-p.y)<520) dot(enemy,'#ff7461',1.5);
  for (const point of hamletSites(s)) {
    if (point.kind==='treasure' || point.kind==='return') continue;
    if (point.kind==='barrel' && Math.hypot(point.x-p.x,point.y-p.y)>460) continue;
    dot(point,point.kind==='barrel'?'#d19052':'#9feea7',point.kind==='barrel'?2:2.5);
  }
  dot(p,'#1b2f3c',5); dot(p,'#7ffbff',3.4);
  g.restore();

  const task = guard ? 'Defeat the sentries' : foe ? (q.zone==='bridge'?(s.chapterId==='meadow'?'Toll Keeper':'Gate Guardian'):sentinel(s.levelId).name)+' · '+Math.ceil(foe.hp/foe.maxHp*100)+'%'
    : puzzle && s.chapterId!=='meadow' ? 'Awaken the '+goal.name+' rune'
    : puzzle ? ['First light of day','A silver crescent','A spark beyond the moon'][s.objective.current]!
    : verbs[goal.kind]+' '+goal.name;
  if (nearby(s,q) || hamletAction(s)) { g.restore(); return; }
  const touch = matchMedia('(pointer: coarse)').matches;
  const span = Math.min(300,w-(touch && w<536 ? 210 : 152));
  g.translate(w/2,h-(w>=610 || (w>h && h<=500) || touch ? 113 : 27));
  g.fillStyle='#080e1ad9'; g.strokeStyle='#b89a6499'; g.lineWidth=1;
  g.beginPath(); g.roundRect(-span/2,-19,span,38,10); g.fill(); g.stroke();
  g.textAlign='center'; g.font='bold 15px Georgia, serif'; g.fillStyle=foe?'#ffad94':'#ffe6ad';
  if (g.measureText(task).width>span-14) {
    const split=task.indexOf(' ',Math.floor(task.length/3));
    if(split>0) {
      g.font='bold 13px Georgia, serif';
      g.fillText(task.slice(0,split),0,-2,span-10);
      g.fillText(task.slice(split+1),0,13,span-10);
    } else g.fillText(task,0,5,span-14);
  } else g.fillText(task,0,5,span-14);
  g.restore();
}
