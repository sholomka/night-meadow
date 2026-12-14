export type Shape = 'box' | 'orb' | 'cone' | 'drum' | 'gem' | 'rock';
type Point = [number, number, number];

const sub = (a: Point, b: Point): Point => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a: Point, b: Point) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: Point, b: Point): Point => [
  a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0],
];

/** Единичные выпуклые тела. Каждая грань имеет собственную нормаль. */
export function mesh(shape: Shape): Float32Array {
  const data: number[] = [];
  function face(a: Point, b: Point, c: Point) {
    const n = cross(sub(b,a), sub(c,a));
    const length = Math.hypot(...n);
    if (length < 1e-6) return;
    if (dot(n,a) < 0) return face(a,c,b);
    for (const p of [a,b,c]) data.push(...p, n[0]/length, n[1]/length, n[2]/length);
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
    const sides = shape === 'box' || shape === 'gem' ? 4 : 8;
    const bands = shape === 'orb' ? 5 : shape === 'gem' ? 2 : 1;
    function vertex(i: number, j: number): Point {
      const angle = (i + (shape === 'box' ? 0.5 : 0)) * Math.PI * 2 / sides;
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
