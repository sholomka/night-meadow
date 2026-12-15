type Vec = { x:number; y:number };
type Cast = { type:'spell'; slot:number; x:number; y:number; radius:number; points:Vec[] };
type Brush = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const duration = [.46, .78, .43, .95];

function stroke(g:Brush, color:string, width:number) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function lance(g:Brush, end:Vec, r:number, t:number, reduced:boolean) {
  const d = Math.hypot(end.x,end.y);
  if (!d || !r) return;
  g.rotate(Math.atan2(end.y,end.x));
  // Полоса совпадает с полной шириной попадания, ярким остаётся только её ядро.
  const heat = g.createLinearGradient(0,-r,0,r);
  heat.addColorStop(0,'#ff240000');
  heat.addColorStop(.5,'#ff510066');
  heat.addColorStop(1,'#ff240000');
  g.fillStyle = heat;
  g.fillRect(0,-r,d,2*r);
  g.beginPath();
  g.moveTo(0,0);
  g.lineTo(d,0);
  stroke(g,'#ff41058c',Math.min(9,2*r));
  stroke(g,'#ffae39',3.6);
  stroke(g,'#fffada',1.6);
  if (reduced) return;
  g.beginPath();
  for (let i=0;i<24;i++) {
    const u = ((i*17)%24 + t)/24;
    const h = (i%2 ? 1 : -1)*r*(.18+.8*t)*(.45+i%5*.13);
    g.moveTo(d*u,h);
    g.lineTo(Math.min(d,d*u+5+i%4*3),h*1.35);
  }
  stroke(g,'#ff982e',1.4);
  g.beginPath();
  for (const side of [-1,1]) {
    g.moveTo(d*.35,0);
    g.quadraticCurveTo(d*.84,side*r*(1-t)*1.6,d,0);
  }
  stroke(g,'#ffed97',1.3);
}

function frost(g:Brush, r:number, t:number, reduced:boolean) {
  if (!r) return;
  const wave = r*(1-.82*(1-t)**5);
  g.beginPath();
  g.arc(0,0,r,0,tau);
  stroke(g,'#79daff99',1.4);
  g.beginPath();
  g.arc(0,0,wave,0,tau);
  stroke(g,'#278aff44',12);
  stroke(g,'#9bfbff',2);
  // Шестилучевые грани растут от фронта волны, центр остаётся прозрачным.
  g.beginPath();
  for (let i=0;i<18;i++) {
    g.rotate(tau/18);
    const major = i%3===0;
    const base = wave*(major ? .69 : .88);
    const w = Math.min(9,wave*.06);
    g.moveTo(base,0);
    g.lineTo(wave-w,-w*.58);
    g.lineTo(wave+w,0);
    g.lineTo(wave-w,w*.58);
    g.closePath();
    if (major && !reduced) {
      for (const side of [-1,1]) {
        g.moveTo(wave*.79,0);
        g.lineTo(wave*.73,side*w*2);
        g.lineTo(wave*.68,side*w*2);
      }
    }
  }
  g.fillStyle='#459dff70';
  g.fill();
  stroke(g,'#ddffff',1.3);
}

function storm(g:Brush, points:Vec[], t:number, reduced:boolean) {
  let a = {x:0,y:0};
  g.beginPath();
  g.moveTo(0,0);
  for (const b of points) {
    const dx=b.x-a.x, dy=b.y-a.y;
    const d=Math.hypot(dx,dy);
    if (!d) continue;
    const n=Math.min(18,Math.ceil(d/14));
    for (let j=1;j<n;j++) {
      const offset = Math.min(.09,10/d)*Math.sin(j*13.9+t*8)*(j%2 ? 1 : -.85);
      const px=a.x+dx*j/n-dy*offset, py=a.y+dy*j/n+dx*offset;
      g.lineTo(px,py);
      if (!reduced && j%5===3) {
        g.lineTo(px-dy*offset*2,py+dx*offset*2);
        g.moveTo(px,py);
      }
    }
    g.lineTo(b.x,b.y);
    a=b;
  }
  stroke(g,'#652aff55',11);
  stroke(g,'#ae66ffbc',4.5);
  stroke(g,'#f3faff',1.7);
  g.beginPath();
  for (const p of points) {
    const r=6+10*t;
    g.moveTo(p.x+r,p.y);
    g.arc(p.x,p.y,r,0,tau);
  }
  stroke(g,'#ccaaffaa',1.4);
}

