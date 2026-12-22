import { describe, expect, it } from 'vitest';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { xmBytes, XM_WAVE, type TestXm } from '../../trackerBytes';

const read = (m: TestXm) => readTracker(xmBytes(m), 'x.xm') as TrackerModule;

describe('reading XM files', () => {
  it('reads the title, the order, the way of counting and packed cells', () => {
    const m = read({ title: 'Night drive', orders: [0, 1, 0], restart: 1, linear: false, rows: 32,
      patterns: [{ 0: { 0: [60, 1, 0x30, 0xa, 0x12], 1: ['off', 0] } }, { 31: { 1: [0, 0, 0, 0xe, 0x93] } }] });
    expect(m).toMatchObject({ kind: 'XM, 2 channels', title: 'Night drive', orders: [0, 1, 0], speed: 6, tempo: 125, amiga: false, xm: { linear: false, restart: 1 } });
    expect(m.damaged).toBeUndefined();
    expect(m.patterns.map(p => p.length)).toEqual([32, 32]);
    expect(m.patterns[0][0]).toEqual([{ note: 60, sample: 1, column: [0xc, 0x20], effect: [0xa, 0x12] }, { note: 'off' }]);
    expect(m.patterns[1][31]).toEqual([{}, { effect: [0xe9, 3] }]);
  });

  it('reads samples of 8 and 16 bits, with loops and tuning', () => {
    const m = read({ instruments: [{ samples: [{ ...XM_WAVE, fine: 64, pan: 0, volume: 32, both: true }, { data: [0, 30000, -30000, 5], wide: true, loop: [1, 2] }] }] });
    expect(m.samples[0]).toMatchObject({ name: 'Wave', rate: 8363, cents: 50, volume: 0.5, pan: -1, loop: { from: 0, to: 64, kind: 'both' } });
    expect([...m.samples[0].data]).toEqual(XM_WAVE.data!.map(x => x * 256));
    expect([...m.samples[1].data]).toEqual([0, 30000, -30000, 5]);
    expect(m.samples[1].loop).toEqual({ from: 1, to: 3, kind: 'forward' });
  });

  it('gives a sample the rate it sounds at, moved by octaves where no browser plays it', () => {
    const at = (shift: number) => { const { rate, root = 60 } = read({ instruments: [{ samples: [{ ...XM_WAVE, shift }] }] }).samples[0]; return { rate, root, c4: rate * 2 ** ((60 - root) / 12) }; };
    expect(at(29)).toMatchObject({ rate: Math.round(8363 * 2 ** (29 / 12)), root: 60 });
    for (const shift of [-40, -12, 48, 95]) {
      const { rate, c4 } = at(shift);
      expect(rate).toBeGreaterThanOrEqual(8000);
      expect(rate).toBeLessThanOrEqual(96000);
      expect(c4 / (8363 * 2 ** (shift / 12))).toBeCloseTo(1, 3);
    }
  });

  it('reads instruments: the keys of their samples, envelopes, fade and vibrato', () => {
    const keys = Object.fromEntries(Array.from({ length: 48 }, (_, i) => [60 + i, 1]));
    const [a, b] = read({ instruments: [{ name: 'none' }, {
      name: 'Piano', samples: [XM_WAVE, XM_WAVE], keys, fade: 1024, vibrato: [1, 10, 8, 32],
      vol: { points: [[0, 64], [10, 32], [30, 0]], hold: 1, loop: [0, 1] }, pan: { points: [[0, 0], [5, 64]] },
    }] }).instruments;
    expect(a).toEqual({ name: 'none', zones: [], fade: 0 });
    expect(b).toEqual({
      name: 'Piano', zones: [{ sample: 0, low: 0, high: 59 }, { sample: 1, low: 60, high: 127 }], fade: 32, vibrato: { shape: 1, sweep: 10, depth: 8, rate: 32 },
      vol: { points: [[0, 1], [10, 0.5], [30, 0]], hold: 1, loop: [0, 1] }, pan: { points: [[0, -1], [5, 1]] },
    });
  });

  it('keeps no more stretches of keys than MULTI has room for', () => {
    const keys = Object.fromEntries(Array.from({ length: 96 }, (_, i) => [12 + i, i % 2]));
    expect(read({ instruments: [{ samples: [XM_WAVE, XM_WAVE], keys }] }).instruments[0].zones).toHaveLength(16);
  });

  it('takes patterns that are not in the file for empty ones', () => {
    const m = read({ orders: [0, 9] });
    expect(m.patterns[m.orders[1]]).toHaveLength(64);
  });

  it('reads what there is of a damaged file, and says why it cannot read others', () => {
    const whole = xmBytes({ patterns: [{ 0: { 0: [60, 1] } }] }), cut = readTracker(whole.slice(0, whole.length - 20), 'x.xm') as TrackerModule;
    expect(cut).toMatchObject({ damaged: true });
    expect(cut.samples[0]).toMatchObject({ loop: { to: 44 } });
    expect(readTracker(xmBytes({ version: 0x102 }), 'x.xm')).toMatchObject({ error: expect.stringContaining('very old') });
    expect(readTracker(xmBytes({ channels: 40 }), 'x.xm')).toMatchObject({ error: expect.stringContaining('40 channels') });
    expect(readTracker(new TextEncoder().encode('Extended Module: x'), 'x.xm')).toMatchObject({ error: expect.any(String) });
    for (let seed = 1; seed < 60; seed++) {
      const noisy = whole.map((b, i) => (i > 63 && (i * seed * 7919) % 13 === 0 ? (i * seed) & 255 : b));
      expect(() => readTracker(noisy, 'x.xm')).not.toThrow();
      expect(() => readTracker(whole.slice(0, seed * 11), 'x.xm')).not.toThrow();
    }
  });
});
