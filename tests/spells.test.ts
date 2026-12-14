import { expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import type { GameEvent } from '../src/core/types';
import { drawSpells } from '../src/render/three/spells';

function render(s: ReturnType<typeof createGame>, events: GameEvent[], reduced = false) {
  const calls: unknown[][] = [];
  const g = new Proxy({} as CanvasRenderingContext2D, {
    get: (_, name) => (...args: unknown[]) => calls.push([name, ...args]),
    set: (_, name, value) => { calls.push([name, value]); return true; },
  });
  const effects = events.map(event => ({ event, duration: 1, remaining: .75 }));
  drawSpells(g, s, effects, v => v.x * 2, (v, up = 0) => v.y - up, 2, reduced);
  return calls;
}

const pulse: GameEvent = { type: 'frostPulse', x: 10, y: 12, radius: 100 };
const chain: GameEvent = { type: 'lightning', points: [{ x: 0, y: 0 }, { x: 40, y: 0 }] };

it('projects spells at their scene heights and draws threats last without moving shots', () => {
  const s = createGame({ seed: 1 });
  const shot = { x: s.player.x + 80, y: s.player.y, vx: 50, vy: 5, life: 1 };
  s.projectiles.push({ ...shot, pierce: 0, hit: new Set() });
  s.bossProjectiles.push({ ...shot });
  const calls = render(s, [pulse, chain]);
  expect(calls).toContainEqual(['translate', 0, -20]);
  expect(calls).toContainEqual(['translate', shot.x * 2, shot.y - 18]);
  expect(calls.filter(c => c[0] === 'translate').at(-1)).toEqual(['translate', shot.x * 2, shot.y - 13]);
  expect(calls).toContainEqual(['fillStyle', '#ff1234']);
  expect(calls.at(-1)).toEqual(['restore']);
  expect(calls.filter(c => c[0] === 'save')).toHaveLength(calls.filter(c => c[0] === 'restore').length);
  expect(s.bossProjectiles).toEqual([shot]);
  expect(s.projectiles[0]).toMatchObject(shot);
});

it('keeps reduced spells still and shows the full projected frost radius', () => {
  const s = createGame({ seed: 2 });
  s.projectiles.push({ ...s.player, vx: 1, vy: 0, life: 1, pierce: 0, hit: new Set() });
  const events = [pulse, chain];
  const still = render(s, events, true);
  expect(still).toContainEqual(['ellipse', 0, 0, 100, 50, 0, 0, Math.PI * 2]);
  s.time += .1;
  expect(render(s, events, true)).toEqual(still);
  expect(render(s, events).length).toBeGreaterThan(still.length);
});

it('bounds overlapping bursts and leaves unrelated events to the scene', () => {
  const s = createGame({ seed: 3 });
  expect(render(s, Array(100).fill(chain))).toEqual(render(s, Array(20).fill(chain)));
  expect(render(s, [{ type: 'enemyHit', x: 4, y: 5, amount: 1 }]).some(c => c[0] === 'beginPath')).toBe(false);
});
