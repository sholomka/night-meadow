import { describe, expect, it } from 'vitest';
import type { HeroId } from '../src/core/campaign';
import { HERO_PROGRESS, PLAYER_START, STATS_START } from '../src/core/config';
import { createGame } from '../src/core/game';
import {
  applyHeroProgress, awardHeroXp, createHeroProgress, heroAwardLines, heroLevel, heroLevelUpNotice, heroXpForClear,
  capstoneProgress, parseHeroProgress, resetTalents, serializeHeroProgress, spendTalent, talentInfo, talentPoints, xpForLevel,
} from '../src/core/hero-progress';
import { damageEnemy } from '../src/core/systems/combat';
import type { Enemy, GameEvent } from '../src/core/types';

function leveled(level: number, heroId: HeroId = 'mage') {
  let xp = 0;
  for (let l = 1; l < level; l++) xp += xpForLevel(l);
  const progress = createHeroProgress();
  progress[heroId].xp = xp;
  return progress;
}

describe('Опыт героев', () => {
  it('награда растёт со звёздами, а повтор даёт меньше', () => {
    const first = heroXpForClear(3, 40, true);
    expect(first).toBeGreaterThan(heroXpForClear(1, 40, true));
    expect(heroXpForClear(3, 40, false)).toBeLessThan(first);
    expect(heroXpForClear(3, 40, false)).toBeGreaterThan(0);
  });

  it('начисляет опыт только выбранному герою и повышает уровень', () => {
    const award = awardHeroXp(createHeroProgress(), 'warden', { stars: 3, kills: 100, firstClear: true });
    expect(award.progress.warden.xp).toBe(award.xp);
    expect(award.progress.mage.xp).toBe(0);
    expect(award.levelAfter).toBeGreaterThan(award.levelBefore);
    expect(award.points).toBe(award.levelAfter - award.levelBefore);
    expect(heroLevelUpNotice(award)).toBe(`Hero level up! +${award.points} talent point${award.points === 1 ? '' : 's'}`);
    expect(heroAwardLines(award).some((l) => l.includes('talent point'))).toBe(true);
  });

  it('повторный проход одного уровня определяется по списку пройденных', () => {
    const first = awardHeroXp(createHeroProgress(), 'mage', { stars: 2, kills: 10, levelId: 'meadow-1' });
    const again = awardHeroXp(first.progress, 'mage', { stars: 2, kills: 10, levelId: 'meadow-1' });
    expect(first.firstClear).toBe(true);
    expect(again.firstClear).toBe(false);
    expect(again.xp).toBeLessThan(first.xp);
    expect(again.progress.mage.cleared).toEqual(['meadow-1']);
  });

  it('уровень героя ограничен максимумом', () => {
    const progress = createHeroProgress();
    let current = progress;
    for (let i = 0; i < 200; i++) current = awardHeroXp(current, 'mage', { stars: 3, kills: 500, firstClear: true }).progress;
    expect(heroLevel(current.mage)).toBe(HERO_PROGRESS.maxLevel);
    expect(parseHeroProgress(serializeHeroProgress(current)).mage.xp).toBe(current.mage.xp);
  });
});

