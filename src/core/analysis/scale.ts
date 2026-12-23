// The scales of a picture of sound: pitch upwards, an octave as high everywhere, and loudness as colour. Shared by the Analyse window and SPECTRUM.
import { clamp, noteName } from '../params';

/** The levels of the frequencies now, in dB, from an analysis of so many samples at a time. */
export interface LiveLevels { size: number; db: Float32Array }

/** The lowest pitch shown (E0, 20.6 Hz) and how many semitones there are above it, up to 21 kHz, as MIDI notes. */
export const LOW_NOTE = 16, SEMITONES = 120;
/** Rows of a picture: three to a semitone. */
export const ROWS = SEMITONES * 3;
/** The quietest level a picture can tell, in dB, where 0 is a tone as loud as can be. */
export const FLOOR_DB = -120;

/** A frequency as a MIDI note, with decimals, and back. */
export const noteOf = (hz: number) => 69 + 12 * Math.log2(hz / 440);
export const hzOf = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** The pitch in the middle of a row, counted from the lowest. */
export const noteOfRow = (row: number) => LOW_NOTE + ((row + 0.5) * SEMITONES) / ROWS;

/** A pitch as the nearest note and how far it is from it, such as “E2 −14 cents”; exactly on it, only the note. */
export function pitchText(note: number): string {
  const n = Math.round(note), cents = Math.round((note - n) * 100);
  return `${noteName(n - 60)}${cents ? ` ${cents > 0 ? '+' : '−'}${Math.abs(cents)} cents` : ''}`;
}
/** A frequency in words: “165 Hz”, “2.4 kHz”. */
export const hzText = (hz: number) => (hz < 1000 ? `${hz < 100 ? +hz.toFixed(1) : Math.round(hz)} Hz` : `${(hz / 1000).toFixed(hz < 10_000 ? 2 : 1)} kHz`);

/** An amplitude in dB, never below the quietest. */
export const dbOf = (amplitude: number) => (amplitude > 0 ? Math.max(FLOOR_DB, 20 * Math.log10(amplitude)) : FLOOR_DB);
/** A level in dB as it is kept in a picture, one byte, and back. */
export const byteOf = (db: number) => Math.round(clamp(1 - db / FLOOR_DB, 0, 1) * 255);
export const dbOfByte = (b: number) => FLOOR_DB * (1 - b / 255);

/** Black through violet and orange to pale yellow: each lighter than the one before, so that brighter is louder also without seeing colours. */
const STOPS: readonly (readonly [number, number, number])[] = [[4, 5, 12], [42, 16, 84], [118, 28, 109], [196, 54, 74], [243, 120, 25], [252, 194, 60], [252, 253, 205]];

/** The colour of a level from 0 (the quietest shown) to 1, as red, green and blue. */
export function heat(v: number): [number, number, number] {
  const at = clamp(v, 0, 1) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(at)), part = at - i;
  return [0, 1, 2].map(c => Math.round(STOPS[i][c] + (STOPS[i + 1][c] - STOPS[i][c]) * part)) as [number, number, number];
}

/** How quiet a sound still shows, in dB below the loudest: the choices of Range. */
export const RANGES = [50, 60, 70, 80, 100] as const;

/** Which frequencies of a spectrum each row shows: between two of them where rows lie closer than those, the loudest of several where they do not. */
export class Rows {
  /** For each row: the first frequency, and either how far to the next (as a share) or how many more there are. */
  private readonly at = new Uint32Array(ROWS);
  private readonly part = new Float32Array(ROWS);
  private readonly more = new Uint32Array(ROWS);
  /** How many rows there is a frequency for; those above are beyond what the sample rate can hold. */
  readonly count: number;

  constructor(size: number, rate: number) {
    const step = rate / size, last = size / 2;
    let count = 0;
    for (let r = 0; r < ROWS; r++) {
      const half = SEMITONES / ROWS / 2, note = noteOfRow(r), low = hzOf(note - half) / step, high = hzOf(note + half) / step, mid = hzOf(note) / step;
      if (mid >= last) break;
      count++;
      if (high - low < 1) { this.at[r] = Math.floor(mid); this.part[r] = mid - Math.floor(mid); } else {
        // Those at the edges count for both neighbours: a tone between two rows is as loud in either
        this.at[r] = Math.floor(low);
        this.more[r] = Math.min(last, Math.ceil(high)) - this.at[r] + 1;
      }
    }
    this.count = count;
  }

  /** The level of a row in a spectrum, in whatever the spectrum is given in. */
  read(spectrum: ArrayLike<number>, row: number): number {
    const a = this.at[row], n = this.more[row];
    if (!n) return spectrum[a] + (spectrum[a + 1] - spectrum[a]) * this.part[row];
    let top = spectrum[a];
    for (let i = 1; i < n; i++) top = Math.max(top, spectrum[a + i]);
    return top;
  }
}
