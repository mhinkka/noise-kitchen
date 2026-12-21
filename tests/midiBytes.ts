// Writes small MIDI files for the tests, byte by byte, so that no file from elsewhere is needed.

/** A number as MIDI writes lengths of time: seven bits to a byte. */
export function varying(n: number): number[] {
  const out = [n & 127];
  while ((n = Math.floor(n / 128))) out.unshift((n & 127) | 128);
  return out;
}
const big = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => Math.floor(n / 256 ** (bytes - 1 - i)) % 256);
const ascii = (s: string) => [...s].map(c => c.charCodeAt(0));

/** Events for track(): each the bytes after its time. */
export const meta = (type: number, ...data: number[]) => [0xff, type, ...varying(data.length), ...data];
export const title = (s: string) => meta(3, ...ascii(s));
export const tempo = (bpm: number) => meta(0x51, ...big(Math.round(60e6 / bpm), 3));
export const meter = (beats: number, unit: number) => meta(0x58, beats, Math.log2(unit), 24, 8);
export const on = (ch: number, pitch: number, vel = 100) => [0x90 | ch, pitch, vel];
export const off = (ch: number, pitch: number) => [0x80 | ch, pitch, 0];
export const control = (ch: number, number: number, value: number) => [0xb0 | ch, number, value];
export const program = (ch: number, p: number) => [0xc0 | ch, p];

/** The pitch wheel, from −1 to 1. */
export const bend = (ch: number, to: number) => { const v = Math.min(16383, Math.round((to + 1) * 8192)); return [0xe0 | ch, v & 127, v >> 7]; };

/** A chunk with its length. */
export const chunk = (tag: string, data: number[]) => [...ascii(tag), ...big(data.length, 4), ...data];
/** A track of events at ticks from the start, in order. */
export function track(...events: [tick: number, bytes: number[]][]): number[] {
  let last = 0;
  const data = events.flatMap(([tick, bytes]) => {
    const wait = varying(tick - last);
    last = tick;
    return [...wait, ...bytes];
  });
  return chunk('MTrk', [...data, 0, ...meta(0x2f)]);
}
export const header = (format: number, tracks: number, division: number) => chunk('MThd', [...big(format, 2), ...big(tracks, 2), ...big(division, 2)]);
/** A whole file with 96 ticks to a beat. */
export const midi = (...tracks: number[][]) => Uint8Array.from([...header(1, tracks.length, 96), ...tracks.flat()]);
