/**
 * Звуковые эффекты, синтезированные через Web Audio API: без файлов и без зависимостей.
 * Только реагирует на GameEvent, состояние игры не читает и не меняет.
 */
import type { GameEvent } from '../core/types';
import { Ambience } from './ambience';
import { cueKey, type MusicCue } from './score';
import type { Tension } from './tension';
import { RateLimiter, SOUND_MIN_GAP, pickSounds, type SoundId } from './limiter';

/** Общая громкость, когда звук включён. */
const MASTER_VOLUME = 0.35;

/** Крошечный беззвучный WAV (0.1 с, 8 кГц, моно). */
const SILENT_WAV = 'data:audio/wav;base64,UklGRjIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQ4AAACAgICAgICAgICAgICA';

export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private mix: WaveShaperNode | null = null;
  private ambience: Ambience | null = null;
  private noise: AudioBuffer | null = null;
  private readonly limiter = new RateLimiter(SOUND_MIN_GAP);
  private on: boolean;
  private keepAlive: HTMLAudioElement | null = null;
  private probe?: ReturnType<typeof setTimeout>;
  private stalledAt?: number;

  background(): void {
    clearTimeout(this.probe);
    this.probe = undefined;
    this.keepAlive?.pause();
    this.setTension(null);
  }

  recover(): void {
    if (!document.hidden && this.ctx) this.unlock();
  }

  // После возврата из фона WebKit иногда сообщает running при замерших аудиочасах.
  // Переоткрываем только неисправный контекст, на следующем жесте пользователя.
  private checkClock(ctx: AudioContext): void {
    if (this.probe !== undefined) return;
    const time = ctx.currentTime;
    this.probe = setTimeout(() => {
      this.probe = undefined;
      if (this.ctx === ctx && !document.hidden && ctx.currentTime === time) this.stalledAt = time;
    }, 750);
  }

  constructor(enabled: boolean, private volume = 100) {
    this.on = enabled;
  }

  get enabled(): boolean {
    return this.on;
  }

  /**
   * Создаёт AudioContext при первом жесте игрока (клик, клавиша, касание):
   * раньше браузер не разрешит воспроизведение. Безопасно вызывать много раз.
   * На iPhone звук открывает только touchend/click, поэтому вызываем и на них.
   */
  unlock(): void {
    if (document.hidden) return;
    if (this.ctx && (this.ctx.state === 'closed' || this.ctx.currentTime === this.stalledAt)) {
      const old = this.ctx;
      this.ctx = null;
      this.ambience = null;
      this.master?.disconnect();
      if (old.state !== 'closed') void old.close().catch(() => {});
      this.limiter.reset();
    }
    this.stalledAt = undefined;
    this.allowPlaybackOnSilent();
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return; // звук недоступен: игра работает и без него
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.outputVolume();
      this.master.connect(this.ctx.destination);
      this.mix = this.ctx.createWaveShaper();
      // Плавное насыщение суммы голосов до регулятора громкости.
      this.mix.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.5 * Math.tanh(2 * (i / 1024 - 1)));
      this.mix.connect(this.master);
      this.noise = this.makeNoise(this.ctx);
      // iOS может остановить контекст (звонок, сворачивание): возвращаем его при первой возможности
      const ctx = this.ctx;
      ctx.addEventListener('statechange', () => {
        if (ctx === this.ctx && !document.hidden) this.resume();
      });
    }
    this.resume();
    this.checkClock(this.ctx);
    // Беззвучный буфер внутри жеста окончательно «будит» звук на iOS.
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.ctx.createBuffer(1, 1, 22050);
      src.connect(this.ctx.destination);
      src.onended = () => src.disconnect();
      src.start(0);
    } catch { /* не критично */ }
  }

  private resume(): void {
    const state = this.ctx?.state as string | undefined;
    if (state === 'suspended' || state === 'interrupted') void this.ctx!.resume().catch(() => {});
  }

  /**
   * iPhone с выключенным звонком (боковой переключатель) глушит Web Audio.
   * Режим сессии «playback» и зацикленный беззвучный <audio> заставляют звук играть.
   */
  private allowPlaybackOnSilent(): void {
    try {
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
    } catch { /* не поддерживается */ }
    if (typeof Audio === 'undefined' || (this.keepAlive && !this.keepAlive.paused)) return;
    try {
      const el = this.keepAlive ?? new Audio(SILENT_WAV);
      el.loop = true;
      el.setAttribute('playsinline', '');
      this.keepAlive = el;
      void el.play().catch(() => { /* Повторим на следующем касании. */ });
    } catch { this.keepAlive = null; }
  }

  setEnabled(enabled: boolean): void {
    this.on = enabled;
    this.updateVolume();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.updateVolume();
  }

  private outputVolume(): number {
    return this.on ? MASTER_VOLUME * this.volume / 100 : 0;
  }

  private updateVolume(): void {
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.outputVolume(), t, 0.02);
    }
  }

  toggle(): boolean {
    this.setEnabled(!this.on);
    return this.on;
  }

  /** Громкость музыки на паузе и экране выбора улучшения. */
  static readonly HOLD_LEVEL = 0.45;
  /** Постоянная затухания старой темы при смене локации, этапа или начале боя с боссом, секунды. */
  static readonly CROSSFADE = 0.9;

  /**
   * `hold` — игра остановилась (пауза, выбор улучшения): музыка продолжает играть тише,
   * без сердцебиения и шёпота, и не начинается заново.
   * `cue` — какая тема должна звучать; при её смене старая тема плавно уступает новой.
   */
  setTension(input: Tension | null, hold = false, cue?: MusicCue): void {
    const ctx = this.ctx;
    if (hold && this.on && this.volume && ctx?.state === 'running' && (this.ambience || cue)) {
      this.ambience ??= new Ambience(ctx, this.mix!, this.noise!, cue);
      this.ambience.setDuck(SoundPlayer.HOLD_LEVEL);
      this.ambience.update({ hpFraction: 1, danger: 0 }, () => {}, () => {});
      return;
    }
    if (!input || !this.on || !this.volume || ctx?.state !== 'running') {
      this.ambience?.stop();
      this.ambience = null;
      return;
    }
    if (this.ambience && cue && cueKey(this.ambience.cue) !== cueKey(cue)) {
      this.ambience.stop(SoundPlayer.CROSSFADE);
      this.ambience = null;
    }
    this.ambience ??= new Ambience(ctx, this.mix!, this.noise!, cue);
    this.ambience.setDuck(1);
    const t = ctx.currentTime;
    const bus = this.ambience.bus;
    this.ambience.update(input, () => {
      this.tone(t, 94, 44, 0.14, 'sine', 0.060, bus);
      this.tone(t + 0.17, 81, 49, 0.10, 'sine', 0.036, bus);
    }, () => {
      this.burst(t, 1.4, 540, 0.006, bus, 0.35);
      this.burst(t + 0.12, 1.1, 1250, 0.002, bus, 0.4);
    });
  }

  playerShot(): void {
    if (this.on && this.volume && this.ctx?.state === 'running') {
      this.tone(this.ctx.currentTime, 235, 87, 0.09, 'triangle', 0.10);
    }
  }

  /** Проигрывает звуки на события одного кадра. */
  handleEvents(events: readonly GameEvent[]): void {
    const ctx = this.ctx;
    if (!this.on || !ctx || ctx.state !== 'running' || events.length === 0) return;
    for (const id of pickSounds(events, this.limiter, ctx.currentTime)) this.play(id, ctx.currentTime);
  }

  private play(id: SoundId, t: number): void {
    switch (id) {
      case 'enemyHit':
        // тихий «тук»: короткий синус, быстро падающий по высоте
        this.tone(t, 170, 72, 0.065, 'sine', 0.15);
        break;
      case 'enemyKilled':
        // «хлопок»: щелчок шума через полосовой фильтр и короткий треугольник
        this.burst(t, 0.16, 580, 0.22);
        this.tone(t, 165, 51, 0.16, 'triangle', 0.18);
        break;
      case 'playerHit':
        // низкий удар
        this.tone(t, 115, 40, 0.34, 'sine', 0.46);
        this.burst(t, 0.08, 500, 0.3);
        break;
      case 'levelUp':
        // восходящее арпеджио: до-ми-соль-до
        [261.6, 329.6, 392, 523.2].forEach((f, i) => this.tone(t + i * 0.08, f, f, 0.24, 'sine', 0.12));
        break;
      case 'gameOver':
        // нисходящий звук
        this.tone(t, 170, 49, 3.4, 'triangle', 0.26);
        this.tone(t + 0.08, 179, 52, 3.8, 'sine', 0.22);
        break;
      case 'victory':
        // На рассвете звуки тёплого аккорда вступают по одному.
        [196, 261.63, 329.63, 392].forEach((f, i) => this.tone(t + i * 0.16, f, f, 2.4, 'triangle', 0.16));
        break;
      case 'bossSpawn':
        // Рог стража опускается двумя расходящимися голосами.
        this.tone(t, 110, 61, 1.25, 'triangle', 0.31);
        this.tone(t + 0.19, 151, 87, 1.3, 'triangle', 0.21);
        this.burst(t, 0.14, 160, 0.32);
        break;
      case 'swarmWarning':
        for (const delay of [0, 0.22, 0.47]) this.burst(t + delay, 0.30, 820, 0.20);
        break;
      case 'fireRing':
        this.burst(t, 0.24, 720, 0.24);
        break;
      case 'spell':
        this.tone(t, 175, 660, .18, 'triangle', .17);
        this.tone(t+.06, 440, 880, .28, 'sine', .09);
        break;
      case 'ultimate':
        this.burst(t, .42, 900, .18);
        this.tone(t, 186, 46, .48, 'sine', .32);
        [294,440,587,880].forEach((hz,i) => this.tone(t+.045*i, hz*.8, hz, .46, 'triangle', .12));
        break;
      case 'bossPhase':
        this.tone(t, 168, 70, .62, 'triangle', .28);
        this.tone(t+.14, 150, 68, .55, 'triangle', .22);
        break;
      case 'bossImpact':
        this.burst(t, .29, 370, .26);
        this.tone(t, 128, 40, .25, 'sine', .3);
        break;
      case 'bossShot':
        // свист медленного снаряда: падающий синус и узкий шум, не удар по герою
        this.tone(t, 640, 210, 0.14, 'sine', 0.2);
        this.burst(t, 0.09, 1100, 0.14);
        break;
    }
  }

  /** Один тон с плавным изменением частоты и затуханием. */
  private tone(t: number, from: number, to: number, dur: number, type: OscillatorType, vol: number, bus: AudioNode = this.mix!): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.14, dur * 0.12));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(bus);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Короткий всплеск шума через полосовой фильтр. */
  private burst(t: number, dur: number, freq: number, vol: number, bus: AudioNode = this.mix!, attack = 0.01): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(bus);
    src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); };
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  /** Полсекунды белого шума; Math.random здесь можно — это не игровая логика. */
  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
}
