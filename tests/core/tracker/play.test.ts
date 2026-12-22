import { describe, expect, it } from 'vitest';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { playThrough } from '../../../src/core/tracker/play';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { modBytes, WAVE, type TestMod, type TestPattern } from '../../trackerBytes';

const heard = (m: TestMod) => playThrough(readTracker(modBytes(m), 'x.mod') as TrackerModule, 1);
/** What the first note does when the first channel plays these cells, at 6 ticks a row. */
const first = (rows: TestPattern, more: Partial<TestMod> = {}) => heard({ patterns: [rows], ...more }).notes[0];
/** What a note is at a tick. */
const at = (n: ReturnType<typeof first>, tick: number) => n.moves.filter(m => m.tick <= tick).pop()!;
const semis = (period: number) => 12 * Math.log2(428 / period);

describe('playing a module through', () => {
  it('counts ticks, rows and their time', () => {
    const h = heard({ patterns: [{ 0: { 0: [60, 1] }, 4: { 0: [64, 1], 1: [0, 0, 0xf03] }, 8: { 1: [0, 0, 0xf64] } }] });
    expect(h.rows).toHaveLength(64);
    expect(h.rows[0]).toMatchObject({ tick: 0, ticks: 6, rows: 1, order: 0, pattern: 0 });
    expect(h.rows[0].secs).toBeCloseTo(0.12);
    expect(h.rows[4]).toMatchObject({ tick: 24, ticks: 3 });
    expect(h.rows[8].secs).toBeCloseTo(0.075); // 3 ticks at 100
    expect(h.notes.map(n => [n.pitch, n.start, n.end])).toEqual([[60, 0, 24], [64, 24, h.ticks]]);
    expect(h.again).toBeUndefined();
  });

  it('slides the pitch up and down, and to a note', () => {
    expect(at(first({ 0: { 0: [60, 1, 0x104] } }), 5).bend).toBeCloseTo(semis(428 - 20), 3);
    expect(at(first({ 0: { 0: [60, 1, 0x204] } }), 5).bend).toBeCloseTo(semis(428 + 20), 3);
    expect(at(first({ 0: { 0: [60, 1, 0xe13] } }), 0).bend).toBeCloseTo(semis(425), 3);
    const n = first({ 0: { 0: [60, 1] }, 1: { 0: [62, 0, 0x30a] }, 2: { 0: [0, 0, 0x300] } });
    expect(at(n, 7).bend).toBeCloseTo(semis(418), 3);
    expect(at(n, 20).bend).toBeCloseTo(2, 2); // it stops at the note
  });

  it('plays arpeggios, vibrato and tremolo', () => {
    const a = first({ 0: { 0: [60, 1, 0x047] } });
    expect([0, 1, 2, 3, 4, 5, 6].map(t => at(a, t).bend)).toEqual([0, 4, 7, 0, 4, 7, 0]);
    // Speed 16 of 64: a quarter of the wave each tick, 4 × 255 / 128 deep
    const v = first({ 0: { 0: [60, 1, 0x4f4] }, 1: { 0: [0, 0, 0x400] } }), deep = 4 * 255 / 128;
    expect(at(v, 1).bend).toBeCloseTo(semis(428 + deep * Math.sin(2 * Math.PI * 15 / 64)), 3);
    expect(at(v, 6).bend).toBe(0);
    const t = first({ 0: { 0: [60, 1, 0xc20] }, 1: { 0: [0, 0, 0x7f4] } });
    expect(at(t, 7).vol).toBeCloseTo((32 + 4 * 255 / 64 * Math.sin(2 * Math.PI * 15 / 64)) / 64, 3);
  });

  it('moves the volume', () => {
    expect(at(first({ 0: { 0: [60, 1, 0xa04] } }), 5).vol).toBe(44 / 64);
    expect(at(first({ 0: { 0: [60, 1, 0xc10] }, 1: { 0: [0, 0, 0xa20] } }), 11).vol).toBeCloseTo(26 / 64, 3);
    expect(at(first({ 0: { 0: [60, 1, 0xeb4] } }), 0).vol).toBe(60 / 64);
    // The sample's own again, named without a note
    expect(at(first({ 0: { 0: [60, 1, 0xc10] }, 1: { 0: [0, 1] } }), 6).vol).toBe(1);
  });

  it('cuts, delays, repeats and skips', () => {
    expect(first({ 0: { 0: [60, 1, 0xec2] } })).toMatchObject({ start: 0, end: 2 });
    expect(first({ 0: { 0: [60, 1, 0xed3] } })).toMatchObject({ start: 3 });
    expect(heard({ patterns: [{ 0: { 0: [60, 1, 0xe92] } }] }).notes.map(n => n.start)).toEqual([0, 2, 4]);
    const long = { name: 'Long', data: Array.from({ length: 1024 }, () => 50) };
    expect(first({ 0: { 0: [60, 1, 0x902] } }, { samples: [long] }).skip).toBe(0.5);
    // 800 numbers at 8,287 a second are 4.8 ticks
    expect(first({ 0: { 0: [60, 1] } }, { samples: [{ data: Array.from({ length: 800 }, () => 50) }] }).end).toBe(5);
  });

  it('jumps, breaks, repeats rows, waits, and tells where a song goes round', () => {
    const places = (m: TestMod) => { const h = heard(m); return { again: h.again, rows: h.rows.length }; };
    const h = heard({ orders: [0, 1], patterns: [{ 3: { 0: [0, 0, 0xd10] } }, { 10: { 0: [60, 1] } }] });
    expect(h.rows).toHaveLength(4 + 54);
    expect(h.notes[0].start).toBe(24);
    expect(places({ orders: [0, 1], patterns: [{}, { 0: { 0: [0, 0, 0xb01] } }] })).toEqual({ again: 64, rows: 65 });
    expect(places({ patterns: [{ 2: { 0: [0, 0, 0xe60] }, 5: { 0: [0, 0, 0xe62] } }] })).toEqual({ again: undefined, rows: 64 + 8 });
    expect(heard({ patterns: [{ 0: { 0: [0, 0, 0xee2] } }] }).rows[0]).toMatchObject({ ticks: 18, rows: 3 });
    expect(places({ patterns: [{ 7: { 0: [0, 0, 0xf00] } }] })).toEqual({ again: undefined, rows: 8 });
  });

  it('goes on with the sound that a held note has across patterns', () => {
    const h = heard({ orders: [0, 0], patterns: [{ 60: { 0: [60, 1] } }] });
    expect(h.notes.map(n => [n.start, n.end])).toEqual([[360, 744], [744, 768]]);
  });

  it('starts another note where a slide goes further than a note bends', () => {
    const rows = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i, { 0: (i ? [0, 0, 0x1ff] : [24, 1, 0x1ff]) as [number, number, number] }]));
    const h = heard({ mark: '4CHN', patterns: [rows] });
    expect(h.lost.far).toBeGreaterThan(0);
    expect(h.notes.every(n => n.moves.every(m => Math.abs(m.bend) <= 24))).toBe(true);
  });

  it('places the channels left and right as the Amiga does, and counts what is left out', () => {
    const h = heard({ samples: [WAVE], patterns: [{ 0: { 0: [60, 1], 1: [60, 1], 2: [60, 1], 3: [60, 1, 0xe01] }, 1: { 0: [0, 0, 0x880] } }] });
    expect(h.notes.map(n => n.moves[0].pan)).toEqual([-1, 1, 1, -1]);
    expect(h.lost).toMatchObject({ filter: 1, pan: 1 });
  });
});
