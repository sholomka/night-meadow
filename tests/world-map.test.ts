import { describe, expect, it } from 'vitest';
import { LEVELS, recordLevel, type LevelId, type LevelProgress } from '../src/core/levels';
import { levelCard, mapLayout, mapNodes, regionViews, selectNode, starTotal, trailPath } from '../src/ui/world-map';
import { introFor, INTRO_MS, TRANSITION_MS } from '../src/ui/level-intro';
import { levelResult, nextLabel, outcomeStars } from '../src/ui/level-result';
import { objectiveHud } from '../src/ui/level-hud';
import { goalLabel, starString } from '../src/ui/level-text';

const progressOf = (stars: Partial<Record<LevelId, 1 | 2 | 3>>): LevelProgress => ({ stars });
const fresh = progressOf({});
const meadowDone = progressOf({ 'meadow-1': 3, 'meadow-2': 2, 'meadow-3': 1 });

describe('раскладка карты мира', () => {
  for (const orientation of ['wide', 'tall'] as const) {
    it(`${orientation}: двенадцать узлов, каждый внутри своего региона`, () => {
      const layout = mapLayout(orientation);
      expect(layout.nodes).toHaveLength(12);
      LEVELS.forEach((level, k) => {
        const region = layout.regions.find(r => r.id === level.chapterId)!;
        const p = layout.nodes[k % 12]!;
        expect(p.x).toBeGreaterThan(region.x);
        expect(p.x).toBeLessThan(region.x + region.w);
        expect(p.y).toBeGreaterThan(region.y);
        expect(p.y).toBeLessThan(region.y + region.h);
      });
    });
    it(`${orientation}: узлы не налезают друг на друга`, () => {
      const { nodes } = mapLayout(orientation);
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          expect(Math.hypot(nodes[i]!.x - nodes[j]!.x, nodes[i]!.y - nodes[j]!.y)).toBeGreaterThan(60);
        }
      }
    });
  }
  it('тропа проходит через все узлы', () => {
    const { nodes } = mapLayout('wide');
    const d = trailPath(nodes);
    expect(d.startsWith(`M${nodes[0]!.x} ${nodes[0]!.y}`)).toBe(true);
    expect(d.match(/C/g)).toHaveLength(nodes.length - 1);
    expect(d.endsWith(`${nodes.at(-1)!.x} ${nodes.at(-1)!.y}`)).toBe(true);
    expect(trailPath([])).toBe('');
  });
});

