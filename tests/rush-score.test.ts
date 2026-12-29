import { describe, expect, it } from 'vitest';
import { musicCue, scoreStep, TRACKS, type Arrangement } from '../src/audio/score';
import { nearbyDanger, rushActive } from '../src/audio/tension';
import type { Enemy } from '../src/core/types';

const player = { x: 0, y: 0 };
const bat: Enemy = {
  id: 1, kind: 'bat', x: 150, y: 0, hp: 1, maxHp: 1, phase: 0, flash: 0, bladeCooldown: 0, dead: false,
};

describe('реакция музыки на наплыв', () => {
  it('подхватывает предупреждение и сохраняет ритм до подлёта роя', () => {
    const incoming = { ...bat, x: 1100, swarm: { vx: -200, vy: 0 } };
    expect(rushActive(nearbyDanger(player, [], true), false)).toBe(true);
    expect(rushActive(nearbyDanger(player, [incoming], false), true)).toBe(true);
    expect(rushActive(nearbyDanger(player, [{ ...incoming, x: -1100 }], false), true)).toBe(false);
  });

  it('учитывает только близкую живую толпу и не переключается на границе', () => {
    const crowd = (count: number, enemy = bat) => nearbyDanger(player, Array(count).fill(enemy), false);
    expect(rushActive(crowd(8), false)).toBe(true);
    expect(rushActive(crowd(7), true)).toBe(true);
    expect(rushActive(crowd(7), false)).toBe(false);
    expect(rushActive(crowd(4), true)).toBe(false);
    expect(crowd(20, { ...bat, dead: true })).toBe(0);
    expect(crowd(20, { ...bat, x: 900 })).toBe(0);
  });

  it('возвращает обычную тему сразу после гибели босса', () => {
    const boss = { ...bat, kind: 'boss' as const };
    expect(musicCue({ levelId: 'ruins-3', enemies: [boss, bat] }).boss).toBe(true);
    expect(musicCue({ levelId: 'ruins-3', enemies: [{ ...boss, dead: true }, bat] }).boss).toBe(false);
  });

  it('меняет гармонию через четыре доли, сохраняет мотив и разводит партии по ритму и регистру', () => {
    for (const track of Object.values(TRACKS)) {
      const bar = (mode: Arrangement, start = 0) =>
        Array.from({ length: 16 }, (_, i) => scoreStep(track, 2, start + i, 1, mode));
      const accents = (mode: Arrangement, start = 0) =>
        bar(mode, start).map(s => s.accent).filter(n => n !== null);
      expect(bar('calm').every(s => s.chord === track.chords[0])).toBe(true);
      expect(bar('calm', 16)[0]!.chord).toBe(track.chords[1]);
      expect(bar('rush').map(s => s.melody)).toEqual(bar('calm').map(s => s.melody));
      expect(accents('rush').length).toBeGreaterThan(accents('boss').length);
      expect(accents('boss').length).toBeGreaterThan(accents('calm').length);
      expect(Math.min(...accents('rush'))).toBeGreaterThan(Math.max(...accents('boss')));
      expect(accents('rush', 64)).not.toEqual(accents('rush'));
    }
  });
});
