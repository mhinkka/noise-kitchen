// What the sound takes now, between all voices at rest and all of them sounding.
import { describe, expect, it } from 'vitest';
import { loadNow } from '../../src/core/soundLoad';

describe('loadNow', () => {
  it('goes from the least to the most with the voices awake', () => {
    const range = { most: 0.5, least: 0.1 };
    expect(loadNow(range, 0)).toBeCloseTo(0.1);
    expect(loadNow(range, 0.5)).toBeCloseTo(0.3);
    expect(loadNow(range, 1)).toBeCloseTo(0.5);
  });
  it('never falls as voices wake, even if the timings came out the wrong way round', () => {
    expect([0, 1].map(a => loadNow({ most: 0.2, least: 0.25 }, a))).toEqual([0.2, 0.2]);
  });
});
