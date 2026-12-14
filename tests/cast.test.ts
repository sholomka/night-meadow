import { describe, expect, it } from 'vitest';
import { ELITE, ENEMIES } from '../src/core/config';
import { createGame } from '../src/core/game';
import type { Enemy } from '../src/core/types';
import { enemyModel } from '../src/render/three/cast';

type Emit = Parameters<typeof enemyModel>[0];
type Part = Parameters<Emit>;

function capture(model: (emit: Emit) => void): Part[] {
  const parts: Part[] = [];
  model((...part) => { parts.push(part); });
  return parts;
}

function checkParts(parts: Part[], limit: number) {
  expect(parts.length).toBeGreaterThan(0);
  expect(parts.length).toBeLessThanOrEqual(limit);
  for (const [, color, x, y, z, rx, ry, rz, yaw, pitch, roll, glow = 0] of parts) {
    expect([x, y, z, rx, ry, rz, yaw, pitch, roll, glow].every(Number.isFinite)).toBe(true);
    expect(Number.isInteger(color) && color >= 0 && color <= 0xffffff).toBe(true);
    expect(Math.min(rx, ry, rz)).toBeGreaterThan(0);
    expect(glow >= 0 && glow <= 1).toBe(true);
  }
}

function monster(kind: Enemy['kind']): Enemy {
  return { kind, id: 1, x: -72, y: 145, hp: 1, maxHp: 1, dead: false, phase: 0.4, flash: 0, bladeCooldown: 0 };
}

describe('3D cast', () => {
  for (const kind of Object.keys(ENEMIES) as Enemy['kind'][]) {
    if (kind === 'boss') continue;
    it(`places and lights ${kind} in world space`, () => {
      const state = createGame();
      const enemy = monster(kind);
      const render = () => capture(emit => enemyModel(emit, enemy, state));
      const normal = render();
      checkParts(normal, 10);
      enemy.flash = 0.1;
      const hit = render();
      expect(hit.map(p => p[1])).not.toEqual(normal.map(p => p[1]));
      expect(hit.map(p => p.slice(2, 11))).toEqual(normal.map(p => p.slice(2, 11)));
      enemy.flash = 0;
      state.time = 0.5;
      expect(render()).not.toEqual(normal);
      state.time = 0;
      state.player.x += 123;
      enemy.x += 123;
      enemy.y -= 200;
      const moved = render();
      normal.forEach((part, i) => {
        expect(moved[i]![2]).toBeCloseTo(part[2] + 123);
        expect(moved[i]![3]).toBeCloseTo(part[3]);
        expect(moved[i]![4]).toBeCloseTo(part[4] - 200);
      });
      enemy.elite = true;
      const elite = render();
      checkParts(elite, 13);
      const width = (parts: Part[]) => Math.max(...parts.map(p => p[5]));
      expect(width(elite)).toBeCloseTo(width(normal)*ELITE.radiusMultiplier);
    });
  }
});
