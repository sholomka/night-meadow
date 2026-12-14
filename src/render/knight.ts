import type { HeroLight, HeroPose } from './hero';
import { BASE_GEAR, drawAuraBehind, drawAuraFront, type HeroGear } from './hero-tiers';

const INK = '#071327';
const ICE = '#68f4ff';
const AURA = '104, 244, 255';
const SNOW = '#efffff';

const ARMOR = [
  { steel: '#637f9f', edge: '#bfd7e2', cloak: '#36538a', top: -18 },
  { steel: '#357da9', edge: '#96e5ff', cloak: '#176aab', top: -23 },
  { steel: '#88b6d6', edge: '#ecfcff', cloak: '#1949ab', top: -24 },
  { steel: '#405998', edge: '#61faff', cloak: '#5938ac', top: -26 },
  { steel: '#d3f6ff', edge: '#ffffff', cloak: '#098eae', top: -28 },
];

function tierIndex(tier: number): number {
  return Math.min(4, Math.max(0, Math.floor(tier) || 0));
}

export function knightLightAt(x: number, y: number, facing: 1 | -1, tier = 0): HeroLight {
  const rank = tierIndex(tier);
  return { x: x + facing * (15 + rank), y: y - 9 - rank * 1.5, color: ICE };
}

/** Угловатые пластины с общей тёмной обводкой и грани льда без обводки. */
function polygon(g: CanvasRenderingContext2D, color: string, outline: boolean, ...points: number[]): void {
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  if (outline) g.stroke();
}

function crystal(g: CanvasRenderingContext2D, w: number, h: number): void {
  polygon(g, ICE, true, 0, -h, w, 0, 0, h, -w, 0);
  polygon(g, SNOW, false, 0, -h, 0, -1, -w, 0);
  polygon(g, '#1988dd', false, -w, 0, 0, -1, 0, h);
  polygon(g, '#34c4fa', false, 0, -1, w, 0, 0, h);
}

