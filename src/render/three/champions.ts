import type { Bone, Skin } from './skeleton';

type Point = [number, number, number];
type Paint = [material: number, color: number, glow?: number];
type Bind = number | [number, number, number];
type Section = [height: number, width: number, depth?: number];
const { sin, cos, PI, max } = Math;
const sub = (a: Point, b: Point): Point => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
function perpendicular([x,y,z]: Point, [a,b,c]: Point): Point {
  const i=y*c-z*b, j=z*a-x*c, k=x*b-y*a, d=Math.hypot(i,j,k);
  return [i/d,j/d,k/d];
}

const colors = {
  warden: [0x08605e,0x49d1ad,0x89ffdf,0x518596,0xad6242],
  seer: [0x8c225f,0xff81bc,0xffb3ff,0x42174f,0xd18c66],
  knight: [0x2148a1,0x72caff,0x89faff,0x628bc0,0xe6a57d],
} as const;

export function champion(id: 'warden'|'seer'|'knight', tier: number): Skin {
  const seer=id==='seer', warden=id==='warden', knight=id==='knight';
  const [base,accent,radiance,plate,complexion]=colors[id];
  const cloth: Paint=[0,base], edge: Paint=[0,accent], armor: Paint=[seer?0:1,plate];
  const silk: Paint=[0,0x211831], boot: Paint=[4,0x352339], ink: Paint=[4,0x150f21];
  const skin: Paint=[2,complexion], hair: Paint=[3,knight?0xcbdff6:warden?0x352429:0x301433];
  const steel: Paint=[1,0xc0dfef], gold: Paint=[1,0xffc465], trim=seer||tier>=2?gold:steel;
  const gem: Paint=[7,radiance,.93], frost: Paint=[7,accent,.54];
  const data: number[]=[], indices: number[]=[], bones: Bone[]=[];
  const bone=(parent:number,x:number,y:number,z:number)=>bones.push({parent,x,y,z})-1;
  const root=bone(-1,0,25,0), chest=bone(root,0,28,0), head=bone(chest,0,47,1);
  const crest=bone(head,0,53,-2), mantle=bone(chest,0,39,-4), hem=bone(mantle,0,24,-8);
  const limbs=[-1,1].map(s=>{
    const thigh=bone(root,s*3.4,25,0), knee=bone(thigh,s*4,14,0);
    const arm=bone(chest,s*8,38,0), elbow=bone(arm,s*12,30,1);
    return {s,thigh,knee,arm,elbow,hand:bone(elbow,s*15,28,9),tail:bone(root,s*4,26,0)};
  });
  const grip=limbs[1]!.hand, focus=warden?-1:bone(grip,18,40,10);

  // Кольца идут от основания к вершине. На шве дублируем UV, на крышках — нормали.
  function loft(bind: Bind | ((j:number,u:number)=>Bind), paint: Paint | ((j:number)=>Paint),
    sides:number, rows:number, sample:(u:number,j:number)=>Point) {
    const grid=Array.from({length:rows},(_,j)=>Array.from({length:sides},(_,i)=>sample(i/sides,j)));
    function vertex(i:number,j:number,n:Point,u:number,v:number,p:Paint) {
      const b=typeof bind==='function'?bind(j,i/sides):bind;
      data.push(...grid[j]![i%sides]!,...n,u,v,p[0],p[1],p[2]??0,...(typeof b==='number'?[b,b,0]:b));
      return data.length/14-1;
    }
    for(let j=0;j<rows-1;j++) {
      const p=typeof paint==='function'?paint(j):paint;
      const start=data.length/14;
      for(let i=0;i<=sides;i++) {
        const dv=sub(grid[j+1]![i%sides]!,grid[j]![i%sides]!);
        for(const k of [j,j+1]) {
          const line=grid[k]!;
          const du=sub(line[(i+1)%sides]!,line[(i+sides-1)%sides]!);
          vertex(i,k,perpendicular(du,dv),i/sides,k/(rows-1),p);
        }
        const a=start+2*i;
        if(i<sides) indices.push(a,a+2,a+1,a+1,a+2,a+3);
      }
    }
    for(const j of [0,rows-1]) {
      const line=grid[j]!, start=data.length/14;
      const p=typeof paint==='function'?paint(j?j-1:0):paint;
      const n=perpendicular(sub(line[1]!,line[0]!),sub(line[2]!,line[0]!));
      for(let i=0;i<sides;i++) {
        const a=2*PI*i/sides;
        vertex(i,j,j?n:[-n[0],-n[1],-n[2]],.5+.5*sin(a),.5+.5*cos(a),p);
        if(i>=2) indices.push(start,start+i-(j?1:0),start+i-(j?0:1));
      }
    }
  }

  // Локальная ось детали может идти вдоль руки, клинка или поперёк щита.
  function shape(b:Bind,p:Paint|((j:number)=>Paint),origin:Point,profile:Section[],sides=8,axis:Point=[0,1,0]) {
    const right=perpendicular(axis,Math.abs(axis[2])>.95*Math.hypot(...axis)?[0,-1,0]:[0,0,1]);
    const front=perpendicular(right,axis), up=perpendicular(front,right);
    loft(b,p,sides,profile.length,(u,j)=>{
      const [h,w,d=w]=profile[j]!, a=u*2*PI;
      const at=(k:0|1|2)=>origin[k]+h*up[k]+w*sin(a)*right[k]+d*cos(a)*front[k];
      return [at(0),at(1),at(2)];
    });
  }
  function oval(b:Bind,p:Paint,o:Point,w:number,h:number,d:number,sides=8) {
    shape(b,p,o,[[-h,w*.32,d*.32],[-h*.55,w*.87,d*.87],[0,w,d],[h*.62,w*.83,d*.83],[h,w*.3,d*.3]],sides);
  }
  function leaf(b:Bind,p:Paint,a:Point,end:Point,w:number,d=w,sides=6) {
    const axis=sub(end,a), h=Math.hypot(...axis);
    shape(b,p,a,[[0,w*.22,d*.22],[h*.43,w,d],[h,w*.035,d*.035]],sides,axis);
  }
  function band(b:Bind,p:Paint,o:Point,w:number,h:number,d=w) {
    shape(b,p,o,[[-h,w,d],[h,w,d]],10);
  }

  // Двухслойная на вид накидка с продольными складками и подвижной каймой.
  const length=seer?34:warden?26:30;
  const drops=[1,.96,.91,.86,.72,.56,.4,.24,.1,0];
  loft(j=>j<4?hem:j<7?[mantle,hem,(7-j)/4]:[chest,mantle,(9-j)/2],
    j=>j===0||j===2&&tier>=1?trim:j===1||j===8?edge:cloth,32,drops.length,(u,j)=>{
      const t=drops[j]!, a=2*PI*u, x=sin(a);
      const fold=(1+t)*.65*cos(6*x);
      return [x*(8+t*(seer?8:5)),40-length*t,
        -4-10*t+cos(a)*.56+(j===0||t===0?0:fold)];
    });

  const skirtBottom=seer?5:warden?17:14;
  const skirt=[skirtBottom,skirtBottom+.8,skirtBottom+2,skirtBottom+2.6,22,25,28];
  loft((j,u)=>{
    const x=sin(u*2*PI), limb=limbs[x<0?0:1]!;
    return [root,limb.tail,Math.abs(x)*(28-skirt[j]!)/(28-skirtBottom)];
  },j=>j===0||tier>=1&&j===2?trim:j===1?edge:cloth,24,skirt.length,(u,j)=>{
    const a=2*PI*u, y=skirt[j]!, t=(28-y)/(28-skirtBottom), fold=j===0?0:.55*t*cos(8*a);
    return [sin(a)*(6.6+t*(seer?5.4:3)+fold),y,cos(a)*(5+t*(seer?4:2)+fold)];
  });
  shape(chest,j=>j===0?trim:j===1?boot:silk,[0,0,0],
    [[26,6.8,5.3],[26.7,7,5.4],[29,6.55,5.3],[31,5.8,4.6],[36,7.7,5.1],[38,8,5],[41,3,3]],16);
  // Перекрывающиеся пластины сходятся клином на груди, у провидицы ткань идёт наискось.
  for(let i=0;i<3;i++) {
    const upper=i===2;
    loft(chest,j=>j===0?ink:j===1?(seer?edge:trim):upper?armor:seer?cloth:armor,16,5,(u,j)=>{
      const a=2*PI*u, x=sin(a), z=cos(a);
      const flare=[0,.44,.49,.24,-.36][j]!;
      const rise=upper?[0,.28,.7,3.8,7.1][j]!:[0,.24,.56,1.43,3.5][j]!;
      const slope=seer?(i%2?1:-1)*1.48*x:1.55*x*x;
      const w=upper?(j===4?4.65:j===3?seer?8:9.25:7.46):6.37+i*.48;
      const d=upper?(j===4?4.42:j===3?5.96:5.42):5.16+i*.18;
      return [x*(w+flare),28.66+i*2.35+rise+(j===4?0:slope),z*(d+flare)];
    });
  }
  band(chest,skin,[0,42,0],2.65,2.4);
  shape(chest,j=>j===1?trim:j===3?edge:cloth,[0,40,0],
    [[-.7,5.62,4.86],[0,5.86,5],[.36,5.85,5],[1.5,4.6,4.3],[2,4.87,4.53]],12,[.13,1,-.14]);
  leaf(chest,trim,[0,25,5.4],[0,31,5.5],2.7,1);
  leaf(chest,gem,[0,26,6.3],[0,30,6.3],1.3,.65);
  leaf(chest,trim,[0,31,5.7],[0,41,5.4],3.2,1.2);
  leaf(chest,gem,[0,33,6.65],[0,40,6.4],1.9,.85);
  leaf(root,armor,[0,skirtBottom-1,seer?9:7.1],[0,27,5.25],3.9,.65);
  if(tier>=1) leaf(root,edge,[0,skirtBottom,seer?9.35:7.5],[0,26,6],1.45,.45);

  // Лицо целиком наклоняется вместе с открытым шлемом или капюшоном.
  // Подбородок выдвинут вперёд, под скулами и над веками профиль уходит в тень.
  const face: [number,number,number,number][]=[
    [42,1.35,1.5,4.1],[42.65,seer?2.16:2.9,2.7,3.55],
    [44.3,seer?3.34:4,3.84,2.6],[45.94,4.43,4.45,2],
    [46.58,4.64,4.6,2],[47.48,4.51,4.22,2],[48.28,4.68,4.66,2],
    [50,4.42,4.23,1.85],[52.4,2.32,2.56,1.6],
  ];
  loft(head,skin,16,face.length,(u,j)=>{
    const [y,w,d,z]=face[j]!, a=2*PI*u;
    return [w*sin(a),y,z+d*cos(a)];
  });
  oval(head,hair,[0,48,-1],5.4,5.5,4.6,12);
  shape(head,skin,[0,45.26,6.5],[[0,.44,.41],[.38,seer?.7:.93,1.1],
    [.81,.55,.88],[2.99,.38,.28]],8,[0,1,-.07]);
  oval(head,[2,seer?0xaf455c:0x904c48],[0,44.06,6.29],.96,.29,.26,8);
  const brow: Paint=[3,knight?0x554653:0x291822];
  if(!seer) {
    shape(head,hair,[0,43.5,5],[[knight?-3.15:-2.3,.46,.54],[-1.2,2.14,1.41],
      [0,2.65,1.23],[.5,1.28,.94]],10);
    shape(head,armor,[0,0,0],[[48.9,6.35,6.7],[51,6.2,6.4],[53,4.9,4.8],[54,2.4,3]],14);
    band(head,trim,[0,49.5,.4],6.55,.47,6.85);
  } else {
    shape(head,j=>j===0?edge:cloth,[0,49,0],[[0,6.6,6.9],[.7,6.8,7],[4,5.6,5.6],[8,3,3.8],[12,.22]],14,[0,1,-.38]);
    oval(head,ink,[0,51.3,6],2.65,1.7,.75);
  }
  leaf(head,trim,[0,48.6,7],[0,54.1,5.45],2.15,.85);
  leaf(head,gem,[0,49.35,7.7],[0,53.35,6.3],1.24,.65);
  if(warden) {
    leaf(head,trim,[0,49,7],[0,45.7,7.5],.65,.45);
    leaf(crest,edge,[0,52,3],[0,59,-10],2.3,4,10);
    leaf(crest,cloth,[0,56,-6],[0,47,-15],2.65,3.1,8);
    if(tier>=1) leaf(crest,gem,[0,55,1],[0,59.5,-11],.8,1.35);
  }

  for(const {s,thigh,knee,arm,elbow,hand} of limbs) {
    const x=s*4;
    shape(thigh,silk,[x,0,0],[[13,2.24],[16,2.58,2.92],[21,3.42,3.81],[24,3.65],[26,2.9]]);
    shape(knee,j=>j===1||j===3?trim:j===2?armor:boot,[x,0,0],
      [[2,2.5],[4,2.21],[4.6,2.32],[10.7,3.06,3.42],[11.3,3.16],[13,2.52],[15,2.55]]);
    oval(knee,boot,[x,2.4,1.6],3,2.15,4.7);
    band(knee,ink,[x,.66,1.6],3.1,.55,4.8);
    leaf(knee,armor,[x,9,2.7],[x,16,2.4],2.8,1.3);
    if(tier>=1) leaf(knee,trim,[x,4,2.7],[x,12,3.2],.85,.56);
    leaf(chest,trim,[0,34,6],[s*8,39,3.45],.76,.7);
    if(tier>=2) leaf(chest,edge,[0,31,5.4],[s*7,36,4.35],1,.65);

    // Боковые полы следуют за шагом, пряжки остаются на поясе.
    const panel: Bind=[root,limbs[s<0?0:1]!.tail,.68];
    const tip: Point=[s*(seer?8:6.7),skirtBottom+1,seer?7.46:5.69];
    leaf(panel,seer?armor:boot,[s*4,27,4.6],tip,2.53,1.12,8);
    leaf(panel,seer?edge:trim,[s*4,26,5.53],[tip[0],tip[1]+.8,tip[2]+.38],.45,.42);
    for(let i=0;i<3;i++) oval(chest,trim,[s*(3+i*1.22),27.77,4.93-i*.76],.33,.34,.33,5);
    shape(arm,j=>j===1?trim:j===3?silk:cloth,[s*12,29,1],
      [[0,2.4],[2,2.65],[2.5,2.7],[3,2.51],[3.58,2.94],[6,3.19,3.54],[9,3.32],[11,2.2]],10,[-s*.4,1,-.1]);
    oval([arm,elbow,.45],boot,[s*12,30,1],2.8,2.85,2.9);
    shape(elbow,j=>j===0||j===5?trim:j===2||j===4?boot:armor,[s*15,28,9],
      [[0,2.14],[.68,2.38],[2,2.21],[2.67,2.5],[5,seer?3.8:3],[6,3],[6.58,3.25],[8,2.47]],10,[-s*3,2,-8]);
    oval(hand,seer?skin:boot,[s*15,28,9],2.6,2.5,2.65);
    oval(hand,seer?skin:boot,[s*13.4,29.3,10],1.1,1.3,1.55,6);
    for(let i=0;i<3;i++) oval(hand,seer?skin:ink,[s*15,26.8+i*1.1,11],1.7,.61,.8,6);

    const r=(seer?3.7:5)+tier*.24;
    shape([chest,arm,.65],j=>j===0||j===3?trim:j===2?silk:seer?cloth:armor,[s*10,37,0],
      [[-4,r*.89],[-3.53,r*.92],[-2.28,r*.86],[-1.94,r+.25],[-1.47,r+.32],
        [0,r],[2,r*.83,r*.9],[3.5,r*.42,r*.5]],12,[s*.25,1,0]);
    if(tier>=1) leaf(arm,trim,[s*10,34,4],[s*13,41,2],1.85,1.1);
    if(tier>=2) {
      leaf(arm,gem,[s*10,35,4.8],[s*13,41.6,2.85],1.23,.9);
      band(arm,trim,[s*10,38,0],r+.15,.52);
    }
    if(tier>=3) for(let i=0;i<3;i++) {
      leaf(chest,i===1?trim:seer?edge:armor,[s*10,36-i,-3],
        [s*(16+i*2.7),48-i*4,-10],2.25,1.3);
      if(tier===4) leaf(chest,gem,[s*(13+i*2),40-i*3,-5],[s*(17+i*2.7),49-i*4,-10],.86,.75);
    }

    // Миндалевидный разрез глаз, светлая радужка и тёмная линия верхнего века.
    leaf(head,ink,[s*.52,47.02,6.26],[s*3.86,47.6,4.86],.67,.59,8);
    leaf(head,[2,0xd1beb1],[s*.81,47.07,6.52],[s*3.38,47.43,5.55],.41,.42,8);
    oval(head,gem,[s*1.89,47.23,6.38],.38,.42,.26,6);
    oval(head,ink,[s*1.86,47.25,6.59],.15,.29,.1,5);
    leaf(head,brow,[s*.48,seer?48.36:47.77,6.68],[s*3.96,48.77,4.84],seer?.29:.47,.46);
    leaf(head,[2,seer?0x67253d:0x512d31],[0,44.36,6.51],[s*1.33,44.2,6.17],.16,.19);
    if(seer) {
      leaf(head,[2,0x732f51],[s*3.01,46.84,5.63],[s*2.42,44.76,5.65],.21,.23);
      leaf(head,cloth,[s*6,39,1],[s*4.8,53,1.5],2.9,5.2,10);
      leaf(head,hair,[s*4,40,5.6],[s*4.55,51,4],1.45,1.6);
      leaf(head,trim,[s*5.5,45,5.5],[s*2,52.7,6],.73,.55);
      leaf(crest,gold,[s*6.25,40.4,5],[s*5.7,46,5.5],1.03,.82);
    } else {
      leaf(head,hair,[s*.16,45.02,6.62],[s*2.51,43.36,5.58],.48,.53);
      leaf(head,brow,[s*.36,43.36,6.18],[s*1.1,41.28,5.68],.42,.39);
      leaf(head,hair,[s*.5,42,5],[s*4.35,46.6,4.6],1.5,1.15);
      oval(head,armor,[s*5,47,0],1.6,3.85,4.6);
      leaf(head,steel,[s*3.85,41.7,4.35],[s*5.5,50,4],1.85,1.52);
      if(knight) {
        leaf(head,steel,[s*5,47,0],[s*10,56,-3],2.2,2.1);
        leaf(crest,frost,[s*7,51,-1],[s*11,59,-4],1.55,1.35);
      }
    }
    if(tier>=1) leaf(head,trim,[s*5,47,3],[s*7.7,53,-3],1.1,1.2);
    if(tier>=2) leaf(head,gem,[s*5.6,48,3.75],[s*8,54,-2],.8,.85);
    if(tier>=4) {
      leaf(head,gold,[s*2.8,50,4.9],[s*7.6,61,2],1.8,1.15);
      leaf(head,gem,[s*5,55,4.25],[s*8.15,62,2.3],1.1,.88);
    }
  }

  if(warden) {
    const shield=limbs[0]!.hand;
    const r=8+tier*.45;
    shape(shield,j=>j===1?trim:j===2?cloth:armor,[-15,28,11],
      [[0,r*.8],[1,r],[2.5,r],[3,r*.85],[4,r*.48]],20,[0,0,1]);
    leaf(shield,trim,[-15,21,14.4],[-15,35,14.4],4.6,1.65);
    leaf(shield,gem,[-15,23,15.65],[-15,33,15.65],2.9,1.3);
    if(tier>=1) for(let i=0;i<8;i++) {
      const a=i*PI/4;
      oval(shield,trim,[-15+.78*r*cos(a),28+.78*r*sin(a),14],.65,.65,.6,6);
    }
    shape(grip,j=>j%2?trim:boot,[15,0,9],[[5,.75],[8,1.2],[9,1.25],[43,1],[45,1.6],[47,1.35],[49,2]],10);
    leaf(grip,steel,[15,45,9],[15,63,9],3.6,1.65,8);
    if(tier>=1) leaf(grip,gem,[15,47,10],[15,64,9],1.85,1);
    if(tier>=2) for(const s of [-1,1]) leaf(grip,trim,[15,44,9],[15+s*5,53,9],1.4,1);
    if(tier>=3) leaf(grip,edge,[15,46,8],[16,38,-8],2.25,.78);
    if(tier>=4) leaf(grip,gem,[15,45,8],[14,42,-12],1.6,.68);
  } else {
    if(seer) oval(focus,gem,[18,40,10],4.75,4.75,4.75,16);
    else shape(focus,j=>j===1?gem:frost,[18,40,10],[[-9,.12],[-2,4.6],[2,4],[10,.08]],6);
    for(let i=0;i<3+tier;i++) {
      const a=i*2*PI/(3+tier), x=18+7*cos(a), z=10+7*sin(a), y=40+sin(a)*2;
      leaf(focus,seer?gold:frost,[x,y-2,z],[x,y+2,z],1.32);
    }
    if(tier>=2) for(const s of [-1,1]) {
      leaf(grip,trim,[15,29,9],[18+s*6.5,36,10],1.5,1);
      if(tier>=3) leaf(grip,gem,[18+s*5,34,10],[18+s*8,39,10],1.15);
    }
  }

  function pose(time:number,walk:number,run:number,action:number) {
    const angles=new Float32Array(bones.length*3);
    function turn(b:number,x:number,y=0,z=0) {
      angles[3*b]=x; angles[3*b+1]=y; angles[3*b+2]=z;
    }
    const breath=sin(time*2.6), stride=sin(walk)*run, sway=cos(walk)*run;
    const weight=seer?.72:warden?1.12:1;
    const impact=cos(2*walk)*run*weight;
    turn(root,.026*impact,.09*stride,.04*sway);
    turn(chest,.12*run+.03*breath+.08*action,-.21*stride-.25*action,-.06*sway+.025*breath);
    turn(head,-.54-.1*run-.03*breath-.02*impact,.13*stride+.21*action+.055*sin(time*1.32),.035*sin(time*1.7));
    turn(crest,.09*breath+.14*run,.09*sway,.1*stride);
    turn(mantle,.09+.49*run+.065*breath,.12*sway,.08*stride);
    turn(hem,.12*sin(time*3-1)+.14*run+.08*sin(2*walk-.8)*run,.18*stride,.14*sway);
    for(const {s,thigh,knee,arm,elbow,hand,tail} of limbs) {
      const lift=max(0,s*sway);
      turn(thigh,-s*.54*stride-.37*lift-.055*weight,0,s*.035*weight);
      turn(knee,.81*lift+.085*weight+.08*max(0,-s*stride));
      turn(tail,-s*(seer?.25:.41)*stride-.12*lift+.04*sin(time*3+s),.07*stride,s*.08*run);
      if(s>0) {
        turn(arm,.15*stride-(seer?.66:.43)*action,0,.05+.1*action);
        turn(elbow,-.16*stride+.04*breath-.22*action);
        turn(hand,warden?1.95*action:knight?1.72*action:.53*action,0,warden?-.21:-.06);
      } else {
        turn(arm,-.39*stride-.39*action,0,-.08-(warden?.14:.57)*action);
        turn(elbow,-.13*lift-.13*action);
        turn(hand,warden?-.43+.4*action:-.2,-.18,.08*breath);
      }
    }
    if(!warden) turn(focus,.16*breath,time*(seer?2:1.3)+action*PI,.13*cos(time*3));
    return angles;
  }
  return {vertices:new Float32Array(data),indices:new Uint16Array(indices),bones,pose};
}
