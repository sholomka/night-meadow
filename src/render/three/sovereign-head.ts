import type { skinMesh, Point } from './skin-mesh';

// Сечения головы от подбородка до макушки. Y, полуширина, передняя и задняя границы.
const sections = [
  [41.45,.42,5.25,4.35], [41.7,1.58,5.73,2.4], [42.4,2.72,5.94,.5],
  [43.45,3.54,5.98,-1.7], [45.25,4.04,6.12,-3.3], [46.9,4.23,6.21,-4.0],
  [48.1,4.16,6.12,-4.28], [49.3,4.19,6.35,-4.43], [51.1,4.24,6.28,-4.18],
  [52.7,4.03,5.87,-3.46], [53.7,3.71,5.82,-2.61], [54.6,3.31,5.45,-1.25],
  [55.35,2.37,4.63,.18], [55.85,.62,3.03,1.85]
] as const;
const bump=(x:number,y:number)=>Math.exp(-x*x-y*y);

export function sculptHead(mesh:ReturnType<typeof skinMesh>, head:number) {
  const { bone, loft, oval, data }=mesh;
  const smile=bone(head,0,44.1,2);
  const start=data.length;
  const rows=65;
  loft(head,[8,0xffffff],64,rows,(u,j):Point=>{
    const y=41.45+14.4*j/(rows-1);
    const i=sections.findIndex(row=>row[0]>=y);
    const b=sections[i<0?sections.length-1:Math.max(1,i)]!;
    const a=sections[i<0?sections.length-2:Math.max(0,i-1)]!;
    const t=(y-a[0])/(b[0]-a[0]);
    const lerp=(k:1|2|3)=>a[k]+(b[k]-a[k])*t;
    const angle=(u-.5)*2*Math.PI, front=Math.cos(angle);
    const x=Math.sin(angle)*lerp(1), ax=Math.abs(x);
    const z=(lerp(2)+lerp(3))/2+(lerp(2)-lerp(3))/2*front;
    const nose=.59*bump(x/.48,(y-47.16)/1.28)+.84*bump(x/.77,(y-46.08)/.74)
      +.41*bump((ax-.81)/.33,(y-45.93)/.31);
    const cheek=.38*bump((ax-2.37)/1.18,(y-46.47)/1.07);
    const eye=-.36*bump((ax-1.82)/1.16,(y-48.11)/.66)+.26*bump((ax-1.92)/1.37,(y-49.1)/.45);
    const mouth=.31*bump(x/1.53,(y-44.3)/.65)+.16*bump(x/1.1,(y-42.63)/.47);
    const quiff=Math.max(0,(y-52.9)/3);
    return [x+.59*quiff,y+quiff*(.07*Math.sin(x*5)+.11*x),
      z+Math.max(0,front)*(nose+cheek+eye+mouth)];
  });
  // Проекция спереди. На затылке выбираем край карты, чтобы черты не дублировались.
  for(let n=start;n<data.length;n+=14) {
    const x=data[n]!, y=data[n+1]!, z=data[n+2]!;
    const side=data[n+6]!<.5?-1:1;
    const back=Math.max(0,Math.min(1,(2.25-z)/1.25));
    const s=x*(1-back)+4.5*side*back;
    data[n+6]=.5+s/9;
    data[n+7]=Math.max(.012,Math.min(.985,(56.25-y-Math.min(4.4,Math.max(0,1.7-z)*1.68))/15));
    if(z>3 && y<46) {
      data[n+12]=smile;
      data[n+13]=bump((Math.abs(x)-1.44)/.91,(y-44.24)/.76);
    }
  }
  for(const side of [-1,1]) {
    oval(head,[2,0xe29d7e],[side*4.06,46.96,1.33],.51,1.34,.74,16);
    oval(head,[2,0xb67560],[side*4.36,47.02,1.55],.19,.74,.43,14);
  }
  return smile;
}
