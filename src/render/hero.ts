/**
 * Герои кампании. У каждого свой силуэт, читаемый даже в полутьме:
 * Маг — высокая заломленная шляпа и посох; Стражница — широкие плечи, шлем с гребнем и круглый щит;
 * Провидица — узкий остроконечный капюшон, развевающиеся ленты и фонарь на цепочке.
 *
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

/** Герой в отрисовке; повторяет HeroId из src/core/campaign.ts, рендер принимает и неизвестные значения. */
export type HeroLook = 'mage' | 'warden' | 'seer';

/** Точка источника света героя и его цвет (для аддитивного свечения). */
export interface HeroLight { x: number; y: number; color: string }

/** Цвет огонька каждого героя: тёплый у мага, золотой у Стражницы, бледно-бирюзовый у Провидицы. */
export const HERO_LIGHT: Record<HeroLook, string> = {
  mage: '#ffc070',
  warden: '#ffd98a',
  seer: '#9fe8dc',
};

/** Приводит произвольное значение heroId к известному облику; по умолчанию — маг. */
export function heroLook(id: unknown): HeroLook {
  return id === 'warden' || id === 'seer' ? id : 'mage';
}

/** Где светится огонёк героя без отрисовки (кадры мигания после удара). */
export function heroLightAt(look: HeroLook, x: number, y: number, facing: 1 | -1): HeroLight {
  const color = HERO_LIGHT[look];
  if (look === 'warden') return { x: x + facing * 13, y: y - 24, color };
  if (look === 'seer') return { x: x + facing * 14, y: y + 4, color };
  return { x: x + facing * 12, y: y - 17, color };
}

/** Рисует героя с центром в (x, y); возвращает точку и цвет его огонька. */
export function drawHero(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose, look: HeroLook = 'mage'): HeroLight {
  if (look === 'warden') return drawWarden(g, x, y, pose);
  if (look === 'seer') return drawSeer(g, x, y, pose);
  return { ...drawMage(g, x, y, pose), color: HERO_LIGHT.mage };
}

