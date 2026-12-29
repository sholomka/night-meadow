import { BAR_BEATS, STEPS_PER_BEAT, TRACKS, beatSeconds, scoreStep, trackHz, type MusicCue, type Track } from './score';
import { rushActive, tensionParameters, type Tension } from './tension';

const impulses = new WeakMap<BaseAudioContext, AudioBuffer>();

function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const cached = impulses.get(ctx);
  if (cached) return cached;
  const length = Math.ceil(ctx.sampleRate * 1.8);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (2 * Math.random() - 1) * (1 - i / length) ** 4;
  }
  impulses.set(ctx, buffer);
  return buffer;
}

export class Ambience {
  readonly bus: GainNode;
  private readonly pad: BiquadFilterNode;
  private readonly low: GainNode;
  private readonly room: ConvolverNode;
  private readonly drift: OscillatorNode;
  private readonly depth: GainNode;
  private readonly wet: GainNode;
  private readonly voices = new Set<AudioScheduledSourceNode>();
  private readonly start: number;
  private step = 0;
  private rush = false;
  private chordIndex = -1;
  private nextHeart = 0;
  private nextWhisper: number;
  private lastCutoff = NaN;
  private stopped = false;
  private duck = 1;
  private readonly track: Track;
  private readonly beatLength: number;

  constructor(private ctx: BaseAudioContext, output: AudioNode, private noise: AudioBuffer,
    readonly cue: MusicCue = { chapterId: 'meadow', stage: 1, boss: false },
    private seed = Math.floor(Math.random() * 65536)) {
    const t = ctx.currentTime;
    this.track = TRACKS[cue.chapterId];
    this.beatLength = beatSeconds(this.track, cue.boss);
    this.start = t;
    this.nextWhisper = t + 22 + Math.random() * 12;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.gain.setTargetAtTime(1, t, cue.boss ? 0.08 : 0.25);
    this.bus.connect(output);
    this.pad = ctx.createBiquadFilter();
    this.pad.type = 'lowpass';
    this.pad.Q.value = 0.65;
    this.pad.frequency.value = 860;
    this.pad.connect(this.bus);
    this.low = ctx.createGain();
    this.low.gain.value = 0;
    this.low.connect(this.pad);
    this.room = ctx.createConvolver();
    this.room.buffer = roomImpulse(ctx);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.18;
    this.room.connect(this.wet).connect(this.bus);
    this.pad.connect(this.room);
    this.drift = ctx.createOscillator();
    this.drift.frequency.value = 0.065;
    this.depth = ctx.createGain();
    this.depth.gain.value = 65;
    this.drift.connect(this.depth).connect(this.pad.frequency);
    this.drift.start(t);
  }

