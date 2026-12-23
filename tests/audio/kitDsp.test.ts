// The drum kit's sounds: one for each note of General MIDI's map, struck on the very sample, and cutting each other off.
import { describe, expect, it } from 'vitest';
import { KitDsp } from '../../src/audio/kitDsp';
import { GM_DRUM_NAMES, GM_FIRST_DRUM, gmDrumName } from '../../src/core/generalMidi';

const SR = 48000, BLOCK = 128;
/** A voltage on an input from a sample on, for a length in samples. */
type Pulse = [channel: number, volts: number, at: number, length?: number];
const LANE = 0, KICK = 8, CLOSED = 10, GATE = 12, VOCT = 13, VEL = 14;
/** The voltage that carries a note on a lane. */
const note = (n: number, vel = 1) => n + vel / 2;

/** Runs a kit for some blocks and returns its six outputs, and the drums it says it struck. toEnd: stops once it has fallen silent. */
function run(pulses: Pulse[], blocks = 40, settings = {}, toEnd = false) {
  const d = new KitDsp(SR), outs = Array.from({ length: 6 }, () => new Float32Array(blocks * BLOCK)), struck: number[] = [];
  Object.assign(d.p, settings);
  d.post = m => struck.push(...(m as { struck: number[] }).struck);
  const ins = Array.from({ length: 15 }, () => new Float32Array(blocks * BLOCK));
  for (const [c, v, at, length = 48] of pulses) ins[c].fill(v, at, at + length);
  for (let b = 0; b < blocks; b++) {
    if (toEnd && b > 2 && outs.every(o => o[b * BLOCK - 1] === 0 && peak(o.subarray((b - 1) * BLOCK, b * BLOCK)) === 0)) return { outs: outs.map(o => o.subarray(0, b * BLOCK)), struck };
    const part = (a: Float32Array) => a.subarray(b * BLOCK, (b + 1) * BLOCK), o = outs.map(part);
    d.process(ins.map(part), o[0], o[1], o.slice(2));
  }
  return { outs, struck };
}
const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const first = (a: Float32Array) => a.findIndex(v => v !== 0);

describe('KitDsp', () => {
  it('has a sound of its own for every drum, at a usable level, that ends', () => {
    const seen = new Set<string>();
    for (let n = GM_FIRST_DRUM; n < GM_FIRST_DRUM + GM_DRUM_NAMES.length; n++) {
      const { outs, struck } = run([[LANE, note(n), 10]], 2800, {}, true), name = gmDrumName(n);
      const own = outs.slice(2).find(o => peak(o) > 0)!;
      expect(struck, name).toEqual([n]);
      expect(peak(own), name).toBeGreaterThan(0.9);
      expect(peak(own), name).toBeLessThan(5.5);
      expect(peak(own.subarray(-BLOCK)), name).toBe(0);
      seen.add([...own.subarray(100, 110)].join());
    }
    expect(seen.size).toBe(47);
    expect([run([[LANE, note(34), 10]]), run([[LANE, note(82), 10]])].map(r => peak(r.outs[0]))).toEqual([0, 0]);
  });

  it('begins on the very sample, and louder for a harder note', () => {
    const at = (vel: number) => run([[LANE, note(38, vel), 333]]).outs[3];
    expect(first(at(1)) - 333).toBeLessThan(2);
    expect(peak(at(0.4))).toBeLessThan(0.5 * peak(at(1)));
  });

  it('lets a closed hi-hat cut off the open one, and nothing else', () => {
    const tail = (then: number) => peak(run([[LANE, note(46), 0], [1, note(then), 2400]], 80).outs[4].subarray(7200));
    expect(tail(42)).toBeLessThan(0.2 * tail(36));
  });

  it('plays sixteen at once, and then takes the oldest without a click', () => {
    const many = Array.from({ length: 17 }, (_, i): Pulse => [i % 8, note(i ? 41 : 81), 200 * i]);
    const { outs, struck } = run(many, 60);
    expect(struck).toHaveLength(17);
    const jump = outs[5].reduce((m, v, i, a) => Math.max(m, i > 3100 ? Math.abs(v - a[i - 1]) : 0), 0);
    expect(jump).toBeLessThan(2);
  });

  it('answers its jacks, choosing a drum by pitch and loudness by Vel', () => {
    expect(run([[KICK, 10, 5], [CLOSED, 10, 700]]).struck).toEqual([36, 42]);
    expect(run([[GATE, 10, 5], [VOCT, -10 / 12, 0, 900], [GATE, 10, 1000]]).struck).toEqual([50, 60]);
    const soft = run([[KICK, 10, 5], [VEL, 2, 0, 900]], 40, { velOn: 1 }), usual = run([[KICK, 10, 5]]);
    expect(peak(soft.outs[2])).toBeLessThan(0.3 * peak(usual.outs[2]));
  });

  it('takes drums with a jack of their own out of the mix', () => {
    const { outs } = run([[KICK, 10, 5]], 40, { kickOn: 1 });
    expect([peak(outs[0]), peak(outs[2]) > 1]).toEqual([0, true]);
  });

  it('rings longer, higher and louder by its knobs', () => {
    const tail = (decay: number) => peak(run([[KICK, 10, 5]], 160, { decay }).outs[2].subarray(160 * BLOCK - 4000));
    expect(tail(2)).toBeGreaterThan(3 * tail(1));
    expect(peak(run([[KICK, 10, 5]], 40, { level: 0.5 }).outs[2])).toBeCloseTo(peak(run([[KICK, 10, 5]]).outs[2]) / 2);
  });
});
