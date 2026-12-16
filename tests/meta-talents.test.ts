import { describe, expect, it } from 'vitest';
import { META_TALENTS, PLAYER_START, STATS_START } from '../src/core/config';
import { chooseUpgrade, createGame, step } from '../src/core/game';
import {
  META_TALENT_IDS, buyMetaTalent, buyMetaUpgrade, createMetaProgress, goldForRun, parseMetaProgress,
  talentMaxLevel, type MetaProgress,
} from '../src/core/systems/meta';
import { updatePickups } from '../src/core/systems/pickups';
import { hasSynergy } from '../src/core/systems/synergy';
import type { GameState } from '../src/core/types';
import { talentCard } from '../src/ui/talents';

const { effects, talents } = META_TALENTS;
const idle = { moveX: 0, moveY: 0 };
const withTalents = (owned: MetaProgress['talents'], gold = 0): MetaProgress =>
  ({ ...createMetaProgress(), gold, talents: owned });

/** Ставит на героя смертельную угрозу и делает один шаг. */
function strike(state: GameState) {
  state.player.hp = 1;
  state.player.invuln = 0;
  state.enemies = [{ id: state.nextId++, kind: 'golem', x: state.player.x, y: state.player.y,
    hp: 1e6, maxHp: 1e6, flash: 0, bladeCooldown: 0, phase: 0, dead: false }];
  return step(state, idle, 0.01);
}

