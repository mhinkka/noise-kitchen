import { describe, expect, it } from 'vitest';
import { loudnessOf, peakOf, toneOf } from '../../src/core/loudness';

const RATE = 48000;
const sine = (freq: number, gain = 1, seconds = 2, rate = RATE) => Float32Array.from({ length: seconds * rate }, (_, i) => gain * Math.sin(2 * Math.PI * freq * i / rate));
const none = new Float32Array(2 * RATE);

describe('loudness', () => {
  it('is that of the standard: a full sine of 997 Hz in one channel is −3.01 LUFS, at any sample rate', () => {
    expect(loudnessOf([sine(997), none], RATE)).toBeCloseTo(-3.01, 1);
    expect(loudnessOf([sine(997, 1, 2, 44100)], 44100)).toBeCloseTo(-3.01, 1);
    expect(loudnessOf([sine(997, 0.1)], RATE)).toBeCloseTo(-23.01, 1);
    expect(loudnessOf([sine(997), sine(997)], RATE)).toBeCloseTo(0, 1);
  });
  it('counts low sounds for less, and leaves silence between sounds out', () => {
    expect(loudnessOf([sine(30)], RATE)).toBeLessThan(loudnessOf([sine(997)], RATE) - 3);
    const half = new Float32Array(8 * RATE);
    half.set(sine(997));
    expect(loudnessOf([half], RATE)).toBeGreaterThan(-4.5);
  });
  it('is −∞ for silence, or no sound at all', () => {
    expect(loudnessOf([none], RATE)).toBe(-Infinity);
    expect(loudnessOf([new Float32Array(0)], RATE)).toBe(-Infinity);
    expect(toneOf([none], RATE)).toBeNull();
  });
  it('comes with the peak and the share of lows, middle and highs', () => {
    expect(peakOf([sine(100, 0.2), sine(100, 0.5)])).toBeCloseTo(0.5, 2);
    expect(toneOf([sine(50)], RATE)!.low).toBeGreaterThan(0.95);
    expect(toneOf([sine(1000)], RATE)!.mid).toBeGreaterThan(0.95);
    expect(toneOf([sine(12000)], RATE)!.high).toBeGreaterThan(0.95);
  });
});
