// Where in its sample a note is, for the pictures of SAMPLER and MULTI.
import { describe, expect, it } from 'vitest';
import { PlayPlace } from '../../src/core/playPlace';

describe('the place of a note in its sample', () => {
  it('goes on by its pitch from its start on, and is heard until it ends', () => {
    const p = new PlayPlace(1, 0.5);
    expect([p.at(0.5, 1), p.at(2, 1), p.at(3, 2)]).toEqual([0.5, 1.5, 3.5]);
    p.stops = 4;
    expect([0.9, 1, 3.9, 4].map(t => p.heard(t))).toEqual([false, true, true, false]);
  });

  it('goes round a loop forwards, or to and fro', () => {
    const at = (both: boolean, t: number) => new PlayPlace(0, 0, { from: 1, to: 2, both }).at(t, 1);
    expect([1.5, 2.25, 3.25].map(t => at(false, t))).toEqual([1.5, 1.25, 1.25]);
    expect([1.5, 2.25, 3.25].map(t => at(true, t))).toEqual([1.5, 1.75, 1.25]);
  });

  it('has no place in a loop too fast to follow, which depends on the pitch', () => {
    const at = (pace: number, both = false) => new PlayPlace(0, 0, { from: 0, to: 0.2, both }).at(0.1, pace);
    expect([at(1), at(2), at(2, true)]).toEqual([0.1, null, 0.2]);
  });
});
