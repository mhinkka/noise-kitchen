// The part of a clip that the piano roll plays and records.
import { describe, expect, it } from 'vitest';
import { fitRange, passageOf, rangeBetween, rangeOfNotes } from '../../src/core/passage';
import { makeClip } from '../../src/core/song';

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
    expect(passageOf(clip, { from: 1, to: 3 }, 't')).toEqual({ from: 5, to: 7, only: 't' });
    expect(passageOf({ ...clip, loop: 2 })).toEqual({ from: 4, to: 6, only: undefined });
  });
});
