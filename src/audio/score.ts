/** Ре гармонический минор. Ступени отсчитываются от ре малой октавы. */
const SEMITONES = [0, 2, 3, 5, 7, 8, 11];
export const BEAT_SECONDS = 60 / 54;
export const CHORD_BEATS = 8;

// Dm — Bb — Gm — A7(b9 без квинты). Обращения удерживают голоса в одном регистре.
const CHORDS = [
  { bass: -7, voices: [0, 2, 4] },
  { bass: -9, voices: [0, 2, 5] },
  { bass: -11, voices: [-4, 0, 5] },
  { bass: -10, voices: [-1, 3, 5] },
] as const;

export function degreeHz(degree: number): number {
  const octave = Math.floor(degree / 7);
  const semitone = SEMITONES[degree - octave * 7]!;
  return 440 * 2 ** ((50 + 12 * octave + semitone - 69) / 12);
}

export function chordAt(beat: number) {
  return CHORDS[Math.floor(beat / CHORD_BEATS) % CHORDS.length]!;
}

// Пятинотная фраза занимает два аккорда. Изредка меняется только её ответ.
const MELODY = [11, null, null, 9, null, 8, null, null, 7, null, null, null, 9, null, null, null] as const;

export function motifAt(beat: number, seed: number): number | null {
  const position = beat % MELODY.length;
  const phrase = Math.floor(beat / MELODY.length);
  if (position === 12 && (phrase + seed) % 4 === 3) return 8;
  return MELODY[position] ?? null;
}
