// The drum kit's sounds: one for each note of General MIDI's map, struck on the very sample, and cutting each other off.
import { describe, expect, it } from 'vitest';
import { drumPart, MOST_DRUM_SECS } from '../../src/audio/drumSamples';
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

  it('gives a drum the sound of another, which keeps its own output and what it cuts off', () => {
    const plain = run([[LANE, note(42), 10]]).outs[4], as = run([[LANE, note(56), 10]], 40, { sounds: { 56: { drum: 42 } } }), of = (n: number, sounds: object) => run([[LANE, note(n), 10]], 40, { sounds }).outs;
    expect(as.struck).toEqual([56]);
    expect([peak(as.outs[4]), peak(as.outs[5])]).toEqual([0, peak(plain)]);
    // The kick in place of the open hi-hat is still cut off by the closed one
    const tail = (then: number) => peak(run([[LANE, note(46), 0], [1, note(then), 2400]], 80, { sounds: { 46: { drum: 35 } } }).outs[4].subarray(7200));
    expect(tail(42)).toBeLessThan(0.2 * tail(36));
    // Settings of one drum leave the others alone
    expect(peak(of(36, { 36: { gain: 0.5 } })[2])).toBeCloseTo(peak(of(36, {})[2]) / 2);
    expect([...of(36, { 38: { tune: 5, gain: 0 } })[2]]).toEqual([...of(36, {})[2]]);
    expect([...of(41, { 41: { tune: 5 } })[5]]).toEqual([...run([[LANE, note(41), 10]], 40, { tune: 5 }).outs[5]]);
  });

  it('moves a drum from its usual place as far as either side', () => {
    const sides = (pan: number) => run([[LANE, note(41), 10]], 40, { sounds: { 41: { pan } } }).outs.slice(0, 2).map(peak);
    expect(sides(-1)[1]).toBeCloseTo(0);
    expect(sides(1)[0]).toBeCloseTo(0);
    expect(sides(0)).toEqual(run([[LANE, note(41), 10]]).outs.slice(0, 2).map(peak));
  });

  describe('playing a sample', () => {
    /** A second of a steady height on either side, which shows what is done to it. */
    const steady = (id: string, l = 1, r = l) => ({ id, rate: SR, channels: [new Float32Array(SR).fill(l), new Float32Array(SR).fill(r)] });
    const ON = 100, on = (n: number, sound: object, given: { id: string; rate: number; channels: Float32Array[] }, settings = {}, blocks = 40) => run([[LANE, note(n), ON]], blocks, { sounds: { [n]: { sample: given.id, ...sound } }, samples: [given], ...settings });

    it('begins with it, on the output of the drum, and keeps both sides in the mix', () => {
      const { outs, struck } = on(36, {}, steady('wide', 1, 0.5));
      expect([struck, first(outs[2])]).toEqual([[36], ON]);
      expect(outs[2][2000]).toBeCloseTo(3);
      expect(outs[0][2000] / outs[1][2000]).toBeCloseTo(2);
      expect([peak(outs[3]), peak(outs[4]), peak(outs[5])]).toEqual([0, 0, 0]);
    });

    it('plays it at its own rate, tuned, and to its end', () => {
      const slope = (rate: number, tune: number) => { const o = on(41, { tune }, { id: `slope ${rate}`, rate, channels: [Float32Array.from({ length: 2400 }, (_, i) => i / 2400)] }).outs[5]; return [o[ON + 1000] - o[ON + 999], first(o.slice().reverse())]; };
      const [[usual, end], [half], [up]] = [slope(SR, 0), slope(SR / 2, 0), slope(SR, 12)];
      expect([half / usual, up / usual]).toEqual([expect.closeTo(0.5, 2), expect.closeTo(2, 2)]);
      expect(40 * BLOCK - end - ON).toBeGreaterThan(2390);
      expect(40 * BLOCK - end - ON).toBeLessThan(2401);
    });

    it('fades it sooner with less Decay, and makes it darker or brighter with Tone', () => {
      const at = (settings: object, i: number, given = steady('one')) => on(41, {}, given, settings, 300).outs[5][i];
      expect(at({ decay: 0.5 }, 24000)).toBeLessThan(0.3 * at({}, 24000));
      expect(at({ decay: 3 }, 24000)).toBeCloseTo(at({}, 24000));
      const buzz = { id: 'buzz', rate: SR, channels: [Float32Array.from({ length: SR }, (_, i) => (i % 4 < 2 ? 1 : -1))] }, loud = (tone: number) => peak(on(41, {}, buzz, { tone }).outs[5].subarray(2000));
      expect(loud(-1)).toBeLessThan(0.3 * loud(0));
      expect(loud(1)).toBeGreaterThan(1.5 * loud(0));
    });

    it('is cut off as the drum is', () => {
      const tail = (then: number) => peak(run([[LANE, note(46), 0], [1, note(then), 2400]], 80, { sounds: { 46: { sample: 'a' } }, samples: [steady('a')] }).outs[4].subarray(7200));
      expect(tail(42)).toBeLessThan(0.2 * tail(36));
    });

    it('has its own sound without the sample, and shares one copy between kits', () => {
      const own = [...run([[LANE, note(36), ON]]).outs[2]];
      expect([...on(36, {}, { id: 'gone', rate: SR, channels: [] }).outs[2]]).toEqual(own);
      const one = new KitDsp(SR), two = new KitDsp(SR), kept = (d: KitDsp) => (d as unknown as { samples: Map<string, unknown> }).samples, first_ = steady('shared');
      one.p.samples = [first_];
      two.p.samples = [steady('shared')];
      expect(kept(two).get('shared')).toBe(first_);
      two.process([], new Float32Array(BLOCK), new Float32Array(BLOCK), []);
      expect(kept(two).size).toBe(0);
    });

    it('takes no more than the first seconds of a long one, and fades them out', () => {
      const long = drumPart(new Float32Array(1000 * (MOST_DRUM_SECS + 1)).fill(1), 1000), short = drumPart(new Float32Array(500).fill(1), 1000);
      expect([long.length, long[long.length - 1], long[5000], short.length, short[499]]).toEqual([1000 * MOST_DRUM_SECS, 0, 1, 500, 1]);
    });
  });

  it('rings longer, higher and louder by its knobs', () => {
    const tail = (decay: number) => peak(run([[KICK, 10, 5]], 160, { decay }).outs[2].subarray(160 * BLOCK - 4000));
    expect(tail(2)).toBeGreaterThan(3 * tail(1));
    expect(peak(run([[KICK, 10, 5]], 40, { level: 0.5 }).outs[2])).toBeCloseTo(peak(run([[KICK, 10, 5]]).outs[2]) / 2);
  });
});
