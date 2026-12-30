/**
 * Заставка перед уровнем. При смене локации — отдельный «переход»: затемнение и крупная
 * надпись «Chapter 2 — Marsh». Модель — чистая функция introFor, показ — класс LevelIntro.
 */
import { CHAPTERS, HEROES, type ChapterId, type HeroId } from '../core/campaign';
import { getLevel, type LevelId } from '../core/levels';
import { drawHero } from '../render/hero';
import { BASE_GEAR, heroTier } from '../render/hero-tiers';
import { eclipseHint } from '../core/systems/eclipse';
import { chapterName, chapterNumber, goalLabel, stageLabel } from './level-text';

/** Сколько держится заставка, мс: обычная и с переходом в новую локацию. */
export const INTRO_MS = 2600;
export const TRANSITION_MS = 5200;

export interface IntroView {
  levelId: LevelId;
  chapterId: ChapterId;
  /** Локация сменилась: показываем переход. */
  transition: boolean;
  /** «Chapter 2 — Marsh». */
  chapterTitle: string;
  /** Описание локации: показывается только при переходе. */
  description: string;
  hero?: { id: HeroId; name: string; description: string; rank: number };
  /** «Stage 4 of 24 · Into the Fog». */
  stage: string;
  goal: string;
  ms: number;
}

/** previousChapter — локация предыдущего забега (null — первый забег за сессию). */
export function introFor(
  id: LevelId, previousChapter: ChapterId | null, heroId?: HeroId, heroRank = 1,
): IntroView {
  const level = getLevel(id);
  const transition = previousChapter !== level.chapterId;
  const hero = transition && HEROES.find(h => h.id === heroId);
  return {
    levelId: id,
    chapterId: level.chapterId,
    transition,
    hero: hero ? { ...hero, rank: heroRank } : undefined,
    chapterTitle: level.stage > 3 ? `Eclipse — ${chapterName(level.chapterId)}` : `Chapter ${chapterNumber(level.chapterId)} — ${chapterName(level.chapterId)}`,
    description: CHAPTERS.find(c => c.id === level.chapterId)!.description,
    stage: `${stageLabel(id)} · ${level.name}`,
    goal: [goalLabel(level.goal), eclipseHint(id)].filter(Boolean).join(' · '),
    ms: transition ? TRANSITION_MS : INTRO_MS,
  };
}

function showHero(panel: HTMLElement, hero: IntroView['hero']): void {
  panel.hidden = !hero;
  if (!hero) return;
  panel.dataset.hero = hero.id;
  panel.querySelector('.intro-hero-name')!.textContent = hero.name;
  panel.querySelector('.intro-hero-rank')!.textContent = `Rank ${hero.rank}`;
  panel.querySelector('.intro-hero-ability')!.textContent = hero.description;

  const canvas = panel.querySelector('canvas')!;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, canvas.width, canvas.height);
  // Портрет из ролика задаётся фоном, когда выбран Повелитель.
  if (hero.id === 'sovereign') return;
  g.save();
  const tier = heroTier(hero.rank).index;
  // Короткий шлем рыцаря оставляет больше места над головой, чем шляпа мага.
  const knight = hero.id === 'knight';
  g.translate(canvas.width / 2, canvas.height * (knight ? 0.55 + tier * 0.02 : 0.65));
  const scale = canvas.width / (knight ? 50 + tier * 3 : 56 + tier * 3);
  g.scale(scale, scale);
  drawHero(g, 0, 0, { walk: 0, run: 0, time: 1.3, facing: 1 }, hero.id,
    { ...BASE_GEAR, tier });
  g.restore();
}

/** Оверлей заставки. Закрывается сам по таймеру или по клику и клавише (skip). */
export class LevelIntro {
  private timer: number | undefined;
  private done: (() => void) | null = null;

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.skip(); });
  }

  get active(): boolean {
    return this.done !== null;
  }

  show(view: IntroView, onDone: () => void): void {
    this.cancel();
    const el = this.el;
    el.dataset.chapter = view.chapterId;
    el.classList.toggle('transition', view.transition);
    el.querySelector('.intro-chapter')!.textContent = view.chapterTitle;
    el.querySelector('.intro-desc')!.textContent = view.transition ? view.description : '';
    showHero(el.querySelector<HTMLElement>('.intro-hero')!, view.hero);
    el.querySelector('.intro-stage')!.textContent = view.stage;
    el.querySelector('.intro-goal')!.textContent = view.goal;
    // Перезапуск CSS-анимации при повторном показе.
    el.classList.remove('play');
    void el.offsetWidth;
    el.classList.add('play');
    this.done = onDone;
    this.timer = window.setTimeout(() => this.skip(), view.ms);
  }

  /** Завершает заставку сейчас и запускает уровень. */
  skip(): void {
    const done = this.done;
    this.cancel();
    done?.();
  }

  /** Убирает заставку без запуска уровня (например, при выходе на карту). */
  cancel(): void {
    window.clearTimeout(this.timer);
    this.done = null;
    this.el.classList.remove('play');
  }
}
