import type { ChapterId } from '../core/campaign';
import { baseStage, getLevel } from '../core/levels';
import type { GameState } from '../core/types';

/**
 * Музыка кампании: у каждой локации своя тема (тональность, гармония, темп, тембр),
 * у каждого этапа внутри локации — своя мелодия поверх той же гармонии.
 * Ступени отсчитываются от `root` по ладу `scale`; 7 ступеней — октава.
 */
export interface Chord {
  bass: number;
  voices: readonly number[];
}

export interface Track {
  id: ChapterId;
  /** MIDI-нота нулевой ступени. */
  root: number;
  scale: readonly number[];
  bpm: number;
  /** Четыре гармонии по восемь долей. */
  chords: readonly Chord[];
  /** Мелодии этапов 1–3: по 16 долей, null — пауза. */
  melodies: readonly (readonly (number | null)[])[];
  /** Изредка заменяет ноту на 12-й доле фразы, чтобы мотив не звучал механически. */
  answer: number;
  /** Тембр мелодии и пэда. */
  lead: OscillatorType;
  pad: OscillatorType;
  /** Добавить к мелодии тихий отзвук на две октавы выше (лёд, кристаллы). */
  shimmer: boolean;
}

export const CHORD_BEATS = 8;
const _ = null;

export const TRACKS: Record<ChapterId, Track> = {
  // Поляна: ре гармонический минор, «музыкальная шкатулка». Dm — Bb — Gm — A7.
  meadow: {
    id: 'meadow',
    root: 50,
    scale: [0, 2, 3, 5, 7, 8, 11],
    bpm: 54,
    chords: [
      { bass: -7, voices: [0, 2, 4] },
      { bass: -9, voices: [0, 2, 5] },
      { bass: -11, voices: [-4, 0, 5] },
      { bass: -10, voices: [-1, 3, 5] },
    ],
    melodies: [
      [11, _, _, 9, _, 8, _, _, 7, _, _, _, 9, _, _, _],
      [7, _, 9, _, 11, _, _, _, 12, _, _, 10, 9, _, _, _],
      [11, _, 11, 12, 11, _, 9, _, 9, _, 7, _, 8, _, _, _],
    ],
    answer: 8,
    lead: 'sine',
    pad: 'triangle',
    shimmer: false,
  },
  // Топь: ми натуральный минор, медленно и низко, как туман над водой. Em — C — Am — Bm.
  marsh: {
    id: 'marsh',
    root: 52,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bpm: 46,
    chords: [
      { bass: -7, voices: [0, 2, 4] },
      { bass: -9, voices: [0, 2, 5] },
      { bass: -11, voices: [-2, 0, 3] },
      { bass: -10, voices: [-1, 1, 4] },
    ],
    melodies: [
      [7, _, _, _, 9, _, _, 8, _, _, 7, _, _, _, _, _],
      [4, _, _, 7, _, _, 6, _, 5, _, _, _, 4, _, _, _],
      [9, _, 8, _, 7, _, _, _, 9, _, 10, _, 11, _, _, _],
    ],
    answer: 6,
    lead: 'sine',
    pad: 'sine',
    shimmer: false,
  },
  // Руины: до гармонический минор, колокольный тембр и шаг процессии. Cm — Fm — Ab — G.
  ruins: {
    id: 'ruins',
    root: 48,
    scale: [0, 2, 3, 5, 7, 8, 11],
    bpm: 60,
    chords: [
      { bass: -7, voices: [0, 2, 4] },
      { bass: -11, voices: [0, 3, 5] },
      { bass: -9, voices: [0, 2, 5] },
      { bass: -10, voices: [-1, 1, 4] },
    ],
    melodies: [
      [11, _, _, _, 10, _, 9, _, 10, _, _, _, _, _, _, _],
      [7, _, 9, _, 11, _, 12, _, 11, _, _, _, 10, _, _, _],
      [14, _, _, 13, 12, _, 11, _, 12, _, _, _, 11, _, _, _],
    ],
    answer: 9,
    lead: 'triangle',
    pad: 'sawtooth',
    shimmer: false,
  },
  // Ледяные пики: си дорийский, прозрачно и высоко, с ледяным отзвуком. Bm — E — A — F#m.
  peaks: {
    id: 'peaks',
    root: 47,
    scale: [0, 2, 3, 5, 7, 9, 10],
    bpm: 50,
    chords: [
      { bass: -7, voices: [0, 2, 4] },
      { bass: -11, voices: [0, 3, 5] },
      { bass: -8, voices: [-1, 1, 3] },
      { bass: -10, voices: [-1, 1, 4] },
    ],
    melodies: [
      [11, _, _, 9, _, _, 12, _, 10, _, _, _, _, _, _, _],
      [14, _, 11, _, 9, _, _, _, 13, _, 11, _, _, _, _, _],
      [7, _, 9, _, 11, _, 14, _, 13, _, _, 11, _, _, 8, _],
    ],
    answer: 12,
    lead: 'sine',
    pad: 'triangle',
    shimmer: true,
  },
};

