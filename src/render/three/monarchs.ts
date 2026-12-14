import type { LevelId } from '../../core/levels';
import type { Bone, Skin } from './skeleton';

type Paint = [layer: number, tint: number, glow?: number];
type Point = [number, number, number];
type Vertex = [...Point, u: number, v: number, weight: number];
type Motion = (out: Float32Array, time: number, stride: number, lift: number, attack: number) => void;

const { sin, cos, PI } = Math;
const ink: Paint = [4,0x191329], gold: Paint = [1,0xffbb48], bone: Paint = [5,0xffefcf];
const frost: Paint = [7,0x99ecff,.32], light: Paint = [7,0xfffbdc,1];
const sides = [-1,1];
const profiles = {
  oval: [[0,0],[.1,.6],[.34,.95],[.66,.95],[.9,.6],[1,0]],
  block: [[0,0],[0,.8],[.13,1],[.87,1],[1,.8],[1,0]],
  fang: [[0,0],[.14,1],[.52,.68],[1,0]],
  gem: [[0,0],[.4,1],[.65,.86],[1,0]],
} as const;

export function monarch(id: LevelId): Skin {
  const vertices: number[] = [], indices: number[] = [];
  const bones: Bone[] = [], motions: Motion[] = [];
  function joint(parent: number, x: number, y: number, z: number) {
    return bones.push({parent,x,y,z})-1;
  }

  // Сечения смещаются вдоль оси от основания к кончику. Для крыла
  // можно развернуть весь профиль в плоскости экрана.
  function mesh(j: number, [layer,tint,glow=0]: Paint, shape: keyof typeof profiles,
    from: Point, to: Point, w: number, d: number, blend: boolean | 'reverse'=false, roll=0) {
    const rows=profiles[shape], n=shape==='block' ? 4 : 8;
    const parent=blend ? bones[j]!.parent : j;
    function ring(row: number, k: number): Vertex {
      const [v,r]=rows[row]!;
      const angle=2*PI*((k%n)+.5)/n;
      const radius=r/cos(PI/n);
      const x=w*radius*cos(angle)+(to[0]-from[0])*v;
      const y=(to[1]-from[1])*v;
      return [from[0]+x*cos(roll)-y*sin(roll),from[1]+x*sin(roll)+y*cos(roll),
        from[2]+(to[2]-from[2])*v-d*radius*sin(angle),k/n,row/(rows.length-1),
        blend ? Math.min(1,(blend==='reverse' ? 1-v : v)*1.65) : 0];
    }
    function face(a: Vertex,b: Vertex,c: Vertex) {
      const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
      const u=c[0]-a[0], v=c[1]-a[1], w=c[2]-a[2];
      const nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u, len=Math.hypot(nx,ny,nz);
      for (const [px,py,pz,s,t,weight] of [a,b,c]) {
        indices.push(vertices.length/14);
        vertices.push(px,py,pz,nx/len,ny/len,nz/len,s,t,layer,tint,glow,parent,j,weight);
      }
    }
    for (let i=1;i<rows.length;i++) for (let k=0;k<n;k++) {
      const a=ring(i-1,k), b=ring(i-1,k+1), c=ring(i,k+1), e=ring(i,k);
      if (rows[i-1]![1]) face(a,b,c);
      if (rows[i]![1]) face(a,c,e);
    }
  }
  function mass(j: number,p: Paint,x: number,y: number,z: number,w: number,h: number,d: number,
    shape: keyof typeof profiles='oval',blend=false) {
    mesh(j,p,shape,[x,y-h,z],[x,y+h,z],w,d,blend);
  }
  function plume(j: number,p: Paint,x: number,y: number,z: number,length: number,
    roll: number,w: number,d: number,dz=0,blend=false) {
    mesh(j,p,'fang',[x,y,z],[x,y+length,z+dz],w,d,blend,roll);
  }

  const root=joint(-1,0,7,0), chest=joint(root,0,8,0);
  const stag=id==='meadow-1', wolf=id==='peaks-1', sphinx=id==='ruins-2';
  const bat=id==='meadow-2', raven=id==='peaks-2', witch=id==='marsh-2', gate=id==='ruins-1';
  const beast=stag || wolf || sphinx;
  const hide: Paint=stag ? [6,0x773c2b] : wolf ? [7,0x2353a2] : sphinx ? [5,0xd78a37] :
    bat ? [4,0x55226a] : raven ? [4,0x242555] : witch ? [4,0x13655f] :
    gate ? [1,0x454667] : [6,0x355045];
  const trim: Paint=stag ? [6,0x9aca45] : wolf ? frost : sphinx ? [1,0x154e92] :
    bat ? [4,0xc43268] : raven ? [7,0x6960de] : witch ? [4,0x712e69] :
    gate ? gold : [6,0x8eae39];
  const fire: Paint=[7,stag || witch ? 0x54ffbb : wolf || gate ? 0x40eeff :
    raven ? 0xe9aaff : bat ? 0xff3261 : 0xff971c,.98];
  const faceY=beast ? 14 : witch ? 15 : 16;
  const faceZ=beast ? 4 : 2;
  const head=joint(chest,0,faceY-2,faceZ);
  motions.push((out,t,step,lift,hit)=>{
    out[root*3+1]=.09*step;
    out.set([-.045*sin(t*2.6)+.14*hit,-.15*step,.035*lift],chest*3);
    out.set([-.37+.045*sin(t*3)+(wolf || raven ? -.55 : .32)*hit,.09*sin(t*1.7),0],head*3);
  });

  // Стопа компенсирует вращение бедра и голени, подошва остаётся горизонтальной.
  function leg(s: number,z: number,phase: number) {
    const x=s*(beast ? 2.45 : 2.8), r=stag ? .88 : gate || id==='marsh-1' ? 2.3 : 1.48;
    const thigh=joint(root,x,8,z), shin=joint(thigh,x,4.7,z), paw=joint(shin,x,1.3,z);
    plume(thigh,hide,x,9,z,5.6,PI,r*1.32,r*1.25,0,true);
    plume(shin,gate || stag ? trim : hide,x,5.4,z,4.7,PI,r,r,0,true);
    mesh(paw,stag || bat || raven ? ink : hide,'block',[x,0,z+.45],[x,2,z+.45],r,r*1.26,'reverse');
    if (!stag) for (const k of [-1,0,1])
      mass(paw,gate || raven ? gold : bone,x+k*r*.6,.64,z+r*1.26,r*.26,.56,.81,'gem');
    motions.push((out,_,step,lift)=>{
      const swing=s*phase*step, bend=.47*Math.max(0,s*phase*lift);
      out[thigh*3]=.36*swing-.5*bend;
      out[shin*3]=bend;
      out[paw*3]=-.36*swing-.5*bend;
    });
  }

  if (beast) quadruped();
  else if (bat || raven) flyer();
  else if (witch) sorceress();
  else if (gate || id==='marsh-1') giant();
  else throw new RangeError(`No stage monarch for ${id}`);

  for (const s of sides) {
    if (!witch) leg(s,beast ? 3 : 0,1);
    if (beast) leg(s,-3.6,-1);
    const eye=faceZ+2.55;
    plume(head,ink,s*.42,faceY-.22,eye,2.25,-s*1.18,.79,.64);
    plume(head,fire,s*.57,faceY-.13,eye+.48,1.7,-s*1.18,.42,.34);
  }

  function quadruped() {
    mass(root,hide,0,8,-1,4,3.8,6.1);
    mesh(chest,hide,'oval',[0,6,1],[0,15,3.9],4.3,3.6,true);
    mass(head,sphinx ? [5,0xffcb76] : hide,0,14,4,3.35,3.25,2.85,'oval',true);
    const tail=joint(root,0,9,-5);
    plume(tail,stag ? bone : hide,0,8,-5,stag ? 3 : 7,-.38,wolf ? 2 : .8,1,-2,true);
    if (!stag) plume(tail, wolf ? frost : gold,2,13,-6.5,4,.32,1.3,1,-.8);
    motions.push((a,t,step)=>{ a[tail*3+2]=.44*sin(3*t)+.18*step; });
    if (sphinx) {
      mass(head,trim,0,16.3,3.8,4,1.9,3.5);
      mass(head,gold,0,16,4,4.2,.46,3.6);
      mass(head,fire,0,17,7.3,.8,1.5,.5,'gem');
      plume(head,gold,0,12.4,6,3,PI,.86,.75,1);
      mass(chest,trim,0,10,5.5,4,2,1.2);
      mass(chest,gold,0,10,6.3,3,.6,.75);
    } else {
      const jaw=joint(head,0,12.5,5);
      mass(head,bone,0,13,6.9,1.69,1.23,2);
      mass(head,ink,0,13.4,8.52,1,.65,.65);
      plume(jaw,hide,0,12.7,5,1.7,PI,1.55,1.7,2,true);
      motions.push((a,t,_,__,hit)=>{ a[jaw*3]=.09+.07*sin(t*4)+.74*hit; });
    }
    for (const s of sides) {
      if (sphinx) {
        mass(head,trim,3.3*s,13,4,1.3,4,1.8,'block');
        for (let i=0;i<4;i++) mass(head,gold,3.3*s,10+i*1.6,4,1.4,.28,1.9,'block');
        for (let i=0;i<6;i++) {
          const roll=-s*(.22+i*.14);
          plume(chest,gold,s*3,9,-2,14-i*1.35,roll,1.52,1,-1);
          plume(chest,trim,s*3,9,-1.3,12-i*1.25,roll,1.2,.64,-1);
        }
      } else {
        plume(head,hide,2*s,15,4,wolf ? 5 : 3.8,-s*(wolf ? .29 : .95),1.34,1);
        plume(head,trim,2*s,15,4.8,wolf ? 4 : 3,-s*(wolf ? .29 : .95),.71,.42);
        plume(head,bone,s*1.19,13,7.4,1.64,PI,.36,.38);
        if (stag) {
          plume(head,bone,1.6*s,16,4,7,-s*.94,.83,.76,-2);
          for (let i=0;i<4;i++) {
            const x=s*(2.5+i*1.5), y=16.7+i*1.08;
            plume(head,bone,x,y,3.7-i*.5,4+i*.34,s*(.28-i*.17),.52,.55);
            plume(head,trim,x,y,4-i*.5,2,-s*1.72,.6,.38);
          }
        } else {
          for (let i=0;i<6;i++) {
            plume(chest,i%2 ? frost : [7,0x489de7],s*(1+i*.52),12-i*.48,1,
              11-i*.95,-s*(.12+i*.16),1.7,1.41,-3);
            plume(head,frost,s*2,14-i*.4,4.6,3.9-i*.3,-s*(1.68+i*.19),.93,.7);
          }
        }
      }
    }
  }

  function flyer() {
    mass(root,ink,0,8,-1,3.8,3.7,3.5);
    mass(chest,hide,0,11,0,4.2,5.6,3.85,'oval',true);
    mass(head,hide,0,16,2,3.55,3.5,3,'oval',true);
    if (bat) {
      mass(head,ink,0,15,5,1.9,1.6,1);
      mass(head,trim,0,15.7,5.8,1.15,.85,.58,'gem');
    } else {
      plume(head,gold,0,15,6,2,PI,1.46,1.4,2);
      mass(head,gold,0,15,5.6,1.87,1.21,2.52);
      for (let k=-2;k<=2;k++)
        plume(head,k ? hide : fire,0,17,1,6-Math.abs(k)*.47,k*.28,.84,.77,-3);
    }
    for (const s of sides) {
      if (bat) {
        plume(head,hide,s*2,16,2,7,-s*.44,2,1.23);
        plume(head,trim,s*2,16,3,6,-s*.44,1.23,.59);
        plume(head,bone,s*1.1,15,5.6,2.24,PI,.53,.45);
      }
      const wing=joint(chest,s*3,12,0), tip=joint(wing,s*6.6,18,-1);
      plume(wing,hide,s*2,11,0,9,-s*.59,1.68,1.35,-1,true);
      if (bat) {
        plume(tip,bone,s*6.6,18,-1,2.6,-s*.2,.58,.56);
        for (let i=0;i<4;i++) {
          const roll=s*(2.76+i*.24);
          plume(tip,trim,s*6.6,18,-1,12-i*.68,roll,2.32,.56,-1,true);
          plume(tip,ink,s*6.6,18,-.46,12.7-i*.68,roll,.31,.26,-1);
        }
      } else {
        for (let i=0;i<8;i++) {
          const roll=-s*(.23+i*.32);
          plume(tip,i%2 ? hide : trim,s*5.4,15,-1,9-i*.39,roll,1.29,.81,-1,true);
          plume(tip,fire,s*5.4,15,-.25,7-i*.3,roll,.21,.23,-1);
        }
      }
      for (let i=0;i<3;i++)
        plume(chest,i===1 ? fire : trim,s*(1+i),13,3,6-i,s*2.85,1.14,.75,.7);
      motions.push((a,t,step,lift,hit)=>{
        a[wing*3+2]=s*(.21*sin(t*4)+.09*lift-.46*hit);
        a[tip*3+1]=s*(.34*cos(t*4)+.12*step-.87*hit);
      });
    }
  }

  function giant() {
    const shape=gate ? 'block' : 'oval';
    mass(root,hide,0,7,0,4.6,3.2,3.7,shape);
    mass(chest,hide,0,12,0,5.6,5,4,shape,true);
    mass(head,gate ? ink : hide,0,16,2,3.63,3.5,2.95,shape,true);
    mass(chest,ink,0,11,3.65,2.9,3.1,1.15,'gem');
    mass(chest,fire,0,11,4.5,1.36,2.22,.72,'gem');
    if (gate) {
      mass(head,gold,0,17.4,2,3.83,.63,3.24,'block');
      mass(head,gold,0,15.6,5,.53,2.44,.47,'block');
      mass(chest,gold,0,21,-2,7.3,.8,1.34,'block');
      mass(chest,fire,0,21,-.7,1.4,2,.61,'gem');
    } else {
      mass(head,trim,0,18,1,4.4,1.9,3.3);
      mass(head,ink,0,14.4,4.5,2.8,.73,.68);
    }
    for (const s of sides) {
      if (gate) {
        mass(chest,hide,5.5*s,16,-2,1,5,1,'block');
        mass(chest,gold,5.5*s,19.5,-2,1.47,.74,1.5,'block');
      } else {
        for (let i=0;i<3;i++) {
          const x=s*(1+i*1.23), y=22-i*1.4;
          mass(head,bone,x,y-2,1,.33,2.34,.32);
          mass(head,i%2 ? trim : [6,0xe56429],x,y,1,1.47,.84,1.49);
          plume(head,trim,x,14.7,4.2,4+i%2,PI,.57,.53);
        }
      }
      const arm=joint(chest,s*5,14,0), elbow=joint(arm,s*7,10,1);
      const fist=joint(elbow,s*7,6,2);
      plume(arm,hide,s*5,15,0,6.6,s*2.78,2.67,2.45,1,true);
      mass(arm,trim,s*6,14,0,3.2,2.35,3.1,shape);
      plume(elbow,hide,s*7,11,1,6,PI,2.58,2.53,1,true);
      mass(elbow,trim,s*7,7,2,2.41,.84,2.48,shape);
      plume(fist,hide,s*7,7,2,4.7,PI,2.72,2.61,1,true);
      for (let i=-1;i<=1;i++)
        mass(fist,gate ? gold : trim,s*7+i*1.23,4.7,4,.65,1.26,.79,shape);
      motions.push((a,t,step,lift,hit)=>{
        a[arm*3]=s*.31*step-1.24*hit;
        a[elbow*3]=-.2-.12*lift-.32*hit;
        a[fist*3+2]=s*(.12*sin(t*3)+.33*hit);
      });
    }
  }

  function sorceress() {
    mass(root,ink,0,.65,0,5.5,.65,4.7);
    mesh(root,ink,'fang',[0,0,0],[0,11,0],5.6,4.8);
    mass(chest,hide,0,10,0,3.21,5,2.7,'oval',true);
    mass(head,ink,0,15,2,2.95,3,2.75,'oval',true);
    mass(head,trim,0,17,1,7.3,.8,5.6);
    plume(head,hide,0,17,1,6,-.46,4.11,3.56,-1);
    plume(head,trim,1.74,21,.3,4,-1.33,1.57,1.34);
    mass(head,gold,0,18,1,4.11,.48,3.72);
    mass(head,fire,0,18,4.6,.92,1.21,.48,'gem');
    for (const s of sides) {
      for (let i=0;i<3;i++) {
        const hem=joint(root,s*2,9,0);
        plume(hem,i===1 ? trim : hide,s*1.6,10,0,9.45,s*(2.95-i*.15),2.6,2.3,(i-1)*3,true);
        motions.push((a,t,step)=>{ a[hem*3]=.12*sin(3*t+i)+s*.13*step; });
      }
      const arm=joint(chest,s*2,13,0), wrist=joint(arm,s*6,10,2);
      const lamp=joint(wrist,s*7,13,4);
      plume(arm,trim,s*2,13,0,6,s*2.2,2.16,1.74,2,true);
      plume(wrist,hide,s*6,9,2,5,-s*.23,1.64,1.62,2,true);
      mass(wrist,bone,s*7,13,4,.99,1,.89);
      plume(lamp,gold,s*7,13,4,4,PI,.26,.26,1,true);
      mass(lamp,fire,s*7,7.4,5,1.68,2.6,1.72,'gem');
      for (const k of sides) {
        mass(lamp,gold,s*7,7.4+k*2,5,1.67,.51,1.7);
        mass(lamp,ink,s*7+k*1.39,7.4,5,.24,2,.28);
      }
      plume(lamp,light,s*7,6,5,2.45,PI,.53,.51);
      motions.push((a,t,step,_,hit)=>{
        a[arm*3+2]=s*(.12*sin(3*t)+.64*hit);
        a[wrist*3]=s*.23*step+.35*hit;
        a[lamp*3+2]=.34*sin(3*t+s)-s*.6*hit;
      });
    }
  }

  // Масштабируем вместе с центрами суставов до габаритов босса сцены.
  let height=0, radius=0;
  for (let i=0;i<vertices.length;i+=14) {
    height=Math.max(height,vertices[i+1]!);
    radius=Math.max(radius,Math.hypot(vertices[i]!,vertices[i+2]!));
  }
  const horizontal=9.85/radius, vertical=23/height;
  for (const b of bones) {
    b.x*=horizontal;
    b.y*=vertical;
    b.z*=horizontal;
  }
  for (let i=0;i<vertices.length;i+=14) {
    const nx=vertices[i+3]!/horizontal, ny=vertices[i+4]!/vertical, nz=vertices[i+5]!/horizontal;
    const length=Math.hypot(nx,ny,nz);
    vertices[i]=vertices[i]!*horizontal;
    vertices[i+1]=vertices[i+1]!*vertical;
    vertices[i+2]=vertices[i+2]!*horizontal;
    vertices[i+3]=nx/length;
    vertices[i+4]=ny/length;
    vertices[i+5]=nz/length;
  }
  function pose(time: number,walk: number,run: number,action: number) {
    const out=new Float32Array(bones.length*3);
    const step=sin(walk)*run, lift=cos(walk)*run;
    for (const motion of motions) motion(out,time,step,lift,action);
    return out;
  }
  return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices),bones,pose};
}
