import type { HeroLight, HeroPose } from './hero';
import { drawAuraBehind, drawAuraFront, type HeroGear } from './hero-tiers';

type Brush = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const TAU = Math.PI * 2;
export const SOVEREIGN_AURA = '90, 201, 255';
export const SOVEREIGN_LIGHT = '#88eaff';

// Контуры в локальных координатах остаются гладкими и на крупном портрете.
const contours = new Map<string, Path2D>();
function path(data: string) {
  let shape = contours.get(data);
  if (!shape) {
    shape = new Path2D(data);
    contours.set(data, shape);
  }
  return shape;
}

function fill(g: Brush, data: string, paint: Paint) {
  g.fillStyle = paint;
  g.fill(path(data));
}

function line(g: Brush, data: string, paint: Paint, width: number) {
  g.strokeStyle = paint;
  g.lineWidth = width;
  g.stroke(path(data));
}

function oval(g: Brush, x: number, y: number, rx: number, ry: number, paint: Paint, angle = 0) {
  g.fillStyle = paint;
  g.beginPath();
  g.ellipse(x, y, rx, ry, angle, 0, TAU);
  g.fill();
}

function satin(g: Brush, left: number, right: number, dark: string, light: string, shade: string) {
  const gradient = g.createLinearGradient(left, 0, right, 2);
  gradient.addColorStop(0, dark);
  gradient.addColorStop(.33, light);
  gradient.addColorStop(1, shade);
  return gradient;
}

function guard(g: Brush, x: number, y: number, side: number) {
  g.save();
  g.translate(x, y);
  g.scale(side * .75, .75);
  const shell = satin(g, -3, 3, '#90a9bc', '#fcfbef', '#71849c');
  for (const sign of [-1, 1]) {
    oval(g, sign * 1.4, 5, 1, 2.7, '#324354', sign * .12);
    oval(g, sign * 1.5, 6.7, .85, 1.7, shell, sign * .12);
    oval(g, sign * 3.5, 1.6, .9, 2.5, '#263442', -sign * .19);
    oval(g, sign * 3.65, 2.8, .83, 1.45, shell, -sign * .19);
    oval(g, sign * 2.95, -.45, 1.35, 1.15, shell);
  }
  oval(g, 0, 3.1, 2.05, 1.45, '#344150');
  fill(g, 'M-2.8 -1 Q0 -2.6 2.8 -1 L2 2 Q0 4 -2 2Z', shell);
  oval(g, 0, -4.1, 2.55, 3.15, shell);
  fill(g, 'M-2.45 -4.4 Q0 -3.85 2.4 -4.5 L2 -2.9 Q0 -2 -2.1 -3Z', '#0a1525');
  for (const sign of [-1, 1]) oval(g, sign * 1.1, -3.63, .67, .24, '#72faff');
  g.restore();
}

