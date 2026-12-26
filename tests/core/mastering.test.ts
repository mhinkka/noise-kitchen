import { describe, expect, it } from 'vitest';
import { dbOf } from '../../src/core/levels';
import { loudnessOf, peakOf } from '../../src/core/loudness';
import { CEILING_DB, heldUnder, limiterWork, mastered, masteringAdvice, truePeakOf } from '../../src/core/mastering';

const RATE = 44100;
const sine = (freq: number, gain = 1, seconds = 2, phase = 0) => Float32Array.from({ length: seconds * RATE }, (_, i) => gain * Math.sin(2 * Math.PI * freq * i / RATE + phase));
/** A soft tone with a loud click of a drum every half second. */
const drums = (gain = 1) => sine(330, 0.05, 4).map((v, i) => { const t = (i % (RATE / 2)) / RATE; return gain * (v + 0.8 * Math.exp(-t * 60) * Math.sin(2 * Math.PI * 180 * t)); });

describe('the peak of a wave', () => {
  it('counts what lies between the samples', () => {
    // A quarter of the sample rate, sampled where it is at 71% of its height
    const x = sine(RATE / 4, 0.8, 1, Math.PI / 4).map((v, i) => v * Math.min(1, i / 500, (RATE - i) / 500));
    expect(peakOf([x])).toBeCloseTo(0.8 * Math.SQRT1_2, 2);
    expect(truePeakOf([x])).toBeCloseTo(0.8, 2);
  });
});

describe('holding peaks back', () => {
  it('leaves a sound below the ceiling as it is, only louder', () => {
    const x = sine(440, 0.2), { channels, held } = heldUnder([x], RATE, 2);
    expect(held).toBeCloseTo(0);
    expect(channels[0][1234]).toBeCloseTo(2 * x[1234], 6);
  });
  it('keeps every peak under the ceiling without a jump, and comes back', () => {
    const x = drums(), { channels: [y], held } = heldUnder([x], RATE, 4, 0.9);
    expect(truePeakOf([y])).toBeLessThan(0.9 * 1.02);
    expect(held).toBeGreaterThan(8);
    const gain = [...x].map((v, i) => (Math.abs(v) > 0.02 ? y[i] / v : 0)), steps = gain.slice(1).map((g, i) => (g && gain[i] ? Math.abs(g - gain[i]) : 0));
    expect(Math.max(...steps.slice(0, RATE))).toBeLessThan(0.05);
    expect(gain[Math.round(0.49 * RATE)] || 4).toBeGreaterThan(3.6);
  });
  it('turns both sides down alike', () => {
    const { channels: [l, r] } = heldUnder([sine(200, 0.9), sine(200, 0.3)], RATE, 2);
    expect(l[20000] / r[20000]).toBeCloseTo(3, 3);
  });
});

describe('mastering', () => {
  it('brings a sound to the loudness asked for, up or down, under the ceiling', () => {
    for (const [x, target] of [[drums(), -14], [drums(0.1), -16], [sine(500, 0.9), -14]] as const) {
      const { after, channels } = mastered({ channels: [x, x], rate: RATE, mono: false, target });
      expect(after.loudness).toBeCloseTo(target, 0);
      expect(loudnessOf(channels!, RATE)).toBeCloseTo(after.loudness, 1);
      expect(dbOf(truePeakOf(channels!))).toBeLessThanOrEqual(CEILING_DB + 0.02);
    }
  });
  it('only measures without a target, and leaves silence alone', () => {
    expect(mastered({ channels: [sine(997), sine(997)], rate: RATE, mono: false }).channels).toBeUndefined();
    const { channels, before } = mastered({ channels: [new Float32Array(RATE)], rate: RATE, mono: false, target: -14 });
    expect([channels, before.loudness]).toEqual([undefined, -Infinity]);
  });
  it('measures one channel as it will be in the file', () => {
    const x = sine(500, 0.5), against = x.map(v => -v);
    expect(mastered({ channels: [x, against], rate: RATE, mono: true }).before.loudness).toBe(-Infinity);
  });
});

describe('what is told', () => {
  const level = (loudness: number, peak = 0.5) => ({ loudness, peak }), told = (b: number, a = b, held = 0, target?: number, mix = 0.5, peak = 0.5) => masteringAdvice({ before: level(b, peak), after: level(a), held }, target, mix).join(' ');
  it('compares with streaming, and says what was done', () => {
    expect(told(-20)).toContain('6.0 dB quieter');
    expect(told(-9)).toContain('5.0 dB louder');
    expect(told(-14.4)).toContain('about as loud');
    expect(told(-10, -10, 0, undefined, 0.5, 1.1)).toContain('over full scale');
    expect(told(-20, -14, 2, -14)).toBe('The file is 6.0 dB louder than the mix. Its highest peak is held back by 2.0 dB, which is hardly heard.');
    expect(told(-20, -12, 9, -10)).toMatch(/cannot be made.*punch/);
    expect(told(-Infinity)).toContain('Nothing is heard');
  });
  it('tells of a limiter that works hard', () => {
    expect([0.5, 1, 2].map(limiterWork)).toEqual(['idle', 'touches', 'presses']);
    expect(told(-12, -12, 0, undefined, 2)).toContain('presses it hard');
  });
});
