// Reads S3M files, of Scream Tracker 3 and those that followed it: up to 32 channels, patterns of 64 packed rows, and up to 99 instruments of one
// sample each. Those for the AdLib sound chip have no sample, so they are only named. Damaged files are read as far as they go. Pure rules.
// See https://wiki.multimedia.cx/index.php/Scream_Tracker_3_Module and https://moddingwiki.shikadi.net/wiki/S3M_Format
import type { Loop } from '../wavFile';
import { ALL_KEYS, END_OF_SONG, MAX_CHANNELS, type Cell, type Effect, type TrackerInstrument, type TrackerModule, type TrackerSample } from './module';
import { textAt } from './readMod';
import { playableRate, Reader } from './reader';

const MARK = 'SCRM', MARK_AT = 44, NAME = 28, LISTS_AT = 96, ROWS = 64, MOST_INSTRUMENTS = 255, MOST_PATTERNS = 254;
/** Places in the file are counted in steps of this many bytes. */
const STEP = 16;
/** The rate a sample plays at C4 unless it says otherwise. */
const RATE = 8363;
/** In the order: the end of the song. A mark of 254 is kept, as jumps count it, and is passed over as no pattern has that number. */
const END = 255;
/** The first version, whose volume slides are faster than its files say. */
const FIRST_VERSION = 0x1300;
const EMPTY: Cell = {};

const noteOf = (n: number): Pick<Cell, 'note'> => (n === 254 ? { note: 'off' } : n < 0xf0 && (n & 15) < 12 ? { note: ((n >> 4) + 1) * 12 + (n & 15) } : {});

/** The volume column: a volume, or in files of later trackers a place in the stereo. */
const columnOf = (v: number): Effect | undefined => (v <= 64 ? [0xc, v] : v >= 128 && v <= 192 ? [0x8, (v - 128) * 255 / 64] : undefined);

/** A pattern's rows, unpacked: a byte for each cell with something in it says whose it is and what follows, and 0 ends a row. on: the channels that play. */
function rowsOf(r: Reader, start: number, on: readonly boolean[]): Cell[][] {
  const rows = Array.from({ length: ROWS }, () => on.map(() => EMPTY)), end = Math.min(r.b.length, start + r.word(start));
  let at = start + 2;
  for (let row = 0; row < ROWS && at < end;) {
    const mark = r.byte(at++), channel = mark & 31;
    if (!mark) { row++; continue; }
    const [note, sample] = mark & 32 ? [r.byte(at++), r.byte(at++)] : [255, 0], column = mark & 64 ? columnOf(r.byte(at++)) : undefined;
    const [code, value] = mark & 128 ? [r.byte(at++), r.byte(at++)] : [0, 0];
    if (on[channel]) rows[row][channel] = { ...noteOf(note), ...(sample ? { sample } : {}), ...(column ? { column } : {}), ...(code ? { effect: [code, value] } : {}) };
  }
  return rows;
}

/** An instrument and its sample; damaged: its sound is not all there. signed: how the file counts its sounds. */
function instrumentAt(r: Reader, at: number, signed: boolean): { sample: TrackerSample; adlib: boolean; damaged: boolean } {
  const type = at ? r.byte(at) : 0, name = at ? textAt(r.b, at + 48, NAME) : '', none = { name, data: new Int16Array(0), rate: RATE, cents: 0, volume: 0 };
  if (type !== 1) return { sample: none, adlib: type > 1, damaged: false };
  const sound = (r.byte(at + 13) * 65536 + r.word(at + 14)) * STEP, flags = r.byte(at + 31), sides = flags & 2 ? 2 : 1, size = flags & 4 ? 2 : 1;
  const wanted = r.byte(at + 30) ? 0 : r.long(at + 16), length = Math.max(0, Math.min(wanted, Math.floor((r.b.length - sound) / size))), data = new Int16Array(length);
  const number = (i: number) => {
    const v = size === 2 ? r.word(sound + 2 * i) : r.byte(sound + i) << 8;
    return ((signed ? v : v ^ 0x8000) << 16) >> 16;
  };
  // Of a sample in stereo, whose right side follows its left one, both are played as one
  for (let i = 0; i < length; i++) data[i] = sides === 2 && sound + (length + i) * size < r.b.length ? (number(i) + number(length + i)) >> 1 : number(i);
  const speed = r.long(at + 32) || RATE, from = r.long(at + 20), to = Math.min(length, r.long(at + 24)), loop: Loop | undefined = flags & 1 && to > from ? { from, to, kind: 'forward' } : undefined;
  const shift = 12 * Math.log2(speed / RATE);
  return {
    sample: { name, data, ...playableRate(speed), cents: 0, volume: Math.min(64, r.byte(at + 28)) / 64, ...(shift ? { shift } : {}), ...(loop ? { loop } : {}) },
    adlib: false, damaged: length < r.long(at + 16),
  };
}

