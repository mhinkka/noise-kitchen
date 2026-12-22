// Reads XM files, of FastTracker 2 and those that followed it: up to 32 channels, patterns packed row by row, and instruments of up to 16 samples
// with envelopes. Numbers are stored with their low byte first. Damaged files are read as far as they go. Pure rules.
// See https://milkytracker.org/docs/XM_file_format.pdf and https://wiki.openmpt.org/Development:_Formats/XM
import type { Envelope } from '../envelope';
import { MAX_ZONES } from '../multi';
import { clamp } from '../params';
import type { Loop } from '../wavFile';
import { MAX_CHANNELS, ROOT, type Cell, type Effect, type TrackerInstrument, type TrackerModule, type TrackerSample, type TrackerZone } from './module';
import { textAt } from './readMod';
import { VIBRATO_SPEED } from './xmChannel';

/** What every XM file begins with. */
export const XM_MARK = 'Extended Module:';
/** Where the header's own size is, which counts from there. */
const HEADER_AT = 60;
/** The version files have had since 1995. Those before keep their parts in another order. */
const VERSION = 0x104;
const NAME = 22, KEYS = 96, SAMPLE_HEADER = 40, MOST_INSTRUMENTS = 128, MOST_ROWS = 256, KEY_OFF = 97;
/** The MIDI note of the first key, and the rate of a sample at C4. */
const FIRST_KEY = 12, RATE = 8363;
/** The rates a browser can play a sample at. */
const SLOWEST = 8000, FASTEST = 96000;
/** What a fade counts down from, by its number in every tick. */
const FADE = 32768;

/** Reads numbers from the bytes of a file; those past its end are 0. */
class Reader {
  constructor(readonly b: Uint8Array) {}
  byte(at: number) { return this.b[at] ?? 0; }
  signed(at: number) { return (this.byte(at) << 24) >> 24; }
  word(at: number) { return this.byte(at) | (this.byte(at + 1) << 8); }
  long(at: number) { return this.word(at) + this.word(at + 2) * 65536; }
}

const EMPTY: Cell = {};

/** The volume column, whose first half says what it does. */
function columnOf(v: number): Effect | undefined {
  const x = v & 15;
  if (v >= 0x10 && v <= 0x50) return [0xc, v - 0x10];
  switch (v >> 4) {
    case 0x6: return x ? [0xa, x] : undefined;
    case 0x7: return x ? [0xa, x << 4] : undefined;
    case 0x8: return [0xeb, x];
    case 0x9: return [0xea, x];
    case 0xa: return [VIBRATO_SPEED, x];
    case 0xb: return [0x4, x];
    case 0xc: return [0x8, x << 4];
    case 0xd: return x ? [0x19, x] : undefined;
    case 0xe: return x ? [0x19, x << 4] : undefined;
    case 0xf: return [0x3, x << 4];
    default: return undefined;
  }
}

function cellOf(note: number, sample: number, volume: number, code: number, value: number): Cell {
  const column = columnOf(volume);
  if (!note && !sample && !column && !code && !value) return EMPTY;
  return {
    ...(note === KEY_OFF ? { note: 'off' } : note && note < KEY_OFF ? { note: note - 1 + FIRST_KEY } : {}), ...(sample ? { sample } : {}), ...(column ? { column } : {}),
    ...(code === 0xe ? { effect: [0xe0 | (value >> 4), value & 15] } : code || value ? { effect: [code, value] } : {}),
  };
}

/** A pattern's rows, unpacked: a byte with its highest bit set says which of the five numbers of a cell follow. */
function rowsOf(r: Reader, at: number, bytes: number, rows: number, channels: number): Cell[][] {
  const end = at + bytes;
  return Array.from({ length: rows }, () => Array.from({ length: channels }, () => {
    if (at >= end) return EMPTY;
    const mark = r.byte(at), parts = mark & 0x80 ? mark : 0x1f;
    if (mark & 0x80) at++;
    const [note, sample, volume, code, value] = [0, 1, 2, 3, 4].map(i => (parts & (1 << i) ? r.byte(at++) : 0));
    return cellOf(note, sample, volume, code, value);
  }));
}

