import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { BASE_LEVELS as LEVELS } from '../src/core/levels';
import { expedition, type Point } from '../src/render/three/expedition';

type Instance = Parameters<Parameters<typeof expedition>[0]>;
const stops: Point[] = (['visit', 'hold', 'hunt', 'boss'] as const).map((kind, i) => ({
  x: 170 + i*1100, y: 0, radius: 90, name: kind, kind,
}));

function render(s = createGame(), index = 0, extent = 320, route = stops) {
  const calls: Instance[] = [];
  expedition((...args) => calls.push(args), s, route, index, extent, extent);
  return calls;
}

describe('expedition', () => {
  it('gives each level its own landmark silhouette and palette', () => {
    const shapes = new Set<string>(), palettes = new Set<string>();
    for (const { id } of LEVELS) {
      const s = createGame({ levelId: id });
      const calls = render(s);
      const model = calls.filter(c => c[3] > 6);
      expect(model.length).toBeGreaterThan(5);
      shapes.add(JSON.stringify(model.map(([shape, , ...geometry]) => [shape, ...geometry])));
      palettes.add(JSON.stringify([...new Set(model.map(c => c[1]))].sort()));
      expect(calls.every(c => c.slice(1).every(n => n === undefined || Number.isFinite(n)))).toBe(true);
      expect(calls.every(c => c[5] > 0 && c[6] > 0 && c[7] > 0)).toBe(true);
    }
    expect(shapes.size).toBe(12);
    expect(palettes.size).toBe(12);
  });

  it('keeps the active seal complete even on a wide view of the entire journey', () => {
    for (const { id } of LEVELS) {
      const s = createGame({ levelId: id });
      for (const [i, stop] of stops.entries()) {
        const calls = render(s, i, 5000);
        expect(calls.length).toBeLessThanOrEqual(350);
        const ring = calls.filter(c => c[0] === 'box' && (c[11] ?? 0) > .7 &&
          Math.abs(Math.hypot(c[2]-stop.x, c[4]-stop.y)-stop.radius) < .001);
        expect(ring).toHaveLength(32);
      }
    }
  });

  it('dims completed and future stops and leaves the objective clear', () => {
    const s = createGame();
    const bright = (i: number) => render(s,i,320,stops.slice(0,1)).filter(c => (c[11] ?? 0) > .7 && c[3] < 3);
    expect(bright(0).length).toBeGreaterThan(60);
    expect(bright(1)).toHaveLength(0);
    expect(bright(-1)).toHaveLength(0);
    expect(render(s).filter(c => Math.hypot(c[2]-170,c[4]) < 90).every(c => c[3]+c[6] < 5)).toBe(true);
  });

  it('anchors trail stones to the world and culls remote routes', () => {
    const s = createGame();
    s.player.x = 700;
    const stones = () => render(s,1,200).filter(c => c[3] === .25 && Math.abs(c[2]-700) < 150);
    const before = stones();
    expect(before.length).toBeGreaterThan(6);
    s.player.x += 22;
    expect(stones()).toEqual(expect.arrayContaining(before));
    s.player.y = -2000;
    expect(render(s)).toEqual([]);
    expect(render(s,0,5000,[])).toEqual([]);
  });

  it('lowers scenery in front of the player', () => {
    const s = createGame();
    s.player.x = 170;
    s.player.y = -160;
    expect(render(s,0,320,stops.slice(0,1)).every(c => c[3]+c[6] < 6)).toBe(true);
  });
});
