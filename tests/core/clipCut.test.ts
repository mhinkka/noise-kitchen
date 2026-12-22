// Splitting clips: the parts together play what the clip played.
import { describe, expect, it } from 'vitest';
import { audioStarting } from '../../src/core/audioClips';
import { splitClips, splitPlace } from '../../src/core/clipCut';
import { makeClip, putClip, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { trackNotes } from '../../src/core/songPlayback';
import { secondsBetween } from '../../src/core/songTime';
import { voicePatch } from '../fixtures';

const note = (pitch: number, start: number, length: number): Note => ({ pitch, start, length, vel: 0.8 });
const songWith = (...clips: Clip[]): Song => {
  const s: Song = { ...songFromPatch(voicePatch()), bpm: 60, tempos: [{ beat: 5, bpm: 90 }] };
  return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s);
};
const clipsOf = (s: Song) => s.tracks[0].clips;
const recording = (start: number, length: number, loop?: number): Clip =>
  ({ ...makeClip(start, length), kind: 'audio', audio: { sample: 'smp-a', at: -0.5, secs: 60, fadeIn: 1, fadeOut: 1 }, ...(loop ? { loop } : {}) });
/** Which second of the recording is heard at each of many beats; undefined for none. */
const heardAt = (s: Song) => Array.from({ length: 64 }, (_, i) => i / 4 + 0.1).map(b => {
  const [p] = audioStarting(clipsOf(s), b, b + 0.01, s, true);
  return p && +(p.offset + secondsBetween(s, p.start, b)).toFixed(4);
});

describe('splitting a clip', () => {
  it('leaves a recording where it was, with its fades at the outer ends only', () => {
    const s = songWith(recording(1, 8)), { song, after } = splitClips(s, [clipsOf(s)[0].id], 6), [a, b] = clipsOf(song);
    expect([a.start, a.length, b.start, b.length]).toEqual([1, 5, 6, 3]);
    expect([a.id, after]).toEqual([clipsOf(s)[0].id, [b.id]]);
    expect(a.audio).toMatchObject({ fadeIn: 1 });
    expect(a.audio).not.toHaveProperty('fadeOut');
    expect(b.audio).toMatchObject({ fadeOut: 1 });
    expect(b.audio).not.toHaveProperty('fadeIn');
    expect(heardAt(song)).toEqual(heardAt(s));
  });

  it('plays a repeating recording as before, cut between rounds or within one', () => {
    const s = songWith(recording(1, 9, 2)), id = clipsOf(s)[0].id;
    for (const [beat, count] of [[5, 2], [5.5, 3], [9.5, 2]] as const) {
      const { song, after } = splitClips(s, [id], beat);
      expect(clipsOf(song)).toHaveLength(count);
      expect(after).toHaveLength(count - 1);
      expect(heardAt(song)).toEqual(heardAt(s));
      expect(clipsOf(song).map(c => [!!c.audio!.fadeIn, !!c.audio!.fadeOut])).toEqual(clipsOf(song).map((_, i) => [i === 0, i === count - 1]));
    }
  });

  it('starts long notes again after the cut, and plays all others as before', () => {
    const s = songWith({ ...makeClip(0, 8), notes: [note(60, 0, 1), note(62, 3, 3), note(64, 3.5, 0.75), note(65, 6, 1)] });
    const { song } = splitClips(s, [clipsOf(s)[0].id], 4);
    expect(trackNotes(song, song.tracks[0]).map(n => [n.pitch, n.start, n.end]).sort((a, b) => a[1] - b[1]))
      .toEqual([[60, 0, 1], [62, 3, 4], [64, 3.5, 4], [62, 4, 6], [65, 6, 7]]);
  });

  it('does nothing outside the clip, and splits only the clips named', () => {
    const s = songWith(makeClip(0, 4), makeClip(2, 4)), [a] = clipsOf(s);
    expect(splitClips(s, [a.id], 5).song).toBe(s);
    expect(splitClips(s, [a.id], 4)).toEqual({ song: s, after: [] });
    expect(clipsOf(splitClips(s, [a.id], 3).song)).toHaveLength(3);
  });

  it('is on the grid, or on a finer one inside a clip that no line of it crosses', () => {
    const c = makeClip(4, 4);
    expect(splitPlace([makeClip(0, 16)], 6.8, 4)).toBe(8);
    expect(splitPlace([c], 6.8, 4)).toBe(7);
    expect(splitPlace([makeClip(4, 0.75)], 4.4, 4)).toBe(4.5);
    expect(splitPlace([c], 6.83, 0)).toBe(6.83);
    expect(splitPlace([c], 20, 4)).toBeUndefined();
  });
});
