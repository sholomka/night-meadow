import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/game';
import { createHeroProgress, xpForLevel } from '../src/core/hero-progress';
import { UPGRADES } from '../src/core/upgrades';
import { FIRE_RING } from '../src/core/config';
import { drawHero, heroLightAt } from '../src/render/hero';
import {
  auraStrength, BASE_GEAR, HERO_TIERS, RUN_TIER_LEVELS, heroGear, heroScale, heroTier, runOrbs, runTier, runTierBonus, moteCount, newLookText, nextHeroTier, runPower,
  tierReached, type HeroGear,
} from '../src/render/hero-tiers';
import { heroLookLabel, LookTracker } from '../src/ui/hero-camp';

/** Холст-самописец: считает вызовы рисования и запоминает цвета заливки. */
function recorder() {
  const calls: string[] = [];
  const fills = new Set<string>();
  let depth = 0;
  const gradient = { addColorStop: (_: number, c: string) => fills.add(c) };
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(t, key: string) {
      if (key in t) return t[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      return (...args: unknown[]) => {
        calls.push(key);
        if (key === 'save') depth++;
        if (key === 'restore') depth--;
        void args;
      };
    },
    set(t, key: string, value) {
      t[key] = value;
      if (key === 'fillStyle' && typeof value === 'string') fills.add(value);
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, fills, depth: () => depth };
}

const gearAt = (tier: number, extra: Partial<HeroGear> = {}): HeroGear => ({ ...BASE_GEAR, tier, ...extra });

describe('ступени облика героя', () => {
  it('уровни героя делятся на пять ступеней', () => {
    const names = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((r) => heroTier(r).id);
    expect(names).toEqual([
      'apprentice', 'apprentice', 'adept', 'adept', 'adept', 'master', 'master', 'master',
      'archmage', 'archmage', 'archmage', 'legend',
    ]);
    expect(HERO_TIERS.map((t) => t.index)).toEqual([0, 1, 2, 3, 4]);
  });

  it('мусор и отсутствие уровня — ученик, выход за 12 — легенда', () => {
    for (const r of [undefined, null, NaN, -3, 0, 'x']) expect(heroTier(r).id).toBe('apprentice');
    expect(heroTier(99).id).toBe('legend');
  });

  it('следующая ступень и момент нового облика', () => {
    expect(nextHeroTier(1)?.name).toBe('Adept');
    expect(nextHeroTier(7)?.minRank).toBe(9);
    expect(nextHeroTier(12)).toBeNull();
    expect(tierReached(2, 3)?.id).toBe('adept');
    expect(tierReached(3, 5)).toBeNull();
    expect(tierReached(4, 10)?.id).toBe('archmage');
    expect(tierReached(5, 4)).toBeNull();
    expect(newLookText(heroTier(3))).toBe('New look: Adept');
  });

  it('подпись лагеря называет ступень и следующую', () => {
    expect(heroLookLabel(1)).toBe('Look: Apprentice · next look at level 3: Adept');
    expect(heroLookLabel(12)).toBe('Look: Legend · final look');
  });

  it('лагерь вспыхивает только при росте ступени на глазах игрока', () => {
    const looks = new LookTracker();
    expect(looks.observe('mage', 4)).toBeNull();
    expect(looks.observe('mage', 5)).toBeNull();
    expect(looks.observe('mage', 6)?.name).toBe('Master');
    expect(looks.observe('mage', 6)).toBeNull();
    expect(looks.observe('warden', 9)).toBeNull();
  });
});

describe('разгорание героя в забеге', () => {
  it('растёт с уровнем забега и числом улучшений и упирается в 1', () => {
    expect(runPower(1, 0)).toBe(0);
    expect(runPower(6, 0)).toBeGreaterThan(0);
    expect(runPower(1, 8)).toBeGreaterThan(runPower(1, 4));
    expect(runPower(500, 0)).toBe(1);
    expect(runPower(NaN, NaN)).toBe(0);
  });

  it('свечение и искры растут со ступенью, прокачкой и эволюцией', () => {
    for (let t = 1; t < 5; t++) {
      expect(auraStrength(gearAt(t))).toBeGreaterThan(auraStrength(gearAt(t - 1)));
      expect(moteCount(gearAt(t))).toBeGreaterThan(moteCount(gearAt(t - 1)));
    }
    expect(moteCount(gearAt(0, { power: 1 }))).toBeGreaterThan(moteCount(gearAt(0)));
    expect(moteCount(gearAt(2, { lunar: true }))).toBeGreaterThan(moteCount(gearAt(2)));
    expect(auraStrength(gearAt(2, { solar: true }))).toBeGreaterThan(auraStrength(gearAt(2)));
  });

  it('heroGear читает уровень героя, прокачку и эволюции из состояния', () => {
    const fresh = createGame({ seed: 3 });
    expect(heroGear(fresh)).toEqual(BASE_GEAR);

    const progress = createHeroProgress();
    for (let l = 1; l < 9; l++) progress.warden.xp += xpForLevel(l);
    const state = createGame({ seed: 3, heroId: 'warden', heroProgress: progress });
    expect(heroGear(state).tier).toBe(3);

    state.player.level = 11;
    state.upgradeLevels = { orbit: 1, magnet: UPGRADES.magnet.maxLevel };
    expect(heroGear(state).power).toBeCloseTo(0.5);
    expect(heroGear(state).lunar).toBe(true);

    state.upgradeLevels.fireRate = UPGRADES.fireRate.maxLevel;
    state.stats.fireRingLevel = FIRE_RING.levels.length;
    expect(heroGear(state).solar).toBe(true);
  });
});

describe('рисунок ступеней', () => {
  for (const look of ['mage', 'warden', 'seer', 'knight'] as const) {
    it(`${look}: каждая ступень рисуется по-своему и богаче предыдущей`, () => {
      let prevCalls = 0;
      const palettes: string[] = [];
      for (let tier = 0; tier < 5; tier++) {
        const r = recorder();
        const light = drawHero(r.ctx, 100, 100, { walk: 1, run: 0.8, time: 2, facing: 1 }, look, gearAt(tier));
        expect(r.depth()).toBe(0);
        expect(r.calls.length).toBeGreaterThan(prevCalls);
        prevCalls = r.calls.length;
        palettes.push([...r.fills].sort().join());
        // Огонёк рядом с фигурой и близко к точке для кадров мигания.
        expect(Math.abs(light.x - 100)).toBeLessThan(26);
        expect(Math.abs(light.y - 100)).toBeLessThan(36);
        const blink = heroLightAt(look, 100, 100, 1, tier);
        expect(Math.hypot(blink.x - light.x, blink.y - light.y)).toBeLessThan(9);
      }
      expect(new Set(palettes).size).toBe(5);
    });
  }

  it('без ступени герой рисуется как раньше: ученик по умолчанию', () => {
    const a = recorder(), b = recorder();
    const pose = { walk: 0, run: 0, time: 0, facing: 1 as const };
    drawHero(a.ctx, 0, 0, pose, 'mage');
    drawHero(b.ctx, 0, 0, pose, 'mage', BASE_GEAR);
    expect(a.calls).toEqual(b.calls);
  });

  it('эволюции добавляют рисунок поверх героя', () => {
    const base = recorder(), evolved = recorder();
    const pose = { walk: 0, run: 0, time: 1, facing: -1 as const };
    drawHero(base.ctx, 0, 0, pose, 'seer', gearAt(1));
    drawHero(evolved.ctx, 0, 0, pose, 'seer', gearAt(1, { lunar: true, solar: true }));
    expect(evolved.calls.length).toBeGreaterThan(base.calls.length + 10);
  });

  it('уровень забега поднимает облик на ступень на каждом пороге, не выше легенды', () => {
    expect(runTierBonus(1)).toBe(0);
    expect(RUN_TIER_LEVELS.map(runTierBonus)).toEqual([1, 2, 3, 4]);
    expect(RUN_TIER_LEVELS.map(l => runTierBonus(l - 1))).toEqual([0, 1, 2, 3]);
    expect(runTier(1, 1).id).toBe('apprentice');
    expect(runTier(1, 3).id).toBe('adept');
    expect(runTier(1, 6).id).toBe('master');
    expect(runTier(3, 7).id).toBe('legend');
    expect(runTier(9, 30).id).toBe('legend');
    expect(runTier(undefined, NaN).id).toBe('apprentice');
  });

  it('новичок меняет ступень облика каждые два уровня забега: 3, 5, 7, 9', () => {
    const state = createGame({ seed: 3 });
    const tiers = [1, 3, 5, 7, 9].map(level => { state.player.level = level; return heroGear(state).tier; });
    expect(tiers).toEqual([0, 1, 2, 3, 4]);
  });

  it('каждый уровень забега что-то меняет в облике: руна на орбите и рост', () => {
    let previous = { orbs: runOrbs(1), scale: heroScale(0, 1) };
    expect(previous.orbs).toBe(0);
    for (let level = 2; level <= 15; level++) {
      const tier = runTier(1, level).index;
      const now = { orbs: runOrbs(level), scale: heroScale(tier, level) };
      expect(now.orbs).toBe(level - 1);
      expect(now.scale).toBeGreaterThan(previous.scale);
      previous = now;
    }
    expect(runOrbs(99)).toBeLessThanOrEqual(14);
    expect(heroScale(4, 99)).toBeLessThan(1.4);
    expect(runOrbs(NaN)).toBe(0);
  });
});
