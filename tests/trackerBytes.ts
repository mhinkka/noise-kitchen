// Writes MOD, XM and S3M files for the tests, as no module of anybody's comes with the app.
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

/** A cell of an XM file: a MIDI note or 'off', an instrument from 1, the volume column, and an effect and its value. */
export type XmCell = readonly [note: number | 'off', instrument: number, volume?: number, effect?: number, value?: number];
/** An envelope: points of ticks and values from 0 to 64, and the numbers of the points where it waits and loops. */
export interface XmEnvelope { points: readonly (readonly [number, number])[]; hold?: number; loop?: readonly [number, number] }
/** A sample of an XM file. loop: its start and length in samples; both: to and fro. */
export interface XmSample { name?: string; data?: readonly number[]; wide?: boolean; volume?: number; fine?: number; pan?: number; shift?: number; loop?: readonly [number, number]; both?: boolean }
/** An instrument. keys: the samples of keys, from the first (MIDI 12) on; the others have sample 0. */
export interface XmInstrument { name?: string; samples?: readonly XmSample[]; keys?: Readonly<Record<number, number>>; vol?: XmEnvelope; pan?: XmEnvelope; fade?: number; vibrato?: readonly [shape: number, sweep: number, depth: number, rate: number] }
export interface TestXm {
  title?: string; channels?: number; linear?: boolean; restart?: number; orders?: readonly number[]; version?: number; rows?: number;
  patterns?: readonly Record<number, Record<number, XmCell>>[]; instruments?: readonly XmInstrument[];
}

/** The wave above as an XM sample. */
export const XM_WAVE: XmSample = { name: 'Wave', data: WAVE.data, loop: [0, 64] };

/** The bytes of an XM file. */
export function xmBytes({ title = '', channels = 2, linear = true, restart = 0, orders = [0], version = 0x104, rows = 64, patterns = [{}], instruments = [{ samples: [XM_WAVE] }] }: TestXm): Uint8Array {
  const out: number[] = [], byte = (...n: number[]) => out.push(...n.map(x => x & 255)), word = (...n: number[]) => n.forEach(x => byte(x, x >> 8)), long = (...n: number[]) => n.forEach(x => word(x, x >> 16));
  const text = (s: string, n: number) => { for (let i = 0; i < n; i++) out.push(s.charCodeAt(i) || 0); };
  text('Extended Module: ', 17); text(title, 20); byte(0x1a); text('Tests', 20); word(version); long(276);
  word(orders.length, restart, channels, patterns.length, instruments.length, linear ? 1 : 0, 6, 125);
  for (let i = 0; i < 256; i++) byte(orders[i] ?? 0);
  for (const p of patterns) {
    const cells: number[] = [];
    for (let row = 0; row < rows; row++) for (let c = 0; c < channels; c++) {
      const [note, ins, ...rest] = p[row]?.[c] ?? [0, 0], all = [note === 'off' ? 97 : note && note - 11, ins, ...[0, 1, 2].map(i => rest[i] ?? 0)];
      // A full cell is written as it is, others with a byte that says what follows
      if (all.every(Boolean)) cells.push(...all); else { cells.push(0x80 | all.reduce((m, x, i) => m | (x ? 1 << i : 0), 0), ...all.filter(Boolean)); }
    }
    long(9); byte(0); word(rows, cells.length); byte(...cells);
  }
  for (const { name = '', samples = [], keys = {}, vol, pan, fade = 0, vibrato = [0, 0, 0, 0] } of instruments) {
    long(samples.length ? 263 : 29); text(name, 22); byte(0); word(samples.length);
    if (!samples.length) continue;
    long(40);
    for (let k = 0; k < 96; k++) byte(keys[k + 12] ?? 0);
    for (const e of [vol, pan]) for (let i = 0; i < 12; i++) word(...(e?.points[i] ?? [0, 0]));
    byte(vol?.points.length ?? 0, pan?.points.length ?? 0);
    for (const e of [vol, pan]) byte(e?.hold ?? 0, e?.loop?.[0] ?? 0, e?.loop?.[1] ?? 0);
    for (const e of [vol, pan]) byte(e ? 1 | (e.hold === undefined ? 0 : 2) | (e.loop ? 4 : 0) : 0);
    byte(...vibrato); word(fade); for (let i = 0; i < 22; i++) byte(0);
    for (const { name: n = '', data = [], wide, volume = 64, fine = 0, pan: at = 128, shift = 0, loop, both } of samples) {
      const size = wide ? 2 : 1;
      long(data.length * size, (loop?.[0] ?? 0) * size, (loop?.[1] ?? 0) * size); byte(volume, fine, (loop ? (both ? 2 : 1) : 0) | (wide ? 16 : 0), at, shift, 0); text(n, 22);
    }
    for (const { data = [], wide } of samples) data.forEach((x, i) => (wide ? word(x - (data[i - 1] ?? 0)) : byte(x - (data[i - 1] ?? 0))));
  }
  return Uint8Array.from(out);
}

