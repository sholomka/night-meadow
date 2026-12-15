import { describe, expect, it } from 'vitest';
import { createGame, step } from '../src/core/game';
import { spawnEnemy } from '../src/core/systems/spawning';
import { isOnScreen, nearestEnemy } from '../src/core/systems/weapons';
import type { GameState } from '../src/core/types';

const idle = { moveX: 0, moveY: 0 };

it('Story Auto waits for a target, tracks the nearest and yields to manual aim', () => {
  const s = createGame({story:true,levelId:'meadow-1',seed:5});
  const auto = {...idle,autoFire:true};
  s.fireTimer=0;
  step(s,auto,.01);
  expect(s.projectiles).toHaveLength(0);
  const {x,y}=s.player;
  spawnEnemy(s,'slime',{x:x+160,y});
  spawnEnemy(s,'slime',{x:x+80,y:y+40});
  step(s,auto,.01);
  const shot=s.projectiles[0]!;
  expect(shot.vy/shot.vx).toBeCloseTo(.5);
  s.fireTimer=0;
  step(s,{...auto,attack:{x:-1,y:0}},.01);
  expect(s.projectiles.at(-1)!.vx).toBeLessThan(0);
  s.fireTimer=0;
  step(s,idle,.01);
  expect(s.story?.aim).toBeUndefined();
  expect(s.fireTimer).toBe(0);
});

function quiet(): GameState {
  const s = createGame({ seed: 5, view: { w: 800, h: 500 } });
  s.spawnTimer = Infinity;
  return s;
}

describe('прицел только по видимым врагам', () => {
  it('враг за краем кадра не становится целью', () => {
    const s = quiet();
    spawnEnemy(s, 'slime', { x: s.player.x + 600, y: s.player.y });
    expect(nearestEnemy(s)).toBeUndefined();
    step(s, idle, 1 / 60);
    expect(s.projectiles).toHaveLength(0);
  });

  it('враг в кадре становится целью и маг стреляет', () => {
    const s = quiet();
    spawnEnemy(s, 'slime', { x: s.player.x + 300, y: s.player.y });
    expect(nearestEnemy(s)).toBeDefined();
    step(s, idle, 1 / 60);
    expect(s.projectiles.length).toBeGreaterThan(0);
  });

  it('выбирает ближайшего среди видимых, а не ближайшего вообще', () => {
    const s = quiet();
    const hidden = spawnEnemy(s, 'slime', { x: s.player.x - 450, y: s.player.y });
    const visible = spawnEnemy(s, 'slime', { x: s.player.x + 350, y: s.player.y });
    expect(nearestEnemy(s)).toBe(visible);
    expect(isOnScreen(s, hidden)).toBe(false);
  });

  it('враг, выглядывающий краем, считается видимым', () => {
    const s = quiet();
    const e = spawnEnemy(s, 'slime', { x: s.player.x + 400 + 3, y: s.player.y });
    expect(isOnScreen(s, e)).toBe(true);
  });

  it('на узком экране телефона дальность меньше, чем на широком', () => {
    const s = quiet();
    s.view = { w: 360, h: 640 };
    const e = spawnEnemy(s, 'slime', { x: s.player.x + 300, y: s.player.y });
    expect(isOnScreen(s, e)).toBe(false);
  });
});