describe('узлы карты', () => {
  for (let start = 0; start < LEVELS.length; start += 12) {
    const page = LEVELS.slice(start, start + 12);
    it(`страница с ${page[0]!.id}: свои узлы, знаки, туман и звёзды`, () => {
      const progress = progressOf(Object.fromEntries(LEVELS.slice(0, start + 4).map(l => [l.id, 2])));
      const selected = page[1]!.id;
      const layout = mapLayout('tall');
      const nodes = mapNodes(progress, selected, layout);
      expect(nodes.map(n => n.id)).toEqual(page.map(l => l.id));
      expect(nodes[1]).toMatchObject({ selected: true, badge: 'flag' });
      expect(nodes[3]).toMatchObject({ badge: 'campfire' });
      expect(nodes[4]).toMatchObject({ current: true, status: 'open', badge: null });
      expect(regionViews(progress, layout, selected).map(r => [r.state, r.stars])).toEqual([
        ['freed', 6], ['open', 2], ['hidden', 0], ['hidden', 0],
      ]);
      if (start) {
        expect(levelCard(progress, selected).place).toContain('Eclipse');
        expect(mapNodes(progress, 'meadow-1', layout).every(n => n.status === 'cleared' && !n.current)).toBe(true);
      }
    });
  }
  it('новая кампания: первый узел текущий, остальные закрыты', () => {
    const nodes = mapNodes(fresh, selectNode(fresh, null), mapLayout('wide'));
    expect(nodes[0]).toMatchObject({ id: 'meadow-1', status: 'open', current: true, selected: true });
    expect(nodes.slice(1).every(n => n.status === 'locked' && !n.current)).toBe(true);
  });
  it('пройденные узлы со звёздами, текущий — следующий за ними', () => {
    const nodes = mapNodes(meadowDone, 'meadow-2', mapLayout('tall'));
    expect(nodes.slice(0, 3).map(n => [n.status, n.stars])).toEqual([['cleared', 3], ['cleared', 2], ['cleared', 1]]);
    expect(nodes[3]).toMatchObject({ id: 'marsh-1', status: 'open', current: true, selected: false });
    expect(nodes[1]!.selected).toBe(true);
    expect(nodes.filter(n => n.boss).map(n => n.id)).toEqual(['meadow-3', 'marsh-3', 'ruins-3', 'peaks-3']);
  });
  it('выбрать можно только открытый узел', () => {
    expect(selectNode(meadowDone, 'meadow-1')).toBe('meadow-1');
    expect(selectNode(meadowDone, 'marsh-1')).toBe('marsh-1');
    expect(selectNode(meadowDone, 'ruins-2')).toBe('marsh-1');
    expect(selectNode(fresh, 'nope' as LevelId)).toBe('meadow-1');
  });
  it('регионы считают свои звёзды и открываются по очереди', () => {
    const regions = regionViews(meadowDone, mapLayout('wide'));
    expect(regions.map(r => [r.name, r.stars, r.maxStars, r.unlocked])).toEqual([
      ['Meadow', 6, 9, true], ['Marsh', 0, 9, true], ['Ruins', 0, 9, false], ['Frost Peaks', 0, 9, false],
    ]);
    expect(starTotal(meadowDone)).toEqual({ stars: 6, max: LEVELS.length * 3 });
  });
});

describe('карточка уровня', () => {
  it('новый уровень: цель, нет результата, кнопка Play', () => {
    expect(levelCard(meadowDone, 'marsh-2')).toMatchObject({
      place: 'Chapter 2 · Marsh — Stage 5 of 24', name: 'Drowned Lights', goal: 'Defeat 520 enemies',
      best: 0, bestLabel: 'Not cleared yet', locked: true, playLabel: 'Play',
    });
  });
  it('пройденный уровень: лучший результат и повтор', () => {
    expect(levelCard(meadowDone, 'meadow-2')).toMatchObject({ best: 2, bestLabel: 'Best: ★★☆', locked: false, playLabel: 'Replay' });
  });
  it('подписи целей', () => {
    expect(goalLabel({ type: 'survive', seconds: 150 })).toBe('Survive 2:30');
    expect(goalLabel({ type: 'kills', count: 250 })).toBe('Defeat 250 enemies');
    expect(goalLabel({ type: 'boss', spawnAt: 60 })).toBe('Defeat the boss');
    expect(starString(1)).toBe('★☆☆');
  });
});

describe('заставка уровня', () => {
  it('при смене локации — переход с крупной надписью главы', () => {
    const view = introFor('marsh-1', 'meadow');
    expect(view).toMatchObject({ transition: true, chapterTitle: 'Chapter 2 — Marsh', stage: 'Stage 4 of 24 · Into the Fog', goal: 'Survive 5:00', ms: TRANSITION_MS });
    expect(view.description).toContain('Ghosts');
  });
  it('в той же локации — короткая заставка этапа', () => {
    expect(introFor('marsh-2', 'marsh')).toMatchObject({ transition: false, ms: INTRO_MS, goal: 'Defeat 520 enemies' });
  });
  it('первый забег за сессию показывает главу', () => {
    expect(introFor('meadow-1', null).transition).toBe(true);
  });
});

