import { hamletSites, hamletTarget, type HamletSite } from '../core/hamlet';
import type { GameState, Vec } from '../core/types';

type Brush = CanvasRenderingContext2D;
const ink = '#211829', brass = '#efaf52', light = '#fff1aa', moon = '#83f3ee';

function oval(g: Brush, color: string, x: number, y: number, w: number, h: number) {
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}

function facet(g: Brush, color: string, x: number, y: number, ...points: number[]) {
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function star(g: Brush, x: number, y: number, r: number, color: string) {
  facet(g, color, x, y-r, x+r*.25, y-r*.22, x+r*.8, y, x+r*.22, y+r*.2,
    x, y+r, x-r*.22, y+r*.2, x-r*.8, y, x-r*.25, y-r*.22);
}

function barrel(g: Brush, marked: boolean) {
  oval(g, ink, 0,-16,18,21);
  for (const [i,color] of ['#995132','#e99047','#c36a38','#8a4230','#593032'].entries()) {
    const x = i*6-15;
    facet(g,color,x,-30,x+5,-30,x+6,-4,x,-4);
  }
  for (const y of [-23,-8]) {
    facet(g,'#343448',-16,y-3,0,y,16,y-3,16,y+1,0,y+5,-16,y+1);
    facet(g,'#97a5ab',-16,y-3,0,y,16,y-3,0,y+1);
    oval(g,light,-9,y+1,1,1);
  }
  oval(g,brass,0,-31,16,6);
  oval(g,'#70362a',0,-31,13,4);
  oval(g,'#b76737',0,-30,12,3);
  oval(g,ink,0,-12,7,7);
  oval(g,marked ? moon : '#e25440',0,-12,5,5);
  if (marked) oval(g,ink,2,-14,4,4);
  else star(g,0,-12,4,light);
}

function stall(g: Brush) {
  for (const x of [-35,31]) {
    g.fillStyle = '#74432d';
    g.fillRect(x,-61,5,57);
    oval(g,brass,x+2,-61,4,4);
  }
  facet(g,ink,-42,-51,0,-77,42,-51,42,-41,0,-49,-42,-41);
  for (let i = -3; i < 3; i++) {
    const x = 14*i, color = i%2 ? '#f5cc94' : '#ba4352';
    facet(g,color,x*.62,-69,x*.62+9,-69,x+14,-51,x,-51);
    oval(g,color,x+7,-51,7,6);
  }
  facet(g,'#67362c',-42,-15,-15,-10,-15,6,-42,0);
  facet(g,'#c27b40',-42,-15,-31,-21,-6,-16,-15,-10);
  for (const [i,c] of [moon,'#ff7381','#bc96ff'].entries()) {
    const x = -34+i*9;
    oval(g,c,x,-20,4,5);
    g.fillStyle = brass;
    g.fillRect(x-2,-28,4,5);
    oval(g,'white',x-1,-22,1,1);
  }
}

function villager(g: Brush, kind: HamletSite['kind'], t: number) {
  if (kind==='rack') {
    g.fillStyle='#77452f';
    g.fillRect(-24,-14,48,14);
    g.fillRect(-24,-29,48,5);
    for(const i of [-14,0,14]) {
      facet(g,light,i-3,-13,i,-40,i+3,-13);
      g.fillStyle=brass;
      g.fillRect(i-6,-15,12,3);
    }
    return;
  }
  const smith = kind === 'smith', scout = kind === 'scout';
  const coat = smith ? '#944532' : scout ? '#307360' : kind === 'keeper' ? '#96567f' : '#295480';
  const trim = smith ? '#ff8450' : scout ? '#9fe975' : kind === 'keeper' ? '#ffa1bd' : moon;
  if (kind === 'merchant') stall(g);
  if (kind === 'keeper') {
    g.save(); g.translate(-25,-3); g.scale(.72,.72); barrel(g,false); g.restore();
  }
  for (const x of [-6,6]) oval(g,ink,x,-2,6,4);
  g.save();
  g.translate(0,Math.sin(t*2)*1.3);
  facet(g,ink,-15,-4,-10,-30,9,-30,16,-4,0,0);
  facet(g,coat,-13,-6,-10,-28,9,-28,13,-6,0,-3);
  facet(g,trim,-11,-27,-3,-23,0,-4,-8,-7);
  facet(g,'#502933',-12,-15,12,-16,12,-12,-12,-11);
  oval(g,brass,0,-14,3,3);
  oval(g,ink,0,-35,14,14);
  oval(g,smith ? '#aa6442' : '#e89e68',0,-34,11,11);
  oval(g,'#ffcf93',-3,-34,7,8);
  for (const x of [-5,4]) oval(g,ink,x,-34,1.5,2.4);
  if (smith) {
    facet(g,'#492535',-12,-35,-5,-28,5,-29,11,-36,10,-23,1,-17,-10,-23);
    facet(g,'#e56c39',-13,-42,9,-45,14,-39,-12,-38);
  } else {
    facet(g,coat,-16,-37,-11,-48,scout ? 20 : 6,-55,15,-40,4,-43);
    facet(g,trim,-15,-38,0,-44,14,-41,14,-38,0,-41);
    star(g,-9,-42,5,light);
  }
  oval(g,'#ffc081',12,-18,4,4);
  g.restore();
  if (smith) {
    facet(g,'#582f28',15,2,18,-15,34,-13,38,4);
    facet(g,'#43435b',6,-20,44,-20,36,-13,31,-13,34,-7,16,-7,20,-13);
    facet(g,'#c5dae0',6,-20,17,-24,42,-24,44,-20);
    oval(g,'#ff8536',24,-24,9,2);
    for (let i=0;i<5;i++) {
      const f = (t+i*.2)%1;
      star(g,26+Math.sin(i*31)*11*f,-24-26*f,3*(1-f),light);
    }
  }
}

function treasure(g: Brush, t: number) {
  facet(g,ink,-24,-26,9,-30,24,-22,24,-4,-8,3,-24,-3);
  facet(g,'#884227',-22,-23,-9,-17,-9,0,-22,-5);
  facet(g,'#b05531',-8,-17,22,-22,22,-6,-8,0);
  facet(g,brass,-23,-25,9,-29,24,-22,-8,-16);
  facet(g,'#61324e',-17,-24,8,-27,18,-23,-8,-19);
  facet(g,light,-9,-16,23,-22,23,-19,-9,-13);
  oval(g,ink,6,-13,6,6);
  star(g,6,-13,6,moon);
  for (let i=0;i<4;i++) star(g,-17+i*11,-35+Math.sin(t*3+i)*5,4,light);
}

export function drawHamlet(g: Brush, s: GameState, x: (v: Vec) => number, y: (v: Vec) => number,
  k: number, tilt: number, models=false): void {
  if (!s.story || k <= 0) return;
  const target = hamletTarget(s);
  for (const point of hamletSites(s)) {
    const px = x(point), py = y(point);
    const near = point === target, t = s.story.elapsed + point.x;
    const tunnel = point.kind === 'entrance' || point.kind === 'return';
    const npc = !tunnel && point.kind !== 'barrel' && point.kind !== 'treasure';
    const distance = Math.hypot(s.player.x-point.x,s.player.y-point.y);
    g.save();
    g.translate(px,py);
    g.scale(k,k);
    g.save();
    g.scale(1,tilt);
    if (!models) oval(g,'#120c2066',0,1,npc ? 35 : 25,16);
    if (near || tunnel) {
      g.strokeStyle = near ? light : moon;
      g.lineWidth = 2;
      g.beginPath(); g.arc(0,0,32+Math.sin(t*4)*2,0,Math.PI*2); g.stroke();
    }
    if (tunnel) {
      oval(g,ink,0,0,27,27);
      for (let i=0;i<12;i++) {
        g.rotate(Math.PI/6);
        facet(g,i%2 ? '#917380' : '#c9adb0',-6,-27,6,-27,4,-19,-4,-19);
      }
      for (let i=0;i<3;i++) oval(g,moon,0,-10+i*8,12-i*3,1.5);
    }
    g.restore();
    if (distance < 32 && !tunnel) g.globalAlpha *= .56;
    if (!models && npc) villager(g,point.kind,t);
    else if (!models && point.kind === 'barrel') barrel(g,s.story.zone !== 'village');
    else if (!models && point.kind === 'treasure') treasure(g,t);
    g.restore();
    if (distance > 360 && !npc) continue;
    g.save();
    g.translate(px,py-(point.kind === 'merchant' ? 85 : npc ? 67 : 49)*k);
    if (near || (npc && distance < 360)) {
      g.font = 'bold 12px system-ui';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const w = g.measureText(point.name).width + 16;
      g.fillStyle = '#170f24dd';
      g.fillRect(-w/2,-10,w,20);
      g.fillStyle = near ? light : '#fff1d2';
      g.fillText(point.name,0,0);
    } else star(g,0,Math.sin(t*3)*2,6,npc ? brass : moon);
    g.restore();
  }
}