function drawMage(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose): { x: number; y: number } {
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

/**
 * Стражница: широкая и приземистая. Шлем с конским гребнем, наплечники, большой круглый щит
 * со стороны спины и копьё с золотым огнём на острие. Читается по ширине и кругу щита.
 */
function drawWarden(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose): HeroLight {
  const { walk, run, time, facing: f } = pose;
  const bob = -Math.abs(Math.sin(walk)) * 2 * run + Math.sin(time * 2) * 0.5 * (1 - run);
  const sway = Math.sin(walk) * run;
  const flutter = Math.sin(time * 6) * (0.5 + run * 1.2);
  const lean = f * run * 0.06;

  g.fillStyle = 'rgba(2, 3, 6, 0.55)';
  g.beginPath(); g.ellipse(x, y + 14, 14 - run, 4.2, 0, 0, TAU); g.fill();

  g.save();
  g.translate(x, y + bob);

  // Сапоги: шаг шире и тяжелее, чем у мага.
  g.fillStyle = '#1a1612';
  g.fillRect(-7 + sway * 3.5, 8, 5, 6);
  g.fillRect(2 - sway * 3.5, 8, 5, 6);

  g.rotate(lean);

  // Короткий тёмно-красный плащ за спиной.
  const trail = -f * (2 + run * 6);
  g.fillStyle = '#2a1416';
  g.beginPath();
  g.moveTo(-9, -6);
  g.quadraticCurveTo(-10 + trail * 0.5, 2, -10 + trail, 9 + flutter);
  g.lineTo(10 + trail, 9 - flutter * 0.6);
  g.quadraticCurveTo(10 + trail * 0.5, 2, 9, -6);
  g.closePath(); g.fill();

  // Кольчужная туника: трапеция, расширяется книзу.
  const mail = g.createLinearGradient(0, -6, 0, 10);
  mail.addColorStop(0, '#5a6470');
  mail.addColorStop(1, '#2c323a');
  g.fillStyle = mail;
  g.beginPath();
  g.moveTo(-8, -6); g.lineTo(8, -6); g.lineTo(9.5, 9); g.lineTo(-9.5, 9);
  g.closePath(); g.fill();
  // Сюрко с гербом-полосой и ремень.
  g.fillStyle = '#5c2226';
  g.fillRect(-4, -5, 8, 14);
  g.fillStyle = '#8a7a5c';
  g.fillRect(-9, 2, 18, 2);
  g.fillStyle = '#c8b27a';
  g.fillRect(-1, 2, 2, 2);

  // Широкие наплечники — главная деталь силуэта.
  g.fillStyle = '#6f7a86';
  g.beginPath(); g.ellipse(-9, -5, 5, 3.4, -0.25, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(9, -5, 5, 3.4, 0.25, 0, TAU); g.fill();
  g.fillStyle = '#9aa5b0';
  g.beginPath(); g.ellipse(-10, -6.2, 2.4, 1.2, -0.25, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(8, -6.2, 2.4, 1.2, 0.25, 0, TAU); g.fill();

  // Шлем-салад с прорезью и гребнем, который развевается при беге.
  const crest = -f * (2 + run * 6) + Math.sin(time * 5) * 0.8;
  g.strokeStyle = '#8f1d24'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(f * 1, -19);
  g.quadraticCurveTo(f * 1 + crest * 0.4, -24, f * 1 + crest * 1.4, -18 + run * 2);
  g.stroke();
  g.fillStyle = '#7c8792';
  g.beginPath();
  g.arc(f * 1, -12, 6.4, Math.PI, 0);
  g.lineTo(f * 1 + 7.2, -8);
  g.lineTo(f * 1 - 7.2, -8);
  g.closePath(); g.fill();
  g.fillStyle = '#a7b1bb';
  g.fillRect(f * 1 - 1, -18.5, 2, 6);
  g.fillStyle = '#0b0d14';
  g.fillRect(f * 1 + f * 1 - 4, -12, 8, 1.6);
  g.fillStyle = '#c7ab90';
  g.fillRect(f * 1 - 3.5, -8, 7, 2.5);

  // Копьё со стороны взгляда: длинное древко, наконечник с огнём.
  const spearX = f * 13, spearSway = sway * 1.2;
  g.strokeStyle = '#4a3220'; g.lineWidth = 2.2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(spearX - spearSway * 0.3, 13); g.lineTo(spearX + spearSway, -20); g.stroke();
  g.fillStyle = '#b8c0c8';
  g.beginPath();
  g.moveTo(spearX + spearSway - 2.4, -19);
  g.lineTo(spearX + spearSway, -26);
  g.lineTo(spearX + spearSway + 2.4, -19);
  g.closePath(); g.fill();
  g.fillStyle = '#5a6470';
  g.beginPath(); g.ellipse(spearX * 0.8, -1, 3, 2.4, 0, 0, TAU); g.fill();
  g.fillStyle = HERO_LIGHT.warden;
  g.beginPath(); g.arc(spearX + spearSway, -24, 2.2, 0, TAU); g.fill();

  // Круглый щит на другой руке — крупный, перекрывает бок фигуры.
  const shieldX = -f * 9, shieldY = 1 + sway * 0.6;
  g.fillStyle = '#1b1d24';
  g.beginPath(); g.arc(shieldX, shieldY, 8.6, 0, TAU); g.fill();
  g.fillStyle = '#3c2a22';
  g.beginPath(); g.arc(shieldX, shieldY, 7.4, 0, TAU); g.fill();
  g.strokeStyle = '#8a7a5c'; g.lineWidth = 1.3;
  g.beginPath(); g.arc(shieldX, shieldY, 7.4, 0, TAU); g.stroke();
  g.beginPath(); g.moveTo(shieldX - 7, shieldY); g.lineTo(shieldX + 7, shieldY); g.moveTo(shieldX, shieldY - 7); g.lineTo(shieldX, shieldY + 7); g.stroke();
  g.fillStyle = '#c8b27a';
  g.beginPath(); g.arc(shieldX, shieldY, 2, 0, TAU); g.fill();
  g.restore();

  return { x: x + spearX + spearSway + lean * 24, y: y + bob - 24, color: HERO_LIGHT.warden };
}

/**
 * Провидица: узкая и высокая. Остроконечный капюшон без полей, глаз-знак на лбу,
 * длинные ленты за спиной и фонарь на цепочке в вытянутой руке. Не бежит, а скользит:
 * подол парит над землёй, ног не видно.
 */
function drawSeer(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose): HeroLight {
  const { walk, run, time, facing: f } = pose;
  const hover = Math.sin(time * 2.4) * 1.2 - run * 1.5;
  const sway = Math.sin(walk) * run;
  const flutter = Math.sin(time * 5) * (0.8 + run * 1.6);
  const lean = f * run * 0.12;

  // Тень меньше и бледнее: Провидица едва касается земли.
  g.fillStyle = 'rgba(2, 3, 6, 0.4)';
  g.beginPath(); g.ellipse(x, y + 15, 9 - run, 3, 0, 0, TAU); g.fill();

  g.save();
  g.translate(x, y + hover);
  g.rotate(lean);

  // Ленты: три длинные полосы тянутся назад и вьются.
  const trail = -f * (6 + run * 12);
  g.lineCap = 'round';
  const ribbons: [number, string][] = [[-3, '#4f7f7c'], [0, '#7a62a0'], [3, '#4f7f7c']];
  for (const [dy, color] of ribbons) {
    g.strokeStyle = color; g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(-f * 3, -10 + dy * 0.5);
    g.bezierCurveTo(
      trail * 0.4, -8 + dy + flutter,
      trail * 0.8, -2 + dy - flutter,
      trail * 1.2, 4 + dy * 1.5 + flutter * 1.3,
    );
    g.stroke();
  }

  // Длинное узкое одеяние, подол заострён и парит.
  const robe = g.createLinearGradient(0, -10, 0, 14);
  robe.addColorStop(0, '#4f4670');
  robe.addColorStop(1, '#221e31');
  g.fillStyle = robe;
  const hem = Math.sin(time * 4 + walk) * 1.5 + sway * 0.8;
  g.beginPath();
  g.moveTo(-4.5, -9);
  g.lineTo(4.5, -9);
  g.quadraticCurveTo(7, 2, 7 - trail * 0.12, 13 + hem);
  g.lineTo(2, 11 - hem);
  g.lineTo(0, 15 + hem);
  g.lineTo(-2, 11 - hem);
  g.lineTo(-7 - trail * 0.12, 13 - hem);
  g.quadraticCurveTo(-7, 2, -4.5, -9);
  g.fill();
  // Бирюзовый кант по центру.
  g.strokeStyle = '#4f7f7c'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 12 + hem * 0.5); g.stroke();

  // Высокий острый капюшон, кончик чуть заваливается назад.
  const tip = -f * (1.5 + run * 3);
  g.fillStyle = '#3e3656';
  g.beginPath();
  g.moveTo(-6.5, -6);
  g.quadraticCurveTo(-7, -16, tip, -27);
  g.quadraticCurveTo(7, -16, 6.5, -6);
  g.closePath(); g.fill();
  // Бледная кайма капюшона: острый силуэт не тонет в тёмной земле.
  g.strokeStyle = '#8fb8b2'; g.lineWidth = 0.9;
  g.stroke();
  // Тёмный провал лица и два бледных глаза.
  g.fillStyle = '#07080d';
  g.beginPath(); g.ellipse(f * 1.4, -11, 3.6, 4.2, 0, 0, TAU); g.fill();
  g.fillStyle = '#cfe9e4';
  g.fillRect(f * 1.4 - 2.2 + f * 0.6, -12, 1.4, 1.2);
  g.fillRect(f * 1.4 + 0.8 + f * 0.6, -12, 1.4, 1.2);
  // Знак третьего глаза на капюшоне.
  g.fillStyle = HERO_LIGHT.seer;
  g.beginPath(); g.ellipse(f * 1.2, -17.5, 1.8, 0.9, 0, 0, TAU); g.fill();

  // Рука вытянута вперёд, на цепочке качается фонарь.
  const handX = f * 9, handY = -3;
  g.fillStyle = '#2f2840';
  g.beginPath(); g.ellipse(f * 6, -3, 4, 2.2, 0, 0, TAU); g.fill();
  const swing = Math.sin(time * 3 + walk * 0.5) * 0.25 - f * run * 0.35;
  const lx = handX + Math.sin(swing) * 7 + f * 3, ly = handY + Math.cos(swing) * 7;
  g.strokeStyle = '#7d7a70'; g.lineWidth = 0.9;
  g.beginPath(); g.moveTo(handX, handY); g.lineTo(lx, ly - 2); g.stroke();
  g.fillStyle = '#2b2a26';
  g.fillRect(lx - 2.6, ly - 2.4, 5.2, 1.4);
  g.fillRect(lx - 2.6, ly + 4, 5.2, 1.4);
  g.fillStyle = HERO_LIGHT.seer;
  g.fillRect(lx - 2, ly - 1, 4, 5);
  g.restore();

  return { x: x + lx + lean * 4, y: y + hover + ly + 1.5, color: HERO_LIGHT.seer };
}
