/**
 * Карта мира на стартовом экране: четыре региона и тропа из двенадцати уровней.
 * Верхняя часть файла — чистые функции (раскладка, состояние узлов, карточка уровня),
 * их проверяют юнит-тесты. Нижняя часть — отрисовка в DOM: SVG-фон и кнопки-узлы поверх.
 */
import { CHAPTERS, HEROES, type ChapterId, type HeroId } from '../core/campaign';
import { drawHero } from '../render/hero';
import { classicDawnGoal } from '../core/systems/endless';
import {
  LEVELS, currentLevel, getLevel, isLevelUnlocked, totalStars,
  type LevelId, type LevelProgress, type Stage,
} from '../core/levels';
import { chapterName, chapterNumber, goalLabel, stageLabel, stageNumber, starString } from './level-text';
import { clearedCount, isDawn, nodeBadge, type JourneyPlan, type NodeBadge, type RegionState } from './map-journey';

// ===== Модель =====

export type MapOrientation = 'wide' | 'tall';
export type NodeStatus = 'cleared' | 'open' | 'locked';

export interface Point { x: number; y: number }
export interface RegionRect { id: ChapterId; x: number; y: number; w: number; h: number }
export interface MapLayout {
  width: number;
  height: number;
  regions: RegionRect[];
  /** Точки узлов одной страницы в порядке LEVELS. */
  nodes: Point[];
}

export interface MapNodeView extends Point {
  id: LevelId;
  chapterId: ChapterId;
  stage: Stage;
  boss: boolean;
  status: NodeStatus;
  stars: number;
  /** Здесь стоит фигурка героя: следующий непройденный уровень (или последний). */
  current: boolean;
  selected: boolean;
  /** Флаг, костёр или трофей над пройденным узлом. */
  badge: NodeBadge | null;
}

export interface RegionView extends RegionRect {
  name: string;
  stars: number;
  maxStars: number;
  unlocked: boolean;
  /** Скрыт туманом, открыт или освобождён. */
  state: RegionState;
}

export interface LevelCardView {
  id: LevelId;
  /** «Chapter 2 · Marsh — Stage 4 of 24». */
  place: string;
  name: string;
  goal: string;
  best: number;
  bestLabel: string;
  locked: boolean;
  playLabel: string;
}

const WIDE = { width: 1000, height: 380 };
const TALL = { width: 400, height: 640 };
const PER_REGION = 3;
const PAGE_SIZE = CHAPTERS.length * PER_REGION;
const pageStart = (id: LevelId) => getLevel(id).stage > PER_REGION ? PAGE_SIZE : 0;

/**
 * Раскладка карты. Широкая: регионы столбцами слева направо, тропа волной.
 * Высокая (телефон): регионы строками сверху вниз, тропа змейкой.
 */
export function mapLayout(orientation: MapOrientation): MapLayout {
  if (orientation === 'wide') {
    const { width, height } = WIDE;
    const colW = width / CHAPTERS.length;
    return {
      width, height,
      regions: CHAPTERS.map((c, i) => ({ id: c.id, x: i * colW, y: 0, w: colW, h: height })),
      nodes: Array.from({ length: PAGE_SIZE }, (_, k) => ({
        x: Math.round(45 + k * (910 / (PAGE_SIZE - 1))),
        y: Math.round(215 + 95 * Math.sin(k * 1.15 + 0.4)),
      })),
    };
  }
  const { width, height } = TALL;
  const rowH = height / CHAPTERS.length;
  return {
    width, height,
    regions: CHAPTERS.map((c, i) => ({ id: c.id, x: 0, y: i * rowH, w: width, h: rowH })),
    nodes: Array.from({ length: PAGE_SIZE }, (_, k) => {
      const row = Math.floor(k / PER_REGION);
      const s = k % PER_REGION;
      return {
        x: row % 2 === 0 ? 75 + 125 * s : 325 - 125 * s,
        y: Math.round(row * rowH + rowH / 2 + 22 + (s === 1 ? -30 : 8)),
      };
    }),
  };
}

/** Какой узел выделить: запрошенный, если он открыт, иначе текущий уровень. */
export function selectNode(progress: LevelProgress, wanted: LevelId | null | undefined): LevelId {
  if (wanted && LEVELS.some(l => l.id === wanted) && isLevelUnlocked(progress, wanted)) return wanted;
  return currentLevel(progress);
}

