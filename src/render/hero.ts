/**
 * Маг: покачивается при беге, мантия и плащ развеваются, посох с тёплым огоньком — единственным тёплым пятном в холодной ночи.
 * Рисуется напрямую (он один), анимация зависит от скорости бега, которую считает рендерер.
 */

const TAU = Math.PI * 2;

export interface HeroPose {
  /** Фаза шага, радианы; растёт пропорционально пройденному пути. */
  walk: number;
  /** 0 — стоит, 1 — бежит в полную силу. */
  run: number;
  /** Время для дыхания и колыхания в покое. */
  time: number;
  facing: 1 | -1;
}

/** Рисует мага с центром в (x, y); возвращает точку навершия посоха (для свечения). */
export function drawHero(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose): { x: number; y: number } {
  const { walk, run, time, facing: f } = pose;
  const bob = -Math.abs(Math.sin(walk)) * 2.6 * run + Math.sin(time * 2.2) * 0.7 * (1 - run);
  const sway = Math.sin(walk) * run;
  const flutter = Math.sin(time * 7) * (0.6 + run * 1.4);
  const lean = f * run * 0.08;

  g.fillStyle = 'rgba(2, 3, 6, 0.55)';
  g.beginPath(); g.ellipse(x, y + 14, 12 - run, 4, 0, 0, TAU); g.fill();

  g.save();
  g.translate(x, y + bob);

  // Ножки мелькают из-под мантии.
  g.fillStyle = '#16141c';
  g.fillRect(-5 + sway * 3, 9, 4, 5);
  g.fillRect(1 - sway * 3, 9, 4, 5);

  g.rotate(lean);

  // Плащ позади: отстаёт от движения и колышется.
  const trail = -f * (3 + run * 9);
  g.fillStyle = '#14161f';
  g.beginPath();
  g.moveTo(-7, -6);
  g.quadraticCurveTo(-10 + trail * 0.5, 4, -12 + trail, 12 + flutter);
  g.quadraticCurveTo(trail * 0.6, 15 - flutter, 12 + trail, 12 + flutter * 0.6);
  g.quadraticCurveTo(10 + trail * 0.5, 4, 7, -6);
  g.closePath();
  g.fill();

  // Мантия с волнистым подолом.
  const robe = g.createLinearGradient(0, -6, 0, 13);
  robe.addColorStop(0, '#3a4256');
  robe.addColorStop(1, '#1c202c');
  g.fillStyle = robe;
  const hem = Math.sin(time * 6 + walk) * 1.4 * (0.4 + run);
  g.beginPath();
  g.moveTo(-6, -5);
  g.lineTo(6, -5);
  g.quadraticCurveTo(9, 3, 11 - trail * 0.15, 12 + hem);
  g.quadraticCurveTo(5, 14 - hem, 0, 12 + hem);
  g.quadraticCurveTo(-5, 14 - hem, -11 - trail * 0.15, 12 - hem);
  g.quadraticCurveTo(-9, 3, -6, -5);
  g.fill();
  // Потускневшая кайма и пояс.
  g.fillStyle = '#8a7a5c';
  g.fillRect(-7, 1, 14, 2);
  g.fillStyle = '#a89878';
  for (const sx of [-6, 0, 6]) { g.beginPath(); g.arc(sx, 11 + (sx ? hem * 0.5 : 0), 1, 0, TAU); g.fill(); }

  // Лицо и белая борода.
  g.fillStyle = '#c7ab90';
  g.beginPath(); g.arc(f * 1, -9, 5.6, 0, TAU); g.fill();
  g.fillStyle = '#c9c6bc';
  g.beginPath();
  g.moveTo(f * 1 - 5, -8);
  g.quadraticCurveTo(f * 1 - 4, 0 + flutter * 0.3, f * 1 + f * 2, 1);
  g.quadraticCurveTo(f * 1 + 5, -2, f * 1 + 5, -8);
  g.closePath(); g.fill();
  g.fillStyle = '#0b0d14';
  g.fillRect(f * 3 - 1, -11, 2, 2);

  // Шляпа: верхушка заламывается назад при беге.
  const tipX = -f * (3 + run * 7) + Math.sin(time * 3) * 1.2;
  g.fillStyle = '#20242f';
  g.beginPath();
  g.ellipse(f * 1, -13, 11, 3, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(f * 1 - 7, -13);
  g.quadraticCurveTo(f * 1 - 4, -24, f * 1 + tipX, -31);
  g.quadraticCurveTo(f * 1 + 3, -22, f * 1 + 7, -13);
  g.closePath(); g.fill();
  g.fillStyle = '#6e6250';
  g.fillRect(f * 1 - 6.5, -15.5, 13, 2);
  g.beginPath(); g.arc(f * 1 + tipX * 0.4, -21, 1.3, 0, TAU); g.fill();

  // Посох в руке со стороны взгляда; качается в такт шагу.
  const staffX = f * 12, staffSway = sway * 1.5;
  g.strokeStyle = '#4a3220'; g.lineWidth = 2.6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(staffX - staffSway * 0.3, 13); g.lineTo(staffX + staffSway, -13); g.stroke();
  g.strokeStyle = '#6e5034'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(staffX + staffSway, -16, 3.5, Math.PI * 0.2, Math.PI * 0.8, true); g.stroke();
  // Рукав-ручка.
  g.fillStyle = '#2c3242';
  g.beginPath(); g.ellipse(staffX * 0.75, -1, 3.2, 2.4, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffc070';
  g.beginPath(); g.arc(staffX + staffSway, -17, 2.6, 0, TAU); g.fill();
  g.restore();

  // Точка огонька посоха в экранных координатах (с учётом наклона мантии — достаточно приблизительно).
  return { x: x + staffX + staffSway + lean * 17, y: y + bob - 17 };
}