describe('Таланты', () => {
  it('очко даётся за уровень и тратится по одному', () => {
    const progress = leveled(3);
    expect(talentPoints(progress.mage)).toBe(2);
    const once = spendTalent(progress, 'mage', 'might');
    expect(once.mage.talents.might).toBe(1);
    expect(talentPoints(once.mage)).toBe(1);
    expect(progress.mage.talents.might).toBe(0);
  });

  it('без очков и сверх максимума потратить нельзя', () => {
    const none = createHeroProgress();
    expect(spendTalent(none, 'mage', 'might')).toBe(none);
    let rich = leveled(HERO_PROGRESS.maxLevel);
    const max = HERO_PROGRESS.talents.find((t) => t.id === 'quickcast')!.maxLevel;
    for (let i = 0; i < max; i++) rich = spendTalent(rich, 'mage', 'quickcast');
    expect(rich.mage.talents.quickcast).toBe(max);
    expect(spendTalent(rich, 'mage', 'quickcast')).toBe(rich);
    expect(spendTalent(rich, 'mage', 'nope' as never)).toBe(rich);
  });

  it('сброс возвращает очки', () => {
    const spent = spendTalent(leveled(2), 'mage', 'vigor');
    const reset = resetTalents(spent, 'mage');
    expect(talentPoints(reset.mage)).toBe(1);
    expect(resetTalents(reset, 'mage')).toBe(reset);
  });

  it('таланты меняют характеристики нового забега', () => {
    let progress = leveled(HERO_PROGRESS.maxLevel);
    for (const id of ['might', 'precision', 'quickcast', 'vigor', 'stride', 'mending', 'gatherer', 'signature'] as const) {
      progress = spendTalent(progress, 'mage', id);
    }
    const base = createGame({ seed: 1 });
    const game = createGame({ seed: 1, heroProgress: progress });
    expect(game.stats.damage).toBeGreaterThan(base.stats.damage);
    expect(game.stats.critChance).toBeGreaterThan(0);
    expect(game.stats.cooldown).toBeLessThan(base.stats.cooldown);
    expect(game.player.maxHp).toBe(PLAYER_START.hp + HERO_PROGRESS.perLevel.hp);
    expect(game.player.hp).toBe(game.player.maxHp);
    expect(game.player.speed).toBeGreaterThan(base.player.speed);
    expect(game.stats.regen).toBeGreaterThan(0);
    expect(game.stats.magnet).toBe(STATS_START.magnet + HERO_PROGRESS.perLevel.magnet);
    expect(game.stats.pierce).toBe(1);
    expect(base.stats.critChance).toBe(0);
  });

  it('фирменный талант усиливает оружие своего героя', () => {
    const warden = spendTalent(leveled(2, 'warden'), 'warden', 'signature');
    const seer = spendTalent(leveled(2, 'seer'), 'seer', 'signature');
    expect(createGame({ seed: 1, heroId: 'warden', heroProgress: warden }).stats.orbitBlades)
      .toBe(createGame({ seed: 1, heroId: 'warden' }).stats.orbitBlades + 1);
    expect(createGame({ seed: 1, heroId: 'seer', heroProgress: seer }).stats.lightningLevel)
      .toBe(createGame({ seed: 1, heroId: 'seer' }).stats.lightningLevel + 1);
    // Таланты одного героя не влияют на другого.
    expect(createGame({ seed: 1, heroId: 'mage', heroProgress: warden }).stats).toEqual(createGame({ seed: 1 }).stats);
  });

  it('критический удар наносит двойной урон', () => {
    const state = createGame({ seed: 1 });
    state.stats.critChance = 1;
    const enemy = { hp: 100, maxHp: 100, x: 0, y: 0, dead: false, flash: 0, knockback: undefined } as unknown as Enemy;
    const events: GameEvent[] = [];
    damageEnemy(state, enemy, 5, events);
    expect(enemy.hp).toBe(100 - 5 * HERO_PROGRESS.critMultiplier);
  });

  it('applyHeroProgress не падает на пустом прогрессе', () => {
    const state = createGame({ seed: 1 });
    const before = structuredClone(state.stats);
    applyHeroProgress(state, createHeroProgress());
    expect(state.stats).toEqual(before);
    expect(state.heroRank).toBe(1);
  });

  it('забег знает уровень героя из лагеря', () => {
    expect(createGame({ seed: 1 }).heroRank).toBeUndefined();
    for (const [heroId, level] of [['mage', 3], ['warden', 7], ['seer', 12]] as const) {
      const progress = leveled(level, heroId);
      const state = createGame({ seed: 1, heroId, heroProgress: progress });
      expect(state.heroRank).toBe(heroLevel(progress[heroId]));
      expect(state.heroRank).toBe(level);
    }
  });
});

