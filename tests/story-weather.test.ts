import { expect, it, vi } from 'vitest';
import { createGame } from '../src/core/game';
import { drawWeather } from '../src/render/weather';

function canvas() {
  const addColorStop = vi.fn();
  const g = {
    save: vi.fn(), restore: vi.fn(), createLinearGradient: () => ({ addColorStop }),
    fillRect: vi.fn(), stroke: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
  };
  return { ...g, addColorStop, ctx: g as unknown as CanvasRenderingContext2D };
}

it('bounds rain work and keeps paused weather repeatable', () => {
  const s = createGame({ story: true, levelId: 'meadow-2', seed: 42 });
  const draw = () => {
    const g = canvas();
    drawWeather(g.ctx, s, 3840, 2160, false);
    expect(g.stroke).toHaveBeenCalledTimes(2);
    expect(g.restore).toHaveBeenCalledOnce();
    return g.lineTo.mock.calls;
  };
  const drops = draw();
  expect(drops).toHaveLength(128);
  expect(draw()).toEqual(drops);
  s.time++;
  expect(draw()).not.toEqual(drops);
});

it('leaves other modes alone and keeps fog without rain indoors or under reduced motion', () => {
  const g = canvas();
  drawWeather(g.ctx, createGame({ seed: 42 }), 400, 800, false);
  expect(g.save).not.toHaveBeenCalled();
  const s = createGame({ story: true, seed: 42 });
  drawWeather(g.ctx, s, 400, 800, true);
  s.time++;
  drawWeather(g.ctx, s, 400, 800, true);
  expect(g.addColorStop.mock.calls.slice(4)).toEqual(g.addColorStop.mock.calls.slice(0,4));
  s.story!.zone = 'crypt';
  drawWeather(g.ctx, s, 400, 800, false);
  expect(g.fillRect).toHaveBeenCalledTimes(3);
  expect(g.stroke).not.toHaveBeenCalled();
});
