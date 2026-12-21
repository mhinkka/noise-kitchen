// Writing recorded movements of knobs into lines: thinning them, what stays of the old line, and knobs that had none.
import { describe, expect, it } from 'vitest';
import { lineAt, withLine, type Line } from '../../src/core/automation';
import { fromNorm, param, toggle } from '../../src/core/params';
import { recordLine, thinLine, withMovement } from '../../src/core/recordedLine';
import { songFromPatch, updateInstrument } from '../../src/core/song';
import { trackLines } from '../../src/core/trackLines';
import { voicePatch } from '../fixtures';

const knob = param('k', 'Knob', 0, 1, 0.5), sweep = param('f', 'Freq', 20, 20000, 440, { exp: true }), sw = toggle('on', 'On', 0);
const old: Line = [[0, 0.2], [2, 0.2], [6, 0.8], [10, 0.4]];

describe('thinning a movement', () => {
  it('leaves two points of a straight sweep, in the travel of the knob', () => {
    expect(thinLine(Array.from({ length: 101 }, (_, i) => [i / 10, i / 100]), knob)).toEqual([[0, 0], [10, 1]]);
    expect(thinLine(Array.from({ length: 101 }, (_, i) => [i / 10, fromNorm(sweep, i / 100)]), sweep)).toHaveLength(2);
  });
  it('stays close to a curve with a handful of points', () => {
    const wave: Line = Array.from({ length: 401 }, (_, i) => [i / 100, 0.5 + 0.4 * Math.sin((i / 400) * 2 * Math.PI)]), thin = thinLine(wave, knob);
    expect(thin.length).toBeLessThan(25);
    for (const [beat, v] of wave) expect(Math.abs(lineAt(thin, knob, beat) - v)).toBeLessThan(0.0081);
  });
  it('keeps a rest and a jump', () => {
    const p: Line = [[0, 0.2], [1, 0.2], [2, 0.2], [2, 0.9], [3, 0.9]];
    expect(thinLine(p, knob)).toEqual([[0, 0.2], [2, 0.2], [2, 0.9], [3, 0.9]]);
  });
  it('keeps every change of a switch, and nothing else', () => {
    expect(thinLine([[0, 0], [0, 1], [1, 1], [2, 0], [3, 0]], sw)).toEqual([[0, 0], [0, 1], [2, 0]]);
  });
});

describe('a movement in a line', () => {
  it('replaces the line from the touch to the release, and leaves it as it was around that', () => {
    const next = withMovement(old, [[3, 0.35], [4, 0.9], [7, 0.9]], knob);
    for (const beat of [0, 1, 2.9, 7.1, 8, 10, 12]) expect(lineAt(next, knob, beat)).toBeCloseTo(lineAt(old, knob, beat), 6);
    expect(lineAt(next, knob, 4)).toBeCloseTo(0.9);
    expect(lineAt(next, knob, 6)).toBeCloseTo(0.9);
    expect(lineAt(next, knob, 7)).toBeCloseTo(0.7, 6); // it jumps back where the hand let go
  });
  it('leaves a switch where it was put until the next point', () => {
    const next = withMovement([[0, 0], [4, 1], [8, 0]], [[1, 0], [1, 1], [1.5, 1]], sw);
    expect(next).toEqual([[0, 0], [1, 0], [1, 1], [4, 1], [8, 0]]);
  });
});

describe('recording a knob of a song', () => {
  const s = songFromPatch(voicePatch()), id = s.tracks[0].id, m = s.tracks[0].instrument.modules.find(x => x.type === 'vcf')!;
  const place = { module: m.id, param: 'cutoff' };
  it('gives a knob without a line one: its own value up to the movement, and where it was left after it', () => {
    const [l] = trackLines(recordLine(s, id, place, sweep, 440, [[4, 440], [4, 500], [8, 2000]]).tracks[0].instrument);
    expect(l.points).toEqual([[4, 440], [4, 500], [8, 2000]]);
    expect(lineAt(l.points, sweep, 1)).toBe(440);
    expect(lineAt(l.points, sweep, 20)).toBe(2000);
  });
  it('writes into the line it has', () => {
    const lined = updateInstrument(s, id, p => withLine(p, m.id, 'cutoff', [[0, 100], [16, 100]]));
    const [l] = trackLines(recordLine(lined, id, place, sweep, 440, [[4, 100], [6, 3000]]).tracks[0].instrument);
    expect(l.points).toEqual([[0, 100], [4, 100], [6, 3000], [6, 100], [16, 100]]);
  });
  it('leaves the song alone when the track is gone', () => expect(recordLine(s, 'none', place, sweep, 440, [[0, 100]])).toBe(s));
});
