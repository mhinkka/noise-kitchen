// Stretching a recording: how long it gets, that its pitch stays, and that attacks come once and in time.
import { describe, expect, it } from 'vitest';
import { findOnsets } from '../../src/core/onsets';
import { evenMap, stretch, type TimeMap } from '../../src/core/stretch';

const SR = 48000;
const SPEEDS = [0.5, 0.8, 0.9, 1.1, 1.25, 2];
/** Speeds at which the sound is rough, but still has its pitch, loudness and length. */
const ROUGH = [4, 8];
const make = (secs: number, f: (t: number) => number) => Float32Array.from({ length: Math.round(secs * SR) }, (_, i) => f(i / SR));
const tone = (hz: number, secs = 2) => make(secs, t => 0.5 * Math.sin(2 * Math.PI * hz * t));
const at = (x: Float32Array, speed: number) => stretch([x], SR, evenMap(x.length / SR, speed), x.length / SR / speed)[0];
/** How loud a stretch is. */
const rms = (x: Float32Array, a = 0, b = x.length) => Math.sqrt(x.subarray(a, b).reduce((s, v) => s + v * v, 0) / (b - a));
/** What is left of a sound once the best fitting sine of a pitch is taken out, as a share of it. */
function besides(x: Float32Array, hz: number): number {
  let s = 0, c = 0;
  x.forEach((v, i) => { const p = (2 * Math.PI * hz * i) / SR; s += v * Math.sin(p); c += v * Math.cos(p); });
  s *= 2 / x.length; c *= 2 / x.length;
  return rms(x.map((v, i) => { const p = (2 * Math.PI * hz * i) / SR; return v - s * Math.sin(p) - c * Math.cos(p); })) / rms(x);
}
/** Short knocks at some moments, over silence. */
const knocks = (secs: number, times: readonly number[]) =>
  make(secs, t => times.reduce((v, k) => v + (t >= k ? 0.8 * Math.exp(-(t - k) * 60) * Math.sin(2 * Math.PI * 900 * (t - k) + 1) : 0), 0));
const near = (found: readonly number[], times: readonly number[], within = 0.003) => {
  expect(found.map(f => +(f / SR).toFixed(3))).toHaveLength(times.length);
  times.forEach((t, i) => expect(Math.abs(found[i] / SR - t)).toBeLessThan(within));
};

describe('stretching', () => {
  it('gives back the same samples at the same speed, and is as long as asked to the frame', () => {
    const x = knocks(1, [0.1, 0.5]);
    expect(at(x, 1)).toEqual(x);
    for (const speed of [...SPEEDS, ...ROUGH]) expect(at(x, speed)).toHaveLength(Math.round(SR / speed));
  });

  it('keeps the pitch and the loudness of a note, from a low bass up', () => {
    for (const hz of [41.2, 110, 440, 1760]) {
      for (const speed of SPEEDS) {
        const y = at(tone(hz, 1), speed), inner = y.subarray(2400, y.length - 4800);
        expect(rms(inner)).toBeCloseTo(0.5 * Math.SQRT1_2, 1);
        // Phase may drift by a hair at a move, so look at a fifth of a second at a time
        for (let i = 0; i + 9600 < inner.length; i += 9600) expect(besides(inner.subarray(i, i + 9600), hz)).toBeLessThan(0.1);
      }
    }
  });

  it('keeps the pitch and the loudness when it is made much shorter', () => {
    for (const hz of [110, 440]) for (const speed of ROUGH) {
      const y = at(tone(hz, 4), speed), inner = y.subarray(2400, y.length - 2400);
      expect(rms(inner)).toBeCloseTo(0.5 * Math.SQRT1_2, 1);
      const ups = inner.reduce((n, v, i) => n + (i && inner[i - 1] <= 0 && v > 0 ? 1 : 0), 0);
      expect(Math.abs(ups / (inner.length / SR) / hz - 1)).toBeLessThan(0.03);
    }
  });

  it('plays every attack once, where it belongs', () => {
    const times = [0.1, 0.35, 0.6, 0.85, 0.975, 1.1, 1.6], x = knocks(2, times);
    near(findOnsets(x, SR), times);
    for (const speed of SPEEDS) near(findOnsets(at(x, speed), SR), times.map(t => t / speed));
    // Faster, those that are far enough apart to be told from each other
    const apart = [0.2, 0.7, 1.2, 1.7];
    near(findOnsets(at(knocks(2, apart), 4), SR), apart.map(t => t / 4));
  });

  it('follows a tempo that changes on the way', () => {
    const times = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75], map: TimeMap = [[0, 0], [1, 1.25], [2, 2.05]];
    const y = stretch([knocks(2, times)], SR, map, 2.05)[0];
    near(findOnsets(y, SR), times.map(t => (t <= 1 ? t * 1.25 : 1.25 + (t - 1) * 0.8)));
  });

  it('starts within the recording, or waits for it, as the map says', () => {
    const x = knocks(1, [0.5]);
    near(findOnsets(stretch([x], SR, [[0.25, 0], [1, 0.75]], 0.75)[0], SR), [0.25]);
    near(findOnsets(stretch([x], SR, [[0, 0.5], [1, 1.5]], 1.5)[0], SR), [1]);
  });

  it('still comes to an end, as long as asked, when stretched far too much', () => {
    for (const speed of [0.1, 8]) expect(at(knocks(1, [0.2, 0.5, 0.52]), speed)).toHaveLength(Math.round(SR / speed));
  });

  it('moves both channels alike', () => {
    const x = tone(220), [l, r] = stretch([x, x.map(v => v / 2)], SR, evenMap(2, 0.8), 2.5);
    expect(Math.max(...l.map((v, i) => Math.abs(v / 2 - r[i])))).toBeLessThan(1e-6);
  });

  it('copes with silence, with noise, and with nothing', () => {
    let seed = 1;
    const noise = make(1, () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 0.6; });
    for (const speed of SPEEDS) {
      expect(rms(at(noise, speed), 2400)).toBeCloseTo(rms(noise), 1);
      expect(at(new Float32Array(SR), speed).every(v => v === 0)).toBe(true);
    }
    expect(stretch([new Float32Array(0)], SR, [], 0.5)[0]).toHaveLength(SR / 2);
  });
});
