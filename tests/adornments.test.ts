import { describe, expect, it, vi } from 'vitest';
import { createGame } from '../src/core/game';
import { drawAdornments, emitAdornments, type Ornament } from '../src/render/adornments';

const slots = ['crown', 'mantle', 'relic'] as const;
const rarities = ['common', 'rare', 'epic', 'legendary'] as const;
const items = slots.map((slot): Ornament => ({ slot, rarity: 'legendary', color: '#ab45cd' }));
type Part = Parameters<Parameters<typeof emitAdornments>[0]>;

function model(state: ReturnType<typeof createGame>, scale = 1, gear = items) {
  const parts: Part[] = [];
  emitAdornments((...args) => parts.push(args), gear, state, scale);
  return parts;
}

function canvas() {
  const g = {
    save: vi.fn(), restore: vi.fn(), scale: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    beginPath: vi.fn(), closePath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    fill: vi.fn(), stroke: vi.fn(), ellipse: vi.fn(), fillRect: vi.fn(),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
  };
  return g as typeof g & CanvasRenderingContext2D;
}

describe('hero adornments', () => {
  it('moves the crown and mantle with their own bones while the relic floats freely', () => {
    const state=createGame();
    const bones=new Float32Array(48);
    for (const i of [16,32]) bones[i]=bones[i+5]=bones[i+10]=bones[i+15]=1;
    bones[16+13]=3;
    bones[32+13]=7;
    for (const [index,item] of items.entries()) {
      const base=model(state,1,[item]);
      const heights:number[]=[];
      emitAdornments((_shape,_color,_x,y)=>heights.push(y),[item],state,1,bones);
      expect(heights[0]! - base[0]![3]).toBeCloseTo([7,3,0][index]!);
    }
  });
  it('leaves both renderers untouched with empty slots', () => {
    drawAdornments({} as CanvasRenderingContext2D, [], 'mage', 0, 1);
    expect(model(createGame(), 1, [])).toEqual([]);
  });

  it.each(slots)('adds visible detail at each rarity for %s', slot => {
    let count = 0, paths = 0;
    for (const rarity of rarities) {
      const gear = [{ slot, rarity, color: '#ab45cd' }];
      const parts = model(createGame(), 1, gear);
      expect(parts.length).toBeGreaterThan(count);
      expect(parts.some(p => p[1] === 0xab45cd)).toBe(true);
      count = parts.length;
      const g = canvas();
      drawAdornments(g, gear, 'knight', 2, -1);
      expect(g.beginPath.mock.calls.length).toBeGreaterThan(paths);
      paths = g.beginPath.mock.calls.length;
      expect(g.save.mock.calls.length).toBe(g.restore.mock.calls.length);
      expect(g.scale).toHaveBeenCalledWith(-1, 1);
    }
  });

  it.each(['mage', 'warden', 'seer', 'knight'] as const)('mirrors and scales %s about the player', heroId => {
    const state = createGame({ heroId });
    Object.assign(state.player, { x: 0, y: 0, facing: 1 });
    const base = model(state);
    Object.assign(state.player, { x: 107, y: -39, facing: -1 });
    const before = { ...state.player };
    const mirrored = model(state, 1.7);
    expect(state.player).toEqual(before);
    expect(mirrored).toHaveLength(base.length);
    mirrored.forEach((part, i) => {
      const original = base[i]!;
      expect(part[2]).toBeCloseTo(107 - original[2]*1.7);
      expect(part[3]).toBeCloseTo(original[3]*1.7);
      expect(part[4]).toBeCloseTo(-39 + original[4]*1.7);
      for (const axis of [5, 6, 7] as const) {
        expect(part[axis]).toBeCloseTo(original[axis]*1.7);
        expect(part[axis]).toBeGreaterThan(0);
      }
    });
  });

  it('floats the focus outside the silhouette and above the shoulders', () => {
    const state = createGame();
    state.player.facing = 1;
    const focus = () => model(state, 1, [items[2]!])[0]!;
    const start = focus();
    state.time += .5;
    expect(focus()[3]).not.toBeCloseTo(start[3]);
    expect(focus()[2]).toBeLessThan(state.player.x - 18);
    expect(focus()[3]).toBeGreaterThan(50);
  });
});
