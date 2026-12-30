// The timeline's rules: zoom, grid, length, and where clips land when moved, resized and copied.
import { describe, expect, it } from 'vitest';
import { addTrack, loopSong, makeClip, putClip, songFromPatch, type Clip } from '../../src/core/song';
import { notesStarting } from '../../src/core/songPlayback';
import { beatInClip, clipsBetween, barStep, drawnSpan, duplicateClips, gridOf, intoSight, landingPlace, nearestZoom, placedClips, resizeClip, shiftClips, snapDown, snapTo, spanOf, timelineBeats, ZOOMS, zoomStep, type PlacedClip } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const note = (pitch: number, start: number) => ({ pitch, start, length: 0.5, vel: 1 });

describe('landingPlace', () => {
  /** Rows on top of each other, of these heights. */
  const stack = (heights: number[]) => heights.map((h, i) => { const top = heights.slice(0, i).reduce((a, b) => a + b, 0); return { top, bottom: top + h }; });
  it('takes a row past others once its middle is past theirs', () => {
    const rows = stack([60, 60, 60, 60]);
    expect([90, 145, 155, 205, 215, 500].map(y => landingPlace(rows, 1, y).to)).toEqual([1, 1, 2, 2, 3, 3]);
    expect([35, 25, -100].map(y => landingPlace(rows, 1, y).to)).toEqual([1, 0, 0]);
  });
  it('puts it on one that takes it while it all but covers that, which stays in its place meanwhile', () => {
    const rows = stack([60, 60, 60]), at = (y: number, takes = (_: number) => true) => landingPlace(rows, 0, y, takes);
    expect([70, 80, 100, 110, 150].map(y => at(y))).toEqual([{ to: 0 }, { to: 0, onto: 1 }, { to: 0, onto: 1 }, { to: 1 }, { to: 1, onto: 2 }]);
    expect(landingPlace(rows, 2, 80, () => true)).toEqual({ to: 2, onto: 1 });
    expect(at(100, i => i === 2)).toEqual({ to: 1 });
    expect(landingPlace(rows, 0, 30, () => true)).toEqual({ to: 0 }); // not on itself
  });
  it('leaves a row it has passed where it made way to, whatever their heights', () => {
    for (const [own, other] of [[60, 60], [60, 200], [200, 60]]) {
      const y = own + other * 0.76; // just past the zone of the one below
      expect(landingPlace(stack([own, other]), 0, y, () => true)).toEqual({ to: 1 });
      expect(landingPlace(stack([other, own]), 1, y, () => true).to).toBe(1);
    }
  });
});

describe('zoom and grid', () => {
  it('steps through the levels and stops at the last', () => {
    expect([zoomStep(16, 1), zoomStep(16, -1), zoomStep(17, -1)]).toEqual([24, 12, 16]);
    expect([nearestZoom(16), nearestZoom(19), nearestZoom(20), nearestZoom(0.1), nearestZoom(999), nearestZoom(5, [1, 4, 9])]).toEqual([16, 16, 24, 2, 128, 4]);
    expect([zoomStep(ZOOMS[0], -1), zoomStep(ZOOMS[ZOOMS.length - 1], 1)]).toEqual([2, 128]);
  });

  it('snaps to the nearest line, or to the step a place is in, never before the start', () => {
    expect([snapTo(5.9, 4), snapTo(6.1, 4), snapTo(-3, 4), snapTo(1.3, 0)]).toEqual([4, 8, 0, 1.3]);
    expect([snapDown(7.9, 4), snapDown(8, 4), snapDown(-1, 4), snapDown(1.3, 0)]).toEqual([4, 8, 0, 1.3]);
    expect([gridOf('bar', { beatsPerBar: 3 }), gridOf('quarter', { beatsPerBar: 3 }), gridOf('off', { beatsPerBar: 3 })]).toEqual([3, 0.25, 0]);
  });

  it('numbers as many bars as there is room for', () => {
    expect([barStep(64), barStep(32), barStep(8)]).toEqual([1, 2, 8]);
  });
});

