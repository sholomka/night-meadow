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

function hair(g: Brush) {
  const shape = 'M-4.68 -13.85 C-5.04 -14.85 -5.36 -16.9 -5.18 -18.1 L-5.44 -17.8 Q-5.32 -19.36 -4.7 -20.52 Q-5.02 -21.85 -3.25 -22.52 Q-2.36 -24.05 -.45 -24.26 Q.85 -24.69 1.99 -24.05 L1.7 -24.5 Q3.16 -23.74 3.65 -22.47 Q4.65 -22.4 5.2 -21.17 L4.82 -21.38 Q5.88 -20 5.24 -18.06 L5.47 -18.37 Q5.13 -16.63 4.65 -14.17 L4.4 -15.12 C4.3 -16.94 4.48 -18.71 3.39 -19.85 C2.56 -20.82 1.48 -21.34 .06 -21.21 C-1.42 -21.08 -2.91 -20.97 -3.79 -19.66 Q-4.47 -18.66 -4.47 -16.51Z';
  fill(g, shape, satin(g, -5, 5, '#251c1b', '#553b2e', '#352925'));
  line(g, 'M-4.94 -16.75 Q-5 -19.65 -3.27 -20.66 M-4.89 -18.5 C-4.57 -21.78 -3.37 -21.16 -2.4 -22.58 M-3.66 -20.44 C-3.51 -21.89 -3.29 -23.23 -2.09 -23.55 M-1.99 -21.29 C-2.21 -22.21 -2.26 -23.32 -1.32 -23.91 M-.45 -21.56 C-1.13 -22.49 -1.27 -23.72 -.52 -24.15 M1.01 -21.49 C.26 -22.17 -.07 -23.72 .29 -24.21 M2.55 -20.98 C1.47 -22.13 1.21 -23.27 1.4 -23.92 M3.76 -20.1 Q2.85 -22 2.9 -22.92 M4.59 -17.5 Q4.55 -19.98 3.81 -21.25', '#231b1ac2', .2);
  line(g, 'M-4.76 -19.74 Q-4.52 -21.21 -3.71 -21.71 M-3.43 -22.25 Q-3.11 -23 -2.46 -23.27 M-1.72 -22.23 Q-2 -23.45 -1.13 -23.99 M-.49 -22.55 Q-1 -23.94 -.21 -24.24 M.83 -22.27 Q.15 -23.61 .57 -24.19 M1.72 -22.63 Q1.29 -23.62 1.55 -23.94 M3.31 -21.07 Q2.74 -22 2.89 -22.68 M4.41 -20.72 Q4.76 -20.17 4.9 -19.26', '#bc947365', .115);
}

function eye(g: Brush, openness: number) {
  fill(g, 'M.88 -16.27 C1.35 -16.99 2.77 -17.23 3.61 -16.47 Q3.02 -16.67 2.34 -16.55 Q1.35 -16.14 .88 -16.27Z', '#584135');
  line(g, 'M.92 -15.25 Q2 -16.34 3.46 -15.36 M1.36 -14.14 Q2.63 -13.53 3.48 -14.46', '#794d413e', .14);
  const lid = -14.77;
  g.save();
  g.translate(0, lid);
  g.beginPath();
  g.moveTo(.98, .04);
  g.bezierCurveTo(1.63, -.65 * openness, 2.88, -.8 * openness, 3.5, -.07);
  g.bezierCurveTo(2.94, .42 * openness, 1.84, .61 * openness, .98, .04);
  g.fillStyle = '#d9c8b3';
  g.fill();
  g.clip();
  oval(g, 2.18, -.07, .48, .51, '#414d4c');
  oval(g, 2.18, -.06, .38, .44, '#788989');
  oval(g, 2.18, -.08, .245, .3, '#24292b');
  oval(g, 2.05, -.27, .11, .09, '#f2eade');
  g.restore();
  g.beginPath();
  g.moveTo(.98, lid + .04);
  g.bezierCurveTo(1.63, lid - .65 * openness, 2.88, lid - .8 * openness, 3.5, lid - .07);
  g.strokeStyle = '#52392f';
  g.lineWidth = .16;
  g.stroke();
}

