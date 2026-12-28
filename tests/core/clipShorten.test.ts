import { expect, it } from 'vitest';
import { withoutNotesPast } from '../../src/core/clipShorten';
import { addTrack, makeClip, putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { placedClips } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const note = (start: number, length = 0.5) => ({ pitch: 60, start, length, vel: 1 }), notes = [note(0), note(1, 2), note(2), note(5)];
const base = addTrack(songFromPatch(voicePatch()), voicePatch()), [a, b] = base.tracks.map(t => t.id);
const withClips = (...clips: [string, Clip][]) => clips.reduce((s, [t, c]) => putClip(s, t, c), base);
const clipOf = (s: Song, id: string) => placedClips(s, [id])[0].clip;
/** The notes of the first clip, as start and length, after clips were given other lengths. */
const after = (s: Song, lengths: Record<string, number>, id = 'x') => {
  const next = Object.entries(lengths).reduce((x, [i, length]) => { const [{ trackId, clip }] = placedClips(x, [i]); return putClip(x, trackId, { ...clip, length }); }, s);
  return clipOf(withoutNotesPast(s, next, Object.keys(lengths)), id).notes.map(n => [n.start, n.length]);
};
const all = notes.map(n => [n.start, n.length]);

it('takes the notes past the end out of a clip made shorter, and ends the one that reaches over it', () => {
  const s = withClips([a, { ...makeClip(4, 8, notes), id: 'x' }]);
  expect(after(s, { x: 2 })).toEqual([[0, 0.5], [1, 1]]);
  expect(after(s, { x: 6 })).toEqual(all);
  expect(after(s, { x: 9 })).toEqual(all);
});

it('leaves a repeating clip alone while it plays a whole round, and hidden notes when it is made longer', () => {
  const s = withClips([a, { ...makeClip(0, 8, notes), id: 'x', loop: 3 }]);
  expect(after(s, { x: 4 })).toEqual(all);
  expect(after(s, { x: 2 })).toEqual([[0, 0.5], [1, 1]]);
  expect(after(withClips([a, { ...makeClip(0, 1, notes), id: 'x' }]), { x: 2 })).toEqual(all);
});

it('leaves the notes that a linked clip still plays', () => {
  const s = withClips([a, { ...makeClip(0, 8, notes), id: 'x', link: 'l' }], [b, { ...makeClip(0, 8, notes), id: 'y', link: 'l' }]);
  expect(after(s, { x: 2 })).toEqual(all);
  expect(after(s, { x: 2, y: 2 })).toEqual([[0, 0.5], [1, 1]]);
  expect(after(s, { x: 1, y: 4 })).toEqual([[0, 0.5], [1, 2], [2, 0.5]]);
});
