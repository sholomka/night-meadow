import type { EnemyKind } from '../../core/types';
import type { Bone, Skin } from './skeleton';

type Finish = [material: number, tint: number, glow?: number];
type Point = [x: number, y: number, z: number];
type Ring = [...Point, width: number, depth: number, weight?: number];
type Motion = (time: number, stride: number, lift: number, attack: number, angles: Float32Array) => void;

const ink: Finish = [4, 0x21172e];
const ivory: Finish = [5, 0xffe6af];
const ember: Finish = [7, 0xff354b, 1];
const frost: Finish = [7, 0x78ffff, 1];
const sides = [-1, 1];
const { sin, cos, PI } = Math;

export function creature(kind: Exclude<EnemyKind, 'boss'>): Skin {
  const vertices: number[] = [], indices: number[] = [];
  const bones: Bone[] = [];
  const motions: Motion[] = [];
  function bone(parent: number, x: number, y: number, z: number, motion?: Motion) {
    if (motion) motions.push(motion);
    return bones.push({ parent, x, y, z }) - 1;
  }

  // Срезы снизу вверх, от полюса до полюса. Вес задаёт долю дочерней кости.
  // Для крыльев разворачиваем ось вдоль размаха, сохраняя ориентацию базиса.
  function loft(joint: number, finish: Finish, n: number, low: Point, rings: Ring[], high: Point,
                child = joint, slope = 0, wing = 0) {
    const start = vertices.length / 14;
    function point(x: number, y: number, z: number, u: number, v: number, w: number) {
      if (wing) [x, y, z] = [wing * y, -wing * x, z];
      vertices.push(x, y, z, 0, 0, 0, u, v, finish[0], finish[1], finish[2] ?? 0, joint, child, w);
    }
    function face(a: number, b: number, c: number) {
      indices.push(a, b, c);
      const edge = (i: number, k: number) => vertices[i * 14 + k]! - vertices[a * 14 + k]!;
      for (let k = 0; k < 3; k++) {
        const j = (k + 1) % 3, l = (k + 2) % 3;
        const normal = edge(b, j) * edge(c, l) - edge(b, l) * edge(c, j);
        for (const i of [a, b, c]) vertices[i * 14 + 3 + k]! += normal;
      }
    }
    point(...low, .5, 0, rings[0]![5] === 1 ? 1 : 0);
    const end = start + 1 + rings.length * (n + 1);
    rings.forEach(([x, y, z, rx, rz, w = 0], row) => {
      for (let i = 0; i <= n; i++) {
        const a = 2 * PI * (i % n) / n;
        const dx = rx * sin(a);
        point(x + dx, y + slope * dx, z + rz * cos(a), i / n, (row + 1) / (rings.length + 1), w);
      }
    });
    point(...high, .5, 1, rings[rings.length - 1]![5] ?? 0);
    for (let a = start + 1; a < end; a += n + 1) {
      for (let i = a; i < a + n; i++) {
        if (a === start + 1) face(start, i + 1, i);
        else {
          face(i - n - 1, i - n, i);
          face(i, i - n, i + 1);
        }
        if (a + n + 1 === end) face(i, i + 1, end);
      }
      // Одинаковое освещение с двух сторон шва UV.
      for (let k = 3; k < 6; k++) {
        const p = a * 14 + k, q = (a + n) * 14 + k;
        vertices[p] = vertices[q] = vertices[p]! + vertices[q]!;
      }
    }
    for (let i = start * 14 + 3; i < vertices.length; i += 14) {
      const length = Math.hypot(vertices[i]!, vertices[i + 1]!, vertices[i + 2]!);
      for (let k = 0; k < 3; k++) vertices[i + k]! /= length;
    }
  }

  function oval(j: number, f: Finish, x: number, y: number, z: number,
                w: number, h: number, d: number, n = 6, slope = 0) {
    loft(j, f, n, [x,y-h,z], [
      [x,y-.55*h,z,.8*w,.8*d], [x,y,z,w,d], [x,y+.55*h,z,.8*w,.8*d],
    ], [x,y+h,z], j, slope);
  }
  function spike(j: number, f: Finish, x: number, y: number, z: number, r: number, tip: Point) {
    const base: Point = [x,y,z];
    loft(j, f, 5, tip[1] > y ? base : tip, [[x,y+Math.sign(tip[1]-y)*r*.35,z,r,r]],
      tip[1] > y ? tip : base);
  }
  function glare(j: number, light: Finish, spacing: number, y: number, z: number, size = 1) {
    for (const s of sides) {
      oval(j, ink, s*spacing,y,z, 2.45*size,1.85*size,1.6*size, 6,s*.38);
      oval(j, light, s*spacing,y+.86*size,z+.93*size, 1.75*size,.84*size,.94*size, 6,s*.42);
    }
  }
  function bite(j: number, y: number, z: number, width: number) {
    oval(j, ink, 0,y,z, width,1.95,1.45, 8);
    for (const s of sides) spike(j, ivory, s*width*.55,y+1,z+1,.78,[s*width*.44,y-1.6,z+1.6]);
  }

  function ooze() {
    const base = bone(-1,0,0,0);
    const dome = bone(base,0,5,0, (t,p,l,a,r) => {
      r[3] = .08*sin(t*3) + .17*l + .42*a;
      r[5] = .19*p;
    });
    loft(base,[2,0x71cb41],12,[0,0,0],[
      [0,.5,0,9.3,9], [0,3,0,10,9.8,.12], [0,8,0,9,9,.55],
      [0,12,-.4,8,8,1], [0,15,-.7,5.7,5.5,1],
    ],[0,16.7,-1],dome);
    for (let i=0;i<7;i++) {
      const a = i*2*PI/7;
      const foot = bone(base,6*sin(a),2,6*cos(a), (t,p,l,b,r) => {
        r[foot*3] = .13*sin(3*t+a) + .33*(p*cos(a)+l*sin(a)) - .18*b;
      });
      oval(foot,[2,0x398f48],7.4*sin(a),2,7.4*cos(a),3.7,2,3.3);
    }
    oval(dome,[7,0xdfff89,.45],-3,15.7,.7,2.4,.95,1.65);
    oval(dome,[7,0xdfff89,.45],.5,16.1,1.5,1,.62,.9);
    glare(dome,ember,3.45,12,6.1,1.22);
    bite(dome,8,8.5,4.2);
  }

  function mushroom() {
    const stem = bone(-1,0,0,0);
    const cap = bone(stem,0,8,0, (t,p,l,a,r) => {
      r[3] = .07*sin(t*3)+.09*l+.54*a;
      r[5] = .2*p;
    });
    loft(stem,[2,0xc7996c],8,[0,0,0],[
      [0,1,0,5,4], [0,5,0,4,4,.27], [0,10,1,5.5,5,1],
    ],[0,14,0],cap);
    oval(cap,[5,0xffac5d],0,12,-2,10,2.4,8.2,12);
    loft(cap,[2,0xc13132],12,[0,11,-2],[
      [0,12,-2,10.4,8.5], [0,15,-2.8,9.4,7.5], [-1,18,-3,6,5],
    ],[-2,20,-3]);
    oval(cap,ivory,-2,19.5,-3,2.6,.8,2);
    for (const s of sides) {
      oval(cap,ivory,s*5.7,17.4,-2+s,1.9,.95,1.6,6,-s*.45);
      oval(cap,ivory,s*2.7,17.2,2.2,1.35,.86,1.15);
      const boot = bone(stem,s*3,5,0, (_t,p,l,_a,r) => {
        r[boot*3] = -s*.63*p-.27*Math.max(0,s*l);
      });
      oval(boot,[4,0x813731],s*3.6,2,1.8,3,2,4.3);
    }
    oval(cap,ink,0,9,5,5,3.6,2,8);
    glare(cap,[7,0xffea55,1],2.35,10,6.3,.96);
    bite(cap,7.1,6.4,3);
  }

  function flier(stone: boolean) {
    const hide: Finish = stone ? [6,0x897e79] : [3,0x643681];
    const edge: Finish = stone ? [5,0xcbbb9b] : [2,0xbc66ca];
    const body = bone(-1,0,9,-3, (t,p,l,a,r) => {
      r[0] = .08*sin(t*4)+.15*l+.45*a;
      r[1] = p*(stone ? .09 : .21);
    });
    const head = bone(body,0,12,2, (t,_p,l,a,r) => {
      r[3] = -.12*l-.66*a+.05*sin(3*t);
    });
    loft(body,hide,8,[0,4,-3],[
      [0,7,-2,4,4], [0,11,0,6,5,.25], [0,14,2,5,4,.78],
    ],[0,16,3],head);
    oval(head,stone ? [6,0x514b55] : ink,0,13,3,6.3,5.5,5,8);
    glare(head,ember,2.6,15,6.6);
    bite(head,11.8,7.3,3.8);
    for (const s of sides) {
      spike(head,hide,s*3.6,15,2,2.6,[s*(stone ? 7 : 5),stone ? 21 : 23,1]);
      spike(head,edge,s*3.8,16,3.6,1.35,[s*5,20,3]);
      spike(body,edge,s*2.7,7,-1,1.5,[s*3.8,0,1.6]);
      const arm = bone(body,s*4,12,0, (t,_p,l,a,r) => {
        r[arm*3+2] = s*((stone ? .36 : .63)*sin(t*(stone ? 8 : 16))+.16*l-.34*a);
        r[arm*3+1] = -s*.72*a;
      });
      const tip = bone(arm,s*11,14,0, (t,p,_l,a,r) => {
        r[tip*3+2] = s*(.4*sin(t*(stone ? 8 : 16)-1)+.14*p-.45*a);
      });
      // Зубчатая задняя кромка перепонки и выступающая передняя кость.
      loft(arm,hide,6,[-s*12,3,0],[
        [-s*12,5,-2,1.3,5], [-s*10,8,-3,1,7,.1],
        [-s*14,11,0,1.2,5,.48], [-s*11,14,-3,.9,7,.85],
        [-s*12,16,-1,.7,4,1],
      ],[-s*12,19,-5],tip,0,s);
      loft(arm,edge,5,[-s*12,3,2],[
        [-s*12,5,3,1,1], [-s*14,11,4.6,1.2,1,.48], [-s*13,16,2.7,.7,.7,1],
      ],[-s*12,18,-1],tip,0,s);
      if (stone) {
        spike(arm,edge,s*10,13,3,1.4,[s*12,18,3]);
        oval(body,hide,s*5,9,3,2.8,3.5,3);
        spike(body,ivory,s*6,8,5,1.1,[s*6,4,7]);
      }
    }
  }

  function brute(ice: boolean) {
    const rock: Finish = ice ? [6,0x457caf] : [6,0x625e68];
    const plate: Finish = ice ? [7,0x9fe5ff,.23] : [6,0xa59989];
    const core = ice ? frost : ember;
    const hips = bone(-1,0,5,0);
    const chest = bone(hips,0,7,0, (t,p,l,a,r) => {
      r[1] = .16*p;
      r[3] = .055*sin(2*t)+.08*Math.abs(l)+.32*a;
      r[4] = -.37*p+(ice ? -.24 : .24)*a;
      r[5] = .1*p;
    });
    loft(hips,rock,8,[0,4,0],[
      [0,6,0,6,5], [0,10,0,9,6.5,.65], [0,15,-1,8,6,1],
    ],[0,17,-1],chest);
    oval(chest,ink,0,14,4,5.7,4.6,3.5,8);
    glare(chest,core,2.4,15.6,6.5);
    oval(chest,plate,0,12,6,4,1.6,2.1);
    spike(chest,core,0,10.8,6.1,1.55,[0,7,6.6]);
    for (const s of sides) {
      const leg = bone(hips,s*4,7,0, (_t,p,l,_a,r) => {
        r[leg*3] = -s*.42*p-.3*Math.max(0,s*l);
      });
      loft(leg,rock,6,[s*4,0,1],[
        [s*4,0,1,4,4.5], [s*4,3,1,3.9,4], [s*4,6,0,3,3],
      ],[s*4,8,0]);
      const arm = bone(chest,s*7,14,0, (t,p,_l,a,r) => {
        r[arm*3] = .44*s*p-(ice || s>0 ? 1.65 : .63)*a;
        r[arm*3+2] = s*(.06*sin(t*2)+.18*a);
      });
      const fist = bone(arm,s*9,9,1, (_t,_p,l,a,r) => {
        r[fist*3] = -.28*Math.abs(l)-.25*a;
      });
      loft(arm,rock,6,[s*9,5,2],[
        [s*9,7,2,3,3,1], [s*9,10,1,3.6,3.6,.5], [s*8,14,0,4,4],
      ],[s*7,16,0],fist);
      oval(fist,plate,s*9,6,3,4.3,4,4.5);
      for (const x of [8,10]) oval(fist,rock,s*x,5.6,6.5,1.4,2,1.25,4);
      oval(arm,plate,s*7.7,14.4,-1,5,4,5);
      loft(chest,plate,5,[s*3,13,-1],[
        [s*4,15,-1,4,4], [s*4.5,18,-1,ice ? 2.8 : 3.7,3],
      ],[s*(ice ? 7 : 4),ice ? 24 : 19,-2]);
      if (ice) spike(arm,plate,s*9,15,-1,2.3,[s*13,21,-3]);
      else oval(arm,[3,0x68844c],s*8,17,-2,3.1,1.4,3);
    }
  }

  function spirit(cold: boolean) {
    const veil: Finish = cold ? [0,0x398ac0] : [0,0xb7bee6];
    const trim: Finish = cold ? [7,0xc2ffff,.4] : [0,0xe3e6ff];
    const tail = bone(-1,0,7,-4, (t,p,l,a,r) => {
      r[1] = .16*sin(3*t)+(cold ? .19 : .33)*p;
      r[0] = .08*l+.27*a;
    });
    const hood = bone(tail,0,10,0, (t,p,_l,a,r) => {
      r[3] = .09*sin(t*2.6)-.34*a;
      r[5] = (cold ? .09 : .18)*p;
    });
    loft(tail,veil,10,[0,0,-9],[
      [0,3,-5,2.4,2], [0,8,-2,5.5,4,.32], [0,13,0,7.6,6,1],
      [0,18,0,6.8,5.6,1], [0,20,-1,4,3,1],
    ],[0,cold ? 24 : 21,-2],hood);
    oval(hood,ink,0,15.5,4,5.5,5,3.5,8);
    glare(hood,cold ? frost : ember,2.35,17,6.4);
    oval(hood,[0,0x694671],0,13.8,7.2,1.5,2.2,.7);
    for (const s of sides) {
      spike(hood,trim,s*5,16,1,2.4,cold ? [s*9,23,-2] : [s*6,8,4]);
      spike(tail,veil,s*3.6,9,-2,2.4,[s*6,1,-6]);
      const sleeve = bone(hood,s*5,13,0, (t,p,l,a,r) => {
        r[sleeve*3] = -.22*sin(t*3+s)-s*.25*p-(cold ? 1.3 : .94)*a;
        r[sleeve*3+2] = s*(.16*l+.34*a);
      });
      loft(sleeve,veil,6,[s*10,5,5],[
        [s*9,8,3,2.6,3], [s*7,11,1,2.3,2.3],
      ],[s*5,14,0]);
      for (const x of [8,10]) spike(sleeve,trim,s*x,9,5,1,[s*(x+.4),6,8]);
    }
  }

  function amphibian() {
    const moss: Finish = [6,0x719947];
    const hide: Finish = [6,0x345f51];
    const back = bone(-1,0,6,-5, (t,p,l,a,r) => {
      r[0] = .06*sin(t*4)-.12*l-.24*a;
      r[1] = .15*p;
    });
    const skull = bone(back,0,10,1, (_t,p,l,a,r) => {
      r[3] = .12*l+.35*a;
      r[4] = -.21*p;
    });
    const jaw = bone(skull,0,10,3, (t,_p,_l,a,r) => {
      r[6] = .06*sin(4*t)+.54*a;
    });
    loft(back,hide,10,[0,1,-2],[
      [0,4,-2,7,7], [0,8,-2,8,9,.22], [0,12,0,7,7,.65],
    ],[0,15,1],skull);
    oval(jaw,hide,0,6.7,5,7,2.4,5,8);
    oval(skull,ink,0,9,5,7.4,3.1,5.4,8);
    oval(skull,moss,0,12,4,8,3.7,6,10);
    glare(skull,[7,0xff9831,1],4,14,6,1.3);
    spike(skull,[6,0xd1ec53],0,13,0,2.9,[0,20,-4]);
    for (const s of sides) {
      spike(skull,ivory,s*4,11,9,1.25,[s*3.6,6,10.4]);
      spike(back,moss,s*3,11,-4,2,[s*4,16,-7]);
      for (const front of sides) {
        const z = front*4;
        const leg = bone(back,s*6,8,z, (_t,p,l,a,r) => {
          r[leg*3] = -.52*s*front*p-.32*Math.max(0,s*front*l)-.57*front*a;
          r[leg*3+2] = s*.19*l;
        });
        oval(leg,front>0 ? moss : hide,s*7.6,5,z,3.3,5,4.4);
        for (const x of [7,9]) oval(leg,moss,s*x,1,z+2,1.35,1,3,4);
      }
    }
  }

  switch (kind) {
    case 'slime': ooze(); break;
    case 'rotcap': mushroom(); break;
    case 'bat': case 'gargoyle': flier(kind === 'gargoyle'); break;
    case 'golem': case 'iceGolem': brute(kind === 'iceGolem'); break;
    case 'ghost': case 'wraith': spirit(kind === 'wraith'); break;
    case 'lurker': amphibian(); break;
  }
  return {
    vertices: new Float32Array(vertices), indices: new Uint16Array(indices), bones,
    pose(time, walk, run, action) {
      const angles = new Float32Array(bones.length*3);
      const stride = sin(walk)*run, lift = cos(walk)*run;
      for (const move of motions) move(time,stride,lift,action,angles);
      return angles;
    },
  };
}