export function drawKnight(
  g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose, gear: HeroGear = BASE_GEAR,
): HeroLight {
  const { walk, run, time, facing } = pose;
  const tier = tierIndex(gear.tier);
  const safe = tier === gear.tier ? gear : { ...gear, tier };
  const { steel, edge, cloak, top } = ARMOR[tier]!;
  const stride = Math.sin(walk) * run;
  const bob = Math.sin(time * 2.4) * .65 * (1 - run) - Math.abs(stride) * 2;
  const drift = Math.sin(time * 3) * 1.2 - stride;
  const light = knightLightAt(x, y + bob + drift, facing, tier);

  g.save();
  g.translate(x, y);
  g.scale(facing, 1);
  g.fillStyle = 'rgba(0, 5, 16, .6)';
  g.beginPath();
  g.ellipse(0, 14, 12, 3.5, 0, 0, Math.PI * 2);
  g.fill();
  drawAuraBehind(g, safe, AURA, time, run, 1);
  g.translate(0, bob);
  g.lineJoin = 'round';
  g.lineWidth = 1.5;
  g.strokeStyle = INK;

  // Разрезной плащ вытягивается за спиной, дальний край отстаёт от шага.
  const tail = -14 - tier * 1.6 - run * 9;
  const hem = 11 - 7 * run + Math.sin(time * 5 + stride) * (1 + run * 1.8);
  g.beginPath();
  g.moveTo(-5, -6);
  g.quadraticCurveTo(tail * .55, -4, tail, hem);
  g.lineTo(tail + 7, hem - 2);
  g.lineTo(tail + 4, hem + 3);
  g.quadraticCurveTo(-3, 10, 5, 12);
  g.lineTo(5, -4);
  g.closePath();
  g.fillStyle = cloak;
  g.fill();
  g.stroke();
  polygon(g, '#102555', false, -6, -3, tail + 6, hem - 2, 1, 10);
  polygon(g, tier >= 2 ? ICE : edge, false, -6, -5, tail, hem, tail + 3, hem - 1);

  for (const side of [-1, 1]) {
    const foot = side * (4 + 3.6 * stride);
    const sole = 14 - Math.max(0, side * Math.cos(walk)) * run * 4;
    polygon(g, '#25416a', true, side * 4 - 2, 6, side * 4 + 2, 6,
      foot + 2, sole - 3, foot + 4, sole, foot - 2, sole);
    g.fillStyle = steel;
    g.fillRect(foot - 1.5, sole - 5, 3.5, 2);
  }
  g.translate(run * 1.5, 0);
  polygon(g, '#17355d', true, -6, -4, 6, -4, 8, 8, 0, 11, -8, 8);
  polygon(g, steel, true, -7, -4, 7, -4, 5, 3, 0, 6, -5, 3);
  polygon(g, edge, false, -6, -2, 0, 1, 6, -2, 0, 4);
  polygon(g, cloak, true, -3, 5, 3, 5, 2, 11, 0, 13, -2, 11);
  if (tier >= 2) polygon(g, ICE, false, 0, 5, 1.5, 8, 0, 11, -1.5, 8);

  // Ладонь под парящим кристаллом и свободная рука.
  polygon(g, steel, true, 6, -2, 11, 0, 15, -2 - tier + drift, 14, 2 + drift, 9, 5, 6, 4);
  g.save();
  g.translate(-9 - stride * 2, 3 + stride);
  polygon(g, steel, true, -2, -4, 2, -4, 3, 3, -1, 5, -4, 2);
  polygon(g, edge, false, -3, -1, 2, 0, 2, 2, -3, 1);
  g.restore();

  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    const span = 11 + tier;
    if (tier >= 3) {
      polygon(g, ICE, true, 6, -4, span + 1, -13, span - 1, -6, span + 3, -8, 11, 0);
    }
    polygon(g, steel, true, 4, -5, 9, -6, span, -1, 8, 1, 5, -1);
    polygon(g, edge, false, 5, -5, 9, -6, span, -1, 9, -3, 5, -2);
    g.restore();
  }

  // Глухой шлем, светящиеся глаза и меняющий силуэт гребень.
  g.translate(0, bob * .25);
  if (tier === 1) polygon(g, ICE, true, -5, -14, -11, top, -2, -20, 2, -15);
  if (tier >= 2) {
    for (const side of [-1, 1]) {
      const tip = side * (tier === 2 ? 12 : 9);
      polygon(g, ICE, true, side * 3, -15, tip, top + (tier === 2 ? 0 : 5),
        side * 8, -13, side * 5, -10);
      polygon(g, SNOW, false, side * 3, -15, tip, top + (tier === 2 ? 0 : 5), side * 6, -14);
    }
  }
  if (tier >= 3) {
    g.save();
    g.translate(0, -18);
    crystal(g, 4, -18 - top);
    g.restore();
  }
  polygon(g, steel, true, -7, -13, -4, -17, 1, -18, 7, -15, 8, -7, 2, -2, -6, -5);
  polygon(g, edge, false, -7, -13, -4, -17, 1, -18, 7, -15, 2, -16, 2, -11);
  polygon(g, INK, false, -6, -12, 2, -10, 8, -12, 7, -7, 2, -3, -5, -7);
  polygon(g, ICE, false, -4, -10, 1, -9, 1, -7, -3, -8);
  polygon(g, ICE, false, 3, -9, 7, -10, 6, -8, 3, -7);
  polygon(g, edge, false, 0, -11, 4, -11, 2, -4);
  if (tier === 4) polygon(g, '#167dc2', false, -6, -14, 2, -15, 7, -14, 2, -11);
  drawAuraFront(g, safe, AURA, time, 0, top);
  g.restore();

  g.save();
  g.translate(light.x, light.y);
  g.lineWidth = 1.2;
  g.strokeStyle = INK;
  crystal(g, 3.5 + tier * .45, 6 + tier);
  if (tier >= 2) {
    const orbit = time * 2;
    for (const side of [-1, 1]) {
      g.save();
      g.translate(side * Math.cos(orbit) * 7, side * Math.sin(orbit) * 4);
      crystal(g, 1.5, 3);
      g.restore();
    }
  }
  g.restore();
  return light;
}
