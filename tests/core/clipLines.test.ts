// The changes that knobs make under a clip, and taking them away.
import { describe, expect, it } from 'vitest';
import type { Line } from '../../src/core/automation';
import { changedKnobs, withoutKnobChanges } from '../../src/core/clipLines';
import { MIX, mixValue } from '../../src/core/mixLines';
import { putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { lineAtPlace, putLine } from '../../src/core/trackLines';
import { voicePatch } from '../fixtures';

const VOL = { module: MIX, param: 'vol' }, PAN = { module: MIX, param: 'pan' };
const clip = (id: string, start: number, length = 4): Clip => ({ id, kind: 'notes', start, length, notes: [] });
const BASE = songFromPatch(voicePatch()), ID = BASE.tracks[0].id;
const songOf = (vol: Line, pan?: Line): Song => {
  const s = putLine([clip('a', 0), clip('b', 4), clip('c', 8)].reduce((x, c) => putClip(x, ID, c), BASE), ID, VOL, vol);
  return pan ? putLine(s, ID, PAN, pan) : s;
};
const vol = (s: Song) => lineAtPlace(s, ID, VOL), own = mixValue(BASE, ID, VOL)!;
const names = (s: Song, ...ids: string[]) => changedKnobs(s, ids).map(k => k.line.param);
const RISE: Line = [[0, 0.2], [4, 0.2], [8, 1], [8, 0.5]];

describe('knob changes under a clip', () => {
  it('are those that move there, not a line that is level', () => {
    const s = songOf(RISE, [[0, 0], [9, 0], [10, 0.5]]);
    expect(names(s, 'a')).toEqual([]);
    expect(names(s, 'b')).toEqual(['vol']);
    expect(names(s, 'c')).toEqual(['pan']);
    expect(names(s, 'a', 'b', 'c')).toEqual(['vol', 'pan']);
  });

  it('go away for one clip, and the line goes on around it', () => {
    const s = songOf([[0, 0.1], [2, 0.2], [5, 0.9], [7, 0.4], [9, 0.8]]), left = vol(withoutKnobChanges(s, ['b']))!;
    expect(names(withoutKnobChanges(s, ['b']), 'b')).toEqual([]);
    expect(left.slice(0, 2)).toEqual([[0, 0.1], [2, 0.2]]);
    expect(left.at(-1)).toEqual([9, 0.8]);
    expect(left.filter(p => p[0] === 4 || p[0] === 8)).toHaveLength(3);
  });

  it('leave nothing of themselves after the clip where the line has no more points', () => {
    expect(vol(withoutKnobChanges(songOf([[0, 0.1], [2, 0.2], [5, 0.2], [6, 0.9]]), ['b']))).toEqual([[0, 0.1], [2, 0.2]]);
  });

  it('take the line along when it held nothing else, so that the knob has its own value again', () => {
    expect(vol(withoutKnobChanges(songOf([[5, own], [6, 0.1], [7, 0.3]]), ['b']))).toBeUndefined();
    expect(vol(withoutKnobChanges(songOf([[0, 0.3], [2, 0.6]]), ['a']))).toBeUndefined();
  });

  it('go for one knob or for all', () => {
    const s = songOf(RISE, [[4, 0], [6, 1]]);
    expect(names(withoutKnobChanges(s, ['b'], { trackId: ID, place: VOL }), 'b')).toEqual(['pan']);
    expect(names(withoutKnobChanges(s, ['b']), 'b')).toEqual([]);
  });
});
