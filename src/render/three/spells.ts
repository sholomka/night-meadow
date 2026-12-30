import type { GameEvent, GameState, Vec } from '../../core/types';

type Brush = CanvasRenderingContext2D;
type Effect = { event: GameEvent; remaining: number; duration: number };
const tau = Math.PI * 2;

function stroke(g: Brush, color: string, width: number) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function disk(g: Brush, radius: number, color: string) {
  g.beginPath();
  g.arc(0, 0, radius, 0, tau);
  g.fillStyle = color;
  g.fill();
}

function fireball(g: Brush, wave: number, short: boolean, arc=false) {
  const length = short ? 13 : 34 + wave * 4;
  disk(g, 11, arc ? '#3782ff26' : '#ff762326');
  disk(g, 8, arc ? '#208dff54' : '#ff871c54');
  g.beginPath();
  g.moveTo(4, 0);
  g.quadraticCurveTo(1, -8, -length * .7, -5 - wave);
  g.lineTo(-length * .43, -2);
  g.lineTo(-length, wave * 3);
  g.lineTo(-length * .36, 2);
  g.lineTo(-length * .8, 6);
  g.quadraticCurveTo(1, 5, 4, 0);
  g.fillStyle = arc ? '#228bffcf' : '#ff641acf';
  g.fill();
  g.beginPath();
  g.moveTo(-length * .7, wave);
  g.lineTo(0, -4);
  g.lineTo(4, 0);
  g.lineTo(0, 4);
  g.fillStyle = arc ? '#83faff' : '#ffca45';
  g.fill();
  disk(g, 3.2, arc ? '#e2ffff' : '#fffde0');
  if (!short) {
    // Две нити закручиваются вокруг следа и сходятся у ядра.
    g.beginPath();
    for (const sign of [-1, 1]) {
      g.moveTo(-2, sign*3);
      g.bezierCurveTo(-10, sign*(12+wave*3), -length*.65, -sign*13, -length, wave*3);
    }
    stroke(g, arc ? '#b5ffffbb' : '#ffe59baa', 1.15);
    g.fillStyle = arc ? '#65eaff' : '#ffbe50';
    g.fillRect(-length - 4, 4 + wave, 4, 1.4);
    g.fillRect(-length * .8, -7 + wave, 2, 1.5);
  }
}

function hostile(g: Brush) {
  g.beginPath();
  g.moveTo(-17, 0);
  g.lineTo(0, 0);
  stroke(g, '#480518', 9);
  stroke(g, '#ff1837', 5);
  disk(g, 8, '#46051b');
  disk(g, 6.5, '#ff1234');
  disk(g, 3, '#ffe2da');
}

// Локальные оси вдоль разряда и поперёк него. В конце каждого звена вспыхивает цель.
function bolt(g: Brush, length: number, age: number, reduced: boolean) {
  const bend = Math.min(length * .09, reduced ? 3 : 10);
  const phase = reduced ? 0 : age * 4;
  g.beginPath();
  g.moveTo(0, 0);
  for (let i = 1; i < 10; i++) {
    const u = length * i / 10;
    const v = bend * Math.sin(i * 2.45 + phase + length);
    g.lineTo(u, v);
    if (!reduced && (i === 3 || i === 7)) {
      const side = i === 3 ? 1 : -1;
      g.lineTo(u + bend, v + side * bend);
      g.lineTo(u + .7 * bend, v + side * 1.3 * bend);
      g.lineTo(u + 2 * bend, v + side * 2 * bend);
      g.moveTo(u, v);
    }
  }
  g.lineTo(length, 0);
  stroke(g, '#584aff54', 8);
  stroke(g, '#928aff', 3.6);
  stroke(g, '#efffff', 1.5);
  g.translate(length, 0);
  const r = reduced ? 6 : 5 + 14 * age;
  disk(g, r, '#849aff40');
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8;
    const d = i % 2 ? r * .75 : r * 1.5;
    g.moveTo(Math.cos(a) * r * .35, Math.sin(a) * r * .35);
    g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  stroke(g, '#c6faff', 1.6);
  disk(g, 3, '#ffffff');
}

