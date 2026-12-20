// The timeline's rules: zoom, grid, length, and where clips land when moved, resized and copied.
import { describe, expect, it } from 'vitest';
import { addTrack, loopSong, makeClip, putClip, songFromPatch, type Clip } from '../../src/core/song';
import { notesStarting } from '../../src/core/songPlayback';
import { barStep, duplicateClips, gridOf, placedClips, resizeClip, shiftClips, snapDown, snapTo, spanOf, timelineBeats, ZOOMS, zoomStep, type PlacedClip } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const note = (pitch: number, start: number) => ({ pitch, start, length: 0.5, vel: 1 });

describe('zoom and grid', () => {
  it('steps through the levels and stops at the last', () => {
    expect([zoomStep(16, 1), zoomStep(16, -1), zoomStep(17, -1)]).toEqual([24, 12, 16]);
    expect([zoomStep(ZOOMS[0], -1), zoomStep(ZOOMS[ZOOMS.length - 1], 1)]).toEqual([2, 128]);
  });

  it('snaps to the nearest line, or to the step a place is in, never before the start', () => {
    expect([snapTo(5.9, 4), snapTo(6.1, 4), snapTo(-3, 4), snapTo(1.3, 0)]).toEqual([4, 8, 0, 1.3]);
    expect([snapDown(7.9, 4), snapDown(8, 4), snapDown(-1, 4), snapDown(1.3, 0)]).toEqual([4, 8, 0, 1.3]);
    expect([gridOf('bar', 3), gridOf('quarter', 3), gridOf('off', 3)]).toEqual([3, 0.25, 0]);
  });

  it('numbers as many bars as there is room for', () => {
    expect([barStep(64), barStep(32), barStep(8)]).toEqual([1, 2, 8]);
  });
});

describe('timelineBeats', () => {
  it('leaves room after the song and its loop, and fills the view', () => {
    const s = songFromPatch(voicePatch()), long = putClip(s, s.tracks[0].id, makeClip(0, 161));
    expect([timelineBeats(s), timelineBeats(s, 300.5)]).toEqual([128, 301]);
    expect([timelineBeats(long), timelineBeats(loopSong(s, 0, 400))]).toEqual([(41 + 8) * 4, 432]);
  });
});

describe('moving clips', () => {
  const at = (trackId: string, start: number): PlacedClip => ({ trackId, clip: makeClip(start, 2) });
  const places = (p: PlacedClip[]) => p.map(x => [x.trackId, x.clip.start]);
  const tracks = ['a', 'b', 'c'];

  it('moves them together, keeping the shape of the group at the edges', () => {
    const group = [at('a', 2), at('b', 6)];
    expect(places(shiftClips(group, 4, 1, tracks))).toEqual([['b', 6], ['c', 10]]);
    expect(places(shiftClips(group, -9, 5, tracks))).toEqual([['b', 0], ['c', 4]]);
    expect(places(shiftClips(group, 0, -2, tracks))).toEqual([['a', 2], ['b', 6]]);
    expect(shiftClips([], 1, 1, tracks)).toEqual([]);
  });

  it('duplicates them right after the group, with new ids', () => {
    const group = [at('a', 2), at('b', 6)], twice = duplicateClips(group);
    expect(places(twice)).toEqual([['a', 8], ['b', 12]]);
    expect(twice.some((p, i) => p.clip.id === group[i].clip.id)).toBe(false);
    expect([spanOf(group), spanOf([])]).toEqual([{ start: 2, end: 8 }, undefined]);
  });

  it('finds clips by id, with their tracks', () => {
    const s = addTrack(songFromPatch(voicePatch()), voicePatch()), clip = makeClip(0, 1);
    expect(placedClips(putClip(s, s.tracks[1].id, clip), [clip.id, 'nope'])).toEqual([{ trackId: s.tracks[1].id, clip }]);
  });
});

describe('resizeClip', () => {
  const clip = makeClip(4, 4, [note(60, 0), note(62, 1), note(64, 3)]);
  const heard = (c: Clip) => notesStarting([c], 0, 100).map(n => [n.pitch, n.start]);

  it('moves the end, no closer than the shortest length', () => {
    expect(resizeClip(clip, 'end', 6)).toEqual({ ...clip, length: 2 });
    expect(resizeClip(clip, 'end', 1, 1).length).toBe(1);
  });

  it('moves the start without moving the notes in the song, and brings them back', () => {
    const less = resizeClip(clip, 'start', 5);
    expect([less.start, less.length]).toEqual([5, 3]);
    expect(heard(less)).toEqual([[62, 5], [64, 7]]);
    expect(resizeClip(less, 'start', 4)).toEqual(clip);
    expect(resizeClip(clip, 'start', 99, 1).start).toBe(7);
    expect(resizeClip(clip, 'start', -5).start).toBe(0);
    expect(resizeClip(clip, 'start', 4)).toBe(clip);
  });

  it('keeps the rounds of a repeating clip where they are', () => {
    const loop: Clip = { ...makeClip(4, 8, [note(60, 0), note(62, 1), note(99, 5)]), loop: 2 };
    expect(heard(resizeClip(loop, 'start', 5))).toEqual(heard(loop).slice(1));
    expect(heard(resizeClip(loop, 'start', 3))).toEqual([[62, 3], ...heard(loop)]);
  });
});