describe('цель в HUD', () => {
  it('выживание: сколько осталось и доля пройденного', () => {
    expect(objectiveHud({ type: 'survive', current: 78, target: 150 }, { type: 'survive', seconds: 150 }, 78))
      .toEqual({ text: 'Survive 1:12', fraction: 0.52 });
  });
  it('победы: счёт и не больше цели', () => {
    expect(objectiveHud({ type: 'kills', current: 140, target: 250 }, { type: 'kills', count: 250 }, 30))
      .toEqual({ text: 'Enemies 140/250', fraction: 0.56 });
    expect(objectiveHud({ type: 'kills', current: 260, target: 250 }, { type: 'kills', count: 250 }, 30).text).toBe('Enemies 250/250');
  });
  it('босс: ожидание появления, потом бой', () => {
    const goal = { type: 'boss', spawnAt: 60 } as const;
    expect(objectiveHud({ type: 'boss', current: 0, target: 1 }, goal, 40)).toEqual({ text: 'Boss in 0:20', fraction: 40 / 60 });
    expect(objectiveHud({ type: 'boss', current: 0, target: 1 }, goal, 61)).toEqual({ text: 'Defeat the boss', fraction: 0 });
    expect(objectiveHud({ type: 'boss', current: 1, target: 1 }, goal, 90)).toEqual({ text: 'Boss defeated', fraction: 1 });
  });
  it('нулевая цель не ломает полоску', () => {
    expect(objectiveHud({ type: 'kills', current: 0, target: 0 }, { type: 'kills', count: 0 }, 0).fraction).toBe(0);
  });
});

describe('итоги уровня', () => {
  it('звёзды берутся из события levelComplete своего уровня', () => {
    expect(outcomeStars({ type: 'levelComplete', levelId: 'meadow-1', stars: 2 }, 'meadow-1', 100, 100)).toBe(2);
    expect(outcomeStars({ type: 'levelComplete', levelId: 'meadow-2', stars: 1 }, 'meadow-1', 100, 100)).toBe(3);
    expect(outcomeStars(null, 'meadow-1', 10, 100)).toBe(1);
  });
  it('обычный этап: золото и Next level', () => {
    const before = progressOf({ 'meadow-1': 3 });
    const result = levelResult(before, recordLevel(before, 'meadow-2', 2), 'meadow-2', 2, 14);
    expect(result).toMatchObject({ next: 'meadow-3', nextIsNewChapter: false, campaignComplete: false, newBest: true, previousBest: 0, totalStars: 5 });
    expect(result.rewards).toEqual(['+14 gold']);
    expect(nextLabel(result)).toBe('Next level');
  });
  it('последний этап локации: награды за главу, новый герой и новая локация', () => {
    const before = progressOf({ 'meadow-1': 3, 'meadow-2': 3 });
    const result = levelResult(before, recordLevel(before, 'meadow-3', 1), 'meadow-3', 1, 0);
    expect(result.rewards).toEqual([
      'Meadow cleared: +5 health forever', 'New hero: Warden', 'New location: Marsh',
    ]);
    expect(result.nextIsNewChapter).toBe(true);
    expect(nextLabel(result)).toBe('Next · Marsh');
  });
  it('повтор с лучшим результатом отмечается, но награды за главу не повторяются', () => {
    const result = levelResult(meadowDone, recordLevel(meadowDone, 'meadow-3', 3), 'meadow-3', 3, 5);
    expect(result.rewards).toEqual(['+5 gold', 'New best: 3 stars']);
    const worse = levelResult(meadowDone, recordLevel(meadowDone, 'meadow-2', 1), 'meadow-2', 1, 0);
    expect(worse).toMatchObject({ newBest: false, previousBest: 2, rewards: [] });
  });
  it('последний уровень кампании ведёт к финалу', () => {
    const before = progressOf(Object.fromEntries(LEVELS.slice(0, -1).map(l => [l.id, 2])));
    const last = LEVELS.at(-1)!.id;
    const result = levelResult(before, recordLevel(before, last, 3), last, 3, 0);
    expect(result).toMatchObject({ next: null, campaignComplete: true, totalStars: LEVELS.length * 2 + 1, maxStars: LEVELS.length * 3 });
    expect(nextLabel(result)).toBe('Epilogue');
  });
});
