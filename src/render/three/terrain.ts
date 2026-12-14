const smooth = (t: number) => t * t * (3 - 2 * t);
const byte = (x: number) => Math.min(255, Math.max(0, Math.round(x)));

// Случайные узлы вычисляем один раз на всю плитку.
function noise(period: number, random: () => number) {
  const grid = Float32Array.from({ length: period * period }, () => random() * 2 - 1);
  return (u: number, v: number) => {
    const x = u * period, y = v * period;
    const i = Math.floor(x), j = Math.floor(y);
    const next = (i + 1) % period;
    const top = j * period, bottom = ((j + 1) % period) * period;
    const t = smooth(x - i);
    const a = grid[top + i]! * (1 - t) + grid[top + next]! * t;
    const b = grid[bottom + i]! * (1 - t) + grid[bottom + next]! * t;
    return a + (b - a) * smooth(y - j);
  };
}

// Разность расстояний до двух ближайших центров исчезает на разломах.
function fractures(random: () => number) {
  const n = 6;
  const sites = Float32Array.from({ length: 2 * n * n }, () => 0.15 + random() * 0.7);
  return (u: number, v: number) => {
    const x = u * n, y = v * n;
    const i = Math.floor(x), j = Math.floor(y);
    let first = Infinity, second = Infinity;
    for (let b = j - 1; b <= j + 1; b++) {
      for (let a = i - 1; a <= i + 1; a++) {
        const k = 2 * (((b + n) % n) * n + (a + n) % n);
        const dx = a + sites[k]! - x, dy = b + sites[k + 1]! - y;
        const d = dx * dx + dy * dy;
        second = Math.min(second, Math.max(first, d));
        first = Math.min(first, d);
      }
    }
    return Math.sqrt(second) - Math.sqrt(first);
  };
}

// RGB — множитель цвета относительно 128, A — высота. Мох, грязь, камень.
export function terrainPixels(size = 256): Uint8Array {
  if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Invalid texture size');
  const stride = size * size * 4;
  const data = new Uint8Array(3 * stride);
  let seed = 0x7a3d91;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  }
  const broad = noise(7, random), clumps = noise(23, random);
  const coarse = noise(51, random), fine = noise(109, random);
  const edge = fractures(random);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const a = broad(u, v), b = clumps(u, v);
      const c = coarse(u, v), d = fine(u, v);
      const p = (y * size + x) * 4;
      const moss = 28 * a + 25 * b + 21 * c + 17 * d;
      data[p] = byte(128 + moss + 24 * (random() - 0.5));
      data[p + 3] = byte(112 + moss * 0.85);

      const mud = 30 * broad(v, u) + 22 * clumps(v, u) + 13 * d + 9 * c;
      data[p + stride] = byte(128 + mud + 20 * (random() - 0.5));
      data[p + stride + 3] = byte(95 + mud * 0.7);

      const gap = edge(u + 0.026 * b + 0.009 * d, v + 0.025 * a + 0.012 * c);
      const crack = Math.max(0, 1 - gap / (0.075 + 0.035 * a));
      const bevel = Math.min(1, gap * 5);
      const rock = 14 * a + 15 * c + 12 * d + 18 * (random() - 0.5);
      data[p + 2 * stride] = byte(120 + rock + 16 * bevel - 77 * crack);
      data[p + 2 * stride + 3] = byte(105 + rock * 0.6 + 45 * bevel - 71 * crack);
    }
  }

  // Рисуем только в окрестности каждой детали. За краем продолжаем с другой стороны.
  const scale = size / 256;
  function stamp(layer: number, cx: number, cy: number, angle: number,
                 length: number, width: number, tone: number) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const radius = Math.ceil((length + width) * scale);
    for (let y = Math.floor(cy) - radius; y <= cy + radius; y++) {
      for (let x = Math.floor(cx) - radius; x <= cx + radius; x++) {
        const dx = (x + 0.5 - cx) / scale, dy = (y + 0.5 - cy) / scale;
        const t = (dx * cos + dy * sin) / length;
        if (Math.abs(t) >= 1) continue;
        const side = (-dx * sin + dy * cos) / width;
        const s = layer === 0 ? (side - 0.35 * t * t) / (1 - 0.65 * t) : side;
        const r = t * t + s * s;
        if (r >= 1) continue;
        const p = layer * stride + 4 * (((y + size) % size) * size + (x + size) % size);
        const h = Math.sqrt(1 - r);
        if (layer === 0) {
          data[p] = byte(data[p]! + h * (tone + 36 * t));
          data[p + 3] = byte(data[p + 3]! + 38 * h);
        } else {
          const mix = Math.min(1, 4 * (1 - r));
          data[p] = byte(data[p]! * (1 - mix) + (tone + 59 * h) * mix);
          data[p + 3] = byte(data[p + 3]! * (1 - mix) + (90 + 104 * h) * mix);
        }
      }
    }
  }
  for (let i = 0; i < 540; i++) {
    const x = random() * size, y = random() * size;
    const direction = random() * Math.PI * 2;
    for (let j = -2; j <= 2; j++) {
      const angle = direction + j * 0.46;
      const length = 1.6 + random() * 3;
      stamp(0, x + Math.cos(angle) * length * scale, y + Math.sin(angle) * length * scale,
        angle, length, 0.65 + random() * 0.6, random() * 80 - 30);
    }
  }
  for (let i = 0; i < 490; i++) {
    const radius = 1.2 + 5.7 * random() ** 3;
    stamp(1, random() * size, random() * size, random() * Math.PI,
      radius, radius * (0.5 + 0.5 * random()), 89 + 39 * random());
  }

  // Убираем смещение средней яркости после наложения деталей.
  for (let start = 0; start < data.length; start += stride) {
    let sum = 0;
    for (let p = start; p < start + stride; p += 4) sum += data[p]!;
    const offset = 128 - sum / (size * size);
    for (let p = start; p < start + stride; p += 4) {
      data[p] = data[p + 1] = data[p + 2] = byte(data[p]! + offset);
    }
  }
  return data;
}
