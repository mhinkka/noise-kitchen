// Writes MOD files for the tests, as no module of anybody's comes with the app.
import { ROOT, ROOT_PERIOD } from '../src/core/tracker/module';

/** A cell: a MIDI note, a sample from 1, and an effect as trackers write it, such as 0xa04. Any may be 0 for none. */
export type TestCell = readonly [note: number, sample: number, effect?: number];
/** A pattern: cells by row and channel, as {4: {0: [60, 1]}}. */
export type TestPattern = Record<number, Record<number, TestCell>>;
/** A sample: loop as its start and length in bytes. */
export interface TestSample { name?: string; data?: readonly number[]; fine?: number; volume?: number; loop?: readonly [number, number] }
/** A file. mark: M.K. if left out, '' for one of 15 samples. */
export interface TestMod { title?: string; mark?: string; channels?: number; samples?: readonly TestSample[]; orders?: readonly number[]; patterns?: readonly TestPattern[] }

/** A wave of some bytes that never ends, for notes that last. */
export const WAVE: TestSample = { name: 'Wave', data: Array.from({ length: 64 }, (_, i) => Math.round(100 * Math.sin(i / 32 * Math.PI))), volume: 64, loop: [0, 64] };

/** The bytes of a MOD file. */
export function modBytes({ title = '', mark = 'M.K.', channels = 4, samples = [WAVE], orders = [0], patterns = [{}] }: TestMod): Uint8Array {
  const out: number[] = [], text = (s: string, n: number) => { for (let i = 0; i < n; i++) out.push(s.charCodeAt(i) || 0); }, word = (n: number) => out.push(n >> 8, n & 255);
  text(title, 20);
  for (let i = 0; i < (mark ? 31 : 15); i++) {
    const { name = '', data = [], fine = 0, volume = 64, loop = [0, 2] } = samples[i] ?? { volume: 0 };
    text(name, 22); word(data.length / 2); out.push(fine & 15, volume); word(loop[0] / 2); word(loop[1] / 2);
  }
  out.push(orders.length, 127);
  for (let i = 0; i < 128; i++) out.push(orders[i] ?? 0);
  text(mark, mark.length);
  for (const p of patterns) for (let row = 0; row < 64; row++) for (let c = 0; c < channels; c++) {
    const [note, sample, effect = 0] = p[row]?.[c] ?? [0, 0], period = note ? Math.round(ROOT_PERIOD * 2 ** ((ROOT - note) / 12)) : 0;
    out.push((sample & 0xf0) | (period >> 8), period & 255, ((sample & 15) << 4) | (effect >> 8), effect & 255);
  }
  for (const s of samples) out.push(...(s.data ?? []).map(x => x & 255));
  return Uint8Array.from(out);
}
