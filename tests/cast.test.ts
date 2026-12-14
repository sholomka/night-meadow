import { describe, expect, it } from 'vitest';
import { CHAPTERS, HEROES } from '../src/core/campaign';
import { ELITE, ENEMIES } from '../src/core/config';
import { createGame } from '../src/core/game';
import type { Enemy } from '../src/core/types';
import { heroModel, enemyModel } from '../src/render/three/cast';

type Emit = Parameters<typeof heroModel>[0];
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
  it('keeps adult mage proportions and alternates the planted foot and free arm', () => {
    const state = createGame();
    state.heroId = 'mage';
    for (const facing of [-1, 1] as const) {
      state.player.facing = facing;
      const pose = (walk: number) => {
        const parts = capture(emit => heroModel(emit, state, walk, 1));
        const face = parts.find(p => p[1] === 0xb46e51 && p[0] === 'orb')!;
        expect(face[3] / (2*face[6])).toBeGreaterThan(4.8);
        const eyes = parts.filter(p => p[1] === 0x160f26 && p[0] === 'orb' && p[3] > 40);
        expect(eyes).toHaveLength(2);
        for (const eye of eyes) expect(eye[5]).toBeLessThan(face[5]/5);
        const feet = parts.filter(p => p[1] === 0x160f26 && p[0] === 'orb' && p[3] < 12);
        const hand = parts.find(p => p[1] === 0x59383a && p[3] < 28)!;
        return { soles: feet.map(p => p[3]-p[6]), hand, foot: feet[facing === 1 ? 0 : 1]! };
      };
      expect(pose(0).soles).toEqual([0, 6]);
      expect(pose(Math.PI).soles).toEqual([6, 0]);
      const a = pose(Math.PI/2), b = pose(-Math.PI/2);
      expect((a.hand[4]-b.hand[4])*(a.foot[4]-b.foot[4])).toBeLessThan(0);
    }
  });

  it('keeps the mage cloak moving and the glowing crystal clear of the face at every tier', () => {
    const state = createGame();
    state.heroId = 'mage';
    const render = (run: number) => capture(emit => heroModel(emit, state, 0, run));
    for (const rank of [1, 3, 6, 9, 12]) {
      state.heroRank = rank;
      for (const facing of [-1, 1] as const) {
        state.player.facing = facing;
        state.time = 0;
        const idle = render(0);
        const running = render(1);
        state.time = 0.6;
        const breathing = render(0);
        const cloak = (parts: Part[]) => parts.filter(p => p[0] === 'gem' && p[1] === 0x121939).map(p => p[9] ?? 0);
        expect(cloak(idle)).toHaveLength(2);
        expect(cloak(breathing)).not.toEqual(cloak(idle));
        expect(Math.min(...cloak(running))).toBeGreaterThan(Math.max(...cloak(idle)));
        for (const parts of [idle, running, breathing]) {
          expect(parts.length).toBeLessThan(100);
          const crystal = parts.find(p => p[0] === 'gem' && p[1] === 0x27ecff && p[5] >= 5);
          expect(crystal).toBeDefined();
          expect((crystal![2] - state.player.x)*facing).toBeGreaterThan(20);
          expect(crystal![11]).toBeGreaterThan(0.7);
        }
      }
    }
  });

  for (const { id } of HEROES) {
    it(`animates ${id} and adds gear at every appearance tier`, () => {
      const state = createGame();
      state.heroId = id;
      const render = (walk = 0, run = 0) => capture(emit => heroModel(emit, state, walk, run));
      const idle = render();
      expect(render(2)).toEqual(idle);
      expect(render(2, 1)).not.toEqual(idle);
      state.time = 1;
      expect(render()).not.toEqual(idle);
      state.player.facing = -1;
      let count = 0;
      for (const rank of [1, 3, 6, 9, 12]) {
        state.heroRank = rank;
        const parts = render(1, 1);
        checkParts(parts, 100);
        expect(parts.length).toBeGreaterThan(count);
        count = parts.length;
      }
    });
  }

  for (const kind of Object.keys(ENEMIES) as Enemy['kind'][]) {
    it(`places and lights ${kind} in world space`, () => {
      const state = createGame();
      const enemy = monster(kind);
      const render = () => capture(emit => enemyModel(emit, enemy, state));
      const normal = render();
      checkParts(normal, kind === 'boss' ? 100 : 10);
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
      if (kind !== 'boss') {
        enemy.elite = true;
        const elite = render();
        checkParts(elite, 13);
        const width = (parts: Part[]) => Math.max(...parts.map(p => p[5]));
        expect(width(elite)).toBeCloseTo(width(normal)*ELITE.radiusMultiplier);
      }
    });
  }

  it('gives each chapter a distinct boss silhouette', () => {
    const state = createGame();
    const boss = monster('boss');
    const shapes = CHAPTERS.map(({ id }) => {
      state.chapterId = id;
      const parts = capture(emit => enemyModel(emit, boss, state));
      checkParts(parts, 100);
      return parts.map(part => part[0]).join(',');
    });
    expect(new Set(shapes).size).toBe(CHAPTERS.length);
  });
});
