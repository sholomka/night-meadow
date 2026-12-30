import { expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { BASE_LEVELS as LEVELS, type LevelId } from '../src/core/levels';
import { landscape } from '../src/render/three/lands';

type Mesh = Parameters<Parameters<typeof landscape>[0]>;

function scene(levelId: LevelId, x = 0, y = 0, time = 0) {
  const state = createGame({ levelId, seed: 42 });
  state.time = time;
  state.player.x = x;
  state.player.y = y;
  const meshes: Mesh[] = [];
  landscape((...mesh) => meshes.push(mesh), state, 480, 300 / Math.sin(48 * Math.PI / 180));
  return meshes;
}

it('frames the meadow clearing with steady lanterns and swaying ground cover', () => {
  const start = scene('meadow-1');
  const later = scene('meadow-1', 0, 0, 1);
  const lamps = (m: Mesh) => m[0] === 'drum' && (m[11] ?? 0) > .65
    && Math.abs(m[2]) < 280 && Math.abs(m[4]) < 160;
  const lights = start.filter(lamps);
  expect(lights.some(m => m[2] < 0)).toBe(true);
  expect(lights.some(m => m[2] > 0)).toBe(true);
  expect(later.filter(lamps)).toEqual(lights);
  const blades = (m: Mesh) => m[0] === 'cone' && m[3] < 12 && Math.hypot(m[2], m[4]) < 150;
  expect(start.filter(blades).length).toBeGreaterThan(12);
  expect(later.filter(blades)).not.toEqual(start.filter(blades));
  expect(scene('marsh-1', 0, 0, 1)).toEqual(scene('marsh-1'));
});

it('layers angled timber above small mushrooms and keeps grass rooted outside the clearing', () => {
  const start = scene('meadow-1');
  const branches = start.filter(m => m[0] === 'timber' && m[3] > 30 && (m[9] ?? 0) > .3);
  expect(start.some(m => m[0] === 'foliage')).toBe(true);
  expect(branches.some(m => m[5] < 2)).toBe(true);
  expect(branches.some(m => m[5] > 3)).toBe(true);
  const caps = start.filter(m => m[0] === 'orb' && m[3] < 7 && !m[11]);
  expect(caps.length).toBeGreaterThan(0);
  expect(caps.every(m => m[5] < 5 && m[6] < m[5])).toBe(true);

  function roots(meshes: Mesh[]) {
    return meshes.filter(m => m[0] === 'cone' && m[7] < 1).map(m => {
      const offset = m[6] * Math.sin(m[9]!);
      return [m[2] - offset * Math.sin(m[8]!), m[4] - offset * Math.cos(m[8]!)] as const;
    });
  }
  const initial = roots(start), later = roots(scene('meadow-1', 0, 0, 1));
  expect(initial.length).toBeGreaterThan(100);
  expect(initial.every(([x, z], i) => Math.hypot(x, z) >= 112
    && Math.hypot(x - later[i]![0], z - later[i]![1]) < 1e-6)).toBe(true);
});

it('frames the opening with a vaulted gate and a lower shrine on engraved steps', () => {
  for (const { id } of LEVELS.filter(l => /^(meadow|ruins)-/.test(l.id))) {
    const start = scene(id);
    const temples = start.filter(m => Math.abs(m[2]) < 220 && m[4] < -65 && m[4] > -180);
    const stones = temples.filter(m => m[0] === 'box' && m[3] > 60 && Math.abs(m[10] ?? 0) > .1);
    expect(stones.filter(m => m[2] < 0)).toHaveLength(10);
    expect(stones.filter(m => m[2] > 0)).toHaveLength(2);
    for (const side of [-1, 1]) {
      const bank = temples.filter(m => m[2] * side > 0);
      expect(bank.filter(m => m[0] === 'box' && m[5] > 45 && m[6] === 2)).toHaveLength(3);
      expect(bank.some(m => m[0] === 'drum' && (m[11] ?? 0) > .8)).toBe(true);
    }
  }
});

it('shrinks the entire gate for combat behind its outer pillar', () => {
  const state = createGame({ levelId: 'ruins-1' });
  state.enemies.push({
    id: 1, kind: 'slime', x: -184, y: -180, hp: 1, maxHp: 1,
    flash: 0, bladeCooldown: 0, phase: 0, dead: false,
  });
  const guarded: Mesh[] = [];
  landscape((...mesh) => guarded.push(mesh), state, 480, 300);
  const gate = (m: Mesh) => m[0] === 'drum' && m[2] === -149 && (m[11] ?? 0) > .8;
  expect(guarded.find(gate)![3]).toBeLessThan(scene('ruins-1').find(gate)![3] * .2);
});

it('keeps all twelve stage silhouettes distinct at spawn', () => {
  const scenes = LEVELS.map(({ id }) => JSON.stringify(scene(id).filter(m => m[3] > 20)));
  expect(new Set(scenes).size).toBe(12);
});

it('bounds scenery density and emits valid meshes across the world', () => {
  const counts: number[] = [];
  for (const { id } of LEVELS) {
    for (let k = -5; k <= 5; k++) {
      const meshes = scene(id, k * 1234, k * -953);
      counts.push(meshes.length);
      expect(meshes.every(m => m.slice(1).every(v => v === undefined || Number.isFinite(v))
        && m[5] > 0 && m[6] > 0 && m[7] > 0 && (m[11] ?? 0) >= 0 && (m[11] ?? 0) <= 1)).toBe(true);
    }
  }
  expect(Math.min(...counts)).toBeGreaterThan(1000);
  expect(Math.max(...counts)).toBeLessThanOrEqual(1600);
});

it('keeps distant scenery fixed across a grid boundary and shrinks nearby props', () => {
  const distant = (m: Mesh) => m[2] > 160 && m[2] < 360 && Math.abs(m[4]) < 220;
  const before = scene('peaks-1', -1).filter(distant);
  expect(before).toEqual(scene('peaks-1', 1).filter(distant));
  const fir = before.find(m => m[0] === 'cone' && m[6] > 10)!;
  const close = scene('peaks-1', fir[2], fir[4]);
  expect(close.some(m => m[0] === 'cone' && m[2] === fir[2] && m[4] === fir[4] && m[6] < fir[6] * .2)).toBe(true);

  const state = createGame({ levelId: 'peaks-1' });
  state.enemies.push({
    id: 1, kind: 'slime', x: fir[2], y: fir[4] - 40, hp: 1, maxHp: 1,
    flash: 0, bladeCooldown: 0, phase: 0, dead: false,
  });
  const guarded: Mesh[] = [];
  landscape((...mesh) => guarded.push(mesh), state, 480, 300);
  expect(guarded.some(m => m[0] === 'cone' && m[2] === fir[2] && m[4] === fir[4] && m[6] < fir[6] * .2)).toBe(true);
});

it('does not consume simulation randomness or change the game', () => {
  const state = createGame({ seed: 123 });
  const original = createGame({ seed: 123 });
  landscape(() => {}, state, 480, 300);
  expect(state).toEqual(original);
});
