import { describe, expect, it } from 'vitest';
import {
  CHAPTERS, HEROES, completeChapter, isChapterUnlocked, isHeroUnlocked, nextChapter, parseCampaign,
  type ChapterId,
} from '../src/core/campaign';
import { BALANCE, CAMPAIGN_HP_PER_CHAPTER, CHAPTER_WAVES, PLAYER_START, RUN_LENGTH, STATS_START } from '../src/core/config';
import { createGame, step } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';

const idle = { moveX: 0, moveY: 0 };

describe('Кампания', () => {
  it('открывает главы и героев парами после победы в предыдущей главе', () => {
    let progress = parseCampaign(null, 0);
    expect(completeChapter(progress, 'ruins')).toBe(progress);
    expect(CHAPTERS.map(c => nextChapter(c.id))).toEqual(['marsh', 'ruins', 'peaks', null]);
    for (const [index, chapter] of CHAPTERS.entries()) {
      expect(CHAPTERS.filter(c => isChapterUnlocked(progress, c.id))).toEqual(CHAPTERS.slice(0, index + 1));
      expect(HEROES.filter(h => isHeroUnlocked(progress, h.id))).toEqual([...HEROES.slice(0, index + 1), HEROES[4]]);
      const before = progress;
      progress = completeChapter(progress, chapter.id);
      expect(before.completed).toHaveLength(index);
      expect(completeChapter(progress, chapter.id)).toBe(progress);
      expect(parseCampaign(JSON.stringify(progress), 0)).toEqual(progress);
    }
    expect(progress.completed).toEqual(['meadow', 'marsh', 'ruins', 'peaks']);
  });

  it('восстанавливает победу старой версии и нормализует сохранение', () => {
    expect(parseCampaign(null, RUN_LENGTH - 1).completed).toEqual([]);
    for (const raw of [null, '{', '{"completed":42}']) {
      const restored = parseCampaign(raw, RUN_LENGTH);
      expect(restored.completed).toEqual(['meadow']);
      expect(isChapterUnlocked(restored, 'marsh')).toBe(true);
    }
    expect(parseCampaign('{"completed":["marsh","unknown","meadow","meadow"]}', 0).completed)
      .toEqual(['meadow', 'marsh']);
    expect(parseCampaign('{"completed":["ruins"]}', Infinity).completed).toEqual([]);
  });

  it('учитывает каждую главу один раз вместе с покупками в лавке', () => {
    const meta = { gold: 7, levels: { heart: 1, speed: 2 } };
    const shop = createGame({ meta });
    const run = createGame({ heroId: 'warden', campaign: { completed: ['meadow', 'meadow', 'marsh'] }, meta });
    expect(run.player.maxHp).toBe(shop.player.maxHp + 2 * CAMPAIGN_HP_PER_CHAPTER);
    expect(run.player.hp).toBe(run.player.maxHp);
    expect(run.player.speed).toBe(shop.player.speed);
    expect(shop.player.maxHp).toBeGreaterThan(PLAYER_START.hp);
  });

  it('начинает игру магом на поляне и применяет оружие выбранного героя с первого шага', () => {
    const mage = createGame();
    expect(mage).toMatchObject({ chapterId: 'meadow', heroId: 'mage', stats: STATS_START, upgradeLevels: {} });
    const warden = createGame({ heroId: 'warden' });
    const target = spawnEnemy(warden, 'golem', { x: BALANCE.orbitRadius, y: 0 });
    step(warden, idle, 0);
    expect(target.hp).toBeLessThan(target.maxHp);
    expect(warden.upgradeLevels.orbit).toBe(1);
    const seer = createGame({ heroId: 'seer' });
    spawnEnemy(seer, 'golem', { x: BALANCE.orbitRadius, y: 0 });
    expect(step(seer, idle, 0)).toContainEqual(expect.objectContaining({ type: 'lightning' }));
    expect(seer.upgradeLevels.lightning).toBe(1);
  });
});

function encounter(chapterId: ChapterId, time: number) {
  const state = createGame({ chapterId, seed: 17 });
  state.time = time - 0.01;
  state.spawnTimer = Infinity;
  state.player.x = 800;
  state.player.y = -500;
  step(state, idle, 0.02);
  const count = state.enemies.length;
  step(state, idle, 0.02);
  expect(state.enemies).toHaveLength(count);
  return state;
}

describe('Волны глав', () => {
  it('в Топи появляются призраки со всех сторон', () => {
    const { ghosts, interval } = CHAPTER_WAVES.marsh;
    expect(encounter('meadow', interval).enemies).toHaveLength(0);
    const { enemies, player } = encounter('marsh', interval);
    expect(enemies).toHaveLength(ghosts);
    expect(enemies.every(e => e.kind === 'ghost')).toBe(true);
    const quadrants = new Set(enemies.map(e => [e.x > player.x, e.y > player.y].join(',')));
    expect(quadrants.size).toBe(4);
    expect(encounter('marsh', interval).enemies).toEqual(enemies);
  });

  it('в горах големы наступают с одной стороны, следующая волна меняет сторону', () => {
    const { count, interval } = CHAPTER_WAVES.peaks;
    for (const wave of [1, 2]) {
      const { enemies, player, view } = encounter('peaks', wave * interval);
      expect(enemies).toHaveLength(count);
      const side = wave === 1 ? -1 : 1;
      expect(enemies.every(e => e.kind === 'golem' && side * (e.x - player.x) > view.w / 2)).toBe(true);
    }
  });

  it('в Руинах големы наступают двумя рядами, чередуя оси', () => {
    const { golemsPerSide, interval } = CHAPTER_WAVES.ruins;
    for (const wave of [1, 2]) {
      const { enemies, player, view } = encounter('ruins', wave * interval);
      expect(enemies).toHaveLength(golemsPerSide * 2);
      expect(enemies.every(e => e.kind === 'golem')).toBe(true);
      const offsets = enemies.map(e => wave === 1 ? e.x - player.x : e.y - player.y);
      const edge = (wave === 1 ? view.w : view.h) / 2;
      expect(offsets.filter(offset => offset < -edge)).toHaveLength(golemsPerSide);
      expect(offsets.filter(offset => offset > edge)).toHaveLength(golemsPerSide);
    }
  });
});
