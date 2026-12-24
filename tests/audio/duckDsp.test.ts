// The gain of a track that ducks under another: how far it goes down, how fast it is back, and what low sounds alone let through.
import { describe, expect, it } from 'vitest';
import { DuckDsp } from '../../src/audio/duckDsp';
import { KitDsp } from '../../src/audio/kitDsp';

const SR = 48000, BLOCK = 128;
/** The gain in dB, sample by sample, while a track plays this. */
function ducked(x: Float32Array, settings = {}): Float32Array {
  const d = new DuckDsp(SR), out = new Float32Array(x.length);
  Object.assign(d.p, settings);
  for (let i = 0; i + BLOCK <= x.length; i += BLOCK) d.process([x.subarray(i, i + BLOCK)], out.subarray(i, i + BLOCK));
  return out.map(v => 20 * Math.log10(1 + v));
}
/** A tone of so many seconds and then a second of silence. */
const tone = (hz: number, level: number, secs = 0.1) => Float32Array.from({ length: Math.ceil(((secs + 1) * SR) / BLOCK) * BLOCK }, (_, i) => (i < secs * SR ? level * Math.sin((2 * Math.PI * hz * i) / SR) : 0));
const least = (a: Float32Array) => a.reduce((m, v) => Math.min(m, v), 0);
/** One drum of KIT as loud as it leaves AUDIO at its usual volume: 5 V is 0.6 there. */
function drum(note: number): Float32Array {
  const d = new KitDsp(SR), n = 200 * BLOCK, outs = Array.from({ length: 6 }, () => new Float32Array(n)), ins = Array.from({ length: 15 }, () => new Float32Array(n));
  ins[0].fill(note + 0.4, 0, 48);
  for (let i = 0; i < n; i += BLOCK) { const o = outs.map(a => a.subarray(i, i + BLOCK)); d.process(ins.map(a => a.subarray(i, i + BLOCK)), o[0], o[1], o.slice(2)); }
  return outs[0].map((v, i) => ((v + outs[1][i]) / 2) * 0.12);
}

describe('DuckDsp', () => {
  it('goes down by the depth within some milliseconds, stays while the sound lasts, and is back after the release', () => {
    const g = ducked(tone(60, 0.5), { depth: 12, release: 0.2 });
    expect(g[Math.round(0.015 * SR)]).toBeLessThan(-10);
    const during = g.subarray(0.03 * SR, 0.1 * SR);
    expect(least(during)).toBeGreaterThan(-12.01);
    expect(during.reduce((m, v) => Math.max(m, v), -99)).toBeLessThan(-11.5); // no wobble with the wave
    expect(g[Math.round(0.2 * SR)]).toBeLessThan(-1.5);
    expect(g[Math.round(0.4 * SR)]).toBeGreaterThan(-1);
    expect(g[g.length - 1]).toBeCloseTo(0, 3);
  });

  it('ducks less under a soft sound, and not at all under a very soft one', () => {
    expect(least(ducked(tone(60, 10 ** (-27 / 20)), { depth: 12 }))).toBeCloseTo(-6, 0);
    expect(least(ducked(tone(60, 0.01), { depth: 12 }))).toBe(0);
    expect(least(ducked(new Float32Array(BLOCK * 4)))).toBe(0);
  });

  it('hears only the kick drum of a kit when only low sounds count', () => {
    const under = (note: number, low: number) => least(ducked(drum(note), { depth: 9, low }));
    for (const kick of [35, 36]) expect(under(kick, 1), `kick ${kick}`).toBeLessThan(-8);
    for (const other of [37, 38, 39, 40, 42, 44, 46, 49, 51]) expect(under(other, 1), `drum ${other}`).toBeGreaterThan(-1.5);
    expect(under(38, 0)).toBeLessThan(-8);
  });
});