/** Whether bytes are an S3M file. */
export const isS3m = (b: Uint8Array) => textAt(b, MARK_AT, MARK.length) === MARK;

/** Reads an S3M file, or tells why it cannot be. */
export function readS3m(b: Uint8Array): TrackerModule | { error: string } {
  const r = new Reader(b), listed = r.word(32), count = Math.min(MOST_INSTRUMENTS, r.word(34)), stored = Math.min(MOST_PATTERNS, r.word(36)), flags = r.word(38), signed = r.word(42) === 1;
  const settings = Array.from({ length: MAX_CHANNELS }, (_, i) => r.byte(64 + i)), playing = settings.map(s => s < 128), channels = playing.lastIndexOf(true) + 1;
  if (!channels || !listed || b.length < LISTS_AT + listed) return { error: 'That S3M file could not be read. It may be damaged.' };
  const on = playing.slice(0, channels), instrumentsAt = LISTS_AT + listed, patternsAt = instrumentsAt + 2 * r.word(34), pansAt = patternsAt + 2 * r.word(36);
  const orders = Array.from({ length: listed }, (_, i) => r.byte(LISTS_AT + i)).map(p => (p === END ? END_OF_SONG : p));
  let damaged = false;
  const place = (at: number) => { const p = r.word(at) * STEP; if (p >= b.length) damaged = true; return p < b.length ? p : 0; };
  const patterns = Array.from({ length: stored }, (_, i) => { const at = place(patternsAt + 2 * i); return at ? rowsOf(r, at, on) : Array.from({ length: ROWS }, () => on.map(() => EMPTY)); });
  const read = Array.from({ length: count }, (_, i) => instrumentAt(r, place(instrumentsAt + 2 * i), signed)), stereo = !!(r.byte(51) & 128), own = r.byte(53) === 252;
  const pans = settings.slice(0, channels).map((s, i) => {
    const p = own ? r.byte(pansAt + i) : 0, usual = s < 8 ? 3 : 12;
    return !stereo || s > 15 ? 0 : (p & 32 ? p & 15 : usual) / 7.5 - 1;
  });
  const n = on.filter(Boolean).length, speed = r.byte(49), tempo = r.byte(50);
  return {
    kind: `S3M, ${n} channel${n === 1 ? '' : 's'}`, title: textAt(b, 0, NAME).trim(), channels, orders, patterns, samples: read.map(x => x.sample), pans,
    instruments: read.map((x, sample): TrackerInstrument => ({ name: x.sample.name, zones: x.adlib ? [] : [{ sample, ...ALL_KEYS }], fade: 0, ...(x.adlib ? { adlib: true } : {}) })),
    speed: speed && speed < 255 ? speed : 6, tempo: tempo > 32 ? tempo : 125, volume: Math.min(64, r.byte(48)) || 64, amiga: false,
    s3m: { fast: !!(flags & 64) || r.word(40) === FIRST_VERSION, narrow: !!(flags & 16) }, ...(damaged || read.some(x => x.damaged) ? { damaged: true } : {}),
  };
}
