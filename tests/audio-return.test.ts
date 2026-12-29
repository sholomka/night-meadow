import { afterEach, expect, it, vi } from 'vitest';
import { SoundPlayer } from '../src/audio/sound';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup() {
  vi.useFakeTimers();
  const play = vi.fn(async () => {});
  const resume = vi.fn(async () => {});
  const close = vi.fn(async () => {});
  const contexts: Context[] = [];
  class Context extends EventTarget {
    state = 'running';
    currentTime = 0;
    sampleRate = 8000;
    resume = resume;
    close = close;
    constructor() { super(); contexts.push(this); }
    createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
    createWaveShaper() { return { connect() {} }; }
    createBuffer() { return { getChannelData: () => new Float32Array(2) }; }
    createBufferSource() { return { connect() {}, start() {} }; }
  }
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('window', { AudioContext: Context });
  vi.stubGlobal('Audio', class {
    paused = true;
    setAttribute() {}
    play() { this.paused = false; return play(); }
    pause() { this.paused = true; }
  });
  const sound = new SoundPlayer(true);
  sound.unlock();
  return { sound, play, resume, close, contexts };
}

it('restarts iOS playback after returning without replacing a working audio context', () => {
  const { sound, play, resume, contexts } = setup();
  sound.background();
  contexts[0]!.state = 'interrupted';
  sound.recover();
  expect(play).toHaveBeenCalledTimes(2);
  expect(resume).toHaveBeenCalledOnce();
  contexts[0]!.currentTime = 1;
  vi.advanceTimersByTime(800);
  sound.unlock();
  expect(contexts).toHaveLength(1);
});

it('replaces a frozen audio clock on the next gesture', () => {
  const { sound, close, contexts } = setup();
  vi.advanceTimersByTime(800);
  sound.unlock();
  expect(close).toHaveBeenCalledOnce();
  expect(contexts).toHaveLength(2);
});
