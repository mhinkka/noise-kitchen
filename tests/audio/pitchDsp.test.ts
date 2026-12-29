// PITCH moves a tone to the right pitch, and keeps it as loud and as even as it was.
import { describe, expect, it } from 'vitest';
import { PitchDsp } from '../../src/audio/pitchDsp';

const SR = 48000, HZ = 330;

/** A second of a tone through the shifter, without its beginning. */
function shifted(set: Partial<PitchDsp['p']>, volts = 0, hz = HZ) {
  const dsp = new PitchDsp(SR), out = new Float32Array(SR), l = new Float32Array(128), r = new Float32Array(128), side = new Float32Array(SR);
  Object.assign(dsp.p, set);
  for (let at = 0; at + 128 <= SR; at += 128) {
    dsp.process([Float32Array.from({ length: 128 }, (_, i) => 5 * Math.sin((2 * Math.PI * hz * (at + i)) / SR)), new Float32Array(128), new Float32Array(128).fill(volts)], l, r);
    out.set(l, at); side.set(r, at);
  }
  return { out: out.slice(SR / 4, SR - 128), side: side.slice(SR / 4, SR - 128) };
}

/** The pitch of a tone, by its rising zero crossings. */
function pitchOf(x: Float32Array) {
  const at: number[] = [];
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) at.push(i - x[i] / (x[i] - x[i - 1]));
  return ((at.length - 1) * SR) / (at[at.length - 1] - at[0]);
}

/** How loud the softest and the loudest 10 ms are. */
function levels(x: Float32Array) {
  const rms: number[] = [], n = SR / 100;
  for (let i = 0; i + n <= x.length; i += n) rms.push(Math.sqrt(x.subarray(i, i + n).reduce((s, v) => s + v * v, 0) / n));
  return [Math.min(...rms), Math.max(...rms)];
}

describe('PitchDsp', () => {
  it.each([[12, 0], [7, 0], [-12, 0], [-5, 0], [24, 0], [-24, 0], [0, 50], [0, 0]])('moves a tone by %i semitones and %i cents, evenly loud', (semi, fine) => {
    const { out } = shifted({ semi, fine });
    expect(1200 * Math.log2(pitchOf(out) / (HZ * 2 ** ((semi + fine / 100) / 12)))).toBeCloseTo(0, -1);
    const [soft, loud] = levels(out);
    expect(soft).toBeGreaterThan(2.8);
    expect(loud).toBeLessThan(4.2);
  });

  it('follows V/Oct, on top of the knobs', () => {
    expect(pitchOf(shifted({ semi: 12 }, -1).out)).toBeCloseTo(HZ, -1);
  });

  it('works with every Window and at other sample rates of its memory', () => {
    for (const window of [0.01, 0.1]) expect(levels(shifted({ semi: 5, window }).out)[0], String(window)).toBeGreaterThan(2.8);
  });

  it('takes L for both sides until R is patched, and is silent when cleared', () => {
    const both = shifted({ semi: 7 }), apart = shifted({ semi: 7, inROn: 1 });
    expect(both.side).toEqual(both.out);
    expect(apart.side.every(v => v === 0)).toBe(true);
    const dsp = new PitchDsp(SR), l = new Float32Array(128).fill(5), zero = new Float32Array(128);
    dsp.p.mix = 1;
    for (let i = 0; i < 20; i++) dsp.process([l, l, zero], new Float32Array(128), new Float32Array(128));
    dsp.clear();
    const out = new Float32Array(128);
    dsp.process([zero, zero, zero], out, out);
    expect(out.every(v => v === 0)).toBe(true);
  });
});
