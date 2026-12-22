import { describe, expect, it } from 'vitest';
import { END_OF_SONG, type TrackerModule } from '../../../src/core/tracker/module';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { s3mBytes, S3M_WAVE, WAVE, type TestS3m } from '../../trackerBytes';

const read = (m: TestS3m) => readTracker(s3mBytes(m), 'x.s3m') as TrackerModule;

describe('reading S3M files', () => {
  it('reads what the song is made of', () => {
    const m = read({ title: 'Night drive', orders: [0, 254, 1, 255], volume: 48, speed: 3, tempo: 140, patterns: [{ 2: { 1: [61, 1, 32, 'D0F'] } }, { 63: { 0: ['off', 0], 1: [0, 0, 192] } }] });
    expect(m).toMatchObject({ kind: 'S3M, 2 channels', title: 'Night drive', channels: 2, orders: [0, 254, 1, END_OF_SONG], volume: 48, speed: 3, tempo: 140, amiga: false, s3m: { fast: false, narrow: false } });
    expect(m.patterns.map(p => p.length)).toEqual([64, 64]);
    expect(m.patterns[0][2]).toEqual([{}, { note: 61, sample: 1, column: [0xc, 32], effect: [4, 0x0f] }]);
    expect(m.patterns[1][63]).toEqual([{ note: 'off' }, { column: [0x8, 255] }]);
    expect(m.damaged).toBeUndefined();
  });

  it('reads samples of either kind of number, 8 or 16 bits, and both sides of one in stereo', () => {
    const data = [0, 100, -128, 127];
    for (const signed of [false, true]) expect([...read({ signed, samples: [{ data }] }).samples[0].data]).toEqual(data.map(x => x * 256));
    for (const signed of [false, true]) expect([...read({ signed, samples: [{ data: [0, 30000, -32768], wide: true }] }).samples[0].data]).toEqual([0, 30000, -32768]);
    expect([...read({ samples: [{ data: [10, 20], right: [30, -20] }] }).samples[0].data]).toEqual([20 * 256, 0]);
    expect(read({ samples: [{ ...S3M_WAVE, volume: 32 }] }).samples[0]).toMatchObject({ name: 'Wave', volume: 0.5, rate: 8363, loop: { from: 0, to: 64, kind: 'forward' } });
  });

  it('tunes a sample by its own speed, and moves one too slow for a browser by octaves', () => {
    expect(read({ samples: [{ ...S3M_WAVE, speed: 16726 }] }).samples[0]).toMatchObject({ rate: 16726, shift: 12 });
    expect(read({ samples: [{ ...S3M_WAVE, speed: 4000 }] }).samples[0]).toMatchObject({ rate: 8000, root: 72 });
  });

  it('puts channels where they are, and leaves out those that are off', () => {
    expect(read({}).pans).toEqual([3 / 7.5 - 1, 12 / 7.5 - 1]);
    expect(read({ pans: [0, 15] }).pans).toEqual([-1, 1]);
    expect(read({ mono: true }).pans).toEqual([0, 0]);
    const m = read({ channels: [0, 8 + 128, 1], patterns: [{ 0: { 0: [60, 1], 1: [62, 1, undefined, 'T50'], 2: [64, 1] } }] });
    expect(m).toMatchObject({ kind: 'S3M, 2 channels', channels: 3 });
    expect(m.patterns[0][0]).toEqual([{ note: 60, sample: 1 }, {}, { note: 64, sample: 1 }]);
  });

  it('knows the fast slides of the first version, and AdLib instruments', () => {
    expect(read({ version: 0x1300 }).s3m).toEqual({ fast: true, narrow: false });
    expect(read({ flags: 0x50 }).s3m).toEqual({ fast: true, narrow: true });
    expect(read({ samples: [{ name: 'FM bass', adlib: true }] }).instruments).toEqual([{ name: 'FM bass', zones: [], fade: 0, adlib: true }]);
  });

  it('reads a damaged file as far as it goes', () => {
    const b = s3mBytes({ patterns: [{ 0: { 0: [60, 1] } }] }), m = readTracker(b.slice(0, -20), 'x.s3m') as TrackerModule;
    expect(m.damaged).toBe(true);
    expect(m.samples[0].data).toHaveLength(WAVE.data!.length - 20);
    for (let n = 48; n < b.length; n += 7) expect(readTracker(b.slice(0, n), 'x.s3m')).toBeTruthy();
    expect(readTracker(b.slice(0, 60), 'x.s3m')).toEqual({ error: 'That S3M file could not be read. It may be damaged.' });
  });
});
