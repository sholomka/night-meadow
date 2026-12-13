/**
 * Ступени облика героя: чем выше уровень героя в лагере, тем богаче его вид.
 * Чистые функции выбора ступени и «разгорания» в забеге + общие украшения (аура, искры, руны,
 * шлейф, корона, нимб, знаки эволюций), которые одинаково читаются у всех трёх героев.
 * Рендер только читает состояние; случайности нет — искры считаются от времени.
 */
import { hasLunarEvolution } from '../core/systems/evolution';
import { hasSolarEvolution } from '../core/systems/fire-ring';
import type { GameState } from '../core/types';

const TAU = Math.PI * 2;

export type HeroTierId = 'apprentice' | 'adept' | 'master' | 'archmage' | 'legend';

export interface HeroTier {
  /** 0 — ученик … 4 — легенда. */
  index: number;
  id: HeroTierId;
  /** Название для игрока. */
  name: string;
  /** С какого уровня героя начинается ступень. */
  minRank: number;
}

/** Ступени по уровню героя: 1–2, 3–5, 6–8, 9–11, 12. */
export const HERO_TIERS: readonly HeroTier[] = [
  { index: 0, id: 'apprentice', name: 'Apprentice', minRank: 1 },
  { index: 1, id: 'adept', name: 'Adept', minRank: 3 },
  { index: 2, id: 'master', name: 'Master', minRank: 6 },
  { index: 3, id: 'archmage', name: 'Archmage', minRank: 9 },
  { index: 4, id: 'legend', name: 'Legend', minRank: 12 },
];

/** Ступень облика для уровня героя; мусор и отсутствие уровня — ученик. */
export function heroTier(rank: unknown): HeroTier {
  const r = typeof rank === 'number' && Number.isFinite(rank) ? rank : 1;
  let tier = HERO_TIERS[0]!;
  for (const t of HERO_TIERS) if (r >= t.minRank) tier = t;
  return tier;
}

/** Следующая ступень после текущей; null — уже легенда. */
export function nextHeroTier(rank: unknown): HeroTier | null {
  return HERO_TIERS[heroTier(rank).index + 1] ?? null;
}

/** Новая ступень, если рост уровня героя её открыл; иначе null. */
export function tierReached(rankBefore: unknown, rankAfter: unknown): HeroTier | null {
  const after = heroTier(rankAfter);
  return after.index > heroTier(rankBefore).index ? after : null;
}

/** Надпись момента апгрейда: «New look: Adept». */
export function newLookText(tier: HeroTier): string {
  return `New look: ${tier.name}`;
}

/** Что рендер знает об облике героя в кадре. */
export interface HeroGear {
  /** Индекс ступени облика 0–4. */
  tier: number;
  /** Разгорание в забеге: 0 — только начал, 1 — сильно прокачан. */
  power: number;
  /** Эволюции Lunar Crescent и Solar Crown — особые знаки над героем. */
  lunar: boolean;
  solar: boolean;
}

export const BASE_GEAR: HeroGear = { tier: 0, power: 0, lunar: false, solar: false };

/** Сколько уровней забега или взятых улучшений нужно для полного разгорания. */
export const RUN_POWER_FULL = 20;

/** Разгорание по уровню забега и числу взятых улучшений (берётся большее). */
export function runPower(level: number, picks: number): number {
  const steps = Math.max(0, (Number.isFinite(level) ? level : 1) - 1, Number.isFinite(picks) ? picks : 0);
  return Math.min(1, steps / RUN_POWER_FULL);
}

/**
 * Уровни забега, на которых облик поднимается ещё на ступень сверх стартовой из лагеря.
 * Так герой заметно меняется прямо в забеге, а лагерь задаёт, с какого облика он начинает.
 */
export const RUN_TIER_LEVELS: readonly number[] = [3, 5, 7, 9];

/** Сколько ступеней облика добавил уровень забега. */
export function runTierBonus(level: number): number {
  const l = Number.isFinite(level) ? level : 1;
  return RUN_TIER_LEVELS.filter(threshold => l >= threshold).length;
}

/** Больше рун на орбите не рисуем: дальше рост виден по ступеням и размеру. */
export const MAX_RUN_ORBS = 14;

