import { WEATHER } from '../config';
import type { Rng } from '../rng';
import type { GameEvent, GameState, ScheduledWeather, WeatherEventKind, WeatherState } from '../types';
import { hitPlayer } from './combat';
import { dropChest } from './elites';

const KINDS: readonly WeatherEventKind[] = ['fog', 'bloodMoon', 'meteorShower'];

/** Расписание закладывается до первого шага и не зависит от действий игрока в Daily. */
export function createWeather(rng: Rng): WeatherState {
  const upcoming: ScheduledWeather[] = [];
  let startsAt = WEATHER.firstAt + rng.range(0, WEATHER.jitter);
  while (startsAt <= WEATHER.lastAt) {
    const kind = rng.pick(KINDS);
    const endsAt = startsAt + rng.range(WEATHER.durationMin, WEATHER.durationMax);
    upcoming.push({ kind, startsAt, endsAt });
    startsAt = endsAt + WEATHER.clearInterval + rng.range(-WEATHER.jitter, WEATHER.jitter);
  }
  return { upcoming, active: null, nextWarningAt: 0, chestPending: false, meteors: [] };
}

export function updateWeather(state: GameState, events: GameEvent[]): void {
  const weather = state.weather;
  if (!weather) return;
  const time = state.time;

  if (weather.active && time >= weather.active.endsAt) {
    events.push({ type: 'weatherEnd', kind: weather.active.kind });
    weather.active = null;
    weather.meteors.length = 0;
  }

  while (weather.upcoming[0] && time >= weather.upcoming[0].endsAt) {
    weather.upcoming.shift();
  }
  const next = weather.upcoming[0];
  if (!weather.active && next && time >= next.startsAt) {
    weather.upcoming.shift();
    weather.active = next;
    weather.nextWarningAt = time;
    weather.chestPending = next.kind === 'meteorShower';
    events.push({ type: 'weatherStart', kind: next.kind, endsAt: next.endsAt });
  }

  if (weather.active?.kind !== 'meteorShower') return;
  const { meteor } = WEATHER;
  const { player } = state;
  const landsAt = time + meteor.telegraph;
  if (time >= weather.nextWarningAt && landsAt < weather.active.endsAt) {
    const angle = state.rng.range(0, Math.PI * 2);
    const distance = state.rng.range(0, meteor.maxOffset);
    const x = player.x + Math.cos(angle) * distance;
    const y = player.y + Math.sin(angle) * distance;
    const warning = { x, y, radius: meteor.radius, landsAt };
    weather.meteors.push(warning);
    events.push({ type: 'meteorWarning', ...warning });
    weather.nextWarningAt = time + meteor.strikeInterval + state.rng.range(-meteor.strikeJitter, meteor.strikeJitter);
  }

  const impact = weather.meteors[0];
  if (!impact || time < impact.landsAt) return;
  weather.meteors.shift();
  const { x, y, radius } = impact;
  events.push({ type: 'meteorImpact', x, y, radius });
  if (weather.chestPending) {
    dropChest(state, impact, events);
    weather.chestPending = false;
  }
  if (Math.hypot(player.x - x, player.y - y) <= radius) hitPlayer(state, meteor.damage, events,
    { attack: 'meteor', source: 'Meteor shower' });
}
