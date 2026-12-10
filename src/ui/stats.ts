/**
 * Статистика забега для итогового экрана. Собирается из событий GameEvent,
 * ничего не знает о DOM, поэтому проверяется обычным тестом.
 */
import type { EnemyKind, GameEvent } from '../core/types';

export class RunStats {
  /** Убийства по видам врагов (вид может быть любым: новые враги появятся сами). */
  kills: Partial<Record<EnemyKind, number>> = {};
  /** Суммарный урон, нанесённый врагам. */
  damage = 0;

  reset(): void {
    this.kills = {};
    this.damage = 0;
  }

  record(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'enemyKilled') this.kills[e.kind] = (this.kills[e.kind] ?? 0) + 1;
      else if (e.type === 'enemyHit') this.damage += e.amount;
    }
  }
}
