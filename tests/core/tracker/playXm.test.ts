import { describe, expect, it } from 'vitest';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { playThrough, type HeardNote } from '../../../src/core/tracker/play';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { xmBytes, XM_WAVE, type TestXm, type XmCell, type XmInstrument } from '../../trackerBytes';

const heard = (m: TestXm) => playThrough(readTracker(xmBytes(m), 'x.xm') as TrackerModule, 1);
/** What the first channel plays with these rows, 6 ticks each. */
const notes = (rows: Record<number, XmCell>, ins: XmInstrument = {}, more: TestXm = {}) =>
  heard({ patterns: [Object.fromEntries(Object.entries(rows).map(([r, c]) => [r, { 0: c }]))], instruments: [{ samples: [XM_WAVE], ...ins }], ...more }).notes;
const at = (n: HeardNote, tick: number) => n.moves.filter(m => m.tick <= tick).pop()!;
/** Down in 10 ticks to half, where it waits, and out in 20. */
const VOL = { points: [[0, 64], [10, 32], [30, 0]] as [number, number][], hold: 1 };

describe('playing an XM file through', () => {
  it('slides as wide at any pitch, or as the Amiga does', () => {
    for (const shift of [0, 24]) {
      const slide = (note: number, linear: boolean, effect = 1, value = 8) => at(notes({ 0: [note, 1, 0, effect, value] }, { samples: [{ ...XM_WAVE, shift }] }, { linear })[0], 5).bend;
      expect([slide(48, true), slide(72, true)]).toEqual([2.5, 2.5]); // 5 ticks of 8 sixteenths
      const bend = (note: number) => { const p = 428 * 2 ** ((60 - note - shift) / 12); return 12 * Math.log2(p / (p - 40)); };
      expect(slide(48, false)).toBeCloseTo(bend(48), 3);
      expect(slide(60, false)).toBeCloseTo(bend(60), 3);
    }
    expect(at(notes({ 0: [60, 1, 0, 0x21, 0x14] })[0], 0).bend).toBe(0.0625); // a quarter as fine
  });

  it('goes on with the last value of an effect that has none', () => {
    expect(at(notes({ 0: [60, 1, 0, 1, 8], 1: [0, 0, 0, 2, 4], 2: [0, 0, 0, 1, 0] })[0], 17).bend).toBe(2.5 - 1.25 + 2.5);
  });

  it('plays arpeggios the other way round', () => {
    const n = notes({ 0: [60, 1, 0, 0, 0x47] })[0];
    expect([0, 1, 2, 3, 4, 5].map(t => at(n, t).bend)).toEqual([0, 7, 4, 0, 7, 4]);
  });

  it('follows the volume column', () => {
    const vol = (v: number, tick: number) => Math.round(at(notes({ 0: [60, 1, 0x30], 1: [0, 0, v] })[0], tick).vol * 64 * 100) / 100;
    expect(vol(0x20, 6)).toBe(16);
    expect([vol(0x62, 11), vol(0x72, 11), vol(0x83, 6), vol(0x93, 6)]).toEqual([22, 42, 29, 35]);
    expect(at(notes({ 0: [60, 1, 0xc0] })[0], 0).pan).toBe(-1);
    expect(at(notes({ 0: [60, 1, 0xe4] })[0], 5).pan).toBeCloseTo(20 / 128, 3);
    expect(at(notes({ 0: [60, 1], 1: [62, 0, 0xf1] })[0], 20).bend).toBe(2); // slides to it, 16 a tick
  });

  it('plays the sample a key has, and starts at its volume and place', () => {
    const [a, b] = notes({ 0: [59, 1], 1: [60, 1] }, { samples: [XM_WAVE, { ...XM_WAVE, volume: 32, pan: 255 }], keys: Object.fromEntries(Array.from({ length: 48 }, (_, i) => [60 + i, 1])) });
    expect([a.sample, b.sample]).toEqual([0, 1]);
    expect(b.moves[0]).toMatchObject({ vol: 0.5, pan: 1 });
  });

  it('ends a note at once when it is let go without an envelope', () => {
    expect(notes({ 0: [60, 1], 2: ['off', 0] }, { fade: 100 })).toMatchObject([{ start: 0, end: 12, tail: 12, rings: false }]);
    expect(notes({ 0: [60, 1, 0, 0x14, 4] })).toMatchObject([{ end: 4 }]);
    // A note without an instrument after it stays silent, and one with it does not
    expect(notes({ 0: [60, 1], 2: ['off', 0], 3: [62, 0] })).toHaveLength(1);
    expect(notes({ 0: [60, 1], 2: ['off', 0], 3: [62, 1] })).toHaveLength(2);
  });

  it('lets a note with an envelope ring on, until that or the fade is over', () => {
    expect(notes({ 0: [60, 1], 4: ['off', 0] }, { vol: VOL })).toMatchObject([{ end: 24, tail: 44, rings: true, moves: [{ vol: 1 }] }]);
    expect(notes({ 0: [60, 1], 4: ['off', 0] }, { vol: { ...VOL, points: [[0, 64], [10, 64]] }, fade: 3277 })).toMatchObject([{ end: 24, tail: 34, rings: true }]);
  });

  it('writes the fade into a note that is cut off while it rings', () => {
    const [n] = notes({ 0: [60, 1], 4: ['off', 0], 6: [62, 1] }, { vol: VOL });
    expect(n).toMatchObject({ end: 36, tail: 36, rings: false });
    // Half as loud where it waits, so 10 of 20 ticks later half of that
    expect(at(n, 34).vol).toBeCloseTo(0.5, 3);
    expect(at(n, 23).vol).toBe(1);
  });

  it('starts an envelope over with the instrument, on a new note from the same place', () => {
    const [, b] = notes({ 0: [60, 1], 4: [0, 1] }, { vol: VOL, samples: [{ data: Array.from({ length: 20000 }, () => 50) }] });
    expect(b).toMatchObject({ pitch: 60, start: 24 });
    expect(b.skip).toBeCloseTo(24 * 0.02 * 8363 / 20000, 3);
    // Without an envelope nothing starts, only the volume is the sample's again
    expect(notes({ 0: [60, 1, 0x20], 4: [0, 1] })).toMatchObject([{ moves: [{ vol: 0.25 }, { tick: 24, vol: 1 }] }]);
  });

  it('has the vibrato of the instrument, which comes little by little', () => {
    const [n] = notes({ 0: [60, 1] }, { vibrato: [0, 32, 16, 16] }), out = (from: number, to: number) => Math.max(...n.moves.filter(m => m.tick >= from && m.tick < to).map(m => Math.abs(m.bend)));
    expect(out(64, 128)).toBeCloseTo(16 / 64, 3);
    expect(out(0, 16)).toBeLessThan(0.15);
  });

  it('strikes again and again with R, louder or softer, and trembles with T', () => {
    const r = notes({ 0: [60, 1, 0, 0x1b, 0x22] });
    expect(r.slice(0, 3).map(n => Math.round(n.moves[0].vol * 64))).toEqual([64, 62, 60]);
    const [t] = notes({ 0: [60, 1, 0, 0x1d, 0x01], 1: [0, 0, 0, 0x1d, 0] });
    expect(t.moves.some(m => m.vol === 0) && t.moves.some(m => m.vol === 1)).toBe(true);
  });

  it('moves the volume of everything, and goes on from the place the file names', () => {
    const h = heard({ orders: [0, 1], restart: 1, patterns: [{ 0: { 0: [60, 1, 0, 0x10, 32] }, 1: { 1: [0, 0, 0, 0x11, 0x10] } }, {}] });
    expect(h.global.map(g => [g.tick, g.vol * 64])).toEqual([[0, 32], [7, 33], [8, 34], [9, 35], [10, 36], [11, 37]]);
    expect(h.again).toBe(64);
  });

  it('strikes a delayed note at its tick, with its volume', () => {
    expect(notes({ 0: [60, 1, 0x20, 0xe, 0xd3] })).toMatchObject([{ start: 3, moves: [{ vol: 0.25 }] }]);
  });
});
