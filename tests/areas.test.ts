import { describe, expect, it } from 'vitest';
import { area, constrain, type Area, type Zone } from '../src/core/areas';
import type { Vec } from '../src/core/types';

const objectives = {
  village: ['npc', 'key'],
  forest: ['shrine', 'shrine'],
  bridge: ['lever', 'lever'],
  crypt: ['key', 'lever'],
  temple: ['rune', 'rune', 'rune'],
  lair: ['shrine', 'shrine'],
} as const;

function clearance(map: Area, { x, y }: Vec) {
  let gap = Math.min(x, y, map.width - x, map.height - y);
  for (const b of map.blocks) {
    gap = Math.min(gap, Math.max(Math.abs(x - b.x) - b.w / 2, Math.abs(y - b.y) - b.h / 2));
  }
  return gap;
}

// Шаг сетки меньше толщины любого препятствия, все цели лежат на сетке.
function flood(map: Area, radius: number) {
  const step = 50;
  const visited = new Set<string>();
  const queue = [map.start];
  for (const { x, y } of queue) {
    for (const next of [{ x: x + step, y }, { x: x - step, y }, { x, y: y + step }, { x, y: y - step }]) {
      const key = [next.x, next.y].join();
      if (visited.has(key) || clearance(map, next) < radius) continue;
      visited.add(key);
      queue.push(next);
    }
  }
  return visited;
}

describe.each(Object.keys(objectives) as Zone[])('%s', zone => {
  const map = area(zone);
  const gate = map.sites.at(-1)!;
  const chest = map.sites.at(-2)!;

  it('leads through the objectives in order and leaves the chest off the trail', () => {
    expect(map.zone).toBe(zone);
    expect(map.sites.map(s => s.kind)).toEqual([...objectives[zone], 'chest', 'gate']);
    if (zone === 'temple') expect(map.sites.slice(0, 3).map(s => s.name)).toEqual(['Sun', 'Moon', 'Star']);
    expect(map.start.x).toBeLessThan(map.width / 10);
    expect(gate.x).toBeGreaterThan(map.width * 0.9);
    expect(map.path[0]).toEqual(map.start);
    expect(gate).toMatchObject(map.path.at(-1)!);
    let next = 0;
    for (const [i, point] of map.path.entries()) {
      if (i) expect(constrain(map, map.path[i - 1]!, point, 75)).toEqual(point);
      const target = map.sites[next]!;
      if (point.x === target.x && point.y === target.y) next++;
      expect(Math.hypot(point.x - chest.x, point.y - chest.y)).toBeGreaterThan(500);
    }
    expect(next).toBe(objectives[zone].length);
  });

  it('allows the player to reach every site and pack with room to dodge', () => {
    expect(map.packs.length).toBeGreaterThanOrEqual(8);
    expect(map.packs.length).toBeLessThanOrEqual(12);
    for (const b of map.blocks) expect(Math.min(b.w, b.h)).toBeGreaterThan(50);
    const reached = flood(map, 15);
    for (const pos of [map.start, ...map.sites, ...map.packs]) {
      expect(clearance(map, pos), JSON.stringify(pos)).toBeGreaterThanOrEqual(100);
      expect(reached.has([pos.x, pos.y].join()), JSON.stringify(pos)).toBe(true);
    }
    if (['forest', 'crypt', 'lair'].includes(zone)) {
      expect(clearance(map, { x: gate.x - 300, y: gate.y })).toBeGreaterThanOrEqual(600);
    }
  });
});

describe('constrain', () => {
  const map: Area = {
    ...area('village'),
    blocks: [
      { kind: 'wall', x: 500, y: 500, w: 20, h: 800 },
      { kind: 'wall', x: 300, y: 800, w: 400, h: 20 },
    ],
  };

  it('sweeps both ways across a thin wall and slides along its edge', () => {
    expect(constrain(map, { x: 200, y: 200 }, { x: 900, y: 600 }, 15)).toEqual({ x: 475, y: 600 });
    expect(constrain(map, { x: 900, y: 600 }, { x: 200, y: 200 }, 15)).toEqual({ x: 525, y: 200 });
    expect(constrain(map, { x: 475, y: 600 }, { x: 475, y: 100 }, 15)).toEqual({ x: 475, y: 100 });
  });

  it('stops in an inside corner and respects the world edges', () => {
    expect(constrain(map, { x: 200, y: 200 }, { x: 900, y: 900 }, 15)).toEqual({ x: 475, y: 775 });
    expect(constrain(map, { x: 50, y: 50 }, { x: -100, y: 3000 }, 15)).toEqual({ x: 15, y: 2585 });
  });
});
