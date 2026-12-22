// Rounding to notes: every pitch lands on one of them, also one exactly halfway between two.
import { describe, expect, it } from 'vitest';
import { nearestOf, quantizeCurve } from '../../src/core/quantize';

const AB_MAJ7 = [0, 3, 7, 8], RANGE = 10, SIZE = 65537;
/** What a WaveShaper gives for a voltage: it draws a straight line between the points of the curve. */
function shaped(curve: Float32Array, volts: number): number {
  const at = (volts / RANGE + 1) / 2 * (SIZE - 1), i = Math.min(SIZE - 2, Math.floor(at));
  return (curve[i] + (curve[i + 1] - curve[i]) * (at - i)) * RANGE;
}

describe('quantizing', () => {
  it('goes to the nearest note of any octave, and to the lower of two as near', () => {
    expect([0, 1, 2, 5, 6, 10, 11, 12, -1, -2].map(s => nearestOf(AB_MAJ7, s))).toEqual([0, 0, 3, 3, 7, 8, 12, 12, 0, -4]);
    expect(nearestOf([9], 0)).toBe(-3);
    expect(nearestOf([], 4.2)).toBe(4.2);
  });
  it.each([[AB_MAJ7], [[0, 2, 4, 5, 7, 9, 11]], [[0, 3, 5, 7, 10]], [[2, 5, 7, 10]]])('puts every semitone on a note, in tune: %j', notes => {
    const curve = quantizeCurve(notes, RANGE, SIZE);
    for (let s = -60; s <= 60; s++) for (const stray of [-0.02, 0, 0.02]) {
      const out = shaped(curve, (s + stray) / 12) * 12;
      expect(out, `from ${s}`).toBeCloseTo(Math.round(out), 3);
      expect(notes, `from ${s}`).toContain(((Math.round(out) % 12) + 12) % 12);
    }
  });
});
