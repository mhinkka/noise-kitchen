// Processors that stop working while nothing can be heard, without changing what is heard.
import { describe, expect, it } from 'vitest';
import { MacroDsp } from '../../src/audio/macroDsp';
import { VcoDsp } from '../../src/audio/vcoDsp';

const SR = 48000, BLOCK = 128;
const flat = (v: number) => new Float32Array(BLOCK).fill(v);

describe('MacroDsp', () => {
  /** Strikes a model at the given blocks and returns the peak of every block. */
  function strike(model: number, at: number[], blocks: number, settings = {}) {
    const d = new MacroDsp(SR);
    Object.assign(d.p, { model, trigOn: 1, decay: 0.1, morph: 0.1, ...settings });
    return Array.from({ length: blocks }, (_, b) => {
      const L = new Float32Array(BLOCK), z = flat(0);
      d.process([flat(1), z, z, z, z, z, flat(at.some(a => b === a || b === a + 1) ? 10 : 0), z], L, new Float32Array(BLOCK));
      return Math.max(...L.map(Math.abs));
    });
  }

  it('falls silent after a strike, and sounds in the very block of the next one', () => {
    for (let model = 0; model < 16; model++) {
      const peaks = strike(model, [0, 1500], 1540);
      expect(peaks[1499], `model ${model}`).toBe(0);
      // Only that it sounds: the free-running waves of some models meet differently at every strike, and Dust (10) falls at random
      expect(Math.max(...peaks.slice(1500)), `model ${model}`).toBeGreaterThan(model === 10 ? 0 : 0.1 * Math.max(...peaks.slice(0, 40)));
    }
  });

  it('goes on for ever while Trig is not patched', () => {
    expect(Math.min(...strike(0, [], 500, { trigOn: 0 }).slice(1))).toBeGreaterThan(0.1);
  });
});

describe('VcoDsp', () => {
  it('makes the same triangle, saw and pulse without its sine', () => {
    const run = (sine: number) => {
      const d = new VcoDsp(SR), out = Array.from({ length: 4 }, () => new Float32Array(BLOCK));
      d.p.sine = sine;
      for (let i = 0; i < 20; i++) d.process([flat(i / 7)], out[0], out[1], [out[2], out[3]]);
      return out.map(o => [...o]);
    };
    const [all, without] = [run(1), run(0)];
    expect(without.slice(1)).toEqual(all.slice(1));
    expect(Math.max(...all[0])).toBeGreaterThan(4.9);
    expect(without[0].every(v => v === 0)).toBe(true);
  });
});
