const TAU = Math.PI * 2;
const fract = (x: number) => x - Math.floor(x);
const distance = (x: number) => Math.abs(fract(x + 0.5) - 0.5);
const ridge = (d: number, width: number) => Math.max(0, 1 - Math.abs(d) / width);
const smooth = (t: number) => t * t * (3 - 2 * t);

// Значения в узлах периодической сетки в диапазоне [-1, 1].
function hash(x: number, y: number): number {
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) / 0x80000000;
}

function noise(u: number, v: number, nx: number, ny = nx): number {
  const x = fract(u) * nx;
  const y = fract(v) * ny;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const right = (i + 1) % nx;
  const down = (j + 1) % ny;
  const t = smooth(x - i);
  const a = hash(i, j) * (1 - t) + hash(right, j) * t;
  const b = hash(i, down) * (1 - t) + hash(right, down) * t;
  return a + (b - a) * smooth(y - j);
}

// Расстояние до границ зёрен кожи по двум ближайшим центрам.
function grainEdge(u: number, v: number, count: number): number {
  const x = u * count;
  const y = v * count;
  let first = Infinity;
  let second = Infinity;
  for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      const a = (i + count) % count;
      const b = (j + count) % count;
      const dx = i + 0.5 + 0.32 * hash(a, b) - x;
      const dy = j + 0.5 + 0.32 * hash(b + 37, a) - y;
      const d = dx * dx + dy * dy;
      second = Math.min(second, Math.max(first, d));
      first = Math.min(first, d);
    }
  }
  return Math.sqrt(second) - Math.sqrt(first);
}

const byte = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

// Слои TEXTURE_2D_ARRAY подряд. RGB модулирует цвет, A задаёт шероховатость.
export function materialLayers(size: number): Uint8Array {
  if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Invalid texture size');
  const stride = size * size * 4;
  const data = new Uint8Array(8 * stride);
  let offset = 0;
  function write(layer: number, light: number, roughness: number, warmth = 0) {
    const p = layer * stride + offset;
    data[p] = byte(light + warmth);
    data[p + 1] = byte(light);
    data[p + 2] = byte(light - warmth);
    data[p + 3] = byte(roughness);
  }

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++, offset += 4) {
      const u = (x + 0.5) / size;
      const cloud = noise(u, v, 4);
      const fleck = noise(u, v, 16);
      const grit = noise(u, v, 64);
      const dust = hash(x, y);

      // Переплетение нитей и выпуклая вышивка ромбами.
      const warp = Math.sin(TAU * 16 * u);
      const weft = Math.sin(TAU * 16 * v);
      const weave = warp * weft + warp * warp + weft * weft - 1;
      const diamond = Math.min(distance(2 * (u + v)), distance(2 * (u - v)));
      const thread = ridge(diamond, 0.044);
      const trim = thread * (46 + 18 * Math.sin(TAU * 32 * u)) - 34 * ridge(diamond - 0.05, 0.03);
      // Продольные складки читаются и после уменьшения текстуры.
      const fold = noise(u + .026 * cloud, v, 9, 2);
      write(0, 203 + 22 * weave + trim + 12 * cloud + 6 * dust + 19 * fold,
        215 - trim + 12 * grit - 16 * fold, 9 * thread);

      // Шлифовка, тонкие царапины и парные гравированные линии.
      const brush = noise(u, v, 5, 96);
      const scratch = Math.max(0, noise(u, v + u, 6, 64) - 0.54);
      const scroll = distance(3 * v + 0.22 * Math.sin(TAU * 2 * u));
      const cut = ridge(scroll - 0.09, 0.037);
      const bevel = ridge(scroll - 0.13, 0.03);
      write(1, 207 + 17 * cloud + 18 * brush - 78 * cut + 32 * bevel - 95 * scratch,
        67 + 24 * brush + 84 * cut + 110 * scratch - 36 * bevel, -3);

      // Поры и мягкие пятна пигмента.
      const pore = Math.max(0, grit - 0.38);
      write(2, 205 + 11 * cloud + 8 * fleck + 4 * dust - 60 * pore,
        152 + 23 * fleck + 65 * pore + 9 * dust - 15 * cloud, 4 + 9 * cloud + 4 * fleck);

      // Пряди разной толщины следуют общему изгибу.
      const flow = u + 0.032 * Math.sin(TAU * v) + 0.026 * cloud;
      const lock = noise(flow, v, 12, 3);
      const strand = noise(flow + 0.007 * fleck, v, 80, 5);
      write(3, 204 + 39 * lock + 42 * strand + 6 * dust, 120 - 34 * strand + 16 * lock, 2);

      // Тиснение, вдавленный шов и наклонные стежки.
      const crease = ridge(grainEdge(u, v, 24), 0.21);
      const seam = fract(2 * u) - 0.5;
      const groove = ridge(seam, 0.064);
      const stitch = ridge(seam + 0.022 * Math.sin(TAU * 12 * v), 0.028)
        * Math.min(1, ridge(distance(12 * v), 0.39) * 4);
      write(4, 213 + 17 * cloud + 10 * grit - 29 * crease - 64 * groove + 124 * stitch,
        142 + 46 * crease + 23 * cloud + 56 * stitch, 4 + 7 * stitch);

      // Продольные волокна и углубления в кости.
      const fibre = noise(u + 0.018 * cloud, v, 36, 6);
      const pit = Math.max(0, fleck + 0.5 * grit - 0.58);
      write(5, 207 + 15 * fibre + 13 * cloud - 98 * pit + 5 * dust,
        168 + 20 * fibre + 90 * pit, 6 + 8 * pit);

      // Верхний ряд перекрывает следующий по дуге. Соседние ряды сдвинуты на полшага.
      let row = Math.floor(8 * v);
      let t = fract(8 * v);
      let side = distance(6 * u + row * 0.5);
      if (t < 0.48 - 1.92 * (0.5 - side) ** 2) {
        row = (row + 7) % 8;
        t++;
        side = 0.5 - side;
      }
      const lip = 1.48 - 1.92 * side * side - t;
      const rim = ridge(lip, 0.13);
      const glint = ridge(lip - 0.19, 0.14);
      const scale = hash(Math.floor(6 * u + row * 0.5 + 0.5) % 6, row);
      write(6, 201 + 42 * (t - 0.75) + 16 * scale + 7 * grit - 77 * rim + 32 * glint,
        99 + 89 * rim - 36 * glint + 18 * scale, -4 * t);

      // Косая сетка граней с внутренними полосами роста и светлыми рёбрами.
      const a = 5 * u + 2 * v + 0.28 * cloud;
      const b = 3 * v - u + 0.16 * cloud;
      // При сдвиге на ширину плитки индекс меняется на определитель сетки (17).
      const facet = hash((3 * Math.floor(a) - 2 * Math.floor(b) + 17) % 17, 4);
      const edge = ridge(Math.min(distance(a), distance(b), distance(a + b)), 0.05);
      const plane = fract(a) + fract(b) < 1 ? -1 : 1;
      write(7, 197 + 21 * plane + 15 * facet + 21 * cloud + 47 * edge + 6 * Math.sin(TAU * 5 * b),
        43 + 15 * plane + 19 * edge + 10 * facet, -4 - 4 * edge);
    }
  }
  return data;
}