export function mapNodes(progress: LevelProgress, selected: LevelId, layout: MapLayout): MapNodeView[] {
  const current = currentLevel(progress);
  const start = pageStart(selected);
  return LEVELS.slice(start, start + PAGE_SIZE).map((l, k) => {
    const stars = progress.stars[l.id] ?? 0;
    const status: NodeStatus = stars ? 'cleared' : isLevelUnlocked(progress, l.id) ? 'open' : 'locked';
    return {
      id: l.id, chapterId: l.chapterId, stage: l.stage, boss: l.goal.type === 'boss',
      status, stars, current: l.id === current, selected: l.id === selected, badge: nodeBadge(progress, start + k),
      ...layout.nodes[k]!,
    };
  });
}

export function regionViews(progress: LevelProgress, layout: MapLayout, selected = currentLevel(progress)): RegionView[] {
  const start = pageStart(selected);
  const cleared = clearedCount(progress);
  return layout.regions.map((r, i) => {
    const first = start + i * PER_REGION;
    const levels = LEVELS.slice(first, first + PER_REGION);
    return {
      ...r,
      name: chapterName(r.id),
      stars: levels.reduce((sum, l) => sum + (progress.stars[l.id] ?? 0), 0),
      maxStars: levels.length * 3,
      unlocked: isLevelUnlocked(progress, levels[0]!.id),
      state: cleared < first ? 'hidden' : cleared < first + PER_REGION ? 'open' : 'freed',
    };
  });
}

/** Общий счёт звёзд для шапки карты. */
export function starTotal(progress: LevelProgress): { stars: number; max: number } {
  return { stars: totalStars(progress), max: LEVELS.length * 3 };
}

export function levelCard(progress: LevelProgress, id: LevelId): LevelCardView {
  const level = getLevel(id);
  const best = progress.stars[id] ?? 0;
  return {
    id,
    place: level.stage > PER_REGION
      ? `Eclipse · ${chapterName(level.chapterId)} — ${stageLabel(id)}`
      : `Chapter ${chapterNumber(level.chapterId)} · ${chapterName(level.chapterId)} — ${stageLabel(id)}`,
    name: level.name,
    goal: goalLabel(classicDawnGoal(id) ?? level.goal),
    best,
    bestLabel: best ? `Best: ${starString(best)}` : 'Not cleared yet',
    locked: !isLevelUnlocked(progress, id),
    playLabel: best ? 'Replay' : 'Play',
  };
}

/** Тропа через точки: сглаженная кривая Катмулла — Рома в виде SVG-пути. */
export function trailPath(points: readonly Point[]): string {
  if (!points.length) return '';
  let d = `M${points[0]!.x} ${points[0]!.y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${r1(c1.x)} ${r1(c1.y)} ${r1(c2.x)} ${r1(c2.y)} ${p2.x} ${p2.y}`;
  }
  return d;
}
const r1 = (n: number) => Math.round(n * 10) / 10;

// ===== Отрисовка =====

/** Палитра регионов на карте: земля сверху и снизу, цвет декора. */
const REGION_ART: Record<ChapterId, { top: string; bottom: string; deco: string; accent: string }> = {
  meadow: { top: '#1f3b26', bottom: '#0e1d14', deco: '#2f5a37', accent: '#9fd59b' },
  marsh: { top: '#1a3433', bottom: '#0c1a1b', deco: '#2d5552', accent: '#7fc79a' },
  ruins: { top: '#332d2a', bottom: '#171413', deco: '#4d4540', accent: '#c8b49a' },
  peaks: { top: '#2e3d54', bottom: '#141c2a', deco: '#5a6f8e', accent: '#dcecff' },
};