describe('Вершины ветвей', () => {
  it('требует вложений в свою ветку, тратит одно очко и возвращает все при сбросе', () => {
    let progress = leveled(12);
    progress.mage.cleared = ['meadow-1'];
    for (const id of ['vigor', 'vigor', 'stride', 'mending', 'might', 'precision', 'quickcast'] as const) {
      progress = spendTalent(progress, 'mage', id);
    }
    expect(capstoneProgress(progress.mage, 'deadeye')).toEqual({ invested: 3, required: 4, locked: true });
    expect(spendTalent(progress, 'mage', 'deadeye')).toBe(progress);
    progress = spendTalent(progress, 'mage', 'might');
    const before = createGame({ seed: 1, heroProgress: progress });
    progress = spendTalent(progress, 'mage', 'deadeye');
    expect(spendTalent(progress, 'mage', 'deadeye')).toBe(progress);
    progress = spendTalent(progress, 'mage', 'evergreen');
    expect(talentPoints(progress.mage)).toBe(1);
    expect(parseHeroProgress(serializeHeroProgress(progress))).toEqual(progress);
    const after = createGame({ seed: 1, heroProgress: progress });
    expect(after.stats.critChance).toBeCloseTo(before.stats.critChance + HERO_PROGRESS.deadeye.crit);
    expect(after.stats.cooldown).toBeCloseTo(before.stats.cooldown * (1 - HERO_PROGRESS.deadeye.cooldown));
    expect(after.player.maxHp).toBe(before.player.maxHp + HERO_PROGRESS.evergreen.hp);
    expect(after.player.hp).toBe(after.player.maxHp);
    expect(after.stats.regen).toBeCloseTo(before.stats.regen + HERO_PROGRESS.evergreen.regen);
    const reset = resetTalents(progress, 'mage');
    expect(reset.mage).toEqual({ ...leveled(12).mage, cleared: ['meadow-1'] });
    expect(talentPoints(reset.mage)).toBe(11);
  });

  it.each(['mage', 'warden', 'seer', 'knight'] as const)('усиливает фирменное оружие героя %s', (heroId) => {
    let progress = leveled(6, heroId);
    for (const id of ['signature', 'signature', 'gatherer', 'gatherer'] as const) {
      progress = spendTalent(progress, heroId, id);
    }
    const before = createGame({ seed: 1, heroId, heroProgress: progress });
    progress = spendTalent(progress, heroId, 'mastery');
    expect(talentPoints(progress[heroId])).toBe(0);
    const { mastery } = HERO_PROGRESS;
    expect(talentInfo(heroId, 'mastery').name).toBe(mastery[heroId].name);
    const { stats, player } = createGame({ seed: 1, heroId, heroProgress: progress });
    switch (heroId) {
      case 'mage':
        expect(stats.pierce).toBe(before.stats.pierce + mastery.mage.pierce);
        expect(stats.critChance).toBeCloseTo(before.stats.critChance + mastery.mage.crit);
        break;
      case 'warden':
        expect(stats.orbitBlades).toBe(before.stats.orbitBlades + mastery.warden.blades);
        expect(player.speed).toBeCloseTo(before.player.speed * (1 + mastery.warden.speed));
        break;
      case 'seer':
        expect(stats.lightningLevel).toBe(before.stats.lightningLevel + mastery.seer.lightning);
        expect(stats.magnet).toBe(before.stats.magnet + mastery.seer.magnet);
        break;
      case 'knight':
        expect(stats.frostDuration).toBeCloseTo(before.stats.frostDuration + mastery.knight.duration);
        expect(stats.regen).toBeCloseTo(before.stats.regen + mastery.knight.regen);
        break;
    }
  });
});

describe('Разбор сохранений', () => {
  it('сохраняет старые вложения и не списывает очки за недоступные вершины', () => {
    const old = {
      xp: leveled(12).mage.xp, cleared: ['meadow-1', 'meadow-2'],
      talents: { might: 2, precision: 1, quickcast: 1, vigor: 1, stride: 1, mending: 1, gatherer: 1, signature: 2 },
    };
    const parsed = parseHeroProgress(JSON.stringify({ mage: old }));
    expect(parsed.mage).toEqual({ ...old, talents: { ...old.talents, deadeye: 0, evergreen: 0, mastery: 0 } });
    expect(talentPoints(parsed.mage)).toBe(1);
    const invalid = { ...old, talents: { ...old.talents, evergreen: 1, mastery: 1 } };
    expect(parseHeroProgress(JSON.stringify({ mage: invalid }))).toEqual(parsed);
  });

  it('мусор и пустое значение дают начальный прогресс', () => {
    for (const raw of [null, '', '{', '[]', '42', '"x"', 'null']) {
      expect(parseHeroProgress(raw)).toEqual(createHeroProgress());
    }
  });

  it('повреждённые поля заменяются, лишние очки отбрасываются', () => {
    const raw = JSON.stringify({
      mage: { xp: 'много', talents: { might: 99, ghost: 4 }, cleared: [1, 'meadow-1', 'meadow-1'] },
      warden: { xp: -5, talents: { vigor: 3 } },
      seer: { xp: xpForLevel(1), talents: { might: 5, vigor: 5, stride: 4 } },
    });
    const parsed = parseHeroProgress(raw);
    expect(parsed.mage.xp).toBe(0);
    expect(parsed.mage.talents.might).toBe(0);
    expect(parsed.mage.cleared).toEqual(['meadow-1']);
    expect(parsed.warden.xp).toBe(0);
    expect(parsed.warden.talents.vigor).toBe(0);
    // Герой 2-го уровня имеет одно очко: остальное отброшено.
    expect(Object.values(parsed.seer.talents).reduce((a, b) => a + b, 0)).toBe(1);
    expect(talentPoints(parsed.seer)).toBe(0);
  });

  it('сохранение и чтение возвращают тот же прогресс', () => {
    const progress = spendTalent(leveled(4), 'mage', 'might');
    expect(parseHeroProgress(serializeHeroProgress(progress))).toEqual(progress);
  });
});