function face(g: Brush) {
  const skin = satin(g, -5, 5, '#bd8271', '#ffdbaf', '#ad6d56');
  oval(g, -4.6, -13.1, .95, 1.55, '#ca9479');
  oval(g, 4.65, -13.1, .95, 1.55, '#ad7662');
  fill(g, 'M-4.8 -16 Q-4.7 -20.6 0 -20.6 Q5.4 -21 4.85 -14 L4.25 -10.8 Q3.95 -9.45 1.7 -8.3 Q0 -7.65 -1.9 -8.5 Q-4.55 -10 -4.65 -13Z', skin);
  fill(g, 'M-4.65 -13.9 Q-6.2 -17.9 -4.4 -20 Q-3.1 -21.5 -1.5 -22 Q.5 -22.9 -.4 -25 Q2 -24.4 2.8 -22.8 Q6.7 -22.1 5 -14 L4.3 -15.7 Q4.5 -19.5 2 -19.6 Q.1 -19.9 -2.3 -19 Q-4.7 -18.4 -4.25 -15Z', satin(g, -5, 5, '#301c1c', '#925c35', '#302121'));
  line(g, 'M-4.55 -17.5 Q-4.7 -19.4 -2 -20.8 Q.4 -22 .6 -23.4 M-3.3 -19.3 Q.9 -20.6 1.8 -23 M1.9 -20.1 Q4 -20.4 4.7 -17', '#c09062', .23);
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    fill(g, 'M.8 -15.35 Q2.15 -16.55 3.7 -15.45 Q2.15 -15.85 .85 -14.98Z', '#604035');
    fill(g, 'M.92 -14.58 Q2.15 -15.52 3.48 -14.62 Q2.42 -13.76 .92 -14.58Z', '#fff0d9');
    oval(g, 2.16, -14.57, .49, .49, '#3881a7');
    oval(g, 2.16, -14.55, .23, .3, '#182f47');
    oval(g, 2.03, -14.74, .11, .11, '#ffffff');
    line(g, 'M1 -14.62 Q2.18 -15.45 3.48 -14.65 M2 -13.76 Q2.9 -13.62 3.45 -14 M2.55 -11.85 Q3.13 -11.55 3.18 -10.83', '#aa7563', .17);
    g.restore();
  }
  line(g, 'M.3 -14.2 Q.43 -13.1 .84 -12.56 Q.66 -12.08 -.45 -12.26', '#a16b56', .29);
  fill(g, 'M-2.42 -11.35 Q-.2 -10.39 2.48 -11.43 Q.5 -8.97 -2.42 -11.35Z', '#854d47');
  line(g, 'M-1.6 -11.03 Q0 -10.43 1.66 -11.05', '#fff1dc', .27);
}

function halo(g: Brush, time: number, tier: number) {
  g.save();
  g.translate(0, -16.4);
  g.rotate(time * .31);
  const radius = 8.3 + .28 * tier;
  g.strokeStyle = '#d5a755';
  for (const rim of [radius - .85, radius + .65]) {
    g.lineWidth = .29;
    g.beginPath();
    g.arc(0, 0, rim, 0, TAU);
    g.stroke();
  }
  const marks = 16 + 4 * tier;
  for (let i = 0; i < marks; i++) {
    g.rotate(TAU / marks);
    oval(g, 0, -radius, i % 4 === 0 ? .43 : .15, i % 4 === 0 ? 1 : .45, '#ffe29a');
  }
  g.restore();
}

function mantle(g: Brush, tier: number) {
  const velvet = satin(g, -11, 10, '#112947', '#284572', '#080e22');
  const gold = satin(g, -7, 8, '#b48a51', '#ffe6a0', '#ad7639');
  fill(g, 'M-4 -9 Q-6 -7.5 -9 -7 Q-11 -6 -11.6 -1 L-9 1 -10 10 Q-6 13 0 11.6 Q5 14 10.2 10 L9.5 1 11.6 .8 Q11 -6.4 8 -7 Q5.7 -7.4 4 -9Z', velvet);
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    fill(g, 'M.3 -6.5 Q3 -9.1 5.33 -12 L6.7 -11 Q5.9 -7.7 7.3 -7.2 Q4.9 -6 3.4 -1.7 L.5 9Z', '#162035');
    line(g, 'M.4 10 Q1.6 -4.4 5.33 -11.85 L6.58 -11 M1.25 8 Q3.55 -4 7.1 -7.1 Q9 -7.05 10.1 -5.38', gold, .47);
    line(g, 'M2.04 1.62 Q3.53 -.3 3.85 -1.8 Q2.6 -1.6 2.04 1.62 M3.1 -2.33 Q5.1 -3.29 5.28 -4.85 Q3.63 -4.55 3.1 -2.33 M7 -6.35 Q8.7 -6.25 9.6 -4.35 Q7.95 -4.8 7 -6.35', gold, .28);
    line(g, 'M4.6 -.4 Q5.4 5 7.6 10.5', '#384a67', .42);
    if (tier >= 1) line(g, 'M1.5 10.5 Q4 12.2 8.8 10.25 M5.4 10.45 Q4.9 8.9 6 8.4 Q7.3 9.25 5.4 10.45', gold, .39);
    g.restore();
  }
  oval(g, 0, -3.1, 1.08, 1.5, gold);
  oval(g, 0, -3.2, .62, .92, '#72e0f0');
}

