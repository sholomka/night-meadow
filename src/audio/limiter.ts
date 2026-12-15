/**
 * Чистая логика для звука, без Web Audio и DOM: её проверяют тесты в Node.
 */
import type { GameEvent } from '../core/types';

/** Какие звуки бывают. Совпадает с типами событий, на которые звук реагирует. */
export type SoundId = Extract<
  GameEvent['type'],
  'spell' | 'ultimate' | 'bossPhase' | 'bossImpact' |
  'enemyHit' | 'enemyKilled' | 'playerHit' | 'levelUp' | 'gameOver' | 'victory' | 'bossSpawn' | 'bossShot' | 'fireRing' | 'swarmWarning'
>;

/** Минимальный промежуток между двумя одинаковыми звуками, в секундах. */
export const SOUND_MIN_GAP: Record<SoundId, number> = {
  spell: .1,
  ultimate: 1,
  bossPhase: .6,
  bossImpact: .2,
  enemyHit: 0.06,
  enemyKilled: 0.05,
  playerHit: 0.15,
  levelUp: 0.3,
  gameOver: 1,
  victory: 1,
  bossSpawn: 0.4,
  swarmWarning: 1,
  bossShot: 0.12,
  fireRing: 0.2,
};

/**
 * Ограничитель частоты: помнит, когда последний раз звучал каждый звук,
 * и не даёт повторить его раньше, чем через `minGap` секунд.
 */
export class RateLimiter {
  private readonly last = new Map<string, number>();

  constructor(private readonly minGap: Readonly<Record<string, number>>) {}

  /** true, если звук можно проиграть сейчас (и тогда время запоминается). */
  tryPlay(id: string, now: number): boolean {
    const gap = this.minGap[id] ?? 0;
    const prev = this.last.get(id);
    if (prev !== undefined && now - prev < gap) return false;
    this.last.set(id, now);
    return true;
  }

  reset(): void {
    this.last.clear();
  }
}

/**
 * Превращает пачку событий одного кадра в список звуков: каждый звук не больше одного раза
 * за кадр и не чаще, чем разрешает ограничитель. Порядок — как у первого появления в пачке.
 */
export function pickSounds(events: readonly GameEvent[], limiter: RateLimiter, now: number): SoundId[] {
  const seen = new Set<SoundId>();
  const out: SoundId[] = [];
  for (const e of events) {
    const id = e.type as SoundId;
    if (!(id in SOUND_MIN_GAP) || seen.has(id)) continue;
    seen.add(id);
    if (limiter.tryPlay(id, now)) out.push(id);
  }
  return out;
}

/** Читает сохранённую настройку «звук включён». По умолчанию звук включён. */
export function parseSoundPref(raw: string | null): boolean {
  return raw !== 'off';
}

/** Громкость хранится как число от 0 до 100. */
export function parseSoundVolume(raw: string | null): number {
  const value = raw?.trim() ? Number(raw) : NaN;
  return Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 100;
}

export function serializeSoundPref(enabled: boolean): string {
  return enabled ? 'on' : 'off';
}
