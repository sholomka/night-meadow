/**
 * Заставка перед уровнем. При смене локации — отдельный «переход»: затемнение и крупная
 * надпись «Chapter 2 — Marsh». Модель — чистая функция introFor, показ — класс LevelIntro.
 */
import { CHAPTERS, type ChapterId } from '../core/campaign';
import { getLevel, type LevelId } from '../core/levels';
import { chapterName, chapterNumber, goalLabel } from './level-text';

/** Сколько держится заставка, мс: обычная и с переходом в новую локацию. */
export const INTRO_MS = 2600;
export const TRANSITION_MS = 3600;

export interface IntroView {
  levelId: LevelId;
  chapterId: ChapterId;
  /** Локация сменилась: показываем переход. */
  transition: boolean;
  /** «Chapter 2 — Marsh». */
  chapterTitle: string;
  /** Описание локации: показывается только при переходе. */
  description: string;
  /** «Stage 1 of 3 · Into the Fog». */
  stage: string;
  goal: string;
  ms: number;
}

/** previousChapter — локация предыдущего забега (null — первый забег за сессию). */
export function introFor(id: LevelId, previousChapter: ChapterId | null): IntroView {
  const level = getLevel(id);
  const transition = previousChapter !== level.chapterId;
  return {
    levelId: id,
    chapterId: level.chapterId,
    transition,
    chapterTitle: `Chapter ${chapterNumber(level.chapterId)} — ${chapterName(level.chapterId)}`,
    description: CHAPTERS.find(c => c.id === level.chapterId)!.description,
    stage: `Stage ${level.stage} of 3 · ${level.name}`,
    goal: goalLabel(level.goal),
    ms: transition ? TRANSITION_MS : INTRO_MS,
  };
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
