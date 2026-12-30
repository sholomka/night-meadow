import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/core/campaign';
import { createGame } from '../src/core/game';
import { baseStage, LEVELS } from '../src/core/levels';
import {
  BOSS_TEMPO, CHORD_BEATS, TRACKS, beatSeconds, cueKey, musicCue, trackChordAt, trackHz, trackMotifAt,
} from '../src/audio/score';

const midi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

describe('музыка локаций', () => {
  it('у каждой локации своя тема: тональность, лад или темп', () => {
    const signatures = new Set(CHAPTERS.map(({ id }) => {
      const t = TRACKS[id];
      return `${t.root % 12}:${t.scale.join(',')}:${t.bpm}`;
    }));
    expect(signatures.size).toBe(CHAPTERS.length);
    for (const { id } of CHAPTERS) expect(TRACKS[id].id).toBe(id);
  });

  it('все ноты темы лежат в её ладу и в слышимом регистре', () => {
    for (const { id } of CHAPTERS) {
      const track = TRACKS[id];
      const pitchClasses = track.scale.map(s => (track.root + s) % 12);
      for (const stage of [1, 2, 3]) {
        for (let beat = 0; beat < 64; beat++) {
          const { bass, voices } = trackChordAt(track, beat);
          expect(trackChordAt(track, beat)).toBe(trackChordAt(track, beat - beat % CHORD_BEATS));
          const note = trackMotifAt(track, stage, beat, 1);
          const melody = note === null ? [] : [note, note + 7, ...(track.shimmer ? [note + 14] : [])];
          for (const degree of [bass, ...voices, ...melody]) {
            const m = midi(trackHz(track, degree));
            expect(m).toBeCloseTo(Math.round(m));
            expect(pitchClasses).toContain(Math.round(m) % 12);
          }
          expect(trackHz(track, bass)).toBeGreaterThan(40);
          if (note !== null) {
            expect(trackHz(track, note)).toBeGreaterThan(190);
            expect(trackHz(track, note)).toBeLessThan(1000);
          }
        }
      }
    }
  });

  it('у каждого этапа своя мелодия, у каждой фразы есть паузы', () => {
    for (const { id } of CHAPTERS) {
      const phrases = [1, 2, 3].map(stage => Array.from({ length: 16 }, (_, i) => trackMotifAt(TRACKS[id], stage, i, 0)));
      expect(new Set(phrases.map(p => p.join())).size).toBe(3);
      for (const phrase of phrases) {
        const notes = phrase.filter(n => n !== null).length;
        expect(notes).toBeGreaterThanOrEqual(3);
        expect(notes).toBeLessThanOrEqual(10);
      }
    }
  });

  it('тема выбирается по уровню, бой с боссом ускоряет её', () => {
    for (const level of LEVELS) {
      const state = createGame({ levelId: level.id, seed: 1 });
      expect(musicCue(state)).toEqual({ chapterId: level.chapterId, stage: baseStage(level.stage), boss: false });
    }
    const fight = createGame({ levelId: 'ruins-3', seed: 1 });
    const calm = cueKey(musicCue(fight));
    fight.enemies.push({ ...fight.enemies[0]!, id: 999, kind: 'boss', x: 0, y: 0, hp: 1, maxHp: 1 } as never);
    expect(musicCue(fight).boss).toBe(true);
    expect(cueKey(musicCue(fight))).not.toBe(calm);
    expect(beatSeconds(TRACKS.ruins, true)).toBeCloseTo(beatSeconds(TRACKS.ruins) / BOSS_TEMPO);
  });
});