describe('the beat of a clip', () => {
  it('is that of the round in a repeating one, and goes on counting outside', () => {
    const c = { ...makeClip(8, 12), loop: 4 };
    expect([8, 11, 13, 19, 20, 6].map(b => beatInClip(c, b))).toEqual([0, 3, 1, 3, 12, -2]);
    expect(beatInClip(makeClip(8, 12), 13)).toBe(5);
  });
});

describe('drawing a clip', () => {
  it('starts at the line nearest to the press, where the cursor is, and ends at the one nearest to the pointer', () => {
    expect(drawnSpan(2.7, 5.2, 1)).toEqual({ start: 3, length: 2 });
    expect(drawnSpan(2.3, 5.8, 1)).toEqual({ start: 2, length: 4 });
    // To the left it ends there
    expect(drawnSpan(5.2, 2.7, 1)).toEqual({ start: 3, length: 2 });
    expect(drawnSpan(2.3, 5.8, 0).start).toBe(2.3);
  });
  it('is a step long at least, to the side of the drag', () => {
    expect(drawnSpan(2.7, 2.9, 1)).toEqual({ start: 3, length: 1 });
    expect(drawnSpan(2.9, 2.7, 1)).toEqual({ start: 2, length: 1 });
    expect(drawnSpan(0.3, 0.1, 1)).toEqual({ start: 0, length: 1 });
  });
});

describe('scrolling into sight', () => {
  it('goes no further than needed, to the middle when far off, and stays while in sight', () => {
    expect(intoSight(300, 300, 0, 500)).toBeUndefined();
    expect(intoSight(499, 499, 0, 500)).toBeUndefined();
    expect(intoSight(510, 510, 0, 500)).toBe(50);
    expect(intoSight(990, 990, 1000, 500)).toBe(950);
    expect(intoSight(10, 10, 100, 500)).toBe(0);
    expect(intoSight(5000, 5000, 0, 500)).toBe(4750);
    // A row that is taller than the view shows its beginning or end
    expect(intoSight(100, 160, 0, 120)).toBe(70);
    expect(intoSight(100, 160, 0, 0)).toBeUndefined();
  });
});

describe('timelineBeats', () => {
  it('leaves room after the song and its loop, and fills the view', () => {
    const s = songFromPatch(voicePatch()), long = putClip(s, s.tracks[0].id, makeClip(0, 161));
    expect([timelineBeats(s), timelineBeats(s, 300.5), timelineBeats(s, 0, 201)]).toEqual([128, 301, (51 + 8) * 4]);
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

describe('the clips from one to another', () => {
  const two = addTrack(addTrack(songFromPatch(voicePatch()), voicePatch()), voicePatch()), [a, b, c] = two.tracks.map(t => t.id);
  const at = (s: typeof two, track: string, id: string, start: number) => putClip(s, track, { ...makeClip(start, 2), id });
  // The order in the list is not that on the timeline
  const s = [[a, 'a3', 8], [a, 'a1', 0], [a, 'a2', 4], [a, 'a4', 12], [b, 'b1', 0], [b, 'b2', 6], [c, 'c1', 8]].reduce((x, [t, id, start]) => at(x, t as string, id as string, start as number), two);
  it('are those between them on the track, whichever comes first', () => {
    expect(clipsBetween(s, 'a1', 'a3').sort()).toEqual(['a1', 'a2', 'a3']);
    expect(clipsBetween(s, 'a4', 'a2').sort()).toEqual(['a2', 'a3', 'a4']);
    expect(clipsBetween(s, 'a2', 'a2')).toEqual(['a2']);
  });
  it('are also those on the tracks between', () => {
    expect(clipsBetween(s, 'a2', 'c1').sort()).toEqual(['a2', 'a3', 'b2', 'c1']);
  });
  it('are only the clicked one without another', () => {
    expect([clipsBetween(s, undefined, 'a2'), clipsBetween(s, 'gone', 'a2')]).toEqual([['a2'], ['a2']]);
  });
});
