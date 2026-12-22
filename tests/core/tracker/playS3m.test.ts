import { describe, expect, it } from 'vitest';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { playThrough, type HeardNote } from '../../../src/core/tracker/play';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { trackerSong, type TrackerSong } from '../../../src/core/tracker/trackerSong';
import { s3mBytes, S3M_WAVE, type S3mCell, type TestS3m } from '../../trackerBytes';

const read = (m: TestS3m) => readTracker(s3mBytes(m), 'x.s3m') as TrackerModule;
const heard = (m: TestS3m) => playThrough(read(m), 1);
/** What the first channel plays with these rows, 6 ticks each. */
const notes = (rows: Record<number, S3mCell>, more: TestS3m = {}) => heard({ patterns: [Object.fromEntries(Object.entries(rows).map(([r, c]) => [r, { 0: c }]))], ...more }).notes;
const at = (n: HeardNote, tick: number) => n.moves.filter(m => m.tick <= tick).pop()!;
const vol = (n: HeardNote, tick: number) => Math.round(at(n, tick).vol * 64);
/** How far a note at C4 has gone, in the periods of MOD files. */
const gone = (n: HeardNote, tick: number) => Math.round((428 - 428 / 2 ** (at(n, tick).bend / 12)) * 100) / 100;

describe('playing an S3M file through', () => {
  it('slides the volume, in every tick or once, by the way it is written', () => {
    const after = (effect: string, tick: number, more?: TestS3m) => vol(notes({ 0: [60, 1, 32], 1: [0, 0, undefined, effect] }, more)[0], tick);
    expect([after('D01', 11), after('D20', 11), after('DF1', 11), after('D3F', 11)]).toEqual([27, 42, 31, 35]);
    expect([after('D21', 11), after('DFF', 11)]).toEqual([27, 47]); // both ways is down, and FF is up once
    expect([after('D01', 11, { flags: 64 }), after('DF1', 11, { flags: 64 })]).toEqual([26, 31]);
    expect(after('DF0', 6)).toBe(47); // the widest one moves in the first tick too
  });

  it('slides the pitch in three widths', () => {
    const after = (effect: string) => gone(notes({ 0: [60, 1, undefined, effect] })[0], 5);
    expect([after('F04'), after('FF4'), after('FE4')]).toEqual([20, 4, 1]);
    expect([after('E04'), after('EF4'), after('EE4')]).toEqual([-20, -4, -1]);
  });

  it('has one memory for most effects, whatever was the last of them', () => {
    // A slide of pitch goes on with the value of a slide of volume
    expect(gone(notes({ 0: [60, 1, undefined, 'D02'], 1: [0, 0, undefined, 'F00'] })[0], 11)).toBe(10);
    // Those of G and H are their own
    expect(gone(notes({ 0: [60, 1, undefined, 'D02'], 1: [72, 0, undefined, 'G08'], 2: [0, 0, undefined, 'G00'] })[0], 17)).toBe(80);
  });

  it('cuts notes, which sound again as loud with a new one', () => {
    expect(notes({ 0: [60, 1, 40], 2: ['off', 0] })).toMatchObject([{ start: 0, end: 12 }]);
    const [a, b] = notes({ 0: [60, 1, 40, 'SC2'], 2: [62, 0] });
    expect(a.end).toBe(2);
    expect(vol(b, 12)).toBe(40);
    expect(notes({ 0: [60, 1, 40, 'SC0'] })[0].end).toBe(64 * 6);
  });

  it('keeps the sample that sounds when it slides to a note of another', () => {
    const n = notes({ 0: [60, 1], 1: [62, 2, undefined, 'GFF'] }, { samples: [S3M_WAVE, { ...S3M_WAVE, volume: 16 }] });
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ sample: 0 });
    expect([at(n[0], 11).bend, vol(n[0], 11)]).toEqual([2, 16]);
  });

  it('wobbles a quarter as deep with U', () => {
    const most = (effect: string) => Math.max(...notes({ 0: [60, 1, undefined, effect] })[0].moves.map(m => Math.abs(m.bend)));
    expect(most('H84') / most('U84')).toBeCloseTo(4, 1);
  });

  it('strikes again with Q and trembles with I', () => {
    expect(notes({ 0: [60, 1, undefined, 'Q12'], 1: [0, 0, undefined, 'Q12'] }).slice(0, 4).map(n => [n.start, vol(n, n.start)])).toEqual([[0, 64], [1, 63], [3, 62], [5, 61]]);
    const [n] = notes({ 0: [60, 1, undefined, 'I10'], 1: [0, 0, undefined, 'I10'] });
    expect([0, 1, 2, 3, 4, 5].map(t => vol(n, t))).toEqual([64, 64, 0, 64, 64, 0]);
  });

  it('starts further on than a loop within that loop', () => {
    expect(notes({ 0: [60, 1, undefined, 'O01'] }, { samples: [{ data: Array.from({ length: 512 }, () => 50), loop: [0, 200] }] })[0].skip).toBeCloseTo(56 / 512);
  });

  it('sets the speed, the tempo and how loud all is, and passes over what makes no sense', () => {
    const h = heard({ volume: 32, patterns: [{ 0: { 0: [60, 1, undefined, 'A03'], 1: [0, 0, undefined, 'T7D'] }, 1: { 0: [0, 0, undefined, 'A00'], 1: [0, 0, undefined, 'T10'] }, 2: { 0: [0, 0, undefined, 'V10'], 1: [0, 0, undefined, 'V50'] } }] });
    expect(h.rows.slice(0, 3).map(r => [r.ticks, Math.round(r.secs * 1000)])).toEqual([[3, 60], [3, 60], [3, 60]]);
    expect(h.global).toEqual([{ tick: 0, vol: 0.5 }, { tick: 6, vol: 0.25 }]);
  });

  it('goes through the order with its marks, jumps and loops', () => {
    const order = (m: TestS3m) => heard(m).rows.map(r => r.pattern);
    // The jump to 2 counts the mark at 1, and what follows the end is not played
    const p = order({ orders: [0, 254, 2, 1, 255, 1], patterns: [{ 0: { 0: [0, 0, undefined, 'B02'] } }, { 0: { 0: [0, 0, undefined, 'C00'] } }, { 1: { 0: [0, 0, undefined, 'C63'] } }] });
    expect(p).toEqual([0, 2, 2, 1]);
    // A row after 63 is no row, so it is not left
    expect(order({ patterns: [{ 0: { 0: [0, 0, undefined, 'C64'] } }] })).toHaveLength(64);
    // One loop for all channels: begun in one, turned back in another
    expect(order({ patterns: [{ 1: { 0: [0, 0, undefined, 'SB0'] }, 2: { 1: [0, 0, undefined, 'SB2'] } }] })).toHaveLength(64 + 4);
    // The first that holds a row up counts
    expect(heard({ patterns: [{ 0: { 0: [0, 0, undefined, 'SE1'], 1: [0, 0, undefined, 'SE4'] } }] }).rows[0].rows).toBe(2);
  });

  it('leaves out what the AdLib chip plays, and says so', () => {
    const fm = { name: 'FM bass', adlib: true }, patterns = [{ 0: { 0: [60, 1], 1: [48, 2] }, 8: { 1: [50, 2] } }] as TestS3m['patterns'];
    const t = trackerSong(read({ samples: [S3M_WAVE, fm], patterns }), 1) as TrackerSong;
    expect(t.parts.map(p => p.name)).toEqual(['Wave']);
    expect(t.remarks.join(' ')).toContain('2 notes are for the AdLib sound chip');
    expect(trackerSong(read({ samples: [fm], patterns: [{ 0: { 0: [60, 1] } }] }), 1)).toEqual({ error: 'That tracker file plays only the AdLib sound chip, which has no samples to open.' });
  });

  it('is in tune at the speed of its sample', () => {
    expect(at(notes({ 0: [60, 1] }, { samples: [{ ...S3M_WAVE, speed: 11025 }] })[0], 0).bend).toBe(0);
  });
});