describe('meta talents', () => {
  it('buying a talent deducts gold and persists through the save', () => {
    const cost = talents.whetstone.costs[0];
    const bought = buyMetaTalent({ ...createMetaProgress(), gold: cost + 5 }, 'whetstone');
    expect(bought.gold).toBe(5);
    expect(parseMetaProgress(JSON.stringify(bought))).toEqual(bought);
  });

  it('keeps talents when a shared upgrade is bought', () => {
    const bought = buyMetaUpgrade(withTalents({ whetstone: 1 }, 1000), 'heart');
    expect(bought.talents).toEqual({ whetstone: 1 });
  });

  it('refuses a purchase without gold', () => {
    const poor = { ...createMetaProgress(), gold: talents.whetstone.costs[0] - 1 };
    expect(buyMetaTalent(poor, 'whetstone')).toBe(poor);
  });

  it('blocks a talent until its prerequisites are met', () => {
    const locked = withTalents({ whetstone: 1 }, 10000);
    expect(buyMetaTalent(locked, 'kindled')).toBe(locked);
    expect(talentCard(locked, 'kindled')).toMatchObject({ affordable: false, status: 'Requires Whetstone 2 · 1500 gold' });
    expect(buyMetaTalent(buyMetaTalent(locked, 'whetstone'), 'kindled').talents?.kindled).toBe(1);
    const halfway = withTalents({ foresight: 1 }, 10000);
    expect(buyMetaTalent(halfway, 'lore')).toBe(halfway);
  });

  it('respects level caps when buying and loading', () => {
    for (const id of META_TALENT_IDS) {
      const maxed = withTalents(Object.fromEntries(META_TALENT_IDS.map((t) => [t, talentMaxLevel(t)])), 1e6);
      expect(buyMetaTalent(maxed, id)).toBe(maxed);
      expect(talentCard(maxed, id).status).toBe('Mastered');
    }
    expect(parseMetaProgress('{"talents":{"whetstone":99,"lore":-1,"unknown":3,"kindled":"1"}}').talents)
      .toEqual({ whetstone: talentMaxLevel('whetstone') });
  });

  it('leaves the Daily Challenge run untouched', () => {
    // Daily создаётся без мета-прогресса: те же опции, что в main.ts.
    const state = createGame({ seed: 20261216, levelId: 'meadow-1', heroId: 'mage' });
    expect(state.talents).toBeUndefined();
    expect(state.stats).toEqual(STATS_START);
    expect(state).toMatchObject({ phase: 'playing', upgradeLevels: {}, upgradeChoices: [] });
    expect(strike(state)).toContainEqual({ type: 'gameOver' });
  });

  it('loads old saves without talents', () => {
    const old = parseMetaProgress('{"gold":50,"levels":{"heart":2,"speed":1}}');
    expect(old).toEqual({ gold: 50, levels: { heart: 2, speed: 1 }, talents: {} });
    expect(createGame({ seed: 1, meta: old }).talents).toBeUndefined();
    expect(createGame({ seed: 1, meta: { gold: 0, levels: old.levels } }).phase).toBe('playing');
  });

  it('changes starting stats at run start', () => {
    const state = createGame({ seed: 1, meta: withTalents({ whetstone: 3, lodestone: 2, scavenger: 3 }) });
    expect(state.stats.damage).toBeCloseTo(STATS_START.damage * (1 + 3 * effects.damagePerLevel));
    expect(state.stats.magnet).toBeCloseTo(STATS_START.magnet * (1 + 2 * effects.magnetPerLevel));
    expect(state.player.hp).toBe(PLAYER_START.hp);
    expect(goldForRun({ kills: 100, time: 0, talents: state.talents })).toBe(130);
  });

  it('pulls crystals faster with Lodestone', () => {
    const travel = (meta?: MetaProgress) => {
      const state = createGame({ seed: 1, meta });
      state.gems = [{ x: 100, y: 0, value: 1, collected: false }];
      updatePickups(state, 0.05, []);
      return 100 - state.gems[0]!.x;
    };
    expect(travel(withTalents({ lodestone: 1 }))).toBeCloseTo(travel() * (1 + effects.pullSpeedPerLevel));
  });

  it.each([
    ['mage', 'pierce'], ['warden', 'orbit'], ['seer', 'lightning'], ['knight', 'damage'],
  ] as const)('gives the %s a bonus weapon level', (heroId, upgrade) => {
    const plain = createGame({ seed: 1, heroId });
    const state = createGame({ seed: 1, heroId, meta: withTalents({ kindled: 1 }) });
    expect(state.upgradeLevels[upgrade]).toBe((plain.upgradeLevels[upgrade] ?? 0) + 1);
    expect(state.stats).not.toEqual(plain.stats);
  });

  it('opens the run with a free upgrade choice that keeps level 1', () => {
    const state = createGame({ seed: 1, meta: withTalents({ foresight: 1 }) });
    expect(state.phase).toBe('levelUp');
    expect(state.upgradeChoices).toHaveLength(3);
    chooseUpgrade(state, state.upgradeChoices[0]!);
    expect(state).toMatchObject({ phase: 'playing', player: { level: 1, xp: 0 } });
  });

  it('gives no free choice when a story run resumes from a checkpoint', () => {
    const state = createGame({ seed: 1, story: true, meta: withTalents({ foresight: 1 }),
      checkpoint: { level: 1, xp: 0, skills: [], tempered: false, charm: false } });
    expect(state.phase).toBe('playing');
  });

  it('unlocks a synergy one passive level earlier with Moonlit Lore', () => {
    for (const [meta, expected] of [[withTalents({ lore: 1 }), true], [createMetaProgress(), false]] as const) {
      const state = createGame({ seed: 1, heroId: 'warden', meta });
      state.upgradeLevels.speed = 1;
      expect(hasSynergy(state, 'moonTrail')).toBe(expected);
    }
  });

  it('revives at most once with Second Wind', () => {
    // Зерно подбирается: шанс меньше единицы, нужен забег с удачным броском.
    const state = Array.from({ length: 50 }, (_, seed) => createGame({ seed, meta: withTalents({ secondWind: 2 }) }))
      .find((candidate) => strike(candidate).some((e) => e.type === 'revived'))!;
    expect(state.phase).toBe('playing');
    expect(state.player.hp).toBe(Math.ceil(state.player.maxHp * effects.reviveHpShare));
    expect(strike(state)).toContainEqual({ type: 'gameOver' });
    expect(state.phase).toBe('dead');
  });

  it('can fail the Second Wind roll and never rolls without the talent', () => {
    const outcomes = Array.from({ length: 50 }, (_, seed) => {
      const state = createGame({ seed, meta: withTalents({ secondWind: 1 }) });
      strike(state);
      return state.phase;
    });
    expect(new Set(outcomes)).toEqual(new Set(['playing', 'dead']));
    const plain = createGame({ seed: 1 });
    expect(strike(plain)).toContainEqual({ type: 'gameOver' });
  });
});
