import { describe, expect, it } from 'vitest';
import { ENEMIES, PATROL } from '../src/core/config';
import { createGame } from '../src/core/game';
import { createPatrol, patrolTarget, updatePatrol } from '../src/core/systems/patrol';
import { spawnEnemy } from '../src/core/systems/spawning';

type Area = Parameters<typeof updatePatrol>[2];

function setup(zone: Area['zone'] = 'village') {
  const s = createGame({ seed: 11 });
  const p = createPatrol();
  const a: Area = {
    zone, name: zone, start: { x: 100, y: 400 }, width: 2400, height: 800,
    blocks: [], sites: [], path: [], packs: [{ x: 800, y: 400 }, { x: 1900, y: 400 }],
  };
  function visit(x: number) {
    Object.assign(s.player, { x, y: 400 });
    updatePatrol(s, p, a, 1 / 60, []);
  }
  return { s, p, a, visit };
}

describe('story patrols', () => {
  it('scouts turn around, alert their pack and keep chasing after retreat', () => {
    const { s, p, visit } = setup();
    visit(100);
    expect(s.enemies).toHaveLength(0);
    visit(300);
    const scout = s.enemies[0]!;
    const home = { x: scout.x, y: scout.y };
    const end = patrolTarget(p, scout, s.player);
    expect(end).not.toEqual(home);
    expect(end).not.toBe(s.player);
    Object.assign(scout, end);
    visit(300);
    expect(patrolTarget(p, scout, s.player)).toEqual(home);
    visit(580);
    visit(100);
    for (const e of s.enemies) expect(patrolTarget(p, e, s.player)).toBe(s.player);
  });

  it('alerts surviving scouts on a lethal hit and leaves bosses alone', () => {
    const { s, p, visit } = setup();
    visit(300);
    const first = s.enemies.shift()!;
    first.dead = true;
    visit(300);
    expect(patrolTarget(p, s.enemies[0]!, s.player)).toBe(s.player);
    const boss = spawnEnemy(s, 'boss', { x: 600, y: 400 });
    expect(patrolTarget(p, boss, s.player)).toBe(s.player);
  });

  it('spends each ambush once and reinforces the next camp only on exploration', () => {
    const { s, p, visit } = setup();
    visit(300);
    const scouts = s.enemies.length;
    visit(800);
    expect(s.enemies.length).toBeGreaterThan(scouts);
    const count = s.nextId;
    s.enemies = [];
    for (let i = 0; i < 100; i++) {
      s.time += 60;
      visit(100);
      visit(800);
    }
    expect(s.nextId).toBe(count);
    visit(1400);
    expect(s.enemies).toHaveLength(scouts + 1);
    expect(p.idle.size).toBe(s.enemies.length);
  });

  it('uses six different local compositions and safe spawn positions', () => {
    const compositions = new Set<string>();
    for (const zone of Object.keys(PATROL.squads) as Area['zone'][]) {
      const { s, p, a, visit } = setup(zone);
      a.packs = [{ x: 10, y: 400 }];
      a.blocks = [{ kind: 'water', x: 80, y: 400, w: 60, h: 220 }];
      visit(10);
      const squad = PATROL.squads[zone];
      expect(s.enemies.map(e => e.kind)).toEqual([...squad.scouts, ...squad.ambush]);
      compositions.add(s.enemies.map(e => e.kind).join(','));
      for (const e of s.enemies) {
        const r = ENEMIES[e.kind].radius;
        expect(e.x).toBeGreaterThanOrEqual(r);
        expect(Math.abs(e.x - 80) >= 30 + r || Math.abs(e.y - 400) >= 110 + r).toBe(true);
        expect(Math.hypot(e.x - 10, e.y - 400)).toBeGreaterThanOrEqual(PATROL.safeDistance);
        expect(patrolTarget(p, e, s.player)).toBe(s.player);
      }
    }
    expect(compositions.size).toBe(6);
  });
});