function bloom(g:Brush, t:number, reduced:boolean) {
  const r=25+12*t;
  g.beginPath();
  g.arc(0,0,r,0,tau);
  stroke(g,'#00ee8955',7);
  stroke(g,'#96ffc0',1.6);
  g.save();
  g.rotate(t*.7);
  g.beginPath();
  for (let i=0;i<8;i++) {
    g.rotate(tau/8);
    g.moveTo(r-5,0);
    g.quadraticCurveTo(r+5,-10,r+14,0);
    g.quadraticCurveTo(r+5,10,r-5,0);
  }
  g.fillStyle='#18dc8877';
  g.fill();
  stroke(g,'#afffa6',1.2);
  g.restore();
  g.beginPath();
  for (const side of [-1,1]) {
    const px=side*28, py=-12-36*t;
    g.moveTo(px-5,py); g.lineTo(px+5,py);
    g.moveTo(px,py-5); g.lineTo(px,py+5);
    if (!reduced) {
      g.moveTo(px,15);
      g.bezierCurveTo(px*1.7,0,px*.7,py+20,px,py+9);
    }
  }
  stroke(g,'#56ff9566',5);
  stroke(g,'#fffdb5',1.8);
}

export class SpellEffects {
  private active: {cast:Cast; age:number; life:number}[] = [];

  reset():void { this.active.length=0; }

  add(e:Cast):void {
    const life=duration[e.slot];
    if (!life) return;
    const count=e.slot===2 ? 32 : e.slot===0 ? 3 : 1;
    if (e.slot!==1 && e.slot!==3 && !e.points.length) return;
    const points=e.points.slice(0,count).map(({x,y})=>({x,y}));
    if (this.active.length>=16) this.active.shift();
    this.active.push({cast:{...e,points},age:0,life});
  }

  update(dt:number):void {
    for (let i=this.active.length-1;i>=0;i--) {
      const effect=this.active[i]!;
      effect.age+=dt;
      if (effect.age>=effect.life) this.active.splice(i,1);
    }
  }

  draw(g:Brush,x:(v:Vec)=>number,y:(v:Vec)=>number,k:number,tilt:number,reduced:boolean):void {
    if (k<=0 || tilt<=0) return;
    for (const {cast,age,life} of this.active) {
      const ox=x(cast), oy=y(cast);
      // Переводим проекции целей в локальные координаты плоскости заклинания.
      const local=(p:Vec)=>({x:(x(p)-ox)/k,y:(y(p)-oy)/(k*tilt)});
      const progress=age/life;
      const t=reduced ? 1 : progress;
      g.save();
      g.translate(ox,oy);
      g.scale(k,k*tilt);
      g.globalAlpha*=(1-progress**2)*(reduced ? .68 : .9);
      g.globalCompositeOperation='lighter';
      g.lineCap='round';
      g.lineJoin='round';
      switch (cast.slot) {
        case 0: for (const point of cast.points) {
          g.save(); lance(g,local(point),cast.radius,t,reduced); g.restore();
        } break;
        case 1: if (cast.points[0]) {
          const d=local(cast.points[0]), a=Math.atan2(d.y,d.x);
          g.beginPath(); g.moveTo(0,0); g.arc(0,0,cast.radius*1.1,a-Math.PI/3,a+Math.PI/3); g.closePath(); g.clip();
        }
        frost(g,cast.radius,t,reduced); break;
        case 2: storm(g,cast.points.map(local),t,reduced); break;
        case 3: bloom(g,t,reduced); break;
      }
      g.restore();
    }
  }
}
