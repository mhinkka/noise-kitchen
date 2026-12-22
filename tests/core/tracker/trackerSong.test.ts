import { describe, expect, it } from 'vitest';
import { sanitizeSong, type Song } from '../../../src/core/song';
import { swung } from '../../../src/core/swing';
import { trackNotes } from '../../../src/core/songPlayback';
import { secondsBetween } from '../../../src/core/songTime';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { playThrough } from '../../../src/core/tracker/play';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { addTracker, songOfTracker, trackerSong, type TrackerSong } from '../../../src/core/tracker/trackerSong';
import { modBytes, WAVE, type TestCell, type TestMod } from '../../trackerBytes';

const module = (m: TestMod) => readTracker(modBytes(m), 'x.mod') as TrackerModule;
const made = (m: TestMod) => trackerSong(module(m), 0.5) as TrackerSong;
const songOf = (t: TrackerSong): Song => songOfTracker(t, 'Test', t.parts, new Map(t.parts.map(p => [p.sample, `sample-${p.sample}`])));
/** A cell in every row, by turns. */
const everyRow = (...cells: TestCell[]) => Object.fromEntries(Array.from({ length: 64 }, (_, i) => [i, { 0: cells[i % cells.length] }]));

describe('a song of a module', () => {
  it('has a track for each sample, and passes the gate of songs as it is', () => {
    const t = made({ title: 'Night', samples: [WAVE, { ...WAVE, name: '' }], patterns: [{ 0: { 0: [60, 1], 1: [48, 2, 0xc20] }, 8: { 0: [64, 1, 0x47f] } }] }), s = songOf(t);
    expect(t.parts.map(p => p.name)).toEqual(['Wave', 'Sample 2']);
    expect(s).toMatchObject({ bpm: 125, beatsPerBar: 4, name: 'Test' });
    expect(s.desc).toContain('Night');
    expect(s.tracks[0].clips[0]).toMatchObject({ start: 0, length: 16, notes: [{ pitch: 60, start: 0, length: 2, vel: 1 }, { pitch: 64, start: 2, length: 14, vel: 1 }] });
    expect(s.tracks[0].clips[0].lanes?.bend?.length).toBeGreaterThan(3);
    expect(s.tracks[1].clips[0].notes[0].vel).toBe(0.5);
    expect([s.tracks[0].pan, s.tracks[1].pan]).toEqual([-0.5, 0.5]);
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('keeps notes of one sample together where they can sound together, and apart where they bend', () => {
    const both = (bend: number) => made({ patterns: [{ 0: { 0: [60, 1], 3: [64, 1, bend] } }] }).parts;
    expect(both(0)).toMatchObject([{ voices: 2, notes: [{ pitch: 60 }, { pitch: 64 }] }]);
    expect(both(0x102).map(p => p.name)).toEqual(['Wave', 'Wave 2']);
    // The same pitch twice needs two tracks as well
    expect(made({ patterns: [{ 0: { 0: [60, 1], 3: [60, 1] } }] }).parts).toHaveLength(2);
  });

  it('has a clip and a section for each pattern, joined where a note goes on', () => {
    const t = made({ orders: [0, 1, 0], patterns: [{ 0: { 0: [60, 1, 0xec3] } }, { 60: { 0: [62, 1] } }] });
    expect(t.sections.map(s => [s.name, s.length])).toEqual([['Pattern 0', 16], ['Pattern 1', 16], ['Pattern 0', 16]]);
    expect(t.sections[0].color).toBe(t.sections[2].color);
    expect(t.parts[0].clips.map(c => [c.start, c.length])).toEqual([[0, 16], [16, 16], [32, 16]]);
    const held = made({ orders: [0, 1], patterns: [{ 60: { 0: [60, 1] } }, { 8: { 0: [62, 1] } }] });
    expect(held.parts[0].clips.map(c => [c.start, c.length])).toEqual([[0, 32]]);
  });

  it('counts other rows to a beat for speeds that would not fit', () => {
    const at = (speed: number) => made({ patterns: [{ 0: { 0: [60, 1], 1: [0, 0, 0xf00 + speed] } }] });
    expect([at(6).bpm, at(3).bpm, at(2).bpm, at(31).bpm]).toEqual([125, 250, 187.5, 48.387]);
    expect(at(2).remarks[0]).toContain('8 rows to a beat');
  });

  it('makes swing of rows long and short by turns, with every note at its time', () => {
    const m = module({ patterns: [everyRow([60, 1, 0xf08], [62, 1, 0xf04])] }), t = trackerSong(m, 0.5) as TrackerSong, s = songOf(t), heard = playThrough(m, 1);
    expect(t.swing).toMatchObject({ unit: 0.25 });
    expect(t.swing!.share).toBeCloseTo(2 / 3, 6);
    expect(t.tempos).toBeUndefined();
    const starts = trackNotes(s, s.tracks[0]).map(n => secondsBetween(s, 0, swung(n.start, s.swing)));
    heard.rows.reduce((time, r, i) => { expect(starts[i]).toBeCloseTo(time, 3); return time + r.secs; }, 0);
  });

  it('swings notes that a tracker delays too, wherever they come to be', () => {
    const rows = Object.fromEntries(Array.from({ length: 64 }, (_, i) => [i, { 0: [60, 1, 0xed2] as TestCell, 1: [0, 0, i % 2 ? 0xf06 : 0xf0c] as TestCell }]));
    const s = songOf(made({ patterns: [rows] })), secs = trackNotes(s, s.tracks[0]).map(n => secondsBetween(s, 0, swung(n.start, s.swing)));
    secs.forEach((x, i) => expect(x).toBeCloseTo((i >> 1) * 18 * 0.02 + (i % 2 ? 12 * 0.02 : 0) + 0.04, 2));
  });

  it('keeps the time of every note through any changes of speed', () => {
    const m = module({ patterns: [everyRow([60, 1, 0xf05], [62, 1], [64, 1, 0xf09], [62, 1, 0xf90], [60, 1, 0xf02])] }), t = trackerSong(m, 0.5) as TrackerSong, s = songOf(t);
    const starts = trackNotes(s, s.tracks[0]).map(n => secondsBetween(s, 0, n.start));
    playThrough(m, 1).rows.reduce((time, r, i) => { expect(starts[i]).toBeCloseTo(time, 2); return time + r.secs; }, 0);
  });

  it('knows where the song goes round, but does not switch it on', () => {
    const t = made({ orders: [0, 1], patterns: [{ 0: { 0: [60, 1] } }, { 63: { 0: [0, 0, 0xb01] } }] });
    expect(songOf(t).loop).toEqual({ start: 16, end: 32, off: true });
  });

  it('says why there is no song, and what is left out of one', () => {
    expect(trackerSong(module({}), 1)).toEqual({ error: 'That tracker file plays no notes.' });
    expect(made({ patterns: [{ 0: { 0: [60, 1, 0xe01] } }] }).remarks).toEqual(['Once it switches the filter of the Amiga, which is left out.']);
  });

  it('becomes further tracks of another song, which keeps its own', () => {
    const t = made({ patterns: [{ 0: { 0: [60, 1] } }] }), s = songOf(t), both = addTracker({ ...s, bpm: 90 }, t, t.parts, new Map([[0, 'x']]));
    expect(both.tracks).toHaveLength(2);
    expect(both.bpm).toBe(90);
    expect(both.tracks[1].instrument.modules.find(m => m.type === 'multi')?.multi?.zones[0].sample).toBe('x');
  });
});
