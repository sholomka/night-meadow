import type { Bone, Skin } from './skeleton';

type Finish = [layer: number, color: number, glow?: number];
type Profile = [height: number, radius: number][];
type Point = [x: number, y: number, z: number, u: number, v: number, weight: number];
type Motion = (angles: Float32Array, time: number, step: number, lift: number, shot: number) => void;

const { sin, cos, PI } = Math;
const round: Profile = [[-1,0],[-.81,.59],[-.31,.95],[.31,.95],[.81,.59],[1,0]];
const slab: Profile = [[-1,0],[-1,.81],[-.74,1],[.74,1],[1,.81],[1,0]];
const shard: Profile = [[-1,0],[-.27,.86],[.1,1],[1,0]];
const spike: Profile = [[-1,0],[-.77,1],[.05,.65],[1,0]];
const dark: Finish = [4,0x1b1129];
const gold: Finish = [1,0xffbb4a];
const ivory: Finish = [5,0xffedc7];
const white: Finish = [7,0xf2ffff,1];

export function overlord(id: 'marsh' | 'ruins' | 'peaks'): Skin {
  const vertices: number[] = [], indices: number[] = [];
  const bones: Bone[] = [];
  const motions: Motion[] = [];
  function bone(parent: number, x: number, y: number, z: number) {
    return bones.push({ parent, x, y, z }) - 1;
  }

  // Профиль снизу вверх. Резкие грани сохраняют блики на камне и льду.
  // Знак blend выбирает край, который остаётся у родительского сустава.
  function part(joint: number, [layer,color,glow=0]: Finish, profile: Profile,
    x: number, y: number, z: number, w: number, h: number, d: number,
    roll=0, pitch=0, sides=8, blend=0) {
    const parent = blend ? bones[joint]!.parent : joint;
    function point(row: number, j: number): Point {
      const [v,r] = profile[row]!;
      const angle = 2*PI*((j%sides)+.5)/sides;
      const radius = r/cos(PI/sides);
      const u = w*radius*cos(angle), depth = -d*radius*sin(angle);
      const up = v*h*cos(pitch)-depth*sin(pitch);
      const weight = blend > 0 ? Math.min(1,(1+v)*blend) : Math.min(1,(v-1)*blend);
      return [x+u*cos(roll)-up*sin(roll), y+u*sin(roll)+up*cos(roll),
        z+v*h*sin(pitch)+depth*cos(pitch), j/sides, row/(profile.length-1), weight];
    }
    function triangle(a: Point, b: Point, c: Point) {
      const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2];
      const vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
      const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const length=Math.hypot(nx,ny,nz);
      for (const [px,py,pz,u,v,weight] of [a,b,c]) {
        indices.push(vertices.length/14);
        vertices.push(px,py,pz,nx/length,ny/length,nz/length,u,v,layer,color,glow,parent,joint,weight);
      }
    }
    for (let i=1;i<profile.length;i++) {
      for (let j=0;j<sides;j++) {
        const a=point(i-1,j), b=point(i-1,j+1), c=point(i,j+1), e=point(i,j);
        if (profile[i-1]![1]) triangle(a,b,c);
        if (profile[i]![1]) triangle(a,c,e);
      }
    }
  }

  if (id === 'peaks') winter();
  else titan(id === 'ruins');

  function winter() {
    const ice: Finish = [7,0x9feaff,.18], blue: Finish = [7,0x397cca];
    const deep: Finish = [7,0x203e84], cyan: Finish = [7,0x44efff,.83];
    const root=bone(-1,0,6,0), bloom=bone(root,0,12,0);
    part(root,deep,shard,0,6,0,5,6,4,0,0,10);
    part(bloom,blue,shard,0,12,0,6,7,5,0,0,12,.8);
    // Вся роза наклоняется к камере вместе с осью вращения венцов.
    const rings=[bone(bloom,0,12,0),bone(bloom,0,12,0)];
    for (let i=0;i<12;i++) {
      const a=i*PI/6, x=sin(a), y=cos(a), outer=i%2===0;
      const ring=rings[i%2]!;
      const petal=bone(ring,3*x,12+3*y,0);
      const reach=outer ? (i%6===0 ? 11.4 : 10.1) : 9.2;
      const r=(reach+2)/2, h=r-2;
      part(petal,outer ? ice : blue,shard,r*x,12+r*y,0,2.1,h,2,-a,0,6,.83);
      part(petal,outer ? white : ice,shard,r*x,12+r*y,1.56,.54,h*.8,.7,-a,0,5);
      const b=a+.26;
      part(ring,deep,shard,4.9*sin(b),12+4.9*cos(b),2.3,1.45,2.65,1.3,-b+.24);
      part(ring,ice,shard,5*sin(b),12+5*cos(b),3.31,.56,1.74,.5,-b+.24,0,5);
      motions.push((angles,t,step,lift,shot)=>{
        const open=(outer ? 1 : -1)*(.13*sin(3*t)+.06*lift)+.11*step*x-.48*shot;
        angles.set([open*y,-open*x,0],petal*3);
      });
    }
    const heart=bone(bloom,0,12,3);
    part(bloom,dark,round,0,12,3.2,4,4.4,2.1,0,0,12);
    part(heart,cyan,shard,0,12,5,3,4,2,0,0,8,.75);
    part(heart,white,shard,0,12,6.65,.96,2.65,.8);
    motions.push((angles,t,step,lift,shot)=>{
      angles[root*3+2]=.08*step;
      angles[bloom*3]=-.76+.05*sin(2*t)+.08*lift+.23*shot;
      angles[rings[0]!*3+2]=.13*sin(t*2)+.55*shot;
      angles[rings[1]!*3+2]=-.17*sin(t*2)-.55*shot;
      angles[heart*3+1]=.19*sin(t*4)+.78*shot;
    });
  }

  function titan(king: boolean) {
    const hide: Finish=king ? [1,0x564465] : [6,0x406149];
    const ridge: Finish=king ? [1,0xa697ae] : [6,0x91aa43];
    const fire: Finish=[7,king ? 0xf38bff : 0xffc735,.95];
    const shape=king ? slab : round, n=king ? 4 : 10;
    const hips=bone(-1,0,7,0), chest=bone(hips,0,8,0);
    const head=bone(chest,0,15,2.4), jaw=bone(head,0,14,4);
    part(hips,hide,shape,0,7,0,4.7,3.3,3.7,0,0,n);
    part(chest,hide,shape,0,11,0,king?5.4:6.4,6,4.6,0,0,n,.84);
    part(chest,ridge,shape,0,10,3.4,4,3.4,1.75,0,0,n);
    part(head,ridge,shape,0,15,2.4,king?4.3:5.7,4,3.6,0,0,n,.95);
    part(jaw,hide,shape,0,12.5,4.6,4,1.5,2.45,0,0,n,-.8);
    part(head,dark,round,0,13.55,5.95,3.7,1.45,1.35);
    part(head,dark,shard,0,18,5,1.25,1.5,.9);
    part(head,fire,shard,0,18,5.6,.68,1.24,.6);
    if (king) {
      part(head,gold,slab,0,18.9,2,4.8,.66,3.8,0,0,4);
      part(hips,gold,slab,0,7,0,5,.64,4,0,0,4);
      for(let i=-2;i<=2;i++) {
        part(head,gold,shard,i*2,20,4.7,1.18,3.1-.48*Math.abs(i),1,-i*.15,0,4);
        part(head,fire,shard,i*2,20,5.6,.49,.95,.5,-i*.15);
      }
    }
    for (const s of [-1,1]) {
      const thigh=bone(hips,s*3,7,0), knee=bone(thigh,s*3,4,0), foot=bone(knee,s*3,2,0);
      const arm=bone(chest,s*5,13,0), elbow=bone(arm,s*7,9,1), fist=bone(elbow,s*7,7,3);
      part(thigh,hide,shape,s*3,5.5,0,2.5,2.9,2.6,0,0,n,-.9);
      part(knee,ridge,shape,s*3,3,0,2,2.1,2,0,0,n,-.9);
      part(foot,hide,shape,s*3,1.3,1,2.55,1.3,3.6,0,0,n,-.9);
      part(arm,hide,shape,s*6.4,11,0,2.35,3.8,2.6,s*.26,0,n,-.95);
      part(elbow,hide,shape,s*6.48,8,2,2.1,3,2.1,0,-.7,n,-.85);
      part(fist,hide,shape,s*6.45,6.55,3.7,1.88,2,1.72,0,0,n,-.92);
      for(let i=-1;i<=1;i++) {
        part(fist,king?gold:ivory,king?slab:spike,s*6.35+i,5.5,5,.46,1.57,.6,0,2.44,6);
        part(foot,king?ridge:ivory,king?slab:spike,s*3+i*1.35,.91,4,.63,1.25,.57,0,1.8,6);
      }
      part(head,dark,round,s*2.12,16,5.64,2,1.46,1.2,s*.28);
      part(head,fire,round,s*2.12,16,6.54,1.23,.7,.58,s*.28);
      part(head,white,shard,s*2.12,16,7,.28,.66,.28,s*.28);
      part(head,hide,shape,s*2.35,17.1,5.95,2.25,.54,.88,s*.32,0,n);
      for(let i=0;i<3;i++) {
        part(head,king?ridge:ivory,king?slab:spike,s*(.58+i*1.08),13.8,7,.44,.68+i*.22,.48,PI+s*.13,0,6);
      }
      if(king) {
        for(let i=0;i<3;i++) {
          const y=10+i*2.42;
          part(arm,ridge,slab,s*6.84,y,0,2.32,1.15,3.22,0,0,4);
          part(arm,gold,slab,s*6.84,y+.73,0,2.38,.2,3.29,0,0,4);
          part(arm,fire,shard,s*7,y,3.31,.61,1.08,.56);
        }
      } else {
        part(arm,ridge,round,s*6.48,13,-.55,2.86,2.66,3.1);
        for(let i=0;i<4;i++) {
          const x=s*(1.55+i*1.53), y=20.6+i%2;
          const reed=bone(chest,x*.7,12,-3);
          part(reed,[3,0x86853a],slab,x*.85,16.3,-3.7,.23,5.4,.23,-x*.033,-.18,6,.92);
          part(reed,[3,0xb86440],round,x,y,-4.55,.73,1.72,.74,-x*.033);
          const j=s*(2.45+i*1.11), k=18.45-i*.94, z=3.6-i*.32;
          part(head,hide,round,j,k,z,1.12,1.17,1.25);
          part(head,fire,round,j,k+.31,z+.96,.65,.64,.59);
          part(jaw,ridge,shard,s*(1+i*.84),11.2,5.55,.65,2.4-i*.2,.54,s*.16);
          motions.push((angles,t,step,_,shot)=>{
            angles[reed*3+2]=.12*sin(3*t+i)+.09*step-s*.37*shot;
          });
        }
      }
      motions.push((angles,t,step,lift,shot)=>{
        const swing=s*step, rise=Math.max(0,s*lift);
        angles[thigh*3]=-.39*swing-.32*rise;
        angles[knee*3]=.62*rise;
        angles[foot*3]=.39*swing-.3*rise;
        angles.set([.35*swing-(king?1.12:.45)*shot,0,s*(.05*sin(t*2)+.25*shot)],arm*3);
        angles[elbow*3]=-.17*rise-.21*shot;
        angles[fist*3]=.08*sin(t*3)+.32*shot;
      });
    }
    motions.push((angles,t,step,_,shot)=>{
      const breath=sin(t*2.4);
      angles[hips*3+1]=.09*step;
      angles.set([-.055*breath+(king ? .24 : -.18)*shot,-.16*step,.045*step],chest*3);
      angles[head*3]=-.57+.035*breath+(king?-.32:.41)*shot;
      angles[jaw*3]=.045*(1+breath)+(king ? .19 : .82)*shot;
    });
  }

  function pose(time: number, walk: number, run: number, action: number) {
    const angles=new Float32Array(bones.length*3);
    const step = sin(walk)*run, lift = cos(walk)*run;
    for (const motion of motions) motion(angles, time, step, lift, action);
    return angles;
  }
  return { vertices:new Float32Array(vertices), indices:new Uint16Array(indices), bones, pose };
}
