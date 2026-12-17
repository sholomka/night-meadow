import type { HeroId } from '../core/campaign';
import { drawKnight, knightLightAt } from './knight';
import { drawSovereign, sovereignLightAt, SOVEREIGN_AURA, SOVEREIGN_LIGHT } from './sovereign';
import { BASE_GEAR, drawAuraBehind, drawAuraFront, drawCrown, drawRunes, type HeroGear } from './hero-tiers';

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



/** Точка источника света героя и его цвет (для аддитивного свечения). */
export interface HeroLight { x: number; y: number; color: string }

/** Цвет огонька каждого героя: тёплый у мага, золотой у Стражницы, бледно-бирюзовый у Провидицы. */
export const HERO_LIGHT: Record<HeroId, string> = {
  mage: '#ffc070',
  warden: '#ffd98a',
  seer: '#9fe8dc',
  knight: '#68f4ff',
  sovereign: SOVEREIGN_LIGHT,
};

/** Цвет ауры и искр каждого героя (r, g, b). */
export const HERO_AURA: Record<HeroId, string> = {
  mage: '255, 196, 120',
  warden: '150, 205, 255',
  seer: '150, 240, 220',
  knight: '104, 244, 255',
  sovereign: SOVEREIGN_AURA,
};

/** Приводит произвольное значение heroId к известному облику; по умолчанию — маг. */
export function heroLook(id: unknown): HeroId {
  return id === 'warden' || id === 'seer' || id === 'knight' || id === 'sovereign' ? id : 'mage';
}

/** Где светится огонёк героя без отрисовки (кадры мигания после удара). */
export function heroLightAt(look: HeroId, x: number, y: number, facing: 1 | -1, tier = 0): HeroLight {
  if (look === 'knight') return knightLightAt(x, y, facing, tier);
  if (look === 'sovereign') return sovereignLightAt(x, y);
  const color = HERO_LIGHT[look];
  // С адепта у Стражницы лунный клинок, у Провидицы сфера над ладонью: огонёк смещается.
  if (look === 'warden') return tier ? { x: x + facing * 14, y: y + 1 - (22 + tier * 2.5) + 2, color } : { x: x + facing * 13, y: y - 24, color };
  if (look === 'seer') return tier ? { x: x + facing * 11, y: y - 7 - tier * 0.4, color } : { x: x + facing * 14, y: y + 4, color };
  return { x: x + facing * 12, y: y - 17, color };
}

/** Рисует героя с центром в (x, y); возвращает точку и цвет его огонька. */
export function drawHero(
  g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose, look: HeroId = 'mage', gear: HeroGear = BASE_GEAR,
): HeroLight {
  const tier = Math.max(0, Math.min(4, Math.floor(gear.tier)));
  const safe = tier === gear.tier ? gear : { ...gear, tier };
  if (look === 'warden') return drawWarden(g, x, y, pose, safe);
  if (look === 'seer') return drawSeer(g, x, y, pose, safe);
  if (look === 'knight') return drawKnight(g, x, y, pose, safe);
  if (look === 'sovereign') return drawSovereign(g, x, y, pose, safe);
  return { ...drawMage(g, x, y, pose, safe), color: HERO_LIGHT.mage };
}

/** Мантия мага по ступеням: серый ученик → синий адепт → индиго мастер → пурпур архимага → белая легенда. */
const MAGE_TIERS = [
  { robe: ['#3a4256', '#1c202c'], trim: '#8a7a5c', bead: '#a89878', hat: '#20242f', band: '#6e6250', cape: '#14161f', sleeve: '#2c3242', staff: '#4a3220', staffTop: '#6e5034' },
  { robe: ['#34548a', '#18263e'], trim: '#b8c4d0', bead: '#dfe8f0', hat: '#1e2c48', band: '#b8c4d0', cape: '#141c2e', sleeve: '#2a426c', staff: '#4a3220', staffTop: '#b8c4d0' },
  { robe: ['#4a40b0', '#1c1850'], trim: '#e0b85a', bead: '#ffe08a', hat: '#272066', band: '#e0b85a', cape: '#3a1020', sleeve: '#3a3290', staff: '#3a2a50', staffTop: '#e0b85a' },
  { robe: ['#6e2fa8', '#26103e'], trim: '#f2cf6a', bead: '#fff0a8', hat: '#361a5a', band: '#f2cf6a', cape: '#5a0f24', sleeve: '#58248a', staff: '#2a1a3a', staffTop: '#f2cf6a' },
  { robe: ['#d2c6ec', '#665692'], trim: '#ffd060', bead: '#fff4c0', hat: '#9483bc', band: '#ffc840', cape: '#5a3aa8', sleeve: '#d8d0ee', staff: '#f0e0b0', staffTop: '#ffd060' },
] as const;

