// Reads MOD files, of ProTracker and the many trackers that followed it: 31 samples (or 15, in the oldest), and 1 to 32 channels. Damaged ones
// are read as far as they go. Pure rules. See https://wiki.multimedia.cx/index.php/Protracker_Module
import type { Loop } from '../wavFile';
import { ALL_KEYS, MAX_CHANNELS, ROOT, ROOT_PERIOD, type Cell, type TrackerModule, type TrackerSample } from './module';

const TITLE = 20, HEAD = 30, NAME = 22, ORDERS = 128, ROWS = 64, CELL = 4;
/** Where the mark of a file with 31 samples is, which also tells how many channels it has. */
const MARK_AT = TITLE + 31 * HEAD + 2 + ORDERS;
/** The Amiga's clock for sound in Europe, halved: divided by a period, it gives the sample's rate. */
const CLOCK = 3546894.6;
/** The rate of a sample at C4. */
const RATE = Math.round(CLOCK / ROOT_PERIOD);
/** The marks of files made for the Amiga's own four channels. */
const AMIGA = ['M.K.', 'M!K!', 'M&K!', 'N.T.', 'NSMS', 'LARD', 'PATT', 'FLT4', 'EXO4'];
const EIGHT = ['FLT8', 'EXO8', 'CD81', 'OKTA', 'OCTA'];

/** Text as old computers wrote it, without what cannot be shown. */
export const textAt = (b: Uint8Array, at: number, length: number) =>
  [...b.subarray(at, at + length)].map(c => (c >= 32 && c < 127 || c > 160 ? String.fromCharCode(c) : c ? ' ' : '\0')).join('').split('\0')[0].trimEnd();
const word = (b: Uint8Array, at: number) => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);

/** How many channels a mark stands for, or 0 for no mark at all. */
function channelsOf(mark: string): number {
  if (AMIGA.includes(mark)) return 4;
  if (EIGHT.includes(mark)) return 8;
  const n = Number(/^(\d)CHN$/.exec(mark)?.[1] ?? /^(\d\d)C[HN]$/.exec(mark)?.[1] ?? /^TDZ(\d)$/.exec(mark)?.[1] ?? 0);
  return n <= MAX_CHANNELS ? n : 0;
}

/** A sample as its header describes it, before its sound is read. bytes: how long that is. */
interface Head { name: string; bytes: number; cents: number; volume: number; loop?: Loop }

function headAt(b: Uint8Array, at: number): Head {
  const bytes = word(b, at + NAME) * 2, fine = b[at + NAME + 2] & 15, round = word(b, at + NAME + 6) * 2;
  let from = word(b, at + NAME + 4) * 2;
  if (from + round > bytes && from / 2 + round <= bytes) from /= 2; // the oldest trackers counted this one in bytes
  return {
    name: textAt(b, at, NAME), bytes, cents: (fine > 7 ? fine - 16 : fine) * 12.5, volume: Math.min(64, b[at + NAME + 3]) / 64,
    // A round of 2 bytes is how files say that there is none
    ...(round > 2 && from < bytes ? { loop: { from, to: Math.min(bytes, from + round), kind: 'forward' } } : {}),
  };
}

function cellAt(b: Uint8Array, at: number): Cell {
  if (at + CELL > b.length) return {};
  const period = ((b[at] & 15) << 8) | b[at + 1], sample = (b[at] & 0xf0) | (b[at + 2] >> 4), code = b[at + 2] & 15, value = b[at + 3];
  return {
    ...(period ? { note: ROOT + Math.round(12 * Math.log2(ROOT_PERIOD / period)) } : {}), ...(sample ? { sample } : {}),
    ...(code === 0xe ? { effect: [0xe0 | (value >> 4), value & 15] } : code || value ? { effect: [code, value] } : {}),
  };
}

/** Whether a file without a mark can be one of 15 samples: nothing in it says so, so all of its header has to make sense. */
function looksOld(b: Uint8Array): boolean {
  const heads = Array.from({ length: 15 }, (_, i) => TITLE + i * HEAD), at = TITLE + 15 * HEAD;
  return b.length > at + 2 + ORDERS + ROWS * 4 * CELL && b[at] > 0 && b[at] <= ORDERS && b.subarray(at + 2, at + 2 + ORDERS).every(p => p < 64)
    && heads.every(h => b[h + NAME + 3] <= 64 && b[h + NAME + 2] < 16) && heads.some(h => word(b, h + NAME) > 0) && b.subarray(0, TITLE).every(c => !c || (c >= 32 && c < 127));
}

/** Whether bytes are a MOD file with a mark. */
export const isMod = (b: Uint8Array) => channelsOf(textAt(b, MARK_AT, 4)) > 0;

/** Reads a MOD file, or gives null for anything else. old: whether to try it as one of 15 samples too, as its name says it is a MOD file. */
export function readMod(b: Uint8Array, old = false): TrackerModule | null {
  const mark = textAt(b, MARK_AT, 4), known = channelsOf(mark);
  if (!known && !(old && looksOld(b))) return null;
  const channels = known || 4, count = known ? 31 : 15, listAt = TITLE + count * HEAD, patternsAt = listAt + 2 + ORDERS + (known ? 4 : 0);
  const heads = Array.from({ length: count }, (_, i) => headAt(b, TITLE + i * HEAD));
  // Files of this mark keep eight channels as two patterns of four after one another
  const paired = mark === 'FLT8' || mark === 'EXO8', all = [...b.subarray(listAt + 2, listAt + 2 + ORDERS)].map(p => (paired ? p >> 1 : p));
  const orders = all.slice(0, Math.max(1, Math.min(ORDERS, b[listAt]))), size = ROWS * channels * CELL, sound = heads.reduce((n, h) => n + h.bytes, 0);
  // The list goes on after the song's end, and patterns named only there are in the file too, unless there is no room for them
  const highest = (list: readonly number[]) => list.reduce((a, p) => Math.max(a, p), 0) + 1, most = highest(all);
  const stored = patternsAt + most * size + sound <= b.length + size / 2 ? most : highest(orders);
  const patterns = Array.from({ length: stored }, (_, p) => Array.from({ length: ROWS }, (_, row) => Array.from({ length: channels }, (_, c) => {
    const at = paired ? (c >> 2) * ROWS * 4 + row * 4 + (c & 3) : row * channels + c;
    return cellAt(b, patternsAt + p * size + at * CELL);
  })));
  let at = patternsAt + stored * size;
  const samples = heads.map(({ bytes, ...h }): TrackerSample => {
    const data = new Int16Array(Math.max(0, Math.min(bytes, b.length - at)));
    for (let i = 0; i < data.length; i++) data[i] = (b[at + i] << 24) >> 16; // a signed byte, 256 times as large
    at += bytes;
    const loop = h.loop && h.loop.from < data.length ? { ...h.loop, to: Math.min(h.loop.to, data.length) } : undefined;
    return { name: h.name, data, rate: RATE, cents: h.cents, volume: h.volume, ...(loop ? { loop } : {}) };
  });
  return {
    kind: `MOD, ${channels} channel${channels === 1 ? '' : 's'}`, title: textAt(b, 0, TITLE).trim(), channels, orders, patterns, samples,
    instruments: samples.map((s, sample) => ({ name: s.name, zones: [{ sample, ...ALL_KEYS }], fade: 0 })),
    speed: 6, tempo: 125, amiga: !known || AMIGA.includes(mark), ...(at > b.length + 2 ? { damaged: true } : {}),
  };
}
