type Vec = [number, number, number];
type Bone = { parent: number; x: number; y: number; z: number };
type Finish = [material: number, tint: number, glow?: number];
type Ring = [x: number, y: number, z: number, width: number, depth: number, blend?: number];

const bark: Finish = [4, 0x874329];
const root: Finish = [4, 0x492436];
const ivory: Finish = [5, 0xffdfaa];
const horn: Finish = [5, 0xd69559];
const moss: Finish = [3, 0x439567];
const hollow: Finish = [4, 0x200f22];
const fire: Finish = [7, 0xff491b, 0.85];
const light: Finish = [7, 0xff651a, 1];
const X: Vec = [1, 0, 0];
const Y: Vec = [0, 1, 0];
const Z: Vec = [0, 0, 1];

function cross([x, y, z]: Vec, [a, b, c]: Vec): Vec {
  return [y * c - z * b, z * a - x * c, x * b - y * a];
}

function unit([x, y, z]: Vec): Vec {
  const d = Math.hypot(x, y, z);
  return [x / d, y / d, z / d];
}

export function guardian() {
  const vertices: number[] = [];
  const indices: number[] = [];
  const bones: Bone[] = [];
  function bone(parent: number, x: number, y: number, z: number) {
    return bones.push({ parent, x, y, z }) - 1;
  }

  // Продольные срезы вдоль кривой. Ось задаёт направление ширины в плоскости среза.
  // Дробная координата между суставами даёт ровно два влияния на вершину.
  function carve(chain: number[], finish: Finish, axis: Vec, sides: number, rings: Ring[], fluting = 0) {
    const start = vertices.length / 14;
    const stride = sides + 1;
    const last = rings.length - 1;
    const normals: Vec[] = [];
    function point(p: Vec, u: number, v: number, blend: number) {
      const i = Math.floor(blend);
      vertices.push(...p, 0, 0, 0, u, v, finish[0], finish[1], finish[2] ?? 0,
        chain[i]!, chain[i + 1] ?? chain[i]!, blend - i);
      normals.push([0, 0, 0]);
    }
    function edge(a: number, b: number): Vec {
      const i = (start + a) * 14;
      const j = (start + b) * 14;
      return [vertices[j]! - vertices[i]!, vertices[j + 1]! - vertices[i + 1]!, vertices[j + 2]! - vertices[i + 2]!];
    }
    function face(a: number, b: number, c: number) {
      indices.push(start + a, start + b, start + c);
      const n = cross(edge(a, b), edge(a, c));
      for (const i of [a, b, c]) {
        const sum = normals[i]!;
        sum[0] += n[0];
        sum[1] += n[1];
        sum[2] += n[2];
      }
    }

    rings.forEach(([x, y, z, w, d, blend = 0], i) => {
      const prev = rings[Math.max(0, i - 1)]!;
      const next = rings[Math.min(last, i + 1)]!;
      const tangent = unit([next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]);
      const depth = unit(cross(tangent, axis));
      const width = cross(depth, tangent);
      for (let j = 0; j <= sides; j++) {
        const angle = 2 * Math.PI * (j % sides) / sides;
        const ridge = 1 + (j % 2 ? -fluting : fluting);
        const a = w * ridge * Math.cos(angle);
        const b = d * ridge * Math.sin(angle);
        point([x + a * width[0] + b * depth[0], y + a * width[1] + b * depth[1],
          z + a * width[2] + b * depth[2]], j / sides, i / last, blend);
        if (i && j) {
          const k = i * stride + j;
          face(k - stride - 1, k - stride, k);
          face(k - stride - 1, k, k - 1);
        }
      }
    });
    for (const row of [0, last]) {
      const [x, y, z, , , blend = 0] = rings[row]!;
      const center = normals.length;
      point([x, y, z], .5, .5, blend);
      // У торца своя круговая развёртка и резкая кромка.
      for (let j = 0; j < sides; j++) {
        const k = (start + row * stride + j) * 14;
        const angle = 2 * Math.PI * j / sides;
        point([vertices[k]!, vertices[k + 1]!, vertices[k + 2]!],
          .5 + .5 * Math.cos(angle), .5 + .5 * Math.sin(angle), blend);
      }
      for (let j = 0; j < sides; j++) {
        const k = center + 1 + j;
        const next = center + 1 + (j + 1) % sides;
        if (row) face(center, k, next);
        else face(center, next, k);
      }
    }
    // Дубликаты на шве UV должны получать одну и ту же нормаль.
    for (let i = 0; i <= last * stride; i += stride) {
      const a = normals[i]!, b = normals[i + sides]!;
      normals[i] = normals[i + sides] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    }
    normals.forEach((n, i) => {
      const k = (start + i) * 14;
      [vertices[k + 3], vertices[k + 4], vertices[k + 5]] = unit(n);
    });
  }

  const hips = bone(-1, 0, 8, 0);
  const chest = bone(hips, 0, 10, 0);
  const head = bone(chest, 0, 15, 2);
  const jaw = bone(head, 0, 14.5, 4);
  carve([hips, chest, head], bark, X, 20, [
    [0, 6.4, 0, 1.5, 1.2], [0, 7.6, 0, 3.5, 2.2], [0, 8.6, -.2, 3.1, 2, .14],
    [0, 9.7, -.4, 2.5, 1.8, .45], [0, 11, -.4, 3.3, 2.35, .78],
    [0, 12.5, -.2, 4.65, 2.9, .96], [0, 14, 0, 5.2, 3.2, 1],
    [0, 15.6, .25, 4.4, 2.9, 1], [0, 16.7, .6, 3.1, 2.2, 1.2],
    [0, 17.2, 1.2, 1.9, 1.4, 1.55], [0, 17.4, 2, 1, .7, 2],
  ], .095);
  carve([chest], fire, X, 8, [
    [0, 10, 1.6, .06, .08], [0, 12.4, 2.7, 1, .65], [0, 14.7, 3.2, .16, .15],
  ]);
  // Маска и нижняя челюсть наклонены к камере.
  carve([head], ivory, X, 16, [
    [0, 15, 6.35, .86, .48], [0, 15.5, 5.75, 1.38, 1],
    [0, 16.3, 4.75, 2.35, 1.66], [0, 17.25, 3.75, 2.52, 1.91],
    [0, 18.1, 2.7, 2, 1.5], [0, 18.6, 2, 1.2, .65],
  ], .055);
  carve([jaw], hollow, X, 10, [
    [0, 14.6, 4, 1.6, .7], [0, 14, 5.4, 1.35, .78], [0, 13.9, 6.5, .82, .33],
  ]);
  carve([jaw], horn, X, 10, [
    [0, 13.8, 4, 1.45, .55], [0, 13.25, 5.8, 1.2, .56], [0, 13.45, 6.85, .58, .22],
  ]);
  carve([head], hollow, X, 6, [
    [0, 15.35, 6.7, .46, .22], [0, 15.8, 6.64, .37, .22], [0, 16.55, 6.2, .05, .06],
  ]);
  carve([head], fire, X, 6, [
    [0, 17.91, 6.24, .04, .06], [0, 18.86, 5.34, .53, .33],
    [0, 19.48, 3.94, .08, .11],
  ]);
  const limbs: Record<'s' | 'thigh' | 'knee' | 'ankle' | 'arm' | 'elbow' | 'fist', number>[] = [];
  for (const s of [-1, 1]) {
    function side(chain: number[], finish: Finish, axis: Vec, sides: number, rings: Ring[], fluting = 0) {
      for (const ring of rings) ring[0] *= s;
      carve(chain, finish, axis, sides, rings, fluting);
    }
    const thigh = bone(hips, s * 2, 7.8, 0);
    const knee = bone(thigh, s * 3.4, 4.8, 1.25);
    const ankle = bone(knee, s * 3.7, 1.35, -.55);
    const arm = bone(chest, s * 4.5, 14.5, 0);
    const elbow = bone(arm, s * 7.1, 10.7, -.45);
    const fist = bone(elbow, s * 8, 7.1, 2.35);
    limbs.push({ s, thigh, knee, ankle, arm, elbow, fist });

    side([hips, thigh, knee, ankle], root, X, 14, [
      [1.65, 8.8, 0, 1.4, 1.3, .25], [2.4, 7.5, .2, 2.05, 2, .76],
      [3, 6, .95, 1.87, 1.75, 1], [3.4, 4.9, 1.2, 1.46, 1.46, 1.45],
      [3.55, 4, .75, 1.34, 1.25, 1.85], [3.6, 3, -.25, 1.27, 1.33, 2],
      [3.65, 2, -.54, .99, 1, 2.2], [3.7, 1.3, -.55, 1.13, 1.05, 2.65],
      [3.7, .65, -.47, 1.23, .95, 3],
    ], .08);
    side([thigh, knee], bark, X, 8, [
      [3.3, 3.4, 1.34, .12, .15, 1], [3.5, 4.95, 2.25, 1.18, .66, .52],
      [3.85, 6.5, 2.3, .7, .48], [4.1, 7.65, 2, .06, .06],
    ], .13);
    side([ankle], bark, X, 12, [
      [3.7, 0, .35, 1.42, 1.76], [3.7, .55, .35, 1.6, 1.95],
      [3.7, 1.32, .35, 1.16, 1.36], [3.7, 1.68, .35, .75, .77],
    ]);
    for (const t of [-1, 0, 1]) {
      side([ankle], horn, X, 8, [
        [3.7 + t * .8, .71, 1.25, .48, .54], [3.7 + t, .64, 2.12, .56, .53],
        [3.7 + t * 1.13, .43, 2.85 - .3 * Math.abs(t), .33, .29],
        [3.7 + t * 1.2, .09, 3.45 - .4 * Math.abs(t), .04, .04],
      ]);
    }
    side([chest, arm, elbow, fist], bark, X, 16, [
      [3.3, 15.2, .2, 1.55, 1.86, .18], [4.95, 14.5, .12, 2.38, 2.42, .62],
      [5.9, 13.2, 0, 2.11, 2.03, .94], [6.45, 12, -.18, 1.86, 1.72, 1],
      [7, 10.7, -.45, 1.45, 1.4, 1.5], [7.54, 9.65, -.04, 1.83, 1.63, 1.9],
      [7.96, 8.7, .87, 1.71, 1.56, 2], [8, 7.74, 1.84, 1.21, 1.15, 2.2],
      [8, 7, 2.5, 1.13, 1, 2.55], [7.92, 6.34, 3.1, 1.64, 1.03, 2.93],
      [7.85, 5.65, 3.52, 1.41, .83, 3],
    ], .11);
    for (const t of [-1, 0, 1]) {
      const x = 7.85 + t;
      side([fist], root, X, 8, [
        [x, 6.4, 3.1, .57, .61], [x, 5.58, 3.65, .55, .64],
        [x + t * .22, 4.88, 4.25, .43, .46], [x + t * .25, 4.26, 4.45, .36, .34],
      ]);
      side([fist], ivory, X, 8, [
        [x + t * .2, 4.74, 4.4, .38, .4], [x + t * .25, 4.07, 4.56, .36, .34],
        [x + t * .2, 3.43, 4.38, .21, .22], [x - .1, 2.94 + .28 * Math.abs(t), 3.78, .025, .025],
      ]);
    }
    side([fist], horn, X, 8, [
      [6.98, 6.54, 3, .73, .66], [6.18, 6.02, 3.31, .49, .55],
      [5.8, 5.28, 3.25, .34, .32], [6.12, 4.45, 2.94, .03, .03],
    ]);

    // Костяные дуги сходятся к раскалённой сердцевине.
    for (let i = 0; i < 3; i++) {
      const y = 11 + i * 1.32;
      const z = 2.26 + i * .36;
      side([hips, chest], horn, Y, 8, [
        [.48 + i * .12, y - .56, z, .1, .1, .75 + i * .12],
        [1.7, y, z + .08, .36, .34, .9 + i * .05],
        [3 + .44 * i, y + .97, z - .48, .53, .42, 1],
        [3.6 + .52 * i, y + 1.32, .4, .44, .47, 1],
        [3.25 + .5 * i, y + 1.48, -1.32, .13, .23, 1],
      ]);
    }
    side([chest, arm], moss, X, 14, [
      [5.4, 13.6, .1, 1.92, 2.43, .73], [5.1, 14.8, .2, 2.63, 2.73, .55],
      [4.85, 15.95, .15, 2.24, 2.26, .37], [4.5, 16.9, -.1, 1.06, 1.26, .2],
    ], .16);
    for (const t of [-1, 0, 1]) {
      const x = 5.42 + t * 1.14;
      side([chest, arm], root, Z, 8, [
        [x, 14.7, -.52, .78, .82, .5], [x + .42, 16, -.9, .74, .69, .42],
        [x + 1.18, 17.45 - t * .6, -1.5, .45, .43, .38],
        [x + 1.54, 18.6 - t, -2.63, .04, .04, .34],
      ], .09);
      side([arm, elbow], root, X, 8, [
        [7.95 + t * .75, 7.3, 2.45, .21, .22, 1], [8 + t, 8.86, 2.16, .51, .53, 1],
        [7.55 + t, 10.36, 1.17, .41, .47, .7], [7 + t, 11.6, 1.34, .05, .06, .16],
      ]);
    }

    // Раздвоенные рога с отогнутыми светлыми концами.
    side([head], horn, Z, 12, [
      [1.45, 17.6, 3.36, 1.04, 1.24], [2.77, 18.15, 3.45, 1.12, 1.17],
      [3.98, 18.47, 3.24, .86, .91], [5.21, 18.95, 2.72, .79, .76],
      [6.15, 20, 1.8, .61, .65], [6.55, 21.26, .65, .46, .42],
      [6.43, 22.32, -.3, .24, .28], [5.85, 23.17, -1.14, .03, .03],
    ], .1);
    side([head], ivory, Z, 8, [
      [3.39, 18.23, 3.26, .69, .69], [4, 19.44, 3.28, .53, .51],
      [4, 20.48, 2.4, .33, .3], [3.32, 21.84, 1, .035, .035],
    ]);
    side([head], ivory, Z, 8, [
      [5.55, 19.6, 2.46, .53, .55], [6.99, 20.12, 2.71, .35, .37],
      [7.88, 21.47, 1.58, .04, .04],
    ]);
    side([head], root, Z, 8, [
      [.48, 18, 3.9, .6, .62], [1.06, 19.5, 3.3, .46, .44],
      [1.27, 21, 2.7, .05, .05],
    ]);
    side([head], hollow, Y, 10, [
      [.16, 17.14, 6.05, .16, .17], [.97, 17.65, 5.63, .85, .66],
      [1.78, 17.9, 5.06, .8, .65], [2.45, 18.13, 4.65, .14, .23],
    ]);
    side([head], light, Y, 8, [
      [.4, 17.49, 6.48, .06, .07], [1.07, 18.1, 6.32, .46, .42],
      [1.67, 18.39, 5.86, .4, .39], [2.14, 18.58, 5.32, .035, .04],
    ]);
    side([head], ivory, Y, 8, [
      [.05, 17.66, 6.05, .23, .3], [.85, 18.48, 5.6, .47, .56],
      [1.91, 18.93, 4.85, .49, .57], [2.99, 19.36, 4.39, .06, .08],
    ]);
    side([head], ivory, X, 8, [
      [1.94, 16.6, 4.62, .68, .69], [1.87, 15.94, 5.46, .6, .54],
      [1.63, 14.6, 6.15, .29, .33], [1.28, 13.49, 6.02, .04, .04],
    ]);
    for (const x of [.36, .94]) {
      side([head], ivory, X, 6, [
        [x, 15.46, 6.14, .34, .36], [x, 14.8, 6.5, .25, .26],
        [x * .88, 14.35 - .59 * x, 6.5, .025, .025],
      ]);
      side([jaw], ivory, X, 6, [
        [x, 13.32, 6.38, .25, .28], [x, 13.78, 6.8, .21, .22],
        [x, 14.27, 6.9, .03, .03],
      ]);
    }
  }

  function pose(time: number, walk: number, run: number, action: number) {
    const angles = new Float32Array(bones.length * 3);
    const breath = Math.sin(time * 2.3);
    const step = Math.sin(walk) * run;
    angles.set([0, .1 * step, .05 * step], hips * 3);
    angles.set([-.04 * breath + .31 * action, -.22 * step, -.07 * step], chest * 3);
    angles.set([.03 * breath - .45 * action, .12 * step, .024 * Math.sin(time)], head * 3);
    angles[jaw * 3] = .05 + .04 * breath + .45 * action;
    for (const { s, thigh, knee, ankle, arm, elbow, fist } of limbs) {
      const swing = s * step;
      const lift = Math.max(0, s * Math.cos(walk)) * run;
      angles[thigh * 3] = -.46 * swing - .39 * lift;
      angles[knee * 3] = .66 * lift;
      angles[ankle * 3] = .46 * swing - .27 * lift;
      angles.set([.39 * swing - 1.27 * action, s * .18 * action, s * (.04 * breath + .13 * action)], arm * 3);
      angles[elbow * 3] = -.12 * lift - .22 * action;
      angles.set([.04 * breath + .46 * action, -s * .28 * action, s * .07 * swing], fist * 3);
    }
    return angles;
  }

  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), bones, pose };
}
