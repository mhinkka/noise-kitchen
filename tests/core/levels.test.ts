// Level meters: how high a bar stands for a peak, and how it falls.
import { describe, expect, it } from 'vitest';
import { dbText, faderMarks, meterFall, meterHeight } from '../../src/core/levels';

describe('level meters', () => {
  it('stand full at full scale and above, and empty at the floor and in silence', () => {
    expect(meterHeight(1)).toBe(1);
    expect(meterHeight(3)).toBe(1);
    expect(meterHeight(0.5)).toBeCloseTo(0.875, 2);
    expect(meterHeight(0.001)).toBe(0);
    expect(meterHeight(0)).toBe(0);
  });

  it('rise at once and fall slowly, never below what sounds now', () => {
    expect(meterFall(0.2, 0.9, 0.016)).toBe(0.9);
    const later = meterFall(0.9, 0, 0.1);
    expect(later).toBeLessThan(0.9);
    expect(later).toBeGreaterThan(0.8);
    expect(meterFall(0.9, 0.3, 10)).toBe(0.3);
    expect(meterFall(0.9, 0, 10)).toBe(0);
  });
});

describe('levels in dB', () => {
  it('are written with a sign, and silence as −∞', () => {
    expect([2, 1, 0.999, 0.5, 0].map(g => dbText(g))).toEqual(['+6.0', '0.0', '0.0', '−6.0', '−∞']);
    expect(dbText(1.995, 0)).toBe('+6');
  });
  it('stand beside a fader where its slider has that gain', () => {
    const marks = faderMarks(2);
    expect(marks.map(m => dbText(m.gain, 0))).toEqual(['+6', '+3', '0', '−6', '−12', '−∞']);
    expect(marks[2].at).toBe(0.5);
    expect(marks[5].at).toBe(0);
    expect(faderMarks(1)[0].gain).toBe(1);
  });
});