/** Во время боя с боссом тема ускоряется во столько раз, а бас бьёт каждую долю. */
export const BOSS_TEMPO = 1.35;

/** Что сейчас должно звучать. Смена ключа — плавный переход к новой теме. */
export interface MusicCue {
  chapterId: ChapterId;
  stage: 1 | 2 | 3;
  boss: boolean;
}

/** Тема для текущего забега: локация и этап уровня, боевая версия — пока на поле живой босс. */
export function musicCue(state: Pick<GameState, 'levelId' | 'enemies'>): MusicCue {
  const { chapterId, stage } = getLevel(state.levelId);
  return { chapterId, stage: baseStage(stage), boss: state.enemies.some(enemy => enemy.kind === 'boss' && !enemy.dead) };
}

export const cueKey = (cue: MusicCue): string => `${cue.chapterId}-${cue.stage}${cue.boss ? '-boss' : ''}`;

export function beatSeconds(track: Track, boss = false): number {
  return 60 / (track.bpm * (boss ? BOSS_TEMPO : 1));
}

export function trackHz(track: Track, degree: number): number {
  const octave = Math.floor(degree / track.scale.length);
  const semitone = track.scale[degree - octave * track.scale.length]!;
  return 440 * 2 ** ((track.root + 12 * octave + semitone - 69) / 12);
}

export function trackChordAt(track: Track, beat: number): Chord {
  return track.chords[Math.floor(beat / CHORD_BEATS) % track.chords.length]!;
}

export function trackMotifAt(track: Track, stage: number, beat: number, seed: number): number | null {
  const melody = track.melodies[Math.min(Math.max(stage, 1), track.melodies.length) - 1]!;
  const position = beat % melody.length;
  const phrase = Math.floor(beat / melody.length);
  if (position === 12 && melody[12] !== null && (phrase + seed) % 4 === 3) return track.answer;
  return melody[position] ?? null;
}

// В аранжировке гармония движется вдвое быстрее исходной темы.
export const BAR_BEATS = CHORD_BEATS / 2;
export const STEPS_PER_BEAT = 4;
export type Arrangement = 'calm' | 'rush' | 'boss';

// Индексы голосов аккорда. В спокойной теме слышны короткие ответы,
// при наплыве — перебор с акцентами 3+3+2, у босса — низкие синкопы.
const figures = {
  calm: [
    [_, _, _, _,  _, _, 1, _,  _, _, _, _,  _, _, 2, _],
    [_, _, 2, _,  _, _, _, _,  _, _, 1, _,  0, _, _, _],
  ],
  rush: [
    [0, _, 1, 2,  _, 1, 0, _,  1, _, 2, 1,  _, 0, 2, 1],
    [2, 1, 0, _,  1, _, 2, 0,  _, 1, 2, _,  0, _, 1, 2],
  ],
  boss: [
    [2, _, _, _,  _, _, 1, _,  0, _, _, 0,  _, _, 1, _],
    [0, _, _, 1,  _, _, 2, _,  _, _, 1, _,  0, _, _, _],
  ],
};

export function scoreStep(track: Track, stage: number, step: number, seed: number, mode: Arrangement) {
  const beat = Math.floor(step / STEPS_PER_BEAT);
  const bar = Math.floor(beat / BAR_BEATS);
  const slot = step % (BAR_BEATS * STEPS_PER_BEAT);
  const chord = trackChordAt(track, bar * CHORD_BEATS);
  const variant = (bar + Math.floor(bar / track.chords.length) + seed + stage) % 2;
  const voice = figures[mode][variant]![slot];
  const accent = voice == null ? null : chord.voices[voice]! + (mode === 'rush' ? track.scale.length : 0);
  const melody = step % STEPS_PER_BEAT === 0 ? trackMotifAt(track, stage, beat, seed) : null;
  return { chord, bar, accent, melody };
}

// Прежний интерфейс партитуры: тема поляны, первый этап.
export const BEAT_SECONDS = beatSeconds(TRACKS.meadow);
export const degreeHz = (degree: number): number => trackHz(TRACKS.meadow, degree);
export const chordAt = (beat: number): Chord => trackChordAt(TRACKS.meadow, beat);
export const motifAt = (beat: number, seed: number): number | null => trackMotifAt(TRACKS.meadow, 1, beat, seed);
