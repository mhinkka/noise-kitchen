// Tidying up a microphone take for SAMPLER: silence cut at the ends, level evened out.
import { describe, expect, it } from 'vitest';
import { prepareTake } from '../../src/audio/micRecorder';

const RATE = 48000;
/** silence s seconds, a tone of amplitude amp for t seconds, then silence s seconds. */
function take(s: number, t: number, amp: number) {
  const n = Math.round(s * RATE), m = Math.round(t * RATE), x = new Float32Array(2 * n + m);
  for (let i = 0; i < m; i++) x[n + i] = amp * Math.sin(2 * Math.PI * 440 * i / RATE);
  return x;
}
const peakOf = (x: Float32Array) => x.reduce((p, v) => Math.max(p, Math.abs(v)), 0);

describe('prepareTake', () => {
  it('cuts the silence before and after the sound, keeping a short margin', () => {
    const out = prepareTake(take(1, 0.5, 0.2), RATE)!;
    expect(out.length / RATE).toBeGreaterThan(0.5);
    expect(out.length / RATE).toBeLessThan(0.53);
  });

  it('brings a quiet take up to a strong level, and a hot one down', () => {
    expect(peakOf(prepareTake(take(0.1, 0.5, 0.05), RATE)!)).toBeCloseTo(0.9, 2);
    expect(peakOf(prepareTake(take(0.1, 0.5, 1), RATE)!)).toBeCloseTo(0.9, 2);
  });

  it('fades in and out, so the sample starts and ends without a click', () => {
    const out = prepareTake(take(0.5, 0.5, 0.5), RATE)!;
    expect(out[0]).toBe(0);
    expect(out[out.length - 1]).toBe(0);
  });

  it('keeps background noise below the silence level out of the take', () => {
    const x = take(1, 0.3, 0.5);
    for (let i = 0; i < x.length; i++) if (x[i] === 0) x[i] = (i % 2 ? 1 : -1) * 0.001; // quiet hiss
    expect(prepareTake(x, RATE)!.length / RATE).toBeLessThan(0.33);
  });

  it('gives nothing for a silent take', () => {
    expect(prepareTake(new Float32Array(RATE), RATE)).toBeNull();
    expect(prepareTake(new Float32Array(0), RATE)).toBeNull();
  });
});