/** Декор региона: деревья, камыш, колонны или горы в фиксированных долях прямоугольника. */
function regionDeco(r: RegionRect): string {
  const art = REGION_ART[r.id];
  const at = (fx: number, fy: number) => ({ x: r1(r.x + fx * r.w), y: r1(r.y + fy * r.h) });
  const spots = [[0.12, 0.22], [0.82, 0.18], [0.5, 0.1], [0.2, 0.86], [0.78, 0.88], [0.92, 0.55], [0.06, 0.55], [0.55, 0.92]];
  let out = '';
  for (const [i, [fx, fy]] of spots.entries()) {
    const { x, y } = at(fx!, fy!);
    const s = 0.8 + (i % 3) * 0.25;
    if (r.id === 'meadow') {
      out += `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-2" y="2" width="4" height="10" fill="#1b130c"/>`
        + `<circle cy="-4" r="11" fill="${art.deco}"/><circle cx="-6" cy="0" r="7" fill="${art.deco}"/>`
        + `<circle cx="3" cy="-8" r="2" fill="#e8d9a0" opacity=".5"/></g>`;
    } else if (r.id === 'marsh') {
      out += `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="20" ry="6" fill="#0b1416" opacity=".8"/>`
        + `<path d="M-8 0V-16M-3 0V-22M3 0V-14M8 0V-19" stroke="${art.deco}" stroke-width="2"/>`
        + `<ellipse cx="14" cy="-14" rx="16" ry="4" fill="#cfe" opacity=".07"/></g>`;
    } else if (r.id === 'ruins') {
      out += `<g transform="translate(${x} ${y}) scale(${s})" fill="${art.deco}">`
        + (i % 2 ? '<rect x="-5" y="-22" width="10" height="24"/><rect x="-8" y="-25" width="16" height="4"/>'
          : '<path d="M-14 2V-12A14 14 0 0 1 14 -12V2H8V-10A8 8 0 0 0 -8 -10V2Z"/>')
        + '</g>';
    } else {
      out += `<g transform="translate(${x} ${y}) scale(${s * 1.2})"><path d="M-22 8L0 -22L22 8Z" fill="${art.deco}"/>`
        + `<path d="M-7 -12L0 -22L7 -12L3 -14L0 -11L-3 -14Z" fill="#eef6ff"/></g>`;
    }
  }
  if (r.id === 'peaks') {
    for (let i = 0; i < 18; i++) {
      const p = at(((i * 37) % 100) / 100, ((i * 61) % 100) / 100);
      out += `<circle cx="${p.x}" cy="${p.y}" r="1.4" fill="#fff" opacity=".35"/>`;
    }
  }
  return out;
}

/** Позиции облаков тумана в долях региона: (x, y, размер, смещение при рассеивании). */
const FOG_PUFFS: readonly (readonly [number, number, number, number])[] = [
  [0.2, 0.3, 1.1, -1], [0.55, 0.2, 1.3, 1], [0.85, 0.35, 1, 1], [0.15, 0.75, 1.2, -1], [0.5, 0.65, 1.4, 1], [0.82, 0.8, 1.1, -1],
];
/** Огни освобождённого региона: тёплые фонари в долях региона. */
const LAMPS: readonly (readonly [number, number])[] = [[0.1, 0.4], [0.32, 0.14], [0.68, 0.16], [0.9, 0.42], [0.3, 0.9], [0.7, 0.9]];

/** Туман над регионом: тёмная дымка и облака, при рассеивании плывут в стороны и тают. */
function fogGroup(r: RegionRect, clearing: boolean): string {
  const puffs = FOG_PUFFS.map(([fx, fy, k, dir]) => {
    const rx = r1(Math.min(r.w, r.h * 2.2) * 0.22 * k);
    return `<ellipse class="wm-puff" cx="${r1(r.x + fx * r.w)}" cy="${r1(r.y + fy * r.h)}" rx="${rx}" ry="${r1(rx * 0.5)}" `
      + `fill="url(#wm-puff)" style="--dx:${dir * 40}px"/>`;
  }).join('');
  return `<g class="wm-fog${clearing ? ' clearing' : ''}" data-region="${r.id}">`
    + `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#070a14" opacity=".8"/>${puffs}</g>`;
}

/** Свет освобождённой земли: тёплая заливка цвета региона и фонари. */
function freedGroup(r: RegionRect, lighting: boolean): string {
  const art = REGION_ART[r.id];
  const lamps = LAMPS.map(([fx, fy]) => {
    const x = r1(r.x + fx * r.w);
    const y = r1(r.y + fy * r.h);
    return `<circle cx="${x}" cy="${y}" r="9" fill="#ffd98a" opacity=".2"/><circle cx="${x}" cy="${y}" r="2.6" fill="#ffe9b0"/>`;
  }).join('');
  return `<g class="wm-freed${lighting ? ' lighting' : ''}" data-region="${r.id}">`
    + `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${art.accent}" opacity=".16"/>`
    + `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="url(#wm-warm)"/>${lamps}</g>`;
}

interface JourneyView { plan: JourneyPlan | null; walking: boolean }

