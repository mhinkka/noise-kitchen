// Recordings whose pitch bends along the way: that they are as high as painted, as long as before, with their attacks in place.
import { describe, expect, it } from 'vitest';
import { makeTake } from '../../src/core/madeTake';
import { findOnsets } from '../../src/core/onsets';
import { PitchPath } from '../../src/core/pitchPath';
import { evenMap } from '../../src/core/stretch';
import type { TakePoint } from '../../src/core/takeLines';

const SR = 48000, SECS = 3;
const make = (f: (t: number) => number) => Float32Array.from({ length: SECS * SR }, (_, i) => f(i / SR));
const tone = (hz: number) => make(t => 0.5 * Math.sin(2 * Math.PI * hz * t));
/** How many semitones above `hz` a sound is over a few rounds around a moment, by where it goes up through zero. */
function above(x: Float32Array, hz: number, secs: number, rounds = 6): number {
  const ups: number[] = [];
  for (let i = Math.round(secs * SR) - Math.round((rounds / hz) * SR); i < x.length && ups.length <= rounds * 2; i++) if (x[i - 1] <= 0 && x[i] > 0) ups.push(i - x[i] / (x[i] - x[i - 1]));
  return 12 * Math.log2(((ups.length - 1) * SR) / (ups[ups.length - 1] - ups[0]) / hz);
}
/** A slide, a jump back and a wobble. */
const BENDS: TakePoint[] = [[0.5, 0], [1, 2], [1.5, 2], [1.5, 0], ...Array.from({ length: 121 }, (_, i): TakePoint => [1.8 + i / 120, 0.5 * Math.sin((2 * Math.PI * 5 * i) / 120)])];
const HEARD = [[0.3, 0], [0.75, 1], [1.25, 2], [1.65, 0], [1.85, 0.5], [1.95, -0.5]];

describe('a pitch that bends', () => {
  it('is as painted at each moment, in a sound as long and as loud as before', () => {
    for (const hz of [110, 440]) {
      const [y] = makeTake({ channels: [tone(hz)], rate: SR, map: evenMap(SECS, 1), secs: SECS, bends: BENDS });
      expect(y).toHaveLength(SECS * SR);
      for (const [at, semis] of HEARD) expect(Math.abs(above(y, hz, at, hz / 110) - semis), `${hz} Hz at ${at} s`).toBeLessThan(0.12);
      for (let i = 4800; i + 9600 < y.length; i += 9600) expect(Math.sqrt(y.subarray(i, i + 9600).reduce((s, v) => s + v * v, 0) / 9600)).toBeCloseTo(0.5 * Math.SQRT1_2, 1);
    }
  });

  it('is added to transposing, and goes with the sound when it is stretched', () => {
    const [y] = makeTake({ channels: [tone(220)], rate: SR, map: evenMap(SECS, 0.5), secs: SECS * 2, semis: 3, bends: [[1, 0], [1, 4]] });
    expect(y).toHaveLength(SECS * 2 * SR);
    expect(above(y, 220, 1.5)).toBeCloseTo(3, 1);
    expect(above(y, 220, 2.5)).toBeCloseTo(7, 1);
  });

  it('leaves attacks where they are, however far it bends', () => {
    const times = [0.2, 0.7, 1.3, 1.9, 2.6], x = make(t => times.reduce((v, k) => v + (t >= k ? 0.8 * Math.exp(-(t - k) * 40) * Math.sin(2 * Math.PI * 900 * (t - k) + 1) : 0), 0));
    for (const to of [12, -12]) {
      const [y] = makeTake({ channels: [x], rate: SR, map: evenMap(SECS, 1), secs: SECS, bends: [[0.4, 0], [2.2, to]] }), found = findOnsets(y, SR).map(f => f / SR);
      expect(found).toHaveLength(times.length);
      times.forEach((t, i) => expect(Math.abs(found[i] - t), `${to} at ${t}`).toBeLessThan(0.006));
    }
  });

  it('is read along a way that comes out where the map says', () => {
    const path = new PitchPath(evenMap(SECS, 1), SECS, 0, BENDS), map = path.stretchMap();
    expect(map[0]).toEqual([0, 0]);
    expect(map[map.length - 1][1]).toBeCloseTo(path.length, 6);
    map.forEach((p, i) => { if (i) expect(p[0] > map[i - 1][0] && p[1] > map[i - 1][1]).toBe(true); });
    // Only the slide and the wobble need many points
    expect(map.length).toBeLessThan(180);
  });
});
