import { expect, it } from 'vitest';
import { area, terrain } from '../src/core/areas';
import { CHAPTER_ENEMIES, PLAYER_START } from '../src/core/config';
import { createGame } from '../src/core/game';
import { BASE_LEVELS as LEVELS } from '../src/core/levels';
import { bearing, clearPath } from '../src/core/navigation';
import { journey, nextSite, startStory, storyBrief, traps, updateStory } from '../src/core/story';
import type { GameEvent } from '../src/core/types';

const levels = LEVELS.filter(l => l.chapterId !== 'meadow');
const use = { moveX: 0, moveY: 0, interact: true };

it('gives every area a distinct route, layout and briefing', () => {
  const maps = LEVELS.flatMap(({ id }) => journey(id).map(zone => area(zone, id)));
  for (const key of ['name', 'path', 'blocks'] as const) {
    expect(new Set(maps.map(a => JSON.stringify(a[key]))).size).toBe(24);
  }
  expect(new Set(LEVELS.flatMap(({ id }) => journey(id).map(z => storyBrief(id, z)))).size).toBe(24);
});

it.each(levels)('$id has clear roads, camps and reachable caches', ({ id }) => {
  for (const zone of journey(id)) {
    const a = area(zone, id);
    expect(terrain({ zone, levelId: id, used: [] })).toBe(a);
    expect(a.zone).toBe(zone);
    expect(a.sites.at(-1)?.kind).toBe('gate');
    for (const [i, p] of a.path.entries()) {
      if (i) expect.soft(clearPath(a, a.path[i-1]!, p, PLAYER_START.radius), a.name + ' leg ' + i).toBe(true);
    }
    for (const p of [...a.packs, ...a.sites]) {
      expect.soft(a.blocks.some(b => Math.abs(b.x-p.x) < b.w/2 + PLAYER_START.radius &&
        Math.abs(b.y-p.y) < b.h/2 + PLAYER_START.radius), a.name + JSON.stringify(p)).toBe(false);
    }
    const chest = a.sites.find(v => v.kind === 'chest')!;
    let pos = a.start;
    for (let i = 0; i < 100 && pos !== chest; i++) {
      const next = bearing(a, pos, chest, PLAYER_START.radius, true);
      expect(clearPath(a, pos, next, PLAYER_START.radius)).toBe(true);
      pos = next;
    }
    expect(pos, a.name).toBe(chest);
  }
});

it.each(levels)('$id restores the correct second map without village rewards', ({ id, stage }) => {
  const s = createGame({ levelId: id });
  const { maxHp } = s.player, { damage } = s.stats;
  startStory(s, { level: 1, xp: 0, skills: [], tempered: true, charm: true });
  const q = s.story!;
  expect(q.levelId).toBe(id);
  expect(q.zone).toBe(journey(id)[1]);
  expect(s.player).toMatchObject({ ...terrain(q).start, maxHp });
  expect(s.stats.damage).toBe(damage);
  if (stage === 2) {
    expect(terrain(q).sites[1]?.kind).toBe('lever');
    expect(traps(q)[0]).toMatchObject(terrain(q).path[1]!);
    q.used.push(0, 1);
    expect(traps(q)).toEqual([]);
  }
});

it.each(levels)('$id uses local dialogue, guards and rune clues', ({ id, stage, chapterId }) => {
  const s = createGame({ levelId: id });
  startStory(s);
  const q = s.story!, sites = terrain(q).sites;
  const events: GameEvent[] = [];
  if (stage === 2) q.used = sites.slice(0, -1).map((_, i) => i);
  if (stage === 3) q.used = [0];
  const target = stage === 3 ? sites[2]! : nextSite(q);
  s.player.x = target.x;
  s.player.y = target.y;
  updateStory(s, q, use, events);
  if (stage === 2) {
    expect(CHAPTER_ENEMIES[chapterId]).toContain(s.enemies.find(e => e.id === q.guard)?.kind);
  } else {
    if (stage === 3) expect(q.used).toEqual([]);
    expect(events).toContainEqual({ type: 'dialogue', text: stage === 3 ? storyBrief(id, q.zone) : target.dialogue,
      speaker: stage === 3 ? undefined : target.name });
  }
});