/** Индексы пути сквозные, а тропа и эффекты регионов относятся к одной странице. */
function pageJourney(plan: JourneyPlan | null | undefined, start: number): JourneyPlan | null {
  if (!plan || plan.to < start || plan.to >= start + PAGE_SIZE) return null;
  const from = Math.max(0, plan.from - start);
  const to = plan.to - start;
  const first = (id: ChapterId) => start + CHAPTERS.findIndex(c => c.id === id) * PER_REGION;
  return {
    ...plan, from, to, walk: plan.walk && to > from,
    revealed: plan.revealed.filter(id => first(id) <= plan.to),
    freed: plan.freed.filter(id => first(id) + PER_REGION <= plan.to || plan.dawn),
  };
}

function mapSvg(layout: MapLayout, regions: RegionView[], nodes: MapNodeView[], journey: JourneyView, dawn: boolean): string {
  const { width, height } = layout;
  const { plan, walking } = journey;
  const defs = regions.map(r => {
    const art = REGION_ART[r.id];
    return `<linearGradient id="wm-${r.id}" x1="0" y1="0" x2="0" y2="1">`
      + `<stop offset="0" stop-color="${art.top}"/><stop offset="1" stop-color="${art.bottom}"/></linearGradient>`;
  }).join('');
  const lands = regions.map(r => {
    const open = r.state !== 'hidden';
    return `<g class="wm-region ${open ? '' : 'wm-locked'}" data-state="${r.state}" data-region="${r.id}">`
      + `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="url(#wm-${r.id})"/>`
      + regionDeco(r) + '</g>';
  }).join('');
  const borders = regions.slice(1).map(r => layout.width > layout.height
    ? `<line x1="${r.x}" y1="0" x2="${r.x}" y2="${height}" />`
    : `<line x1="0" y1="${r.y}" x2="${width}" y2="${r.y}" />`).join('');
  const all = trailPath(nodes);
  // Пройденная часть тропы — до текущего узла; пока герой идёт, до узла, откуда он вышел.
  const reached = walking ? plan!.from : nodes.every(n => n.status === 'cleared')
    ? nodes.length - 1 : nodes.findIndex(n => n.current);
  const done = trailPath(nodes.slice(0, reached + 1));
  const walk = walking ? trailPath(nodes.slice(plan!.from, plan!.to + 1)) : '';
  // Туман: над скрытыми регионами, а над только что открытыми — рассеивается.
  const fogs = regions.map(r => r.state === 'hidden' ? fogGroup(r, false)
    : plan?.revealed.includes(r.id) ? fogGroup(r, true) : '').join('');
  const freed = regions.map(r => r.state === 'freed' ? freedGroup(r, !!plan?.freed.includes(r.id)) : '').join('');
  const sun = `<g class="wm-dawn${plan?.dawn ? ' rising' : ''}"><rect width="${width}" height="${height}" fill="url(#wm-sky)"/>`
    + `<circle cx="${width / 2}" cy="${r1(height * 0.04)}" r="${r1(height * 0.1)}" fill="#ffe3a0" opacity=".85"/></g>`;
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true">`
    + `<defs>${defs}<radialGradient id="wm-vig" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/>`
    + `<stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>`
    + `<radialGradient id="wm-puff"><stop offset="0" stop-color="#cfd8ea" stop-opacity=".55"/><stop offset="1" stop-color="#cfd8ea" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="wm-warm" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#ffd98a" stop-opacity=".22"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="wm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb870" stop-opacity=".5"/>`
    + `<stop offset=".6" stop-color="#ff9a8a" stop-opacity=".16"/><stop offset="1" stop-color="#ff9a8a" stop-opacity="0"/></linearGradient></defs>`
    + lands + freed
    + `<g class="wm-borders" stroke="#000" stroke-opacity=".55" stroke-width="3" stroke-dasharray="2 6">${borders}</g>`
    + `<path class="wm-trail" d="${all}"/>`
    + (reached > 0 ? `<path class="wm-trail done" d="${done}"/>` : '')
    + (walk ? `<path class="wm-trail done walk" d="${walk}"/>` : '')
    + fogs
    + (dawn ? sun : '')
    + `<rect width="${width}" height="${height}" fill="url(#wm-vig)"/></svg>`;
}

const pct = (v: number, of: number) => `${r1((100 * v) / of)}%`;

