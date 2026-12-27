// Finding the lines of the lyrics in a recording: a phrase for each line, by the longest pauses.
import { describe, expect, it } from 'vitest';
import { linesFound } from '../../src/core/lyricFinder';
import { levelCourse } from '../../src/core/silence';
import { putClip, songFromPatch, type Song } from '../../src/core/song';
import { voicePatch } from '../fixtures';

const RATE = 8000;
/** Twenty seconds with a voice at these times. */
const course = (...sung: [number, number][]) => levelCourse([Float32Array.from({ length: 20 * RATE }, (_, i) => (sung.some(([a, b]) => i >= a * RATE && i < b * RATE) ? 0.5 : 0) * Math.sin(i * 0.7))], RATE);
const songOf = (...texts: string[]): Song => {
  const s = { ...songFromPatch(voicePatch()), bpm: 60, lyrics: texts.map(text => ({ text })) };
  return putClip(s, s.tracks[0].id, { id: 'a', kind: 'audio', start: 10, length: 20, notes: [], audio: { sample: 'smp-one', at: 0, secs: 20 } } as never);
};
const found = (s: Song, c: Uint8Array) => { const f = linesFound(s, s.tracks[0], () => c as never, 40); return { ...f, at: f.lines?.map(l => (l.beat === undefined ? '-' : l.beat.toFixed(1)) + l.text) }; };

describe('the lines in a recording', () => {
  it('begin after its longest pauses, whatever breaths there are within them', () =>
    expect(found(songOf('One', 'Two', '', 'Three'), course([1, 2], [2.3, 3], [4.5, 6], [8, 8.5], [8.8, 10]))).toMatchObject({ sounds: 5, sure: true, at: ['11.0One', '14.5Two', '-', '18.0Three'] }));
  it('are unsure where the pauses are alike', () => expect(found(songOf('One', 'Two'), course([1, 2], [3, 4], [5.05, 6])).sure).toBe(false));
  it('get a rest in a long break', () => expect(found(songOf('One', '', 'Two'), course([1, 2], [12, 13])).at).toEqual(['11.0One', '12.0', '22.0Two']));
  it('are not guessed where there are fewer phrases than lines, or no recording', () => {
    expect(found(songOf('One', 'Two', 'Three'), course([1, 2], [3, 4]))).toMatchObject({ sounds: 2, at: undefined });
    const s = songOf('One');
    expect(linesFound(s, s.tracks[0], () => undefined, 40)).toEqual({ sounds: 0, sure: false });
  });
});
