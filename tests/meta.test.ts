import { describe, expect, it } from 'vitest';
import { META_BALANCE, PLAYER_START } from '../src/core/config';
import { createGame } from '../src/core/game';
import { buyMetaUpgrade, createMetaProgress, goldForRun, parseMetaProgress } from '../src/core/systems/meta';

describe('Постоянные улучшения', () => {
  it('начисляет золото за убийства и полные минуты', () => {
    expect(goldForRun({ kills: 12, time: 125 })).toBe(14);
    expect(goldForRun({ kills: 0, time: 59 })).toBe(0);
  });

  it('покупка списывает золото и сохраняет улучшение для нового забега', () => {
    const progress = { ...createMetaProgress(), gold: META_BALANCE.upgrades.heart.baseCost };
    const purchased = buyMetaUpgrade(progress, 'heart');
    expect(purchased.gold).toBe(0);
    const restored = parseMetaProgress(JSON.stringify(purchased));
    const game = createGame({ seed: 1, meta: restored });
    expect(game.player.hp).toBe(PLAYER_START.hp + META_BALANCE.upgrades.heart.hpPerLevel);
    expect(game.player.hp).toBe(game.player.maxHp);
    expect(createGame({ seed: 1 }).player.hp).toBe(PLAYER_START.hp);
    expect(progress.levels.heart).toBe(0);
    expect(buyMetaUpgrade(purchased, 'heart')).toBe(purchased);
  });

  it('сбрасывает повреждённое сохранение и не превышает пределы лавки', () => {
    expect(parseMetaProgress('{')).toEqual(createMetaProgress());
    const progress = parseMetaProgress('{"gold":100,"levels":{"heart":-3,"speed":999}}');
    expect(progress.levels).toEqual({ heart: 0, speed: META_BALANCE.upgrades.speed.maxLevel });
    expect(buyMetaUpgrade(progress, 'speed')).toBe(progress);
  });
});
