/**
 * Звуковые эффекты, синтезированные через Web Audio API: без файлов и без зависимостей.
 * Только реагирует на GameEvent, состояние игры не читает и не меняет.
 */
import type { GameEvent } from '../core/types';
import { RateLimiter, SOUND_MIN_GAP, pickSounds, type SoundId } from './limiter';

/** Общая громкость, когда звук включён. */
const MASTER_VOLUME = 0.35;

/** Крошечный беззвучный WAV (0.1 с, 8 кГц, моно). */
const SILENT_WAV = 'data:audio/wav;base64,UklGRjIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQ4AAACAgICAgICAgICAgICA';

export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly limiter = new RateLimiter(SOUND_MIN_GAP);
  private on: boolean;
  private keepAlive: HTMLAudioElement | null = null;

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
      this.noise = this.makeNoise(this.ctx);
      // iOS может остановить контекст (звонок, сворачивание): возвращаем его при первой возможности
      this.ctx.addEventListener('statechange', () => this.resume());
    }
    this.resume();
    // Беззвучный буфер внутри жеста окончательно «будит» звук на iOS.
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.ctx.createBuffer(1, 1, 22050);
      src.connect(this.ctx.destination);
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
    if (this.keepAlive || typeof Audio === 'undefined') return;
    try {
      const el = new Audio(SILENT_WAV);
      el.loop = true;
      el.setAttribute('playsinline', '');
      this.keepAlive = el;
      void el.play().catch(() => { this.keepAlive = null; });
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
        this.tone(t, 320, 140, 0.05, 'sine', 0.18);
        break;
      case 'enemyKilled':
        // «хлопок»: щелчок шума через полосовой фильтр и короткий треугольник
        this.burst(t, 0.12, 1400, 0.35);
        this.tone(t, 260, 90, 0.1, 'triangle', 0.2);
        break;
      case 'playerHit':
        // низкий удар
        this.tone(t, 140, 45, 0.25, 'sine', 0.6);
        this.burst(t, 0.08, 500, 0.3);
        break;
      case 'levelUp':
        // восходящее арпеджио: до-ми-соль-до
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(t + i * 0.08, f, f, 0.16, 'square', 0.12));
        break;
      case 'gameOver':
        // нисходящий звук
        this.tone(t, 440, 70, 1.2, 'sawtooth', 0.22);
        this.tone(t + 0.05, 330, 55, 1.2, 'triangle', 0.25);
        break;
      case 'victory':
        // фанфара рассвета: соль-до-ми-соль и долгий аккорд до мажор
        [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone(t + i * 0.11, f, f, 0.18, 'square', 0.12));
        [523.25, 659.25, 783.99, 1046.5].forEach((f) => this.tone(t + 0.48, f, f, 1.1, 'triangle', 0.16));
        break;
      case 'bossSpawn':
        // низкий рог стража: квинта вверх и глухой удар, короче фанфары и поражения
        this.tone(t, 73.4, 146.8, 0.38, 'sawtooth', 0.26);
        this.tone(t + 0.04, 110, 220, 0.32, 'triangle', 0.16);
        this.burst(t, 0.14, 160, 0.32);
        break;
      case 'fireRing':
        this.burst(t, 0.24, 720, 0.24);
        break;
      case 'bossShot':
        // свист медленного снаряда: падающий синус и узкий шум, не удар по герою
        this.tone(t, 640, 210, 0.14, 'sine', 0.2);
        this.burst(t, 0.09, 1100, 0.14);
        break;
    }
  }

  /** Один тон с плавным изменением частоты и затуханием. */
  private tone(t: number, from: number, to: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Короткий всплеск шума через полосовой фильтр. */
  private burst(t: number, dur: number, freq: number, vol: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master!);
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
