import { tensionParameters, type Tension } from './tension';

/** Непрерывный слой забега. Все источники замолкают вместе при выходе на паузу. */
export class Ambience {
  readonly bus: GainNode;
  private readonly root: OscillatorNode;
  private readonly fifth: OscillatorNode;
  private readonly overtone: GainNode;
  private readonly sources: AudioScheduledSourceNode[];
  private nextBeat = 0;
  private nextWhisper: number;
  private lastDanger = NaN;

  constructor(private ctx: AudioContext, output: AudioNode, noise: AudioBuffer) {
    const t = ctx.currentTime;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.gain.setTargetAtTime(1, t, 0.35);
    this.bus.connect(output);
    const voice = (hz: number, level: number) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      const gain = ctx.createGain();
      gain.gain.value = level;
      osc.connect(gain).connect(this.bus);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      return { osc, gain };
    };
    this.root = voice(73, 0.09).osc;
    const fifth = voice(106, 0.013);
    this.fifth = fifth.osc;
    this.overtone = fifth.gain;
    const drift = ctx.createOscillator();
    drift.frequency.value = 0.073;
    const depth = ctx.createGain();
    depth.gain.value = 13;
    drift.connect(depth);
    depth.connect(this.root.detune);
    depth.connect(this.fifth.detune);
    drift.onended = () => { drift.disconnect(); depth.disconnect(); };
    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 260;
    band.Q.value = 0.7;
    const air = ctx.createGain();
    air.gain.value = 0.055;
    wind.connect(band).connect(air).connect(this.bus);
    wind.onended = () => { wind.disconnect(); band.disconnect(); air.disconnect(); this.bus.disconnect(); };
    this.sources = [this.root, this.fifth, drift, wind];
    this.sources.forEach(source => source.start(t));
    this.nextWhisper = t + 6 + Math.random() * 8;
  }

  update(input: Tension, beat: () => void, whisper: () => void): void {
    const t = this.ctx.currentTime;
    const { rootHz, dissonanceGain, beatInterval } = tensionParameters(input);
    if (this.lastDanger !== input.danger) {
      this.lastDanger = input.danger;
      this.root.frequency.setTargetAtTime(rootHz, t, 0.45);
      this.fifth.frequency.setTargetAtTime(rootHz * 1.45, t, 0.7);
      this.overtone.gain.setTargetAtTime(dissonanceGain, t, 0.6);
    }
    if (!beatInterval) this.nextBeat = 0;
    else if (t >= this.nextBeat) {
      beat();
      this.nextBeat = t + beatInterval;
    }
    if (t >= this.nextWhisper) {
      whisper();
      this.nextWhisper = t + 9 + Math.random() * 16;
    }
  }

  stop(): void {
    const t = this.ctx.currentTime;
    this.bus.gain.setTargetAtTime(0, t, 0.065);
    this.sources.forEach(source => source.stop(t + 0.45));
  }
}