/** На узле и на тропе виден силуэт выбранного героя. */
function heroFigure(heroId: HeroId): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'wm-hero';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = 80;
  canvas.height = 104;
  const g = canvas.getContext('2d')!;
  g.scale(2, 2);
  drawHero(g, 20, 35, { walk: 0, run: 0, time: 1, facing: 1 }, heroId);
  return canvas;
}

/** Знак над пройденным узлом: флаг региона, костёр или трофей над местом босса. */
function badgeSvg(badge: NodeBadge): string {
  const body = badge === 'flag'
    ? '<path d="M5 28V2" stroke="#6b4e2e" stroke-width="2"/><path d="M5 3L19 8L5 14Z" fill="var(--accent)" stroke="#0008"/>'
    : badge === 'campfire'
      ? '<path d="M3 28L21 22M21 28L3 22" stroke="#6b4e2e" stroke-width="3" stroke-linecap="round"/>'
        + '<path class="wm-flame" d="M12 22C5 18 10 11 12 4C14 11 19 18 12 22Z" fill="#ff9a3c"/><path class="wm-flame" d="M12 22C9 19 11 15 12 11C13 15 15 19 12 22Z" fill="#ffe08a"/>'
      : '<path d="M6 4H18V12A6 6 0 0 1 6 12Z" fill="#ffd98a" stroke="#6b4a10"/><path d="M6 6H2C2 12 4 14 7 14M18 6H22C22 12 20 14 17 14" fill="none" stroke="#e0a35a" stroke-width="1.6"/>'
        + '<path d="M12 18V23M7 26H17" stroke="#e0a35a" stroke-width="3" stroke-linecap="round"/>';
  return `<svg class="wm-badge ${badge}" viewBox="0 0 24 30" aria-hidden="true">${body}</svg>`;
}

/** Идёт ли сейчас анимация на этой карте: отмена при перерисовке. */
const running = new WeakMap<HTMLElement, () => void>();
const WALK_MS_PER_STAGE = 1300;
const WALK_MS_MAX = 3600;
/** Длительность шага героя по тропе, мс. */
export const walkDuration = (from: number, to: number): number =>
  Math.min(Math.max(to - from, 0) * WALK_MS_PER_STAGE, WALK_MS_MAX);

export interface WorldMapOptions {
  progress: LevelProgress;
  selected: LevelId;
  heroId: HeroId;
  orientation: MapOrientation;
  onSelect: (id: LevelId) => void;
  /** Что показать при этом появлении карты: туман, шаги героя, огни. */
  journey?: JourneyPlan | null;
  /** Играть движение (false при prefers-reduced-motion: сразу конечное состояние). */
  animate?: boolean;
}

