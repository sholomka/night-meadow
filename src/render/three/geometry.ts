export const shapes = ['box','orb','cone','drum','gem','rock','foliage','timber','robe'] as const;
export type Shape = typeof shapes[number];
type Point = [number, number, number];

const sub = (a: Point, b: Point): Point => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a: Point, b: Point) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: Point, b: Point): Point => [
  a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0],
];

const unit=(p:Point):Point=>{
  const len=Math.hypot(...p);
  return [p[0]/len,p[1]/len,p[2]/len];
};

// Ветки расходятся по спирали. Изгиб вдоль жилки ловит свет даже при взгляде сверху.
function crown(data:number[]) {
  for(let i=0;i<32;i++) {
    const angle=i*2.399963, y=(i+.5)/16-1;
    const c=Math.cos(angle), s=Math.sin(angle), r=Math.sqrt(1-y*y);
    const reach=.8+.18*Math.sin(i*17);
    for(let k=-1;k<=1;k++) {
      const x=c*r*reach, z=s*r*reach;
      const point=(u:number,v:number,h:number):Point=>[
        x+c*u-s*v,y*.84+.32*u+h,z+s*u+c*v,
      ];
      const base=point(-.38,0,-.08);
      const tip=point(.32-.09*Math.abs(k),k*.31,-.1);
      const mid=point(.02,k*.16,.07);
      for(const side of [-1,1]) {
        const edge=point(-.03-side*k*.1,k*.16+side*.145,-.04);
        const normal=unit([x-s*side*.48,y+.72,z+c*side*.48]);
        for(const p of [base,mid,edge,mid,tip,edge]) data.push(...p,...normal);
      }
    }
  }
}

export function mesh(shape: Shape): Float32Array {
  if(shape==='timber') return mesh('drum');
  const data: number[] = [];
  if(shape==='foliage') {
    crown(data);
    return new Float32Array(data);
  }
  function face(a: Point, b: Point, c: Point) {
    const n = cross(sub(b,a), sub(c,a));
    const length = Math.hypot(...n);
    if (length < 1e-6) return;
    if (dot(n,a) < 0) return face(a,c,b);
    const flat=unit(n);
    const curved=(shape==='cone'||shape==='drum') && Math.abs(flat[1])<.99;
    for (const p of [a,b,c]) {
      let normal=flat;
      if(shape==='orb') normal=p;
      if(curved && (shape==='drum'||p[1]<0)) normal=unit([p[0],shape==='cone' ? .5 : 0,p[2]]);
      data.push(...p,...normal);
    }
  }
  if (shape === 'rock') {
    const points: Point[] = [];
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const k = j * 0.618034;
      points.push([0,k,i], [k,i,0], [i,0,k]);
    }
    const adjacent = (a: Point,b: Point) => Math.hypot(...sub(a,b)) < 1.24;
    for (const [i,a] of points.entries()) for (const [j,b] of points.entries()) {
      if (j <= i || !adjacent(a,b)) continue;
      for (const c of points.slice(j+1)) if (adjacent(a,c) && adjacent(b,c)) face(a,b,c);
    }
  } else {
    const sides = shape === 'robe' ? 36 : shape === 'box' || shape === 'gem' ? 4 : 8;
    const bands = shape === 'orb' ? 5 : shape === 'gem' ? 2 : 1;
    function vertex(i: number, j: number): Point {
      const angle = (i + (shape === 'box' ? 0.5 : 0)) * Math.PI * 2 / sides;
      if(shape==='robe') {
        const fold=Math.cos(angle*9);
        const r=j===1 ? .42 : .97+.14*fold;
        return [r*Math.cos(angle),j*2-1,r*Math.sin(angle)];
      }
      const lat = (j / bands - 0.5) * Math.PI;
      const radius = bands > 1 ? Math.cos(lat) : shape === 'cone' ? 1-j : shape === 'box' ? Math.SQRT2 : 1;
      return [Math.cos(angle)*radius, Math.sin(lat), Math.sin(angle)*radius];
    }
    for (let i=0;i<sides;i++) {
      for (let j=0;j<bands;j++) {
        const a=vertex(i,j), b=vertex(i+1,j), c=vertex(i+1,j+1), d=vertex(i,j+1);
        face(a,b,c);
        face(c,d,a);
      }
      if (bands === 1) for (const j of [0,1]) face([0,j*2-1,0],vertex(i,j),vertex(i+1,j));
    }
  }
  return new Float32Array(data);
}
