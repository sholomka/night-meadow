/**
 * Детерминированный генератор случайных чисел (mulberry32).
 * Вся случайность в игровой логике идёт через него: при одинаковом seed
 * игра ведёт себя одинаково, поэтому её можно тестировать.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0 || 1;
  }

  /** Число в диапазоне [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /** Отдельная последовательность для расписаний, которым нужен свой поток. */
  fork(): Rng {
    return new Rng(this.int(0x100000000));
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick: empty array');
    return items[this.int(items.length)] as T;
  }

  /** Перемешивает массив на месте и возвращает его. */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [items[i], items[j]] = [items[j] as T, items[i] as T];
    }
    return items;
  }
}