/** Броня Стражницы: сталь → светлая сталь → серебро с золотом → лунное серебро → бело-золотые латы. */
const WARDEN_TIERS = [
  { mail: ['#5a6470', '#2c323a'], tabard: '#5c2226', plate: '#6f7a86', shine: '#9aa5b0', helm: '#7c8792', helmShine: '#a7b1bb', trim: '#8a7a5c', cape: '#2a1416', crest: '#8f1d24', blade: '#c8d4e0' },
  { mail: ['#75808c', '#3a424c'], tabard: '#6e2228', plate: '#8a96a2', shine: '#c4ced8', helm: '#94a0ac', helmShine: '#d0dae4', trim: '#c4ced8', cape: '#3a1418', crest: '#b0242c', blade: '#d8e6f4' },
  { mail: ['#8e9aa8', '#46505c'], tabard: '#22346a', plate: '#b0bcc8', shine: '#e8f0f8', helm: '#a8b4c0', helmShine: '#eef4fa', trim: '#e0b85a', cape: '#1a2650', crest: '#e0b85a', blade: '#e4f2ff' },
  { mail: ['#a8c0d8', '#3e5068'], tabard: '#141c48', plate: '#c8dcf0', shine: '#ffffff', helm: '#b8d0e8', helmShine: '#ffffff', trim: '#9fd8ff', cape: '#0f1638', crest: '#9fd8ff', blade: '#eaf8ff' },
  { mail: ['#edd5a0', '#91642c'], tabard: '#f4ecd8', plate: '#ffe8a8', shine: '#ffffff', helm: '#e3bf77', helmShine: '#ffffff', trim: '#ffc840', cape: '#e8dcb8', crest: '#ffd060', blade: '#fffaf0' },
] as const;

/** Одеяние Провидицы: фиолет → бирюзовый кант → звёздная ткань → глубокий космос → бледное сияние. */
const SEER_TIERS = [
  { robe: ['#4f4670', '#221e31'], hood: '#3e3656', rim: '#8fb8b2', stripe: '#4f7f7c', ribbons: ['#4f7f7c', '#7a62a0', '#4f7f7c'], arm: '#2f2840' },
  { robe: ['#3e5a78', '#1a2434'], hood: '#344a66', rim: '#a8e8e0', stripe: '#6fc0b8', ribbons: ['#5fa8a2', '#8a72b8', '#5fa8a2'], arm: '#2a3a52' },
  { robe: ['#36307a', '#120f32'], hood: '#2c2668', rim: '#c8f4ee', stripe: '#9fe8dc', ribbons: ['#6fd0c4', '#a088e0', '#6fd0c4', '#e0b85a'], arm: '#28225a' },
  { robe: ['#1e1450', '#06041a'], hood: '#1a1248', rim: '#e0fff8', stripe: '#b8fff0', ribbons: ['#8ff0e0', '#c0a0ff', '#8ff0e0', '#ffd890', '#c0a0ff'], arm: '#1c1444' },
  { robe: ['#b9e3e1', '#426485'], hood: '#82b6c4', rim: '#ffffff', stripe: '#ffd890', ribbons: ['#bff8f0', '#e0d0ff', '#bff8f0', '#ffe8a8', '#e0d0ff'], arm: '#c8e4e8' },
] as const;

