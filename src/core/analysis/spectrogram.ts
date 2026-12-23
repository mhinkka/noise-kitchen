// The picture of a sound: how loud each pitch is at each moment. Low pitches need a long look to be told apart and high ones a short look to be sharp
// in time, so three spectra of different lengths are joined, each for its part of the range.
import { nearestSize, Spectrum } from './fft';
import { byteOf, dbOf, hzOf, noteOf, noteOfRow, Rows, ROWS } from './scale';

/** A picture: `columns` moments from left to right, each `ROWS` levels from the lowest pitch up, one byte each (see dbOfByte). average: the same rows over the whole sound. */
export interface Spectrogram { columns: number; secs: number; levels: Uint8Array; average: Uint8Array }

/** The most columns, and the least time between two, in seconds. */
export const MAX_COLUMNS = 1200;
const CLOSEST = 0.003;

/** The lengths of the three looks, in seconds, and where one goes over into the next, in Hz: over an octave, half of it to each side. */
const LOOKS = [0.34, 0.085, 0.021], JOINS = [250, 2000];
/** The most looks for one column, where columns are further apart than a look is long. */
const MOST_LOOKS = 12;

/** How much each look counts for at a pitch: the three add up to 1. */
function shares(note: number): number[] {
  const past = JOINS.map(hz => Math.min(1, Math.max(0, (note - noteOf(hz)) / 12 + 0.5)));
  return [1 - past[0], past[0] * (1 - past[1]), past[0] * past[1]];
}

/** Draws the picture. x: one channel. */
export function spectrogram(x: Float32Array, rate: number): Spectrogram {
  const secs = x.length / rate, columns = Math.max(1, Math.min(MAX_COLUMNS, Math.ceil(secs / CLOSEST))), hop = x.length / columns;
  const levels = new Uint8Array(columns * ROWS), energy = new Float64Array(ROWS), column = new Float32Array(ROWS);
  const parts = Array.from({ length: ROWS }, (_, r) => shares(noteOfRow(r)));
  const looks = LOOKS.map((length, i) => {
    const size = nearestSize(length * rate), spectrum = new Spectrum(size), rows = new Rows(size, rate);
    const used = parts.flatMap((p, r) => (p[i] > 0 && r < rows.count ? [r] : []));
    return { i, size, spectrum, rows, used, out: new Float32Array(spectrum.bins), tops: new Float32Array(spectrum.bins), times: Math.min(MOST_LOOKS, Math.max(1, Math.ceil(hop / (size / 2)))) };
  });
  for (let c = 0; c < columns; c++) {
    column.fill(0);
    for (const { i, size, spectrum, rows, used, out, tops, times } of looks) {
      if (!used.length) continue;
      tops.fill(0);
      for (let k = 0; k < times; k++) {
        spectrum.amplitudes(x, Math.round((c + (k + 0.5) / times) * hop - size / 2), out);
        for (let b = 0; b < out.length; b++) if (out[b] > tops[b]) tops[b] = out[b];
      }
      for (const r of used) column[r] += rows.read(tops, r) * parts[r][i];
    }
    for (let r = 0; r < ROWS; r++) { levels[c * ROWS + r] = byteOf(dbOf(column[r])); energy[r] += column[r] ** 2; }
  }
  return { columns, secs, levels, average: Uint8Array.from(energy, e => byteOf(dbOf(Math.sqrt(e / columns)))) };
}

/** The level at a place in a picture, one byte. at: from 0 to 1 along it; note: the pitch. 0 outside. */
export function levelAt(s: Spectrogram, at: number, note: number): number {
  const c = Math.floor(at * s.columns), r = Math.floor(((note - noteOfRow(-0.5)) / 120) * ROWS);
  return c >= 0 && c < s.columns && r >= 0 && r < ROWS ? s.levels[c * ROWS + r] : 0;
}

/** One channel of several: their mix, or where they undo each other, the loudest of them. */
export function oneChannel(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const mix = new Float32Array(channels[0].length), sums = channels.map(() => 0);
  let mixed = 0;
  for (let i = 0; i < mix.length; i++) {
    let v = 0;
    for (let c = 0; c < channels.length; c++) { const s = channels[c][i]; v += s; sums[c] += s * s; }
    v /= channels.length;
    mix[i] = v;
    mixed += v * v;
  }
  const loudest = Math.max(...sums);
  return mixed < loudest / 8 ? channels[sums.indexOf(loudest)] : mix;
}

/** The highest frequency a picture shows, for what a file of a low sample rate cannot hold. */
export const topOf = (rate: number) => Math.min(rate / 2, hzOf(noteOfRow(ROWS - 0.5)));
