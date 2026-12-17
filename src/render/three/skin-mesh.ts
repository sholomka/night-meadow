import type { Bone } from './skeleton';

export type Point = [number, number, number];
export type Paint = [material: number, color: number, glow?: number];
export type Bind = number | [number, number, number];
type Section = [height: number, width: number, depth?: number];
const { sin, cos, PI } = Math;
const sub = (a: Point, b: Point): Point => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
function perpendicular([x,y,z]: Point, [a,b,c]: Point): Point {
  const i=y*c-z*b, j=z*a-x*c, k=x*b-y*a, d=Math.hypot(i,j,k);
  return [i/d,j/d,k/d];
}

export function skinMesh() {
  const data: number[]=[], indices: number[]=[], bones: Bone[]=[];
  const bone=(parent:number,x:number,y:number,z:number)=>bones.push({parent,x,y,z})-1;
  // Кольца идут от основания к вершине. На шве дублируем UV, на крышках — нормали.
  function loft(bind: Bind | ((j:number,u:number)=>Bind), paint: Paint | ((j:number)=>Paint),
    sides:number, rows:number, sample:(u:number,j:number)=>Point, caps=true) {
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
    if(!caps) return;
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

  return { data, indices, bones, bone, loft, shape, oval, leaf, band };
}