/** A cell of an S3M file: a MIDI note or 'off', an instrument from 1, the volume column, and an effect as it is written, such as 'D0F'. */
export type S3mCell = readonly [note: number | 'off', instrument: number, volume?: number, effect?: string];
/** An instrument with its sample, or one for the AdLib chip. right: the sample's right side, for one in stereo. */
export interface S3mSample { name?: string; data?: readonly number[]; right?: readonly number[]; wide?: boolean; volume?: number; speed?: number; loop?: readonly [number, number]; adlib?: boolean }
export interface TestS3m {
  title?: string; orders?: readonly number[]; flags?: number; version?: number; signed?: boolean; volume?: number; speed?: number; tempo?: number; mono?: boolean;
  /** The settings of channels: 0 to 7 are left ones, 8 to 15 right ones, 16 on are AdLib, and 128 more is off. pans: a table of places, 0 to 15. */
  channels?: readonly number[]; pans?: readonly number[]; patterns?: readonly Record<number, Record<number, S3mCell>>[]; samples?: readonly S3mSample[];
}

/** The wave above as an S3M sample. */
export const S3M_WAVE: S3mSample = { name: 'Wave', data: WAVE.data, loop: [0, 64] };

/** The bytes of an S3M file. */
export function s3mBytes({ title = '', orders = [0, 255], flags = 0, version = 0x1320, signed, volume = 64, speed = 6, tempo = 125, mono, channels = [0, 8], pans, patterns = [{}], samples = [S3M_WAVE] }: TestS3m): Uint8Array {
  const out: number[] = [], byte = (...n: number[]) => out.push(...n.map(x => x & 255)), word = (...n: number[]) => n.forEach(x => byte(x, x >> 8)), long = (...n: number[]) => n.forEach(x => word(x, x >> 16));
  const text = (s: string, n: number) => { for (let i = 0; i < n; i++) out.push(s.charCodeAt(i) || 0); };
  /** Goes on at the next place that can be pointed to, and writes where that is. */
  const point = (at: number) => { while (out.length % 16) byte(0); const p = out.length / 16; out[at] = p & 255; out[at + 1] = p >> 8; };
  text(title, 28); byte(0x1a, 16, 0, 0); word(orders.length, samples.length, patterns.length, flags, version, signed ? 1 : 2); text('SCRM', 4);
  byte(volume, speed, tempo, mono ? 48 : 176, 16, pans ? 252 : 0); text('', 10);
  for (let i = 0; i < 32; i++) byte(channels[i] ?? 255);
  byte(...orders);
  const samplesAt = out.length, patternsAt = samplesAt + 2 * samples.length;
  text('', 2 * (samples.length + patterns.length));
  if (pans) for (let i = 0; i < 32; i++) byte(pans[i] === undefined ? 0 : 32 | pans[i]);
  const heads = samples.map(({ name = '', data = [], right, wide, volume: loud = 64, speed: rate = 8363, loop, adlib }, i) => {
    point(samplesAt + 2 * i);
    const at = out.length;
    byte(adlib ? 2 : 1); text('TEST.SMP', 12); byte(0, 0, 0); long(data.length, loop?.[0] ?? 0, loop?.[1] ?? 0); byte(loud, 0, 0, (loop ? 1 : 0) | (right ? 2 : 0) | (wide ? 4 : 0));
    long(rate); text('', 12); text(name, 28); text(adlib ? 'SCRI' : 'SCRS', 4);
    return at;
  });
  patterns.forEach((p, i) => {
    point(patternsAt + 2 * i);
    const at = out.length;
    word(0);
    for (let row = 0; row < 64; row++) {
      for (const [c, [note, ins, vol, effect]] of Object.entries(p[row] ?? {})) {
        const noted = note || ins;
        byte(Number(c) | (noted ? 32 : 0) | (vol === undefined ? 0 : 64) | (effect ? 128 : 0));
        if (noted) byte(note === 'off' ? 254 : note ? (Math.floor(note / 12) - 1) * 16 + note % 12 : 255, ins);
        if (vol !== undefined) byte(vol);
        if (effect) byte(effect.charCodeAt(0) - 64, parseInt(effect.slice(1), 16));
      }
      byte(0);
    }
    out[at] = (out.length - at) & 255; out[at + 1] = (out.length - at) >> 8;
  });
  samples.forEach(({ data = [], right = [], wide, adlib }, i) => {
    if (adlib) return;
    point(heads[i] + 14);
    for (const x of [...data, ...right]) { if (wide) word(signed ? x : x + 0x8000); else byte(signed ? x : x + 128); }
  });
  return Uint8Array.from(out);
}
