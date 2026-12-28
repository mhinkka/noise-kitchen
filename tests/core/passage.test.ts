// The part of a clip that the piano roll plays and records.
import { describe, expect, it } from 'vitest';
import { endNear, fitRange, passageOf, rangeBetween, rangeDragged, rangeIn, rangeMoved, rangeOfNotes, withRange } from '../../src/core/passage';
import { makeClip, sanitizeSong, songFromPatch } from '../../src/core/song';

const clip = makeClip(4, 8);

describe('the range chosen in a clip', () => {
  it('reaches to the lines of the grid around it, dragged either way', () => {
    expect(rangeBetween(clip, 1.2, 2.5, 1)).toEqual({ from: 1, to: 3 });
    expect(rangeBetween(clip, 2.5, 1.2, 1)).toEqual({ from: 1, to: 3 });
    expect(rangeBetween(clip, 1, 2, 1)).toEqual({ from: 1, to: 2 });
    expect(rangeBetween(clip, 1.2, 1.3, 4)).toEqual({ from: 0, to: 4 });
    expect(rangeBetween(clip, 1.25, 2.5, 0)).toEqual({ from: 1.25, to: 2.5 });
  });

  it('follows the lines of the song in a clip that starts between them', () => {
    expect(rangeBetween(makeClip(4.5, 8), 1, 1.1, 1)).toEqual({ from: 0.5, to: 1.5 });
  });

  it('stays inside the part of the clip that plays', () => {
    expect(rangeBetween(clip, -3, 30, 1)).toEqual({ from: 0, to: 8 });
    expect(rangeBetween({ ...clip, loop: 2 }, 1, 7, 1)).toEqual({ from: 1, to: 2 });
    expect(rangeBetween(clip, 9, 12, 1)).toBeUndefined();
    expect(fitRange({ from: 2, to: 6 }, makeClip(0, 4))).toEqual({ from: 2, to: 4 });
    expect(fitRange(undefined, clip)).toBeUndefined();
  });

  it('can be that of some notes', () => {
    const n = (start: number, length: number) => ({ pitch: 60, vel: 1, start, length });
    expect(rangeOfNotes(clip, [n(2.5, 0.5), n(1, 1)], 1)).toEqual({ from: 1, to: 3 });
    expect(rangeOfNotes(clip, [], 1)).toBeUndefined();
  });

  it('is played where the clip is in the song, or the clip as a whole', () => {
    expect(passageOf(clip, { from: 1, to: 3 })).toEqual({ from: 5, to: 7 });
    expect(passageOf({ ...clip, loop: 2 })).toEqual({ from: 4, to: 6 });
  });
});

it('is chosen in one clip of the song at a time, and comes back from storage only if it is a range', () => {
  const clip = makeClip(4, 8), other = makeClip(0, 8), s = songFromPatch({ modules: [], cables: [] }), a = withRange(s, clip, { from: 1, to: 3 });
  expect([rangeIn(s, clip), rangeIn(a, clip), rangeIn(a, other), rangeIn(a, { ...clip, length: 2 })]).toEqual([undefined, { from: 1, to: 3 }, undefined, { from: 1, to: 2 }]);
  expect(withRange(a, clip, { from: 1, to: 3 })).toBe(a);
  expect(withRange(a, other)).toBe(a);
  expect(withRange(a, clip)).toEqual(s);
  const back = (chosen: unknown) => sanitizeSong({ ...s, chosen })!.chosen;
  expect(back({ ...a.chosen, more: 1 })).toEqual(a.chosen);
  expect([{ clip: 'c', from: 2, to: 2 }, { clip: 'c', from: '1', to: 2 }, { from: 1, to: 2 }, null, 'x'].map(back)).toEqual(Array(5).fill(undefined));
});

it('moves only the end that is dragged, also where the other is on no line of the grid', () => {
  const clip = makeClip(0, 8);
  expect(rangeDragged(clip, 1.25, 5.1, 1)).toEqual({ from: 1.25, to: 5 });
  expect(rangeDragged(clip, 3.75, 0.9, 1)).toEqual({ from: 1, to: 3.75 });
  expect(rangeDragged(clip, 3.75, 6.2, 1)).toEqual({ from: 3.75, to: 6 });
  expect(rangeDragged(clip, 1.25, 5.1, 0)).toEqual({ from: 1.25, to: 5.1 });
  expect(rangeDragged(clip, 2, 2.1, 1)).toBeUndefined();
  expect(rangeDragged(clip, 2, 11, 1)).toEqual({ from: 2, to: 8 });
});

it('is taken by the end that is near, also from outside it, but not by its middle', () => {
  const at = (beat: number, r = { from: 2, to: 6 }) => endNear(r, beat, 0.5);
  expect([1.4, 1.6, 2, 2.5, 2.6, 4, 5.4, 5.5, 6, 6.4, 6.6].map(b => at(b))).toEqual([undefined, 'start', 'start', 'start', undefined, undefined, undefined, 'end', 'end', 'end', undefined]);
  expect([2.05, 2.15, 2.25].map(b => at(b, { from: 2, to: 2.3 }))).toEqual(['start', undefined, 'end']);
});

it('moves as a whole, its start to the grid, and not out of what the clip plays', () => {
  const clip = makeClip(4, 8), r = { from: 1, to: 3 }, by = (beats: number, grid = 1) => rangeMoved(clip, r, beats, grid);
  expect([by(1.6), by(0.4), by(-5), by(20), by(0.3, 0)]).toEqual([{ from: 3, to: 5 }, r, { from: 0, to: 2 }, { from: 6, to: 8 }, { from: 1.3, to: 3.3 }]);
  expect(rangeMoved({ ...clip, loop: 4 }, r, 20, 1)).toEqual({ from: 2, to: 4 });
});
