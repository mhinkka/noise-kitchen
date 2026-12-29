// A part of the recordings of a track: copied, cut out and pasted, each second of the sample stays with its piece.
import { describe, expect, it } from 'vitest';
import { copyPart, holdsSound, isPartLike, withBorder, withInserted, withoutPart } from '../../src/core/recordingPart';
import { recordingsOn } from '../../src/core/recordingPieces';
import { makeClip, putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { linesOfTrack, putLine } from '../../src/core/trackLines';
import { MIX } from '../../src/core/mixLines';
import { voicePatch } from '../fixtures';

const songWith = (...clips: Clip[]): Song => {
  const s: Song = { ...songFromPatch(voicePatch()), bpm: 60 };
  return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s);
};
/** A recording that starts at its first second, at one second to the beat. */
const recording = (start: number, length: number, sample = 'smp-a'): Clip => ({ ...makeClip(start, length), kind: 'audio', audio: { sample, at: 0, secs: 60 } });
/** The pieces as "sample from-to of it @ start in the song". */
const pieces = (s: Song) => recordingsOn(s.tracks[0]).map(c => `${c.audio.sample.slice(-1)} ${-c.audio.at}-${c.length - c.audio.at} @${c.start}`);
const trackOf = (s: Song) => s.tracks[0].id;
const closed = { close: true, lines: false };

describe('a part of a recording', () => {
  it('is copied as a piece of its own, leaving the song as it is', () => {
    const s = songWith(recording(4, 8)), copied = copyPart(s, trackOf(s), { from: 6, to: 9 })!;
    expect(copied.rows[0].map(c => [c.start, c.length, c.audio!.at])).toEqual([[6, 3, -2]]);
    expect(isPartLike(copied)).toBe(true);
    expect(pieces(s)).toEqual(['a 0-8 @4']);
    expect(copyPart(s, trackOf(s), { from: 0, to: 4 })).toBeNull();
    expect(holdsSound(s, trackOf(s), { from: 0, to: 4 })).toBe(false);
    expect(holdsSound(s, trackOf(s), { from: 0, to: 5 })).toBe(true);
  });

  it('is cut out so that the ends come together, and what comes after a gap stays', () => {
    const s = songWith(recording(4, 8), recording(20, 4, 'smp-b'));
    expect(pieces(withoutPart(s, trackOf(s), { from: 6, to: 9 }, closed))).toEqual(['a 0-2 @4', 'a 5-8 @6', 'b 0-4 @20']);
  });

  it('is cut out over several pieces, and all that touches moves along', () => {
    const s = songWith(recording(0, 4), recording(4, 4, 'smp-b'), recording(8, 2, 'smp-c'));
    expect(pieces(withoutPart(s, trackOf(s), { from: 3, to: 5 }, closed))).toEqual(['a 0-3 @0', 'b 1-4 @3', 'c 0-2 @6']);
  });

  it('leaves a gap when silenced, and nothing moves where its start or end is cut off', () => {
    const s = songWith(recording(4, 8));
    expect(pieces(withoutPart(s, trackOf(s), { from: 6, to: 9 }, { close: false, lines: false }))).toEqual(['a 0-2 @4', 'a 5-8 @9']);
    expect(pieces(withoutPart(s, trackOf(s), { from: 2, to: 6 }, closed))).toEqual(['a 2-8 @6']);
    expect(pieces(withoutPart(s, trackOf(s), { from: 10, to: 14 }, closed))).toEqual(['a 0-6 @4']);
    expect(withoutPart(s, trackOf(s), { from: 0, to: 3 }, closed)).toBe(s);
  });

  it('is pasted into a recording, which goes on after it', () => {
    const s = songWith(recording(0, 8), recording(9, 4, 'smp-b'), recording(40, 4, 'smp-c')), copied = copyPart(s, trackOf(s), { from: 5, to: 7 })!;
    const { song, ids } = withInserted(s, trackOf(s), 2, copied, false);
    // The gap of one beat takes up a part of the two
    expect(pieces(song)).toEqual(['a 0-2 @0', 'a 5-7 @2', 'a 2-8 @4', 'b 0-4 @10', 'c 0-4 @40']);
    expect(recordingsOn(song.tracks[0]).filter(c => ids.includes(c.id)).map(c => c.start)).toEqual([2]);
  });

  it('is pasted into a gap that it fits in without moving anything', () => {
    const s = songWith(recording(0, 4), recording(8, 4, 'smp-b')), copied = copyPart(s, trackOf(s), { from: 0, to: 4 })!;
    expect(pieces(withInserted(s, trackOf(s), 4, copied, false).song)).toEqual(['a 0-4 @0', 'a 0-4 @4', 'b 0-4 @8']);
  });

  it('has borders that move to the grid, change places past each other, and never meet', () => {
    const part = { from: 2, to: 4 };
    expect(withBorder(part, 'to', 6.2, 1)).toEqual({ from: 2, to: 6 });
    expect(withBorder(part, 'from', 3.3, 0)).toEqual({ from: 3.3, to: 4 });
    expect(withBorder(part, 'from', 7, 1)).toEqual({ from: 4, to: 7 });
    expect(withBorder(part, 'to', 2.1, 1)).toBe(part);
    expect(withBorder(part, 'from', -3, 1)).toEqual({ from: 0, to: 4 });
  });

  it('comes back to where it was when cut and pasted, on another track too', () => {
    const s = songWith(recording(0, 8)), id = trackOf(s), part = { from: 3, to: 5 }, copied = copyPart(s, id, part)!;
    expect(pieces(withInserted(withoutPart(s, id, part, closed), id, 3, copied, false).song)).toEqual(['a 0-3 @0', 'a 3-5 @3', 'a 5-8 @5']);
    const two: Song = { ...s, tracks: [{ ...s.tracks[0], id: 'other', clips: [recording(0, 4, 'smp-b')] }, ...s.tracks] };
    expect(pieces(withInserted(two, 'other', 1, copied, false).song)).toEqual(['b 0-1 @0', 'a 3-5 @1', 'b 1-4 @3']);
  });

  it('takes the lines of knobs along, if they are to follow', () => {
    const s0 = songWith(recording(0, 8)), id = trackOf(s0), s = putLine(s0, id, { module: MIX, param: 'vol' }, [[0, 0.5], [6, 0.5], [7, 1], [8, 0.5]]);
    const peak = (x: Song) => { const l = linesOfTrack(x.tracks[0])[0].points; return l.find(p => p[1] === Math.max(...l.map(q => q[1])))![0]; };
    const range = { from: 2, to: 4 };
    expect(peak(withoutPart(s, id, range, { close: true, lines: false }))).toBe(7);
    expect(peak(withoutPart(s, id, range, { close: true, lines: true }))).toBe(5);
  });
});