  private note(t: number, duration: number, attack: number, release: number, degree: number,
    type: OscillatorType, level: number, target: AudioNode, cents = 0): void {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = trackHz(this.track, degree);
    osc.detune.value = cents;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + Math.min(attack, duration - release));
    gain.gain.setValueAtTime(level, t + duration - release);
    gain.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    osc.connect(gain).connect(target);
    if (target === this.bus) gain.connect(this.room);
    this.voices.add(osc);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); this.voices.delete(osc); };
    osc.start(t);
    osc.stop(t + duration);
  }

  private playStep(step: number, t: number): void {
    const { track } = this;
    const mode = this.cue.boss ? 'boss' : this.rush ? 'rush' : 'calm';
    const { bar, chord, accent, melody } = scoreStep(track, this.cue.stage, step, this.seed, mode);
    const { bass, voices } = chord;
    const beat = step / STEPS_PER_BEAT;
    if (bar !== this.chordIndex) {
      this.chordIndex = bar;
      // После пропуска кадров оставляем время на атаку даже в конце такта.
      const duration = this.beatLength * (BAR_BEATS - beat % BAR_BEATS) + 0.7;
      const release = Math.min(1.2, duration * 0.65);
      for (const degree of voices) {
        this.note(t, duration, 0.55, release, degree, track.pad, track.pad === 'sawtooth' ? 0.016 : 0.026, this.pad, -3);
        this.note(t, duration, 0.8, release, degree, 'sawtooth', 0.009, this.pad, 4);
      }
      this.note(t, duration, 0.4, release, bass, 'triangle', 0.9, this.low);
    }
    if (mode === 'boss') {
      if (Number.isInteger(beat)) this.note(t, 0.55, 0.018, 0.46, bass, 'triangle', 0.055, this.pad);
      if (accent !== null) this.note(t, 0.62, 0.045, 0.45, accent, 'sawtooth', 0.038, this.pad);
    } else if (mode === 'rush') {
      if (Number.isInteger(beat)) this.note(t, 0.4, 0.01, 0.36, bass, 'sine', 0.036, this.pad);
      if (accent !== null) this.note(t, 0.32, 0.012, 0.29, accent, 'triangle', 0.031, this.bus);
    } else {
      if (beat % 2 === 0) this.note(t, 1.65, 0.16, 1.45, bass, 'sine', 0.026, this.pad);
      if (accent !== null) this.note(t, 1.2, 0.05, 1.1, accent, 'sine', 0.022, this.bus);
    }
    if (melody !== null) {
      const octave = track.scale.length;
      this.note(t, 2.8, 0.045, 2.74, melody, track.lead, track.lead === 'triangle' ? 0.05 : 0.062, this.bus);
      this.note(t, 0.93, 0.035, 0.88, melody + octave, 'sine', 0.012, this.bus);
      if (track.shimmer) this.note(t, 1.6, 0.02, 1.55, melody + 2 * octave, 'sine', 0.006, this.bus, 6);
    }
  }

  private wind(t: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 260;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.008, t + 1.8);
    gain.gain.linearRampToValueAtTime(0, t + 4);
    src.connect(band).connect(gain).connect(this.bus);
    this.voices.add(src);
    src.onended = () => { src.disconnect(); band.disconnect(); gain.disconnect(); this.voices.delete(src); };
    src.start(t);
    src.stop(t + 4);
  }

  update(input: Tension, heart: () => void, whisper: () => void): void {
    if (this.stopped) return;
    const t = this.ctx.currentTime;
    const { cutoffHz, lowGain, beatInterval } = tensionParameters(input);
    if (cutoffHz !== this.lastCutoff) {
      this.lastCutoff = cutoffHz;
      this.pad.frequency.setTargetAtTime(cutoffHz, t, 0.18);
      this.low.gain.setTargetAtTime(lowGain, t, 0.22);
    }
    // После задержки кадра пропускаем старые доли, сохраняя фазу фразы.
    this.rush = rushActive(input.danger, this.rush);
    const interval = this.beatLength / STEPS_PER_BEAT;
    this.step = Math.max(this.step, Math.ceil((t - this.start - 0.08) / interval));
    while (this.start + this.step * interval <= t + 0.08) {
      this.playStep(this.step, Math.max(t, this.start + this.step * interval));
      this.step++;
    }
    if (!beatInterval) this.nextHeart = 0;
    else if (t >= this.nextHeart) {
      heart();
      this.nextHeart = t + beatInterval;
    }
    if (t >= this.nextWhisper) {
      this.wind(t);
      whisper();
      this.nextWhisper = t + 26 + Math.random() * 18;
    }
  }

  /** Приглушает музыку (пауза, выбор улучшения), не прерывая её: при возврате она звучит дальше. */
  setDuck(level: number): void {
    if (this.stopped || level === this.duck) return;
    this.duck = level;
    this.bus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.3);
  }

  /** `fade` — постоянная затухания в секундах: короткая при выключении, длинная при смене темы. */
  stop(fade = 0.065): void {
    if (this.stopped) return;
    this.stopped = true;
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setTargetAtTime(0, t, fade);
    const end = t + Math.max(0.5, fade * 6);
    for (const source of this.voices) source.stop(end);
    this.drift.onended = () => {
      for (const node of [this.drift, this.depth, this.pad, this.low, this.room, this.wet, this.bus]) node.disconnect();
    };
    this.drift.stop(end);
  }
}