/** An envelope, whose points are pairs of a tick and a value of 0 to 64. type: whether it is on, waits and loops, by its bits. */
function envelopeOf(r: Reader, at: number, count: number, type: number, places: readonly number[], to: (v: number) => number): Envelope | undefined {
  const n = Math.min(12, count);
  if (!(type & 1) || !n) return undefined;
  const points: [number, number][] = [];
  for (let i = 0; i < n; i++) points.push([i ? Math.max(points[i - 1][0] + 1, r.word(at + 4 * i)) : 0, to(Math.min(64, r.word(at + 4 * i + 2)))]);
  if (n === 1) points.push([1, points[0][1]]);
  const [hold, from, until] = places;
  return { points, ...(type & 2 && hold < n ? { hold } : {}), ...(type & 4 && from < until && until < n ? { loop: [from, until] as const } : {}) };
}

/** A sample's header, and where in the file its sound is. */
interface Head { at: number; bytes: number; wide: boolean; packed: boolean; sample: Omit<TrackerSample, 'data' | 'loop'>; loop?: Loop }

function headAt(r: Reader, at: number, sound: number): Head {
  const bytes = r.long(at), type = r.byte(at + 14), wide = !!(type & 16), size = wide ? 2 : 1, shift = r.signed(at + 16);
  const from = Math.floor(r.long(at + 4) / size), round = Math.floor(r.long(at + 8) / size);
  // The rate it is meant to sound at. One a browser cannot play is moved by octaves, and the root note with it
  let rate = RATE * 2 ** (shift / 12), root = ROOT;
  while (rate > FASTEST) { rate /= 2; root -= 12; }
  while (rate < SLOWEST) { rate *= 2; root += 12; }
  return {
    at: sound, bytes, wide, packed: r.byte(at + 17) === 0xad,
    sample: {
      name: textAt(r.b, at + 18, NAME), rate: Math.round(rate), ...(root === ROOT ? {} : { root: clamp(root, 0, 127) }), cents: Math.round(r.signed(at + 13) / 1.28 * 100) / 100,
      volume: Math.min(64, r.byte(at + 12)) / 64, pan: clamp((r.byte(at + 15) - 128) / 127, -1, 1), ...(shift ? { shift } : {}),
    },
    ...(type & 3 && round > 0 ? { loop: { from, to: from + round, kind: type & 2 ? 'both' : 'forward' } } : {}),
  };
}

/** The sound of a sample: each number is stored as how far it is from the last. */
function soundOf(r: Reader, { at, bytes, wide, packed }: Head): Int16Array {
  const n = packed ? 0 : Math.max(0, Math.floor(Math.min(bytes, r.b.length - at) / (wide ? 2 : 1))), data = new Int16Array(n);
  let now = 0;
  for (let i = 0; i < n; i++) {
    now = wide ? ((now + r.word(at + 2 * i)) << 16) >> 16 : ((now + r.byte(at + i)) << 24) >> 24;
    data[i] = wide ? now : now * 256;
  }
  return data;
}

/** The keys of an instrument, as stretches that one sample plays. first: the number of its first sample in the module. The outermost go on to the ends of the keyboard. */
function zonesOf(r: Reader, at: number, first: number, samples: readonly TrackerSample[]): TrackerZone[] {
  const zones: TrackerZone[] = [];
  for (let k = 0; k < KEYS; k++) {
    const sample = first + r.byte(at + k), key = k + FIRST_KEY, last = zones[zones.length - 1];
    if (!samples[sample]?.data.length) continue;
    if (last?.sample === sample && last.high === key - 1) last.high = key; else zones.push({ sample, low: key, high: key });
  }
  // More stretches than MULTI has room for: the widest stay
  const kept = new Set([...zones].sort((a, b) => b.high - b.low - a.high + a.low).slice(0, MAX_ZONES)), out = zones.filter(z => kept.has(z));
  if (out.length && out[0].low === FIRST_KEY) out[0].low = 0;
  if (out.length && out[out.length - 1].high === FIRST_KEY + KEYS - 1) out[out.length - 1].high = 127;
  return out;
}

