import { describe, expect, it } from 'vitest';
import { LEVELS, type LevelId, type LevelProgress } from '../src/core/levels';
import {
  clearedCount, isDawn, journeyPlan, nodeBadge, parseJourneySeen, regionState, seenFor, serializeJourneySeen,
} from '../src/ui/map-journey';
import { mapLayout, mapNodes, regionViews, selectNode, walkDuration } from '../src/ui/world-map';

/** Прогресс «пройдено первые n уровней». */
const cleared = (n: number): LevelProgress => ({
  stars: Object.fromEntries(LEVELS.slice(0, n).map(l => [l.id, 2])) as LevelProgress['stars'],
});

describe('состояние регионов на карте', () => {
  it('новый профиль: Луг открыт, остальное скрыто туманом', () => {
    const p = cleared(0);
    expect(['meadow', 'marsh', 'ruins', 'peaks'].map(c => regionState(p, c as never))).toEqual(['open', 'hidden', 'hidden', 'hidden']);
  });
  it('середина Топи: Луг освобождён, Топь открыта, дальше туман', () => {
    const p = cleared(4);
    expect(['meadow', 'marsh', 'ruins', 'peaks'].map(c => regionState(p, c as never))).toEqual(['freed', 'open', 'hidden', 'hidden']);
  });
  it('регион открывается, как только пройден последний уровень предыдущего', () => {
    expect(regionState(cleared(2), 'marsh')).toBe('hidden');
    expect(regionState(cleared(3), 'marsh')).toBe('open');
    expect(regionState(cleared(5), 'marsh')).toBe('open');
    expect(regionState(cleared(6), 'marsh')).toBe('freed');
  });
  it('вся кампания: все земли освобождены и наступил рассвет', () => {
    const p = cleared(24);
    expect(['meadow', 'marsh', 'ruins', 'peaks'].every(c => regionState(p, c as never) === 'freed')).toBe(true);
    expect(isDawn(p)).toBe(true);
    expect(isDawn(cleared(11))).toBe(false);
  });
  it('регионы карты несут состояние', () => {
    expect(regionViews(cleared(4), mapLayout('wide')).map(r => r.state)).toEqual(['freed', 'open', 'hidden', 'hidden']);
  });
  it('считает пройденное подряд, дыры в прогрессе не засчитываются', () => {
    expect(clearedCount(cleared(5))).toBe(5);
    expect(clearedCount({ stars: { 'meadow-1': 1, 'meadow-3': 1 } })).toBe(1);
  });
});

describe('знаки над узлами', () => {
  it('флаг, костёр у последнего пройденного, трофей на месте босса', () => {
    const p = cleared(5);
    const badges = LEVELS.map((_, i) => nodeBadge(p, i));
    expect(badges.slice(0, 6)).toEqual(['flag', 'flag', 'trophy', 'flag', 'campfire', null]);
    expect(badges.slice(6).every(b => b === null)).toBe(true);
  });
  it('если последним пройден босс, у него трофей, а не костёр', () => {
    expect(nodeBadge(cleared(3), 2)).toBe('trophy');
    expect(nodeBadge(cleared(12), 11)).toBe('trophy');
  });
  it('узлы карты получают знак', () => {
    const p = cleared(2);
    const nodes = mapNodes(p, selectNode(p, null), mapLayout('wide'));
    expect(nodes.map(n => n.badge).slice(0, 3)).toEqual(['flag', 'campfire', null]);
  });
});

describe('план анимации при показе карты', () => {
  it('ничего нового — анимации нет', () => {
    expect(journeyPlan(cleared(0), seenFor(cleared(0)))).toBeNull();
    expect(journeyPlan(cleared(5), seenFor(cleared(5)))).toBeNull();
  });
  it('первая победа: герой идёт от первого узла ко второму', () => {
    expect(journeyPlan(cleared(1), seenFor(cleared(0)))).toEqual({ from: 0, to: 1, walk: true, revealed: [], freed: [], dawn: false });
  });
  it('победа над боссом Луга: шаг к Топи, туман над Топью рассеивается, Луг освобождается', () => {
    expect(journeyPlan(cleared(3), seenFor(cleared(2)))).toEqual({
      from: 2, to: 3, walk: true, revealed: ['marsh'], freed: ['meadow'], dawn: false,
    });
  });
  it('если карту не видели несколько уровней, герой проходит весь путь', () => {
    const plan = journeyPlan(cleared(7), seenFor(cleared(2)))!;
    expect([plan.from, plan.to]).toEqual([2, 7]);
    expect(plan.revealed).toEqual(['marsh', 'ruins']);
    expect(plan.freed).toEqual(['meadow', 'marsh']);
  });
  it('финал: после босса последнего региона рассвет, герой остаётся на месте', () => {
    expect(journeyPlan(cleared(24), seenFor(cleared(23)))).toEqual({
      from: 23, to: 23, walk: false, revealed: [], freed: ['peaks'], dawn: true,
    });
    expect(journeyPlan(cleared(12), seenFor(cleared(12)))).toBeNull();
  });
  it('повтор уже пройденного уровня ничего не запускает', () => {
    expect(journeyPlan(cleared(4), { walked: 4, dawn: false })).toBeNull();
  });
  it('запомненное значение больше прогресса (сброс сохранения) не ломает план', () => {
    expect(journeyPlan(cleared(2), { walked: 9, dawn: true })).toBeNull();
  });
  it('время шага ограничено', () => {
    expect(walkDuration(2, 3)).toBeGreaterThan(0);
    expect(walkDuration(0, 11)).toBeLessThanOrEqual(3600);
    expect(walkDuration(3, 3)).toBe(0);
  });
});

describe('сохранение показанного', () => {
  const p = cleared(5);
  it('круг сериализации сохраняет значения', () => {
    const seen = { walked: 3, dawn: false };
    expect(parseJourneySeen(serializeJourneySeen(seen), p)).toEqual(seen);
  });
  it('нет записи или она повреждена — анимацию не повторяем', () => {
    const fallback = seenFor(p);
    for (const raw of [null, '', '{', 'null', '42', '"x"', '[]', '{"walked":"3"}', '{"walked":-1}', '{"walked":1.5}', '{"walked":99}', '{"walked":null}']) {
      expect(parseJourneySeen(raw, p)).toEqual(fallback);
    }
  });
  it('неверный dawn заменяется выводом из прогресса', () => {
    expect(parseJourneySeen('{"walked":12,"dawn":"yes"}', p)).toEqual({ walked: 12, dawn: false });
    expect(parseJourneySeen('{"walked":2}', p)).toEqual({ walked: 2, dawn: false });
  });
  it('прошлый финал не блокирует рассвет второй карты', () => {
    expect(parseJourneySeen('{"walked":12,"dawn":true}', cleared(12))).toEqual({ walked: 12, dawn: false });
  });
  it('любой id уровня из LEVELS ровно один раз проходит через план', () => {
    // По одному уровню: туман над регионом рассеивается ровно один раз.
    const reveals: string[] = [];
    let seen = seenFor(cleared(0));
    for (let n = 1; n <= LEVELS.length; n++) {
      const plan = journeyPlan(cleared(n), seen);
      reveals.push(...(plan?.revealed ?? []));
      seen = seenFor(cleared(n));
    }
    expect(reveals).toEqual(['marsh', 'ruins', 'peaks', 'marsh', 'ruins', 'peaks']);
    const id: LevelId = 'meadow-1';
    expect(LEVELS[0]!.id).toBe(id);
  });
});
