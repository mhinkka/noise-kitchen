// How loud a piece of sound is to the ear, how high it peaks, and where in the hearing range it lies. Loudness is that of the broadcast
// standard ITU-R BS.1770, in LUFS: the sound through two filters that stand for the ear, its energy in blocks, and quiet blocks left out.
import { filtered, pass, type Biquad } from './filters';

/** The standard's first filter: a lift of the highs, as the head gives. */
function headShelf(rate: number): Biquad {
  const k = Math.tan(Math.PI * 1681.974450955533 / rate), q = 0.7071752369554196, vh = 10 ** (3.999843853973347 / 20), vb = vh ** 0.4996667741545416;
  const a0 = 1 + k / q + k * k;
  return { b0: (vh + vb * k / q + k * k) / a0, b1: 2 * (k * k - vh) / a0, b2: (vh - vb * k / q + k * k) / a0, a1: 2 * (k * k - 1) / a0, a2: (1 - k / q + k * k) / a0 };
}

/** The standard's second filter: the lowest sounds count for less. */
function lowCut(rate: number): Biquad {
  const k = Math.tan(Math.PI * 38.13547087602444 / rate), q = 0.5003270373238773, a0 = 1 + k / q + k * k;
  return { b0: 1, b1: -2, b2: 1, a1: 2 * (k * k - 1) / a0, a2: (1 - k / q + k * k) / a0 };
}

/** The mean energy of a stretch of a signal. */
function energy(x: Float32Array, from = 0, to = x.length): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += x[i] * x[i];
  return to > from ? sum / (to - from) : 0;
}

/** The standard's blocks, in seconds, and how far apart they start; what is quieter than this, in LUFS, never counts; and how far below the rest a block may be. */
const BLOCK = 0.4, HOP = 0.1, FLOOR = -70, BELOW = 10;

const lufs = (e: number) => (e > 0 ? -0.691 + 10 * Math.log10(e) : -Infinity);
const mean = (list: readonly number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

/** The loudness of a sound, one array for each of its channels, in LUFS: about −14 is loud music, −23 quiet broadcast, −∞ silence. */
export function loudnessOf(channels: readonly Float32Array[], rate: number): number {
  const heard = channels.map(c => filtered(filtered(c, headShelf(rate)), lowCut(rate)));
  const length = channels[0]?.length ?? 0, block = Math.min(length, Math.round(BLOCK * rate)), hop = Math.round(HOP * rate);
  const blocks: number[] = [];
  for (let at = 0; block && at + block <= length; at += hop) blocks.push(heard.reduce((sum, c) => sum + energy(c, at, at + block), 0));
  const loud = blocks.filter(e => lufs(e) > FLOOR), gate = lufs(mean(loud)) - BELOW;
  return lufs(mean(loud.filter(e => lufs(e) > gate)));
}

/** The highest value of a sound, 1 being full scale. */
export function peakOf(channels: readonly Float32Array[]): number {
  let top = 0;
  for (const c of channels) for (let i = 0; i < c.length; i++) top = Math.max(top, Math.abs(c[i]));
  return top;
}

/** How a sound's energy is shared between the lows, the middle and the highs, 0 to 1 each. */
export interface Tone { low: number; mid: number; high: number }

/** Where the lows end and the highs begin, in Hz. */
export const LOW_END = 200, HIGH_START = 4000;

/** The share of the lows, the middle and the highs; null for silence. */
export function toneOf(channels: readonly Float32Array[], rate: number): Tone | null {
  const part = (f: Biquad) => channels.reduce((sum, c) => sum + energy(filtered(c, f)), 0);
  const all = channels.reduce((sum, c) => sum + energy(c), 0);
  if (!all) return null;
  const low = Math.min(1, part(pass(rate, LOW_END)) / all), high = Math.min(1 - low, part(pass(rate, HIGH_START, true)) / all);
  return { low, mid: 1 - low - high, high };
}