/** Whether bytes are an XM file. */
export const isXm = (b: Uint8Array) => textAt(b, 0, XM_MARK.length) === XM_MARK;

/** Reads an XM file, or tells why it cannot be. */
export function readXm(b: Uint8Array): TrackerModule | { error: string } {
  const r = new Reader(b), channels = r.word(68), version = r.word(58);
  if (version < VERSION) return { error: 'That XM file is of a very old kind, which cannot be opened. Save it anew with a tracker first.' };
  if (!channels || channels > MAX_CHANNELS) return { error: channels ? `That XM file has ${channels} channels. Those of up to ${MAX_CHANNELS} can be opened.` : 'That XM file could not be read. It may be damaged.' };
  const orders = Array.from({ length: clamp(r.word(64), 1, 256) }, (_, i) => r.byte(80 + i)), patterns: Cell[][][] = [];
  let at = HEADER_AT + r.long(HEADER_AT), damaged = false;
  for (let i = Math.min(256, r.word(70)); i > 0 && at < b.length; i--) {
    const size = r.word(at + 7), rows = r.word(at + 5);
    at += r.long(at);
    patterns.push(rowsOf(r, at, Math.min(size, b.length - at), clamp(rows, 1, MOST_ROWS), channels));
    at += size;
  }
  // A pattern that is not in the file is an empty one of 64 rows
  const none = patterns.length;
  if (orders.some(p => p >= none)) patterns.push(rowsOf(r, 0, 0, 64, channels));
  const instruments: TrackerInstrument[] = [], samples: TrackerSample[] = [];
  for (let i = Math.min(MOST_INSTRUMENTS, r.word(72)); i > 0; i--) {
    if (at >= b.length) { damaged = true; break; }
    const start = at, size = r.long(at), name = textAt(b, at + 4, NAME), count = Math.min(32, size > 27 ? r.word(at + 27) : 0), first = samples.length;
    at += size || 29;
    if (!count) { instruments.push({ name, zones: [], fade: 0 }); continue; }
    let sound = at + count * SAMPLE_HEADER;
    for (let s = 0; s < count; s++) {
      const head = headAt(r, at + s * SAMPLE_HEADER, sound), data = soundOf(r, head), { loop } = head;
      if (head.packed || (head.bytes && sound + head.bytes > b.length)) damaged = true;
      samples.push({ ...head.sample, data, ...(loop && loop.from < data.length ? { loop: { ...loop, to: Math.min(loop.to, data.length) } } : {}) });
      sound += head.bytes;
    }
    at = sound;
    const part = (k: number) => r.byte(start + k), [shape, sweep, depth, rate] = [235, 236, 237, 238].map(part), fade = r.word(start + 239);
    const vol = envelopeOf(r, start + 129, part(225), part(233), [227, 228, 229].map(part), v => v / 64), pan = envelopeOf(r, start + 177, part(226), part(234), [230, 231, 232].map(part), v => (v - 32) / 32);
    instruments.push({
      name, zones: zonesOf(r, start + 33, first, samples), ...(vol ? { vol } : {}), ...(pan ? { pan } : {}),
      fade: fade ? FADE / fade : 0, ...(depth && rate ? { vibrato: { shape: shape & 3, sweep, depth, rate } } : {}),
    });
  }
  return {
    kind: `XM, ${channels} channel${channels === 1 ? '' : 's'}`, title: textAt(b, 17, 20).trim(), channels, orders: orders.map(p => Math.min(p, none)), patterns, instruments, samples,
    speed: clamp(r.word(76), 1, 31), tempo: clamp(r.word(78), 32, 255), amiga: false, xm: { linear: !!(r.word(74) & 1), restart: r.word(66) }, ...(damaged ? { damaged } : {}),
  };
}