/** Рисует карту в контейнер. Узлы — настоящие кнопки: их можно нажать с клавиатуры и в тестах. */
export function renderWorldMap(box: HTMLElement, o: WorldMapOptions): void {
  running.get(box)?.();
  running.delete(box);
  const layout = mapLayout(o.orientation);
  const nodes = mapNodes(o.progress, o.selected, layout);
  const regions = regionViews(o.progress, layout, o.selected);
  const plan = o.animate === false ? null : pageJourney(o.journey, pageStart(o.selected));
  const walking = !!plan?.walk;
  const dawn = isDawn(o.progress);
  box.dataset.orientation = o.orientation;
  box.classList.toggle('dawn', dawn);
  box.dataset.dawn = String(dawn);
  delete box.dataset.journey;
  // Фонари, туман и рассвет стартуют после шагов героя.
  const walkMs = walking ? walkDuration(plan!.from, plan!.to) : 0;
  box.style.setProperty('--wm-delay', `${walkMs + 250}ms`);
  box.innerHTML = mapSvg(layout, regions, nodes, { plan, walking }, dawn); // SVG собран из наших констант
  for (const r of regions) {
    const label = document.createElement('div');
    const hidden = r.state === 'hidden';
    const revealing = !!plan?.revealed.includes(r.id);
    label.className = 'wm-label' + (hidden ? ' locked' : '') + (revealing ? ' reveal' : '');
    label.dataset.region = r.id;
    // В высокой раскладке подпись в левом верхнем углу: середину строки занимает тропа.
    label.style.left = pct(o.orientation === 'wide' ? r.x + r.w / 2 : r.x + 12, layout.width);
    label.style.top = pct(r.y + (o.orientation === 'wide' ? 8 : 6), layout.height);
    label.style.setProperty('--accent', REGION_ART[r.id].accent);
    const name = document.createElement('b');
    name.textContent = hidden ? '???' : r.name;
    label.appendChild(name);
    if (!hidden) {
      const stars = document.createElement('small');
      stars.textContent = `★ ${r.stars}/${r.maxStars}`;
      label.appendChild(stars);
    }
    box.appendChild(label);
  }
  let walker: HTMLElement | null = null;
  let arriving: Element | null = null;
  const fogged = new Set(regions.filter(r => r.state === 'hidden').map(r => r.id));
  for (const n of nodes) {
    const level = getLevel(n.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wm-node ${n.status}` + (n.current ? ' current' : '') + (n.selected ? ' selected' : '') + (n.boss ? ' boss' : '')
      + (fogged.has(n.chapterId) ? ' fogged' : '') + (n.badge ? ` has-${n.badge}` : '');
    btn.dataset.level = n.id;
    btn.style.left = pct(n.x, layout.width);
    btn.style.top = pct(n.y, layout.height);
    btn.style.setProperty('--accent', REGION_ART[n.chapterId].accent);
    btn.disabled = n.status === 'locked';
    btn.setAttribute('aria-pressed', String(n.selected));
    btn.setAttribute('aria-label', `${chapterName(n.chapterId)} stage ${stageNumber(n.id)}: ${level.name}`
      + (n.status === 'locked' ? ', locked' : n.stars ? `, ${n.stars} stars` : ''));
    const mark = document.createElement('span');
    mark.className = 'wm-mark';
    mark.textContent = n.status === 'locked' ? '\u{1F512}' : n.boss ? '☠' : String(stageNumber(n.id));
    btn.appendChild(mark);
    if (n.status === 'cleared') {
      const stars = document.createElement('span');
      stars.className = 'wm-stars';
      stars.textContent = starString(n.stars);
      btn.appendChild(stars);
    }
    if (n.badge) btn.insertAdjacentHTML('afterbegin', badgeSvg(n.badge));
    if (n.current) {
      btn.prepend(heroFigure(o.heroId));
      if (walking) {
        arriving = btn.querySelector('.wm-hero');
        arriving?.classList.add('pending');
      }
    }
    btn.addEventListener('click', () => o.onSelect(n.id));
    box.appendChild(btn);
  }
  if (!plan) return;
  box.dataset.journey = walking ? 'walking' : 'staged';
  const timers: number[] = [];
  let frameId = 0;
  const cancel = () => {
    cancelAnimationFrame(frameId);
    timers.forEach(clearTimeout);
    walker?.remove();
    arriving?.classList.remove('pending');
    delete box.dataset.journey;
  };
  running.set(box, cancel);
  const finish = () => {
    walker?.remove();
    arriving?.classList.remove('pending');
    box.dataset.journey = 'done';
  };
  const path = box.querySelector<SVGPathElement>('.wm-trail.walk');
  if (!walking || !path) {
    // Герой не идёт: ждём только фонари и туман.
    timers.push(window.setTimeout(finish, 2600));
    return;
  }
  const length = path.getTotalLength();
  path.style.strokeDasharray = String(length);
  path.style.strokeDashoffset = String(length);
  walker = document.createElement('div');
  walker.className = 'wm-walker';
  walker.append(heroFigure(o.heroId));
  box.appendChild(walker);
  const place = (t: number) => {
    const p = path.getPointAtLength(length * t);
    walker!.style.left = pct(p.x, layout.width);
    walker!.style.top = pct(p.y, layout.height);
    path.style.strokeDashoffset = String(length * (1 - t));
  };
  place(0);
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min((now - start) / walkMs, 1);
    place(t * t * (3 - 2 * t)); // плавный разгон и остановка
    if (t < 1) frameId = requestAnimationFrame(tick);
    else { path.style.strokeDasharray = ''; path.style.strokeDashoffset = ''; finish(); }
  };
  frameId = requestAnimationFrame(tick);
}

/** Заполняет карточку уровня под картой. */
export function renderLevelCard(card: HTMLElement, view: LevelCardView): void {
  card.dataset.level = view.id;
  card.querySelector('.lc-place')!.textContent = view.place;
  card.querySelector('.lc-name')!.textContent = view.name;
  card.querySelector('.lc-goal')!.textContent = view.goal;
  const best = card.querySelector('.lc-best')!;
  best.textContent = view.bestLabel;
  best.classList.toggle('none', !view.best);
}

export const heroName = (id: HeroId): string => HEROES.find(h => h.id === id)!.name;
