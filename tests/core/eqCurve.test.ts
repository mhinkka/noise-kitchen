// The curve of EQ: what each band does where it works, and that it leaves the rest alone.
import { describe, expect, it } from 'vitest';
import { eqBands, eqGain } from '../../src/core/eqCurve';
import { getDef } from '../../src/modules';

const knobs = (p: Record<string, number> = {}) => ({ ...Object.fromEntries(getDef('eq').params.map(d => [d.id, d.def])), ...p });
const at = (f: number, p: Record<string, number>) => eqGain(eqBands(knobs(p)), f);

describe('eqGain', () => {
  it('is flat while no knob is turned', () => {
    for (const f of [20, 100, 1000, 10000, 19000]) expect(at(f, {})).toBeCloseTo(0, 6);
  });

  it('raises the lows and the highs on their own side, half of it at the frequency set', () => {
    expect(at(20, { lg: 12, lf: 200 })).toBeCloseTo(12, 0);
    expect(at(200, { lg: 12, lf: 200 })).toBeCloseTo(6, 1);
    expect(at(5000, { lg: 12, lf: 200 })).toBeCloseTo(0, 1);
    expect(at(18000, { hg: -10, hf: 3000 })).toBeCloseTo(-10, 0);
    expect(at(3000, { hg: -10, hf: 3000 })).toBeCloseTo(-5, 1);
    expect(at(100, { hg: -10, hf: 3000 })).toBeCloseTo(0, 1);
  });

  it('has its peak where it is set, narrower with more focus', () => {
    expect(at(1000, { g1: 9, f1: 1000 })).toBeCloseTo(9, 5);
    expect(at(2000, { g1: 9, f1: 1000, q1: 8 })).toBeLessThan(at(2000, { g1: 9, f1: 1000, q1: 0.5 }));
  });

  it('cuts the lows only once Low cut is turned up', () => {
    expect(at(20, { cut: 10 })).toBeCloseTo(0, 6);
    expect(at(300, { cut: 300 })).toBeCloseTo(-3, 1);
    expect(at(75, { cut: 300 })).toBeLessThan(-20);
  });
});
