/**
 * Карта мира на стартовом экране: четыре региона и тропа из двенадцати уровней.
 * Верхняя часть файла — чистые функции (раскладка, состояние узлов, карточка уровня),
 * их проверяют юнит-тесты. Нижняя часть — отрисовка в DOM: SVG-фон и кнопки-узлы поверх.
 */
import { CHAPTERS, HEROES, type ChapterId, type HeroId } from '../core/campaign';
import {
  LEVELS, currentLevel, getLevel, isLevelUnlocked, levelsOf, totalStars,
  type LevelId, type LevelProgress, type Stage,
} from '../core/levels';
import { chapterName, chapterNumber, goalLabel, starString } from './level-text';

// ===== Модель =====

export type MapOrientation = 'wide' | 'tall';
export type NodeStatus = 'cleared' | 'open' | 'locked';

export interface Point { x: number; y: number }
export interface RegionRect { id: ChapterId; x: number; y: number; w: number; h: number }
export interface MapLayout {
  width: number;
  height: number;
  regions: RegionRect[];
  /** Точки узлов в порядке LEVELS. */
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
}

export interface RegionView extends RegionRect {
  name: string;
  stars: number;
  maxStars: number;
  unlocked: boolean;
}

export interface LevelCardView {
  id: LevelId;
  /** «Chapter 2 · Marsh — Stage 1 of 3». */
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
      nodes: LEVELS.map((_, k) => ({
        x: Math.round(45 + k * (910 / (LEVELS.length - 1))),
        y: Math.round(215 + 95 * Math.sin(k * 1.15 + 0.4)),
      })),
    };
  }
  const { width, height } = TALL;
  const rowH = height / CHAPTERS.length;
  return {
    width, height,
    regions: CHAPTERS.map((c, i) => ({ id: c.id, x: 0, y: i * rowH, w: width, h: rowH })),
    nodes: LEVELS.map((l, k) => {
      const row = Math.floor(k / 3);
      const s = l.stage - 1;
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
  return LEVELS.map((l, k) => {
    const stars = progress.stars[l.id] ?? 0;
    const status: NodeStatus = stars ? 'cleared' : isLevelUnlocked(progress, l.id) ? 'open' : 'locked';
    return {
      id: l.id, chapterId: l.chapterId, stage: l.stage, boss: l.goal.type === 'boss',
      status, stars, current: l.id === current, selected: l.id === selected,
      ...layout.nodes[k]!,
    };
  });
}

export function regionViews(progress: LevelProgress, layout: MapLayout): RegionView[] {
  return layout.regions.map(r => {
    const levels = levelsOf(r.id);
    return {
      ...r,
      name: chapterName(r.id),
      stars: levels.reduce((sum, l) => sum + (progress.stars[l.id] ?? 0), 0),
      maxStars: levels.length * 3,
      unlocked: isLevelUnlocked(progress, levels[0]!.id),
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
    place: `Chapter ${chapterNumber(level.chapterId)} · ${chapterName(level.chapterId)} — Stage ${level.stage} of 3`,
    name: level.name,
    goal: goalLabel(level.goal),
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

const HERO_COLOR: Record<HeroId, string> = { mage: '#8f7cff', warden: '#cfd8e3', seer: '#5fd6c4' };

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

function mapSvg(layout: MapLayout, regions: RegionView[], nodes: MapNodeView[]): string {
  const { width, height } = layout;
  const defs = regions.map(r => {
    const art = REGION_ART[r.id];
    return `<linearGradient id="wm-${r.id}" x1="0" y1="0" x2="0" y2="1">`
      + `<stop offset="0" stop-color="${art.top}"/><stop offset="1" stop-color="${art.bottom}"/></linearGradient>`;
  }).join('');
  const lands = regions.map(r =>
    `<g class="wm-region ${r.unlocked ? '' : 'wm-locked'}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="url(#wm-${r.id})"/>`
    + regionDeco(r)
    + (r.unlocked ? '' : `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#03040a" opacity=".55"/>`)
    + '</g>').join('');
  const borders = regions.slice(1).map(r => layout.width > layout.height
    ? `<line x1="${r.x}" y1="0" x2="${r.x}" y2="${height}" />`
    : `<line x1="0" y1="${r.y}" x2="${width}" y2="${r.y}" />`).join('');
  const all = trailPath(nodes);
  // Пройденная часть тропы — до текущего узла включительно.
  const reached = nodes.findIndex(n => n.current);
  const done = trailPath(nodes.slice(0, reached + 1));
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true">`
    + `<defs>${defs}<radialGradient id="wm-vig" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/>`
    + `<stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient></defs>`
    + lands
    + `<g class="wm-borders" stroke="#000" stroke-opacity=".55" stroke-width="3" stroke-dasharray="2 6">${borders}</g>`
    + `<path class="wm-trail" d="${all}"/>`
    + (reached > 0 ? `<path class="wm-trail done" d="${done}"/>` : '')
    + `<rect width="${width}" height="${height}" fill="url(#wm-vig)"/></svg>`;
}

const pct = (v: number, of: number) => `${r1((100 * v) / of)}%`;

/** Фигурка героя над текущим узлом: шляпа мага, плащ и огонёк посоха. */
function heroFigure(heroId: HeroId): string {
  const c = HERO_COLOR[heroId];
  return `<svg class="wm-hero" viewBox="0 0 24 32" aria-hidden="true">`
    + `<ellipse cx="12" cy="30" rx="7" ry="2" fill="#000" opacity=".5"/>`
    + `<path d="M6 29L9 14H15L18 29Z" fill="${c}"/><circle cx="12" cy="12" r="3.6" fill="#f2dcc0"/>`
    + `<path d="M5 11L12 0L19 11Z" fill="${c}" stroke="#0007"/><path d="M20 30V10" stroke="#8a6a44" stroke-width="1.6"/>`
    + `<circle cx="20" cy="9" r="2.4" fill="#ffe7a8"/></svg>`;
}

export interface WorldMapOptions {
  progress: LevelProgress;
  selected: LevelId;
  heroId: HeroId;
  orientation: MapOrientation;
  onSelect: (id: LevelId) => void;
}

/** Рисует карту в контейнер. Узлы — настоящие кнопки: их можно нажать с клавиатуры и в тестах. */
export function renderWorldMap(box: HTMLElement, o: WorldMapOptions): void {
  const layout = mapLayout(o.orientation);
  const nodes = mapNodes(o.progress, o.selected, layout);
  const regions = regionViews(o.progress, layout);
  box.dataset.orientation = o.orientation;
  box.innerHTML = mapSvg(layout, regions, nodes); // SVG собран из наших констант
  for (const r of regions) {
    const label = document.createElement('div');
    label.className = 'wm-label' + (r.unlocked ? '' : ' locked');
    // В высокой раскладке подпись в левом верхнем углу: середину строки занимает тропа.
    label.style.left = pct(o.orientation === 'wide' ? r.x + r.w / 2 : r.x + 12, layout.width);
    label.style.top = pct(r.y + (o.orientation === 'wide' ? 8 : 6), layout.height);
    label.style.setProperty('--accent', REGION_ART[r.id].accent);
    const name = document.createElement('b');
    name.textContent = r.unlocked ? r.name : `\u{1F512} ${r.name}`;
    const stars = document.createElement('small');
    stars.textContent = `★ ${r.stars}/${r.maxStars}`;
    label.append(name, stars);
    box.appendChild(label);
  }
  for (const n of nodes) {
    const level = getLevel(n.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wm-node ${n.status}` + (n.current ? ' current' : '') + (n.selected ? ' selected' : '') + (n.boss ? ' boss' : '');
    btn.dataset.level = n.id;
    btn.style.left = pct(n.x, layout.width);
    btn.style.top = pct(n.y, layout.height);
    btn.style.setProperty('--accent', REGION_ART[n.chapterId].accent);
    btn.disabled = n.status === 'locked';
    btn.setAttribute('aria-pressed', String(n.selected));
    btn.setAttribute('aria-label', `${chapterName(n.chapterId)} stage ${n.stage}: ${level.name}`
      + (n.status === 'locked' ? ', locked' : n.stars ? `, ${n.stars} stars` : ''));
    const mark = document.createElement('span');
    mark.className = 'wm-mark';
    mark.textContent = n.status === 'locked' ? '\u{1F512}' : n.boss ? '☠' : String(n.stage);
    btn.appendChild(mark);
    if (n.status === 'cleared') {
      const stars = document.createElement('span');
      stars.className = 'wm-stars';
      stars.textContent = starString(n.stars);
      btn.appendChild(stars);
    }
    if (n.current) btn.insertAdjacentHTML('afterbegin', heroFigure(o.heroId));
    btn.addEventListener('click', () => o.onSelect(n.id));
    box.appendChild(btn);
  }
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
