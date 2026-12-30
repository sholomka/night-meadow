import { expect, it } from 'vitest';
import { browserFullscreenAvailable } from '../src/ui/fullscreen';

it('keeps native iOS out of web fullscreen even when WebKit supports it', () => {
  expect(browserFullscreenAvailable(true, true)).toBe(false);
  expect(browserFullscreenAvailable(true, false)).toBe(false);
});

it('preserves fullscreen in browsers that support it', () => {
  expect(browserFullscreenAvailable(false, true)).toBe(true);
  expect(browserFullscreenAvailable(false, false)).toBe(false);
});
