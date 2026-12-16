import type { GameEvent, WeatherEventKind } from '../core/types';
import { showBanner } from './banner';

/** Короткие английские анонсы: событие должно читаться за секунду бега. */
const START_TEXT: Record<WeatherEventKind, string> = {
  fog: 'Fog rolls in · Visibility drops',
  bloodMoon: 'Blood Moon · Faster enemies, more XP per crystal',
  meteorShower: 'Meteor shower · Dodge the circles, then loot the first crater',
};

export function announceWeather(e: Extract<GameEvent, { type: 'weatherStart' }>): void {
  showBanner(START_TEXT[e.kind], 3200);
}
