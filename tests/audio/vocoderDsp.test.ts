// VOCODER: the carrier takes on the tone of the voice, band by band.
import { describe, expect, it } from 'vitest';
import { VocoderDsp } from '../../src/audio/vocoderDsp';

const SR = 48000, BLOCK = 128;
const sine = (hz: number, volts = 2) => (i: number) => volts * Math.sin(2 * Math.PI * hz * i / SR);
const saw = (hz: number, volts = 5) => (i: number) => volts * (2 * ((hz * i / SR) % 1) - 1);
const silent = () => 0;

/** What comes out for a voice and a carrier, after some time to settle. change: called halfway. */
function run(voice: (i: number) => number, carrier: ((i: number) => number) | null, settings: Partial<VocoderDsp['p']> = {}, change?: (d: VocoderDsp) => (i: number) => number) {
  const d = new VocoderDsp(SR), out: number[] = [], blocks = 150;
  Object.assign(d.p, { hiss: 0, carOn: carrier ? 1 : 0, ...settings });
  for (let b = 0; b < blocks; b++) {
    if (b === blocks / 2 && change) voice = change(d);
    const at = (f: (i: number) => number) => Float32Array.from({ length: BLOCK }, (_, i) => f(b * BLOCK + i)), L = new Float32Array(BLOCK);
    d.process([at(voice), at(carrier ?? silent)], L, new Float32Array(BLOCK));
    if (b >= blocks * 0.8) out.push(...L);
  }
  return out;
}
const rms = (x: readonly number[]) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
/** How strong a frequency is in a sound. */
function at(x: readonly number[], hz: number) {
  let a = 0, b = 0;
  x.forEach((v, i) => { a += v * Math.cos(2 * Math.PI * hz * i / SR); b += v * Math.sin(2 * Math.PI * hz * i / SR); });
  return Math.hypot(a, b) / x.length * 2;
}

describe('VocoderDsp', () => {
  it('lets through the part of the carrier where the voice is', () => {
    const low = run(sine(400), saw(100)), high = run(sine(2500), saw(100));
    expect(at(low, 400)).toBeGreaterThan(20 * at(low, 2500));
    expect(at(high, 2500)).toBeGreaterThan(12 * at(high, 400));
  });

  it('is silent without a voice, and without what its carrier would play', () => {
    expect(rms(run(silent, saw(100)))).toBe(0);
    expect(rms(run(sine(400), silent))).toBe(0);
  });

  it('whispers where no carrier is patched', () => {
    expect(rms(run(sine(1000), null))).toBeGreaterThan(0.05);
  });

  it('moves the tone, not the notes, with Shift', () => {
    const up = run(sine(500), saw(100), { shift: 12 }), plain = run(sine(500), saw(100));
    expect(at(up, 1000) / at(up, 500)).toBeGreaterThan(20 * at(plain, 1000) / at(plain, 500));
    expect(at(up, 1050)).toBeLessThan(at(up, 1000) / 5);
  });

  it('keeps the tone while held, also when the voice stops', () => {
    const held = run(sine(400), saw(100), {}, d => { d.p.hold = 1; return silent; });
    expect(rms(held)).toBeGreaterThan(0.5 * rms(run(sine(400), saw(100))));
  });

  it('gives the voice as it came at Mix 0', () => {
    expect(rms(run(sine(400), saw(100), { mix: 0 }))).toBeCloseTo(rms(run(sine(400), silent, { mix: 0 })), 6);
  });

  it('stays at a playable level for any number of bands', () => {
    // Something like speech: a buzz, with all of its harmonics
    for (const bands of [4, 8, 16, 24]) {
      const loud = rms(run(saw(130, 4), saw(110), { bands }));
      expect(loud, `${bands} bands`).toBeGreaterThan(0.3);
      expect(loud, `${bands} bands`).toBeLessThan(4);
    }
  });
});
