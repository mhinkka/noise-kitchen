// MACRO's String model must play in tune: the filters in its loop delay it, which made it flat.
import { expect, it } from 'vitest';
import { MacroDsp } from '../../src/audio/macroDsp';

const SR = 48000, BLOCK = 128;

/** The pitch a plucked string settles on, in cents beside the one asked for. */
function cents(semis: number, knobs: { harm: number; timbre: number }) {
  const d = new MacroDsp(SR), x = new Float32Array(SR), want = SR / (261.6256 * 2 ** (semis / 12));
  Object.assign(d.p, { model: 11, morph: 0.8, trigOn: 1, ...knobs });
  const voct = new Float32Array(BLOCK).fill(semis / 12), trig = new Float32Array(BLOCK).fill(10), none = new Float32Array(BLOCK);
  for (let at = 0; at + BLOCK <= SR; at += BLOCK) d.process([voct, none, none, none, none, none, trig, none], x.subarray(at, at + BLOCK), new Float32Array(BLOCK));
  // How well the sound repeats after twenty periods, for lengths around the right one
  const from = SR / 20, like = (lag: number) => { let s = 0; for (let i = from; i < from + 2400; i++) { const j = i + lag, k = Math.floor(j); s += x[i] * (x[k] + (x[k + 1] - x[k]) * (j - k)); } return s; };
  let best = -Infinity, at = 0;
  for (let c = -80; c <= 80; c += 2) { const s = like(want * 20 * 2 ** (c / 1200)); if (s > best) { best = s; at = -c; } }
  return at;
}

it.each([[-12, 0, 0.2], [0, 0.15, 0.55], [12, 0, 0.2], [24, 0, 0.6], [24, 0.3, 0.3]])('plays the String model in tune: %s semitones, Harmonics %s, Timbre %s', (semis, harm, timbre) => {
  expect(Math.abs(cents(semis, { harm, timbre }))).toBeLessThanOrEqual(6);
});