function drawMage(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose, gear: HeroGear): { x: number; y: number } {
  const { walk, run, time, facing: f } = pose;
  const tier = gear.tier;
  const c = MAGE_TIERS[tier]!;
  const bob = -Math.abs(Math.sin(walk)) * 2.6 * run + Math.sin(time * 2.2) * 0.7 * (1 - run);
  const sway = Math.sin(walk) * run;
  const flutter = Math.sin(time * 7) * (0.6 + run * 1.4);
  const lean = f * run * 0.08;

  g.fillStyle = 'rgba(2, 3, 6, 0.55)';
  g.beginPath(); g.ellipse(x, y + 14, 12 - run, 4, 0, 0, TAU); g.fill();

  g.save();
  g.translate(x, y + bob);
  drawAuraBehind(g, gear, HERO_AURA.mage, time, run, f);

  // Ножки мелькают из-под мантии.
  g.fillStyle = '#16141c';
  g.fillRect(-5 + sway * 3, 9, 4, 5);
  g.fillRect(1 - sway * 3, 9, 4, 5);

  g.rotate(lean);

  // Плащ позади: отстаёт от движения и колышется. С мастера — длиннее, цветной и с каймой.
  const long = tier >= 2 ? 1 + (tier - 1) * 0.12 : 1;
  const trail = -f * (3 + run * 9) * long;
  g.fillStyle = c.cape;
  g.beginPath();
  g.moveTo(-7, -6);
  g.quadraticCurveTo(-10 + trail * 0.5, 4, -12 + trail, 12 * long + flutter);
  g.quadraticCurveTo(trail * 0.6, 15 * long - flutter, 12 + trail, 12 * long + flutter * 0.6);
  g.quadraticCurveTo(10 + trail * 0.5, 4, 7, -6);
  g.closePath();
  g.fill();
  if (tier >= 2) { g.strokeStyle = c.trim; g.lineWidth = tier >= 4 ? 1.4 : 1; g.stroke(); }

  // Мантия с волнистым подолом.
  const robe = g.createLinearGradient(0, -6, 0, 13);
  robe.addColorStop(0, c.robe[0]);
  robe.addColorStop(1, c.robe[1]);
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
  // Отделка: у адепта и выше кайма идёт по подолу, у мастера по центру мантии.
  if (tier >= 1) { g.strokeStyle = c.trim; g.lineWidth = tier >= 3 ? 1.6 : 1.1; g.stroke(); }
  if (tier >= 2) { g.fillStyle = c.trim; g.fillRect(-0.8, -4, 1.6, 15); }
  // Пояс и бусины по подолу.
  g.fillStyle = c.trim;
  g.fillRect(-7, 1, 14, 2);
  g.fillStyle = c.bead;
  for (const sx of [-6, 0, 6]) { g.beginPath(); g.arc(sx, 11 + (sx ? hem * 0.5 : 0), 1, 0, TAU); g.fill(); }
  drawRunes(g, [-5, -2.5, 2.5, 5], 7, HERO_AURA.mage, time, tier);
  // Архимаг и выше: наплечная мантия-пелерина.
  if (tier >= 3) {
    g.fillStyle = c.trim;
    g.beginPath(); g.ellipse(0, -4.5, 7.5, 2.6, 0, 0, Math.PI); g.fill();
  }

  // Лицо и белая борода.
  g.fillStyle = '#d5a176';
  g.beginPath(); g.arc(f * 1, -9, 5.6, 0, TAU); g.fill();
  g.fillStyle = tier >= 4 ? '#f4f2ea' : '#c9c6bc';
  g.beginPath();
  g.moveTo(f * 1 - 5, -8);
  g.quadraticCurveTo(f * 1 - 4, 0 + flutter * 0.3, f * 1 + f * 2, 1 + (tier >= 3 ? 2 : 0));
  g.quadraticCurveTo(f * 1 + 5, -2, f * 1 + 5, -8);
  g.closePath(); g.fill();
  g.fillStyle = '#1c1420';
  g.fillRect(f * 3 - 1.25, -10.8, 2.5, 2.6);
  if (tier >= 3) {
    g.fillStyle = '#9fe0ff';
    g.fillRect(f * 3 - 0.5, -10.2, 1, 1);
  }

  // Шляпа: верхушка заламывается назад при беге. С каждой ступенью чуть выше.
  const tall = tier * 1.2;
  const tipX = -f * (3 + run * 7) + Math.sin(time * 3) * 1.2;
  g.fillStyle = c.hat;
  g.beginPath();
  g.ellipse(f * 1, -14, 11 + (tier >= 2 ? 1 : 0), 2.8, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(f * 1 - 7, -13);
  g.quadraticCurveTo(f * 1 - 4, -24 - tall, f * 1 + tipX, -31 - tall);
  g.quadraticCurveTo(f * 1 + 3, -22 - tall, f * 1 + 7, -13);
  g.closePath(); g.fill();
  g.fillStyle = c.band;
  g.fillRect(f * 1 - 6.5, -15.5, 13, 2);
  if (tier >= 2) {
    // Звёзды на шляпе мастера.
    g.fillStyle = c.bead;
    g.beginPath(); g.arc(f * 1 + tipX * 0.25 - 1.5, -19, 1.1, 0, TAU); g.fill();
    g.beginPath(); g.arc(f * 1 + tipX * 0.55 + 1, -25, 0.9, 0, TAU); g.fill();
  }
  g.fillStyle = c.band;
  g.beginPath(); g.arc(f * 1 + tipX * 0.4, -21, 1.3, 0, TAU); g.fill();
  drawCrown(g, f * 1, -15.5, 12, c.band, '#ff6a7a', tier);

  // Посох в руке со стороны взгляда; качается в такт шагу. Навершие меняется по ступеням.
  const staffX = f * 12, staffSway = sway * 1.5;
  const topX = staffX + staffSway, topY = -17;
  g.strokeStyle = c.staff; g.lineWidth = 2.6 + (tier >= 3 ? 0.4 : 0); g.lineCap = 'round';
  g.beginPath(); g.moveTo(staffX - staffSway * 0.3, 13); g.lineTo(topX, -13); g.stroke();
  g.strokeStyle = c.staffTop; g.lineWidth = 1.5;
  if (tier === 0) {
    g.beginPath(); g.arc(topX, -16, 3.5, Math.PI * 0.2, Math.PI * 0.8, true); g.stroke();
  } else if (tier === 1) {
    // Адепт: кольцо вокруг огонька.
    g.beginPath(); g.arc(topX, topY, 4.4, 0, TAU); g.stroke();
  } else {
    // Мастер и выше: лунный серп обнимает огонёк; у легенды — звезда-лучи.
    g.lineWidth = 2;
    g.beginPath(); g.arc(topX, topY, 5.4, Math.PI * 0.15, Math.PI * 0.85, true); g.stroke();
    g.beginPath(); g.moveTo(topX - 5, topY + 2); g.lineTo(topX - 6.5, topY - 3); g.moveTo(topX + 5, topY + 2); g.lineTo(topX + 6.5, topY - 3); g.stroke();
    if (tier >= 4) {
      g.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const a = time * 1.5 + (i / 8) * TAU;
        g.beginPath(); g.moveTo(topX + Math.cos(a) * 4, topY + Math.sin(a) * 4); g.lineTo(topX + Math.cos(a) * 8, topY + Math.sin(a) * 8); g.stroke();
      }
    }
  }
  // Рукав-ручка.
  g.fillStyle = c.sleeve;
  g.beginPath(); g.ellipse(staffX * 0.75, -1, 3.2, 2.4, 0, 0, TAU); g.fill();
  g.fillStyle = HERO_LIGHT.mage;
  g.beginPath(); g.arc(topX, topY, 2.6 + tier * 0.35, 0, TAU); g.fill();
  if (tier >= 1) { g.fillStyle = '#fff4dc'; g.beginPath(); g.arc(topX, topY, 1.1 + tier * 0.2, 0, TAU); g.fill(); }
  drawAuraFront(g, gear, HERO_AURA.mage, time, f * 1 + tipX * 0.6, -31 - tall);
  g.restore();

  // Точка огонька посоха в экранных координатах (с учётом наклона мантии — достаточно приблизительно).
  return { x: x + topX + lean * 17, y: y + bob + topY };
}

