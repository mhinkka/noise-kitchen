// Editing the notes of a clip, as the piano roll does.
import { describe, expect, it } from 'vitest';
import { voicePatch } from '../fixtures';
import {
  duplicateNotes, isBlackKey, isPlayed, notesIn, playedBeats, quantizeNotes, replaceNotes, resizeNotes, rollRange, setVelocity, shiftNotes, velocityOf,
} from '../../src/core/notes';
import { makeClip, putClip, songFromPatch, type Note } from '../../src/core/song';

const note = (pitch: number, start: number, length = 1, vel = 0.8): Note => ({ pitch, start, length, vel });

describe('replaceNotes', () => {
  const a = note(60, 0), b = note(62, 1), c = note(64, 2), clip = makeClip(0, 4, [a, b, c]);
  const base = songFromPatch(voicePatch()), s = putClip(base, base.tracks[0].id, clip);
  const notes = (x: typeof s) => x.tracks[0].clips[0].notes;

  it('puts notes in place of others, removes those without one, and adds those left over', () => {
    const d = note(70, 0), e = note(71, 1);
    expect(notes(replaceNotes(s, clip.id, [b], [d]))).toEqual([a, d, c]);
    expect(notes(replaceNotes(s, clip.id, [a, b], []))).toEqual([c]);
    expect(notes(replaceNotes(s, clip.id, [], [d, e]))).toEqual([a, b, c, d, e]);
    expect(notes(replaceNotes(s, clip.id, [c], [d, e]))).toEqual([a, b, d, e]);
    expect(notes(s)).toEqual([a, b, c]);
  });

  it('leaves the song alone when there is nothing to do, or no such clip', () => {
    expect(replaceNotes(s, clip.id, [], [])).toBe(s);
    expect(replaceNotes(s, 'gone', [a], [])).toBe(s);
  });
});

describe('moving and resizing notes', () => {
  it('keeps notes together, stopping at the start of the clip and at the ends of the pitches', () => {
    expect(shiftNotes([note(60, 1), note(64, 2)], -3, 2)).toEqual([note(62, 0), note(66, 1)]);
    expect(shiftNotes([note(120, 0), note(125, 0)], 0, 12).map(n => n.pitch)).toEqual([122, 127]);
    expect(shiftNotes([note(2, 0)], 0, -12)[0].pitch).toBe(0);
    expect(shiftNotes([], 1, 1)).toEqual([]);
  });

  it('can bring back a note kept from before the start of the clip, but takes none further out', () => {
    expect(shiftNotes([note(60, -2)], 2, 0)[0].start).toBe(0);
    expect(shiftNotes([note(60, -2)], -1, 0)[0].start).toBe(-2);
  });

  it('moves either end, down to the shortest length, and not before the clip', () => {
    expect(resizeNotes([note(60, 1, 1)], 'end', 0.5, 0.25)).toEqual([note(60, 1, 1.5)]);
    expect(resizeNotes([note(60, 1, 1)], 'end', -5, 0.25)).toEqual([note(60, 1, 0.25)]);
    expect(resizeNotes([note(60, 1, 1)], 'start', 5, 0.25)).toEqual([note(60, 1.75, 0.25)]);
    expect(resizeNotes([note(60, 1, 1)], 'start', -5, 0.25)).toEqual([note(60, 0, 2)]);
    expect(resizeNotes([note(60, 0, 0.1)], 'end', -1, 0.25)[0].length).toBe(0.1);
  });
});

describe('quantizeNotes', () => {
  it('moves starts to the nearest line of the grid, keeping lengths', () => {
    const on = note(60, 1, 0.3);
    const out = quantizeNotes([note(60, 0.1, 0.3), note(60, 0.9, 0.3), on], 0.5, 0);
    expect(out).toEqual([note(60, 0, 0.3), note(60, 1, 0.3), on]);
    expect(out[2]).toBe(on);
  });

  it('uses the lines of the song, and keeps a note in its clip', () => {
    expect(quantizeNotes([note(60, 0.6)], 1, 0.5)[0].start).toBe(0.5);
    expect(quantizeNotes([note(60, 0)], 1, 0.25)[0].start).toBe(0.75);
  });

  it('does nothing without a grid', () => expect(quantizeNotes([note(60, 0.1)], 0, 0)[0].start).toBe(0.1));
});

it('duplicates notes as a group, on the grid', () => {
  expect(duplicateNotes([note(60, 0, 0.4), note(62, 1, 0.4)], 1).map(n => n.start)).toEqual([2, 3]);
  expect(duplicateNotes([note(60, 0, 0.5)], 0)[0].start).toBe(0.5);
  expect(duplicateNotes([], 1)).toEqual([]);
});

it('changes velocities together, keeping their differences and their range', () => {
  const out = setVelocity([note(60, 0, 1, 0.4), note(62, 0, 1, 0.6)], 0.7);
  expect(out.map(n => +n.vel.toFixed(3))).toEqual([0.6, 0.8]);
  expect(velocityOf(out)).toBeCloseTo(0.7);
  expect(setVelocity([note(60, 0, 1, 0.4), note(62, 0, 1, 0.6)], 1).map(n => n.vel)[1]).toBe(1);
});

it('finds the notes that touch a box', () => {
  const a = note(60, 0, 1), b = note(64, 2, 1);
  expect(notesIn([a, b], 0.5, 1.5, 55, 70)).toEqual([a]);
  expect(notesIn([a, b], 0, 4, 62, 70)).toEqual([b]);
  expect(notesIn([a, b], 1, 2, 0, 127)).toEqual([]);
});

describe('what a clip plays and shows', () => {
  it('plays one round of a repeating clip, and nothing outside', () => {
    const c = { ...makeClip(0, 8), loop: 2 };
    expect(playedBeats(c)).toBe(2);
    expect(playedBeats(makeClip(0, 8))).toBe(8);
    expect([note(60, -1), note(60, 0), note(60, 2)].map(n => isPlayed(c, n))).toEqual([false, true, false]);
  });

  it('shows every note, and a bar after the end', () => {
    expect(rollRange(makeClip(0, 4), 4)).toEqual({ from: 0, to: 8 });
    expect(rollRange(makeClip(0, 4, [note(60, -1.5), note(60, 5, 1.2)]), 4)).toEqual({ from: -2, to: 11 });
  });

  it('knows the black keys', () => expect([60, 61, 66, 71].map(isBlackKey)).toEqual([false, true, true, false]));
});
