import type { GameState } from '../core/types';

export interface StatLine {
  id: string;
  label: string;
  value: string;
  next: string;
  delta: string;
  better: boolean | null;
}

export function characterStats(state: GameState, preview: GameState = state): StatLine[] {
  function line(id: string, label: string, read: (game: GameState) => number, unit = ''): StatLine {
    const current = read(state);
    const next = read(preview);
    const change = Number((next - current).toFixed(9));
    const digits = change && Math.abs(change) < 0.001 ? -Math.floor(Math.log10(Math.abs(change))) : 3;
    const format = (n: number) => Number(n.toFixed(digits)) + unit;
    return {
      id, label,
      value: format(current),
      next: format(next),
      delta: change ? (change > 0 ? '+' : '') + format(change) : '',
      better: change ? (id === 'cooldown' ? change < 0 : change > 0) : null,
    };
  }

  const lines = [
    line('maxHp', 'Max HP', s => s.player.maxHp),
    line('damage', 'Damage', s => s.stats.damage),
    line('cooldown', 'Shot cooldown', s => s.stats.cooldown, 's'),
    line('speed', 'Move speed', s => s.player.speed),
    line('critChance', 'Crit chance', s => s.stats.critChance * 100, '%'),
    line('magnet', 'Pickup radius', s => s.stats.magnet),
    line('regen', 'Regen', s => s.stats.regen, ' HP/s'),
  ];
  if (state.magic) lines.push(line('mana', 'Max mana', s => s.magic?.maxMana ?? 0));
  const heroes = [state.heroId, preview.heroId];
  if (heroes.includes('mage')) lines.push(line('pierce', 'Spark pierce', s => s.stats.pierce));
  if (heroes.includes('warden')) lines.push(line('orbitBlades', 'Lunar blades', s => s.stats.orbitBlades));
  if (heroes.includes('seer') || heroes.includes('sovereign')) lines.push(line('lightningLevel', 'Lightning level', s => s.stats.lightningLevel));
  if (heroes.includes('knight')) lines.push(line('frostDuration', 'Frost duration', s => s.stats.frostDuration, 's'));
  return lines;
}