/**
 * Стражница: широкая и приземистая. Шлем с конским гребнем, наплечники, большой круглый щит
 * со стороны спины и копьё с золотым огнём на острие. Читается по ширине и кругу щита.
 */
function drawWarden(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose, gear: HeroGear): HeroLight {
  const { walk, run, time, facing: f } = pose;
  const tier = gear.tier;
  const c = WARDEN_TIERS[tier]!;
  const bob = -Math.abs(Math.sin(walk)) * 2 * run + Math.sin(time * 2) * 0.5 * (1 - run);
  const sway = Math.sin(walk) * run;
  const flutter = Math.sin(time * 6) * (0.5 + run * 1.2);
  const lean = f * run * 0.06;

  g.fillStyle = 'rgba(2, 3, 6, 0.55)';
  g.beginPath(); g.ellipse(x, y + 14, 14 - run, 4.2, 0, 0, TAU); g.fill();

  g.save();
  g.translate(x, y + bob);
  drawAuraBehind(g, gear, HERO_AURA.warden, time, run, f);

  // Сапоги: шаг шире и тяжелее, чем у мага.
  g.fillStyle = tier >= 2 ? '#3a3c44' : '#1a1612';
  g.fillRect(-7 + sway * 3.5, 8, 5, 6);
  g.fillRect(2 - sway * 3.5, 8, 5, 6);

  g.rotate(lean);

  // Плащ за спиной: короткий у новичка, с мастера — до земли и с каймой.
  const long = tier >= 2 ? 1.25 + (tier - 2) * 0.12 : 1;
  const trail = -f * (2 + run * 6) * long;
  g.fillStyle = c.cape;
  g.beginPath();
  g.moveTo(-9, -6);
  g.quadraticCurveTo(-10 + trail * 0.5, 2, -10 + trail, 9 * long + flutter);
  g.lineTo(10 + trail, 9 * long - flutter * 0.6);
  g.quadraticCurveTo(10 + trail * 0.5, 2, 9, -6);
  g.closePath(); g.fill();
  if (tier >= 2) { g.strokeStyle = c.trim; g.lineWidth = 1; g.stroke(); }

  // Кольчужная туника: трапеция, расширяется книзу.
  const mail = g.createLinearGradient(0, -6, 0, 10);
  mail.addColorStop(0, c.mail[0]);
  mail.addColorStop(1, c.mail[1]);
  g.fillStyle = mail;
  g.beginPath();
  g.moveTo(-8, -6); g.lineTo(8, -6); g.lineTo(9.5, 9); g.lineTo(-9.5, 9);
  g.closePath(); g.fill();
  if (tier >= 1) { g.strokeStyle = c.trim; g.lineWidth = 0.9; g.stroke(); }
  // Сюрко с гербом и ремень. С мастера на сюрко лунный знак.
  g.fillStyle = c.tabard;
  g.fillRect(-4, -5, 8, 14);
  if (tier >= 2) {
    g.fillStyle = c.trim;
    g.beginPath(); g.arc(0, -0.5, 2.4, 0, TAU); g.arc(0.9, -1, 2, 0, TAU, true); g.fill('evenodd');
  }
  g.fillStyle = c.trim;
  g.fillRect(-9, 2, 18, 2);
  g.fillStyle = '#c8b27a';
  g.fillRect(-1, 2, 2, 2);
  drawRunes(g, [-2, 2], 6.5, HERO_AURA.warden, time, tier);

  // Широкие наплечники — главная деталь силуэта; у высших ступеней крупнее.
  const pw = 5 + (tier >= 2 ? 1 : 0) + (tier >= 4 ? 0.8 : 0);
  g.fillStyle = c.plate;
  g.beginPath(); g.ellipse(-9, -5, pw, 3.4, -0.25, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(9, -5, pw, 3.4, 0.25, 0, TAU); g.fill();
  if (tier >= 1) {
    g.strokeStyle = c.trim; g.lineWidth = 0.9;
    g.beginPath(); g.ellipse(-9, -5, pw, 3.4, -0.25, 0, TAU); g.stroke();
    g.beginPath(); g.ellipse(9, -5, pw, 3.4, 0.25, 0, TAU); g.stroke();
  }
  g.fillStyle = c.shine;
  g.beginPath(); g.ellipse(-10, -6.2, 2.4, 1.2, -0.25, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(8, -6.2, 2.4, 1.2, 0.25, 0, TAU); g.fill();

  // Шлем-салад с прорезью и гребнем, который развевается при беге.
  const crest = -f * (2 + run * 6) + Math.sin(time * 5) * 0.8;
  const plume = 1 + tier * 0.15;
  g.strokeStyle = c.crest; g.lineWidth = 3 + (tier >= 3 ? 0.6 : 0); g.lineCap = 'round';
  g.beginPath();
  g.moveTo(f * 1, -19);
  g.quadraticCurveTo(f * 1 + crest * 0.4 * plume, -24 - tier * 0.6, f * 1 + crest * 1.4 * plume, -18 + run * 2);
  g.stroke();
  g.fillStyle = c.helm;
  g.beginPath();
  g.arc(f * 1, -12, 6.4, Math.PI, 0);
  g.lineTo(f * 1 + 7.2, -8);
  g.lineTo(f * 1 - 7.2, -8);
  g.closePath(); g.fill();
  if (tier >= 1) { g.strokeStyle = c.trim; g.lineWidth = 0.8; g.stroke(); }
  g.fillStyle = c.helmShine;
  g.fillRect(f * 1 - 1, -18.5, 2, 6);
  // Прорезь шлема; у архимага и выше из неё льётся свет.
  g.fillStyle = '#0b0d14';
  g.fillRect(f * 2 - 4, -12.5, 8, 2.6);
  if (tier >= 3) {
    g.fillStyle = '#bfe8ff';
    g.fillRect(f * 3 - 1.5, -11.7, 3, 1);
  }
  g.fillStyle = '#c7ab90';
  g.fillRect(f * 1 - 3.5, -8, 7, 2.5);
  // Крылья на шлеме с мастера.
  if (tier >= 2) {
    g.fillStyle = c.trim;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(f * 1 + side * 6, -12);
      g.quadraticCurveTo(f * 1 + side * 11, -16, f * 1 + side * 10, -20 - (tier >= 4 ? 2 : 0));
      g.quadraticCurveTo(f * 1 + side * 8, -15, f * 1 + side * 5.5, -14);
      g.closePath(); g.fill();
    }
  }
  drawCrown(g, f * 1, -17.6, 10, c.trim, '#9fd8ff', tier);

  let tipX: number, tipY: number;
  const wx = f * 13, wSway = sway * 1.2;
  if (tier === 0) {
    // Копьё со стороны взгляда: длинное древко, наконечник с огнём.
    g.strokeStyle = '#4a3220'; g.lineWidth = 2.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(wx - wSway * 0.3, 13); g.lineTo(wx + wSway, -20); g.stroke();
    g.fillStyle = '#b8c0c8';
    g.beginPath();
    g.moveTo(wx + wSway - 2.4, -19);
    g.lineTo(wx + wSway, -26);
    g.lineTo(wx + wSway + 2.4, -19);
    g.closePath(); g.fill();
    tipX = wx + wSway; tipY = -24;
  } else {
    // Лунный клинок: изогнутое лезвие серпом, с каждой ступенью длиннее и ярче.
    const len = 22 + tier * 2.5;
    const hx = f * 11, hy = 1;
    tipX = wx + wSway + f * 1; tipY = hy - len;
    g.strokeStyle = '#3a2a22'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(hx, hy + 4); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = c.trim;
    g.fillRect(hx - 3.5, hy - 1.4, 7, 1.8);
    // Широкий серп: внешняя кромка выгнута вперёд, внутренняя — почти прямая.
    const belly = 8 + tier * 0.8;
    g.fillStyle = c.blade;
    g.beginPath();
    g.moveTo(hx - f * 2.2, hy - 1);
    g.quadraticCurveTo(hx + f * belly, hy - len * 0.5, tipX, tipY);
    g.quadraticCurveTo(hx + f * 1.5, hy - len * 0.45, hx + f * 2.2, hy - 1);
    g.closePath(); g.fill();
    g.fillStyle = c.mail[1];
    g.beginPath();
    g.moveTo(hx + f * 0.6, hy - 3);
    g.quadraticCurveTo(hx + f * 2.6, hy - len * 0.45, tipX - f * 0.6, tipY + 3);
    g.lineTo(hx + f * 1.4, hy - 3);
    g.closePath(); g.fill();
    // Сияющая кромка.
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(${HERO_AURA.warden}, ${0.4 + tier * 0.12})`;
    g.lineWidth = 1.2 + tier * 0.35;
    g.beginPath(); g.moveTo(hx - f * 2.2, hy - 1); g.quadraticCurveTo(hx + f * belly, hy - len * 0.5, tipX, tipY); g.stroke();
    g.restore();
    tipY += 2;
  }
  g.fillStyle = c.mail[0];
  g.beginPath(); g.ellipse(wx * 0.8, -1, 3, 2.4, 0, 0, TAU); g.fill();
  g.fillStyle = HERO_LIGHT.warden;
  g.beginPath(); g.arc(tipX, tipY, 2.2 + tier * 0.25, 0, TAU); g.fill();

  // Круглый щит на другой руке — крупный, перекрывает бок фигуры.
  const shieldX = -f * 9, shieldY = 1 + sway * 0.6;
  const sr = 7.4 + (tier >= 3 ? 0.8 : 0);
  g.fillStyle = '#1b1d24';
  g.beginPath(); g.arc(shieldX, shieldY, sr + 1.2, 0, TAU); g.fill();
  g.fillStyle = tier >= 4 ? '#f4ecd8' : tier >= 2 ? c.tabard : '#3c2a22';
  g.beginPath(); g.arc(shieldX, shieldY, sr, 0, TAU); g.fill();
  g.strokeStyle = c.trim; g.lineWidth = 1.3 + (tier >= 2 ? 0.4 : 0);
  g.beginPath(); g.arc(shieldX, shieldY, sr, 0, TAU); g.stroke();
  if (tier >= 2) {
    // Лунный герб вместо креста.
    g.fillStyle = c.trim;
    g.beginPath(); g.arc(shieldX, shieldY, 4, 0, TAU); g.arc(shieldX + 1.6, shieldY - 1, 3.4, 0, TAU, true); g.fill('evenodd');
  } else {
    g.beginPath(); g.moveTo(shieldX - 7, shieldY); g.lineTo(shieldX + 7, shieldY); g.moveTo(shieldX, shieldY - 7); g.lineTo(shieldX, shieldY + 7); g.stroke();
    g.fillStyle = '#c8b27a';
    g.beginPath(); g.arc(shieldX, shieldY, 2, 0, TAU); g.fill();
  }
  if (tier >= 3) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(${HERO_AURA.warden}, 0.5)`; g.lineWidth = 1.5;
    g.beginPath(); g.arc(shieldX, shieldY, sr + 1.6, 0, TAU); g.stroke();
    g.restore();
  }
  drawAuraFront(g, gear, HERO_AURA.warden, time, f * 1, -22 - tier * 0.6);
  g.restore();

  return { x: x + tipX + lean * 24, y: y + bob + tipY, color: HERO_LIGHT.warden };
}

/**
 * Провидица: узкая и высокая. Остроконечный капюшон без полей, глаз-знак на лбу,
 * длинные ленты за спиной и фонарь на цепочке в вытянутой руке. Не бежит, а скользит:
 * подол парит над землёй, ног не видно.
 */
function drawSeer(g: CanvasRenderingContext2D, x: number, y: number, pose: HeroPose, gear: HeroGear): HeroLight {
  const { walk, run, time, facing: f } = pose;
  const tier = gear.tier;
  const c = SEER_TIERS[tier]!;
  const hover = Math.sin(time * 2.4) * 1.2 - run * 1.5 - tier * 0.4;
  const sway = Math.sin(walk) * run;
  const flutter = Math.sin(time * 5) * (0.8 + run * 1.6);
  const lean = f * run * 0.12;

  // Тень меньше и бледнее: Провидица едва касается земли.
  g.fillStyle = 'rgba(2, 3, 6, 0.4)';
  g.beginPath(); g.ellipse(x, y + 15, 9 - run, 3, 0, 0, TAU); g.fill();

  g.save();
  g.translate(x, y + hover);
  drawAuraBehind(g, gear, HERO_AURA.seer, time, run, f);
  g.rotate(lean);

  // Ленты тянутся назад и вьются; с каждой ступенью их больше и они длиннее.
  const trail = -f * (6 + run * 12) * (1 + tier * 0.08);
  g.lineCap = 'round';
  const ribbons = c.ribbons;
  for (let i = 0; i < ribbons.length; i++) {
    const dy = (i - (ribbons.length - 1) / 2) * 3;
    g.strokeStyle = ribbons[i]!; g.lineWidth = 1.8;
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
  robe.addColorStop(0, c.robe[0]);
  robe.addColorStop(1, c.robe[1]);
  g.fillStyle = robe;
  const hem = Math.sin(time * 4 + walk) * 1.5 + sway * 0.8;
  const wide = tier >= 3 ? 1.5 : 0;
  g.beginPath();
  g.moveTo(-4.5, -9);
  g.lineTo(4.5, -9);
  g.quadraticCurveTo(7 + wide, 2, 7 + wide - trail * 0.12, 13 + hem);
  g.lineTo(2, 11 - hem);
  g.lineTo(0, 15 + hem);
  g.lineTo(-2, 11 - hem);
  g.lineTo(-7 - wide - trail * 0.12, 13 - hem);
  g.quadraticCurveTo(-7 - wide, 2, -4.5, -9);
  g.fill();
  if (tier >= 1) { g.strokeStyle = c.rim; g.lineWidth = 0.8; g.stroke(); }
  // Кант по центру.
  g.strokeStyle = c.stripe; g.lineWidth = 1 + (tier >= 2 ? 0.4 : 0);
  g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 12 + hem * 0.5); g.stroke();
  // Звёздная ткань у мастера и выше.
  if (tier >= 2) {
    g.fillStyle = c.rim;
    for (const [sx, sy] of [[-3.5, 2], [3, 5], [-2.5, 8.5], [4, 0]] as const) g.fillRect(sx - 0.5, sy - 0.5, 1, 1);
  }
  drawRunes(g, [-3.6, 3.6], 9, HERO_AURA.seer, time, tier);

  // Высокий острый капюшон, кончик чуть заваливается назад.
  const tall = tier * 1;
  const tip = -f * (1.5 + run * 3);
  g.fillStyle = c.hood;
  g.beginPath();
  g.moveTo(-6.5, -6);
  g.quadraticCurveTo(-7, -16 - tall * 0.5, tip, -27 - tall);
  g.quadraticCurveTo(7, -16 - tall * 0.5, 6.5, -6);
  g.closePath(); g.fill();
  // Бледная кайма капюшона: острый силуэт не тонет в тёмной земле.
  g.strokeStyle = c.rim; g.lineWidth = 0.9 + (tier >= 2 ? 0.4 : 0);
  g.stroke();
  // Тёмный провал лица и два бледных глаза.
  g.fillStyle = '#07080d';
  g.beginPath(); g.ellipse(f * 1.4, -11, 3.6, 4.2, 0, 0, TAU); g.fill();
  g.fillStyle = tier >= 3 ? '#ffffff' : '#cfe9e4';
  g.fillRect(f * 1.4 - 2.2 + f * 0.6, -12, 1.4, 1.2);
  g.fillRect(f * 1.4 + 0.8 + f * 0.6, -12, 1.4, 1.2);
  // Знак третьего глаза на капюшоне; у мастера и выше он крупнее и светится.
  g.fillStyle = HERO_LIGHT.seer;
  g.beginPath(); g.ellipse(f * 1.2, -17.5, 1.8 + (tier >= 2 ? 0.8 : 0), 0.9 + (tier >= 2 ? 0.4 : 0), 0, 0, TAU); g.fill();
  drawCrown(g, f * 1.2, -15.6, 9, '#ffd890', HERO_LIGHT.seer, tier);

  // Рука вытянута вперёд; у новичка фонарь на цепочке, с адепта — парящая сфера.
  const handX = f * 9, handY = -3;
  g.fillStyle = c.arm;
  g.beginPath(); g.ellipse(f * 6, -3, 4, 2.2, 0, 0, TAU); g.fill();
  const swing = Math.sin(time * 3 + walk * 0.5) * 0.25 - f * run * 0.35;
  const lx = handX + Math.sin(swing) * 7 + f * 3, ly = handY + Math.cos(swing) * 7;
  let lightX = lx, lightY = ly + 1.5;
  if (tier === 0) {
    g.strokeStyle = '#7d7a70'; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(handX, handY); g.lineTo(lx, ly - 2); g.stroke();
    g.fillStyle = '#2b2a26';
    g.fillRect(lx - 2.6, ly - 2.4, 5.2, 1.4);
    g.fillRect(lx - 2.6, ly + 4, 5.2, 1.4);
    g.fillStyle = HERO_LIGHT.seer;
    g.fillRect(lx - 2, ly - 1, 4, 5);
  } else {
    // Сфера парит над ладонью и мерцает; с мастера её опоясывает кольцо, с архимага — спутники.
    const ox = handX + f * 2, oy = handY - 4 + Math.sin(time * 2.6) * 1.2;
    const r = 2.8 + tier * 0.7;
    lightY = oy;
    const orb = g.createRadialGradient(ox - r * 0.3, oy - r * 0.3, 0.5, ox, oy, r);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.45, HERO_LIGHT.seer);
    orb.addColorStop(1, tier >= 3 ? '#4a3aa0' : '#2f6a70');
    g.fillStyle = orb;
    g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.fill();
    if (tier >= 2) {
      g.strokeStyle = c.rim; g.lineWidth = 0.8;
      g.beginPath(); g.ellipse(ox, oy, r + 2.5, (r + 2.5) * 0.35, Math.sin(time) * 0.3, 0, TAU); g.stroke();
    }
    if (tier >= 3) {
      g.fillStyle = tier >= 4 ? '#ffe8a8' : '#c0a0ff';
      for (let i = 0; i < tier - 1; i++) {
        const a = time * 2.2 + (i / (tier - 1)) * TAU;
        g.beginPath(); g.arc(ox + Math.cos(a) * (r + 3), oy + Math.sin(a) * (r + 3) * 0.4, 1.1, 0, TAU); g.fill();
      }
    }
    lightX = ox;
  }
  drawAuraFront(g, gear, HERO_AURA.seer, time, tip, -27 - tall);
  g.restore();

  return { x: x + lightX + lean * 4, y: y + hover + lightY, color: HERO_LIGHT.seer };
}