function face(g: Brush, time: number) {
  const skin = g.createRadialGradient(1.3, -18.6, .35, .55, -15.5, 8.15);
  skin.addColorStop(0, '#ecc092');
  skin.addColorStop(.53, '#d6a17f');
  skin.addColorStop(.83, '#b88164');
  skin.addColorStop(1, '#835d4c');
  oval(g, -4.65, -13.84, .66, 1.48, '#af7962', -.11);
  oval(g, 4.65, -13.87, .66, 1.45, '#be896e', .1);
  fill(g, 'M-4.75 -17.6 C-4.86 -20.9 -3.25 -22.13 -.17 -22.14 Q4.74 -22.55 4.78 -17.94 C4.7 -16.43 4.82 -14.32 4.48 -12.56 Q4.15 -10.26 2.62 -9.05 Q1.5 -8.05 .02 -8.12 Q-1.77 -8.1 -3.12 -9.53 Q-4.52 -11.08 -4.64 -13.46Z', skin);
  hair(g);
  line(g, 'M-2.63 -18.33 Q-.71 -18.77 1.69 -18.53 M-1.87 -19.12 Q.12 -19.39 1.23 -19.25', '#9969473a', .09);
  const blinkPhase = (time + 1.5) % 4.7;
  const openness = blinkPhase < .22 ? Math.cos(Math.PI * blinkPhase / .22) ** 2 : 1;
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    g.translate(0, sign * -.045);
    eye(g, openness);
    line(g, 'M1.94 -12.03 Q2.55 -11.7 2.69 -10.95 M2.38 -11.48 Q2.59 -11.22 2.59 -10.95', '#96664e60', .12);
    g.restore();
  }
  fill(g, 'M-.37 -14.92 C-.44 -14.03 -.72 -13.05 -1.09 -12.66 Q-1.35 -12.08 -.73 -12.02 Q-.43 -12.12 -.23 -11.97 Q.24 -11.71 .65 -12.03 Q1.28 -11.98 1.14 -12.47 Q.79 -12.96 .66 -13.1 Q.74 -12.53 .24 -12.46 Q-.64 -12.36 -.52 -12.83Z', '#a16b557d');
  line(g, 'M-.94 -12.19 Q-.7 -12.42 -.49 -12.17 M.59 -12.17 Q.88 -12.4 1.05 -12.19', '#764e40', .13);
  line(g, 'M-.35 -12.57 Q-.04 -12.42 .31 -12.55', '#efbe99', .13);
  fill(g, 'M-3.85 -11.36 Q-3.28 -9.98 -2.2 -9.5 Q-.25 -8.66 1.57 -9.19 Q3.11 -9.68 4.01 -11.35 Q3.39 -9.45 1.71 -8.69 Q.14 -7.89 -1.44 -8.55 Q-3.35 -9.45 -3.85 -11.36Z', '#5a50452e');
  line(g, 'M-2.18 -11.22 Q-1.62 -11.66 -.66 -11.63 M.48 -11.65 Q1.51 -11.81 2.13 -11.29', '#70544358', .2);
  const smile = .5 - .5 * Math.cos(time * 1.08);
  const corner = -10.68 - .19 * smile;
  g.beginPath();
  g.moveTo(-2.01, corner);
  g.bezierCurveTo(-1.04, -10.89, -.61, -11.05, -.16, -10.91);
  g.bezierCurveTo(.29, -11.06, 1.41, -10.91, 1.96, corner - .09);
  g.bezierCurveTo(1.26, -10.49, .85, -10.19, -.17, -10.26);
  g.quadraticCurveTo(-1.4, -10.27, -2.01, corner);
  g.fillStyle = '#bc8071';
  g.fill();
  g.beginPath();
  g.moveTo(-2.01, corner);
  g.bezierCurveTo(-1.35, -10.8, .91, -10.6, 1.96, corner - .09);
  g.strokeStyle = '#784e44';
  g.lineWidth = .14;
  g.stroke();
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
  face(g, time);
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
