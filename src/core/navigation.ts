import { constrain, type Area } from './areas';
import type { Vec } from './types';

export function clearPath(a: Area, from: Vec, to: Vec, radius = 0): boolean {
  const end = constrain(a, from, to, radius);
  return Math.abs(end.x - to.x) + Math.abs(end.y - to.y) < .001;
}

// Поле расстояний общее для всей группы, преследующей одного героя.
// Два размера сетки проходимости — обычные существа и крупные стражи.
const cell = 25;
class Field {
  private width: number;
  private points: Vec[] = [];
  private blocked: Uint8Array;
  private next: Int32Array;
  private queue: Int32Array;
  private target = -1;

  constructor(a: Area, radius: number) {
    this.width = a.width / cell + 1;
    const count = this.width * (a.height / cell + 1);
    this.blocked = new Uint8Array(count);
    this.next = new Int32Array(count);
    this.queue = new Int32Array(count);
    for (let i=0; i<count; i++) {
      const x = i % this.width * cell, y = Math.floor(i / this.width) * cell;
      this.points.push({x,y});
      if (x < radius || y < radius || x > a.width-radius || y > a.height-radius ||
        a.blocks.some(b => Math.abs(b.x-x) < b.w/2+radius && Math.abs(b.y-y) < b.h/2+radius))
        this.blocked[i] = 1;
    }
  }

  private nearest(v: Vec) {
    const center = Math.round(v.y/cell)*this.width + Math.round(v.x/cell);
    if (!this.blocked[center]) return center;
    let best = -1, distance = Infinity;
    for (let x=-3; x<=3; x++) for (let y=-3; y<=3; y++) {
      const i = center + y*this.width + x, p = this.points[i];
      if (!p || this.blocked[i]) continue;
      const d = (v.x-p.x)**2 + (v.y-p.y)**2;
      if (d < distance) { distance = d; best = i; }
    }
    return best;
  }

  guide(a: Area, from: Vec, to: Vec, radius: number): Vec {
    const start = this.nearest(from), goal = this.nearest(to);
    if (start < 0 || goal < 0) return to;
    if (goal !== this.target) {
      this.target = goal;
      this.next.fill(-1);
      this.next[goal] = goal;
      this.queue[0] = goal;
      const offsets = [1,-1,this.width,-this.width];
      for (let head=0, tail=1; head<tail; head++) {
        const i = this.queue[head]!;
        for (const offset of offsets) {
          const n = i + offset;
          if (!this.blocked[n] && this.next[n] === -1) {
            this.next[n] = i;
            this.queue[tail++] = n;
          }
        }
      }
    }
    let i = start;
    for (let n=0; n<8 && i !== goal && this.next[i]! >= 0; n++) {
      const j = this.next[i]!;
      if (!clearPath(a,from,this.points[j]!,radius)) break;
      i = j;
    }
    return this.points[i]!;
  }
}

const cache = new WeakMap<Area, Map<number,Field>>();
export function bearing(a: Area, from: Vec, to: Vec, radius: number, guide = false): Vec {
  if (clearPath(a,from,to,radius)) return to;
  let fields = cache.get(a);
  if (!fields) cache.set(a,fields = new Map());
  const size = radius > 25 ? 50 : 25;
  const key = guide ? -size : size;
  let field = fields.get(key);
  if (!field) fields.set(key,field = new Field(a,size));
  return field.guide(a,from,to,radius);
}