export function sovereignLightAt(x: number, y: number): HeroLight {
  return { x: x - 12, y: y - 5, color: SOVEREIGN_LIGHT };
}

function globe(g: Brush, time: number, tier: number) {
  const r = 3.2 + tier * .29;
  const glow = g.createRadialGradient(0, 0, r * .8, 0, 0, r * 2.35);
  glow.addColorStop(0, '#4edaff99');
  glow.addColorStop(1, '#1689ff00');
  oval(g, 0, 0, r * 2.35, r * 2.35, glow);
  const glass = g.createRadialGradient(-r * .26, -r * .34, 0, 0, 0, r);
  glass.addColorStop(0, '#87f5ff');
  glass.addColorStop(.52, '#338ddb');
  glass.addColorStop(.86, '#165ca7');
  glass.addColorStop(1, '#c6ffff');
  oval(g, 0, 0, r, r, glass);
  g.strokeStyle = '#9cfaff';
  g.lineWidth = .25;
  g.beginPath();
  g.ellipse(0, 0, r * (.12 + .64 * Math.abs(Math.cos(time))), r, -.23, 0, TAU);
  g.stroke();
  for (const sign of [-1, 1]) {
    g.beginPath();
    g.ellipse(0, 0, r * 1.48, r * .36, sign * .39, 0, TAU);
    g.stroke();
  }
}

export function drawSovereign(g: Brush, x: number, y: number, pose: HeroPose, gear: HeroGear): HeroLight {
  const { time, walk, run, facing } = pose;
  const stride = Math.sin(walk) * run;
  const bob = Math.sin(time * 2) * .45 * (1 - run) - Math.abs(stride) * 1.8;
  const lean = facing * run * 1.4;
  const light = sovereignLightAt(x + lean, y + bob + Math.sin(time * 2.7) * .55);
  g.save();
  g.translate(x, y);
  oval(g, 0, 14, 11 - run, 3.2, '#02030977');
  g.translate(0, bob);
  drawAuraBehind(g, gear, SOVEREIGN_AURA, time, run, facing);
  for (const side of [-1, 1]) {
    guard(g, side * 16.4 - lean, -9 + Math.sin(time * 2.3 + side) * 1.35, side);
    oval(g, side * 4 + side * stride * 2.8, 11.3, 2.6, 3.3, '#171b2a');
  }
  g.translate(lean, 0);
  halo(g, time, gear.tier);
  g.save();
  g.transform(1, 0, -.13 * lean + .04 * Math.sin(time * 3), 1, 0, 0);
  fill(g, 'M-8 -6 Q-9 4 -12 12 Q-8 12 -5 13.4 L0 12 6 13.1 11.6 12 Q9.2 6 8 -6Z', '#121c35');
  g.restore();
  mantle(g, gear.tier);
  g.save();
  g.translate(facing * (.25 + run * .5), 0);
  face(g);
  g.restore();
  fill(g, 'M-7 -4 Q-10 -3 -12 .8 L-14 .4 Q-14.4 4 -11 4.7 Q-8.3 5.1 -5.7 -.1Z', '#233858');
  fill(g, 'M-14 .95 Q-15.35 .1 -15.48 -1.05 Q-15.1 -1.65 -14.5 -.65 L-13.35 .05 Q-13.7 -.95 -13.17 -.91 L-12.1 .15 Q-10.74 .48 -9.9 -.48 Q-9.17 -.85 -9.45 -.02 Q-10.4 2.1 -12.35 2.14Z', '#e3b18d');
  g.save();
  g.translate(light.x - x - lean, light.y - y - bob);
  globe(g, time, gear.tier);
  g.restore();
  drawAuraFront(g, gear, SOVEREIGN_AURA, time, 0, -25);
  g.restore();
  return light;
}
