// WAV files: what is written reads back to the same numbers, with the loop and the note; and files made elsewhere.
import { expect, it } from 'vitest';
import { soundFileFacts } from '../../src/core/soundFile';
import { cutWav, readWav, wavHeader, writeWav } from '../../src/core/wavFile';

const left = Int16Array.from([0, 1, -1, 32767, -32768, 1234, -4321]), right = left.map(x => -x || 5);

it('come back as they were written, sample by sample', () => {
  const loop = { from: 2, to: 6, kind: 'both' as const }, bytes = writeWav([left, right], 8363, { loop, root: 48 }), w = readWav(bytes)!;
  expect([w.rate, w.loop, w.root, w.channels.length]).toEqual([8363, loop, 48, 2]);
  expect(w.channels.map(c => Array.from(c, x => x * 32768))).toEqual([Array.from(left), Array.from(right)]);
  expect(soundFileFacts(bytes)).toEqual({ format: 'WAV', rate: 8363, channels: 2, bits: 16 });
  expect(readWav(writeWav([left], 44100))).toEqual({ rate: 44100, channels: [expect.anything()] });
});

it('are read with 8, 24 and 32 bits, and as fractions', () => {
  const read = (bits: number, float: boolean, put: (v: DataView, at: number) => void) => {
    const head = new Uint8Array(wavHeader({ channels: 1, rate: 8000, bits, float }, bits / 8)), all = new Uint8Array(44 + bits / 8);
    all.set(head);
    put(new DataView(all.buffer), 44);
    return readWav(all.buffer)?.channels[0][0];
  };
  expect(read(8, false, (v, a) => v.setUint8(a, 64))).toBe(-0.5);
  expect(read(24, false, (v, a) => { v.setUint16(a, 0, true); v.setInt8(a + 2, -64); })).toBe(-0.5);
  expect(read(32, false, (v, a) => v.setInt32(a, -1073741824, true))).toBe(-0.5);
  expect(read(32, true, (v, a) => v.setFloat32(a, 0.25, true))).toBe(0.25);
});

it('are cut to a part without changing a number of it', () => {
  const cut = cutWav(writeWav([left, right], 10), 0.25, 0.51)!, w = readWav(cut.bytes)!;
  expect([cut.from, cut.to, w.rate]).toEqual([0.2, 0.6, 10]);
  expect(w.channels.map(c => Array.from(c, x => x * 32768))).toEqual([Array.from(left.slice(2, 6)), Array.from(right.slice(2, 6))]);
  expect(new DataView(cut.bytes).getUint32(4, true)).toBe(cut.bytes.byteLength - 8);
  expect(cutWav(writeWav([left], 10), 5, 6)).toBeNull();
  expect(cutWav(new ArrayBuffer(50), 0, 1)).toBeNull();
});

it('cut short are read as far as they go, and other bytes not at all', () => {
  const whole = writeWav([left], 8000);
  expect(readWav(whole.slice(0, 50))!.channels[0]).toHaveLength(3);
  for (let n = 0; n < 46; n++) expect(readWav(whole.slice(0, n))).toBeNull();
  expect(readWav(new Uint8Array(100).fill(82).buffer)).toBeNull();
  // A loop past the end of the sound is none
  expect(readWav(writeWav([left], 8000, { loop: { from: 2, to: 99, kind: 'forward' } }))!.loop).toBeUndefined();
});