/** Руны на орбите вокруг героя: по одной за каждый полученный в забеге уровень. */
export function runOrbs(level: number): number {
  const l = Number.isFinite(level) ? Math.floor(level) : 1;
  return Math.max(0, Math.min(MAX_RUN_ORBS, l - 1));
}

/** Размер героя: ступень облика и каждый уровень забега делают его чуть крупнее. Хитбокс не меняется. */
export function heroScale(tier: number, level: number): number {
  const steps = Math.min(16, Math.max(0, (Number.isFinite(level) ? level : 1) - 1));
  return 1 + 0.04 * Math.max(0, tier) + 0.012 * steps;
}

/** Ступень облика в забеге: стартовая из лагеря плюс прибавка за уровень забега, не выше легенды. */
export function runTier(rank: unknown, level: number): HeroTier {
  return HERO_TIERS[Math.min(HERO_TIERS.length - 1, heroTier(rank).index + runTierBonus(level))]!;
}

/** Облик героя для текущего забега: ступень (лагерь + уровень забега) и разгорание по прокачке. */
export function heroGear(state: GameState): HeroGear {
  const picks = Object.values(state.upgradeLevels).reduce<number>((sum, n) => sum + (n ?? 0), 0);
  return {
    tier: runTier(state.heroRank, state.player.level).index,
    power: runPower(state.player.level, picks),
    lunar: hasLunarEvolution(state),
    solar: hasSolarEvolution(state),
  };
}

// ——— Общие украшения. Координаты — в системе героя (центр тела в 0,0; ноги около y = 13). ———

/** Сила свечения у ног: ступень даёт основу, прокачка в забеге добавляет. */
export function auraStrength(gear: HeroGear): number {
  return Math.min(1.4, [0, 0.35, 0.55, 0.75, 1][gear.tier]! + gear.power * 0.6 + (gear.lunar || gear.solar ? 0.25 : 0));
}

/** Число искр вокруг героя. */
export function moteCount(gear: HeroGear): number {
  return [0, 2, 4, 6, 9][gear.tier]! + Math.round(gear.power * 6) + (gear.lunar ? 3 : 0) + (gear.solar ? 3 : 0);
}