function frost(g: Brush, radius: number, tilt: number, age: number, reduced: boolean) {
  const r = radius * (reduced ? 1 : 1 - (1 - age) ** 4);
  if (r < 1) return;
  g.beginPath();
  g.ellipse(0, 0, r, r * tilt, 0, 0, tau);
  stroke(g, '#238cff50', reduced ? 4 : 10);
  stroke(g, '#98f6ff', 1.7);
  const count = reduced ? 10 : 24;
  for (let i = 0; i < count; i++) {
    const a = tau * i / count;
    const dx = Math.cos(a), dy = Math.sin(a) * tilt;
    const h = Math.min(r * .33, reduced ? 9 : 12 + (i * 7 % 13));
    const base = r - h * .42;
    const bx = dx * base, by = dy * base;
    const tx = bx + dx * h * .7, ty = by + dy * h * .7 - h;
    g.beginPath();
    g.moveTo(bx - h * .24, by);
    g.lineTo(tx, ty);
    g.lineTo(bx + h * .24, by);
    g.lineTo(bx, by + h * .22);
    g.fillStyle = '#338feecc';
    g.fill();
    g.beginPath();
    g.moveTo(bx - h * .24, by);
    g.lineTo(tx, ty);
    g.lineTo(bx, by + h * .22);
    g.fillStyle = '#c9ffff';
    g.fill();
    if (!reduced) g.fillRect(tx + dx * age * 16, ty + dy * age * 16 - 4, 2, 2);
  }
}

export function drawSpells(
  g: Brush, s: GameState, effects: readonly Effect[],
  x: (v: Vec) => number, y: (v: Vec, up?: number) => number,
  k: number, reduced: boolean, tails = 32,
): void {
  const p = s.player;
  const tilt = Math.abs(y({ x: p.x, y: p.y + 1 }) - y(p)) / k;
  g.save();
  g.lineCap = g.lineJoin = 'round';
  // Ограничиваем детализацию, сохраняя видимость всех опасных снарядов.
  let bursts = 12;
  for (let i = effects.length - 1; i >= 0 && bursts > 0; i--) {
    const { event: e, remaining, duration } = effects[i]!;
    if (remaining <= 0 || duration <= 0) continue;
    const a = Math.min(1, remaining / duration);
    g.globalAlpha = reduced ? a * .72 : Math.min(1, a * 2);
    if (e.type === 'frostPulse') {
      g.save();
      g.translate(x(e), y(e));
      g.scale(k, k);
      frost(g, e.radius, tilt, 1 - a, reduced);
      g.restore();
      bursts--;
    } else if (e.type === 'lightning') {
      for (let j = 1; j < e.points.length && bursts > 0; j++, bursts--) {
        const from = e.points[j - 1]!, to = e.points[j]!;
        const dx = x(to) - x(from), dy = y(to, 20) - y(from, 20);
        g.save();
        g.translate(x(from), y(from, 20));
        g.rotate(Math.atan2(dy, dx));
        g.scale(k, k);
        bolt(g, Math.hypot(dx, dy) / k, 1 - a, reduced);
        g.restore();
      }
    }
  }
  g.globalAlpha = 1;
  for (const list of [s.projectiles, s.bossProjectiles]) {
    const danger = list === s.bossProjectiles;
    for (const q of list) {
      const arc = !danger && (s.heroId === 'sovereign' || ('robot' in q && q.robot!==undefined));
      if (Math.abs(q.x - p.x) > s.view.w / 2 + 64 || Math.abs(q.y - p.y) > s.view.h / 2 + 96) continue;
      g.save();
      g.translate(x(q), y(q, danger ? 13 : 18));
      g.scale(k, k);
      if (!danger && tails-- <= 0) {
        disk(g, 4, arc ? '#83faff' : '#ffd664');
      } else {
        g.rotate(Math.atan2(q.vy * tilt, q.vx));
        if (danger) hostile(g);
        else {
          const near = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 48 ** 2;
          fireball(g, reduced ? 0 : Math.sin(s.time * 19 + q.vx), reduced || near, arc);
        }
      }
      g.restore();
    }
  }
  g.restore();
}