function rgba(rgb: string, a: number): string {
  return `rgba(${rgb}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

/** Свечение и руны у ног; рисуется до тела героя. */
export function drawAuraBehind(g: CanvasRenderingContext2D, gear: HeroGear, rgb: string, time: number, run: number, facing: 1 | -1): void {
  const k = auraStrength(gear);
  if (k <= 0) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const pulse = 1 + Math.sin(time * 3) * 0.08;
  const r = (14 + k * 8) * pulse;
  const glow = g.createRadialGradient(0, 13, 0, 0, 13, r);
  glow.addColorStop(0, rgba(rgb, 0.5 * k));
  glow.addColorStop(1, rgba(rgb, 0));
  g.fillStyle = glow;
  g.beginPath(); g.ellipse(0, 13, r, r * 0.38, 0, 0, TAU); g.fill();

  // Мастер и выше: светящийся круг под ногами; архимаг и выше — с вращающимися рунами.
  if (gear.tier >= 2) {
    g.strokeStyle = rgba(rgb, 0.35 + 0.3 * Math.min(1, k));
    g.lineWidth = 1;
    g.beginPath(); g.ellipse(0, 13, 15, 5, 0, 0, TAU); g.stroke();
  }
  if (gear.tier >= 3) {
    const marks = gear.tier >= 4 ? 8 : 6;
    g.fillStyle = rgba(rgb, 0.8);
    for (let i = 0; i < marks; i++) {
      const a = time * 0.8 + (i / marks) * TAU;
      const mx = Math.cos(a) * 15, my = 13 + Math.sin(a) * 5;
      g.fillRect(mx - 1, my - 1.4, 2, 2.8);
    }
  }
  // Шлейф при беге у высших ступеней: призрачные следы позади.
  if (gear.tier >= 3 && run > 0.25) {
    for (let i = 1; i <= 4; i++) {
      g.fillStyle = rgba(rgb, (0.22 - i * 0.045) * run * (gear.tier >= 4 ? 1.4 : 1));
      g.beginPath(); g.ellipse(-facing * i * 6, 2 + i, 7 - i, 11 - i * 1.5, 0, 0, TAU); g.fill();
    }
  }
  g.restore();
}

/**
 * Искры, нимб, корона и знаки эволюций; рисуется поверх тела.
 * `headX`, `headY` — макушка (верх шляпы, шлема или капюшона).
 */
export function drawAuraFront(
  g: CanvasRenderingContext2D, gear: HeroGear, rgb: string, time: number, headX: number, headY: number,
): void {
  const motes = moteCount(gear);
  const halo = gear.tier >= 4;
  if (!motes && !halo && !gear.lunar && !gear.solar) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  // Искры поднимаются от земли и гаснут; положение зависит только от времени.
  for (let i = 0; i < motes; i++) {
    const phase = (time * (0.45 + (i % 3) * 0.12) + i * 0.618) % 1;
    const mx = Math.sin(i * 12.9898) * 13 + Math.sin(time * 2 + i) * 2.2;
    const my = 12 - phase * 38;
    g.fillStyle = rgba(rgb, Math.sin(phase * Math.PI) * 0.95);
    const s = i % 4 === 0 ? 2.2 : 1.4;
    g.fillRect(mx - s / 2, my - s / 2, s, s);
  }
  // Солнечная корона: лучи за головой.
  if (gear.solar) {
    g.strokeStyle = 'rgba(255, 190, 90, 0.75)';
    g.lineWidth = 1.4;
    const cx = headX, cy = headY + 8;
    for (let i = 0; i < 10; i++) {
      const a = time * 0.6 + (i / 10) * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8);
      g.lineTo(cx + Math.cos(a) * (13 + (i % 2) * 3), cy + Math.sin(a) * (13 + (i % 2) * 3));
      g.stroke();
    }
  }
  // Нимб легенды.
  if (halo) {
    const hy = headY - 5 + Math.sin(time * 2) * 0.8;
    g.strokeStyle = 'rgba(255, 236, 170, 0.95)';
    g.lineWidth = 1.8;
    g.beginPath(); g.ellipse(headX, hy, 7.5, 2.4, 0, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255, 220, 140, 0.35)';
    g.lineWidth = 4;
    g.stroke();
  }
  // Лунный серп кружит над героем.
  if (gear.lunar) {
    const a = time * 1.6;
    const cx = headX + Math.cos(a) * 12, cy = headY - 2 + Math.sin(a) * 4;
    g.fillStyle = 'rgba(190, 230, 255, 0.9)';
    g.beginPath();
    g.arc(cx, cy, 4, 0, TAU);
    g.arc(cx + 1.8, cy - 1, 3.4, 0, TAU, true);
    g.fill('evenodd');
  }
  g.restore();
}

/** Корона из зубцов по линии `y` шириной `w` (архимаг и выше). */
export function drawCrown(g: CanvasRenderingContext2D, x: number, y: number, w: number, color: string, gem: string, tier: number): void {
  if (tier < 3) return;
  const spikes = tier >= 4 ? 5 : 3;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  for (let i = 0; i <= spikes * 2; i++) {
    const px = x - w / 2 + (w * i) / (spikes * 2);
    g.lineTo(px, i % 2 ? y - (tier >= 4 ? 5 : 4) : y - 1.5);
  }
  g.lineTo(x + w / 2, y + 1.6);
  g.lineTo(x - w / 2, y + 1.6);
  g.closePath(); g.fill();
  g.fillStyle = gem;
  g.beginPath(); g.arc(x, y - 0.4, 1.1, 0, TAU); g.fill();
}

/** Светящиеся руны на одежде (мастер и выше): короткие штрихи вдоль линии. */
export function drawRunes(g: CanvasRenderingContext2D, xs: number[], y: number, rgb: string, time: number, tier: number): void {
  if (tier < 2) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < xs.length; i++) {
    const a = 0.55 + 0.35 * Math.sin(time * 3 + i * 1.7);
    g.strokeStyle = rgba(rgb, a);
    g.lineWidth = 0.9;
    const rx = xs[i]!;
    g.beginPath();
    if (i % 2) { g.moveTo(rx - 1.2, y - 1.5); g.lineTo(rx + 1.2, y + 1.5); g.moveTo(rx + 1.2, y - 1.5); g.lineTo(rx - 1.2, y + 1.5); }
    else { g.moveTo(rx, y - 1.8); g.lineTo(rx, y + 1.8); g.moveTo(rx - 1.3, y - 0.4); g.lineTo(rx + 1.3, y - 0.4); }
    g.stroke();
  }
  g.restore();
}
