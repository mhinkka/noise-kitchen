// Clips put on top of others: merging them, and moving the others out of the way.
import { describe, expect, it } from 'vitest';
import { clipsUnder, mergedClip, mergeOverlaps, pushOverlaps } from '../../src/core/clipOverlap';
import { addTrack, putClip, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { voicePatch } from '../fixtures';

const note = (pitch: number, start: number, length = 1, vel = 0.5): Note => ({ pitch, start, length, vel });
const clip = (id: string, start: number, length: number, notes: Note[] = [], more: Partial<Clip> = {}): Clip => ({ id, kind: 'notes', start, length, notes, ...more });
/** A song whose first track has these clips. */
const song = (...clips: Clip[]): Song => { const s = addTrack(songFromPatch(voicePatch()), voicePatch()); return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
const places = (s: Song) => s.tracks[0].clips.map(c => `${c.id} ${c.start}-${c.start + c.length}`).sort();

describe('clips on top of others', () => {
  it('are found where they overlap, not where they touch or are on another track', () => {
    const s = song(clip('a', 0, 4), clip('b', 4, 4), clip('c', 8, 4)), under = (x: Song) => clipsUnder(x, ['top']).map(p => p.clip.id);
    expect(under(putClip(s, s.tracks[0].id, clip('top', 4, 4)))).toEqual(['b']);
    expect(under(putClip(s, s.tracks[0].id, clip('top', 3, 6)))).toEqual(['a', 'b', 'c']);
    expect(under(putClip(s, s.tracks[1].id, clip('top', 3, 6)))).toEqual([]);
  });

  it('become one clip that covers all of them', () => {
    const s = mergeOverlaps(song(clip('a', 0, 4, [note(60, 0), note(62, 3)]), clip('far', 20, 4), clip('top', 2, 4, [note(64, 0), note(62, 1, 2, 0.9)])), ['top']);
    expect(places(s)).toEqual(['far 20-24', 'top 0-6']);
    const { notes } = s.tracks[0].clips.find(c => c.id === 'top')!;
    // The note that both have on beat 3 is there once, at its longest and loudest
    expect(notes).toEqual([note(60, 0), note(64, 2), note(62, 3, 2, 0.9)]);
  });

  it('join all that hang together, and leave clips apart that do not', () => {
    const s = song(clip('a', 0, 4), clip('b', 8, 4), clip('x', 2, 2), clip('y', 9, 2), clip('z', 30, 2));
    expect(places(mergeOverlaps(s, ['x', 'y', 'z']))).toEqual(['x 0-4', 'y 8-12', 'z 30-32']);
    expect(places(mergeOverlaps(song(clip('a', 0, 4), clip('b', 6, 4), clip('x', 3, 4)), ['x']))).toEqual(['x 0-10']);
    expect(places(mergeOverlaps(song(clip('a', 0, 10), clip('x', 1, 2), clip('y', 5, 2)), ['x', 'y']))).toEqual(['x 0-10']);
  });

  it('write out repeats, and leave out notes that were not heard', () => {
    const one = mergedClip([clip('a', 0, 4, [note(60, 0), note(60, 5), note(61, -1)], { loop: 2 }), clip('b', 4, 4, [note(70, 0, 9)])]);
    expect(one.notes).toEqual([note(60, 0), note(60, 2), note(70, 4, 4)]);
    expect(one.loop).toBeUndefined();
  });

  it('keep what their lanes do, each in its part', () => {
    const one = mergedClip([clip('a', 4, 4, [], { lanes: { bend: [[1, 2]] } }), clip('b', 6, 4, [], { lanes: { vol: [[0, 0.5]] } })]);
    expect(one.lanes?.bend).toEqual([[1, 2], [2, 0]]);
    expect(one.lanes?.vol).toEqual([[2, 0.5]]);
  });

  it('push the others later, and those in their way, in order', () => {
    expect(places(pushOverlaps(song(clip('a', 0, 4), clip('b', 4, 4), clip('c', 9, 2), clip('d', 20, 4), clip('top', 2, 3)), ['top'])))
      .toEqual(['a 5-9', 'b 9-13', 'c 13-15', 'd 20-24', 'top 2-5']);
    // One that began before starts after the clip on top as well, and a gap takes up the move
    expect(places(pushOverlaps(song(clip('a', 0, 4), clip('b', 10, 4), clip('top', 3, 2)), ['top']))).toEqual(['a 5-9', 'b 10-14', 'top 3-5']);
  });

  it('change nothing without an overlap', () => {
    const s = song(clip('a', 0, 4), clip('top', 4, 4));
    expect([mergeOverlaps(s, ['top']), pushOverlaps(s, ['top'])]).toEqual([s, s]);
    expect(mergeOverlaps(s, ['top'])).toBe(s);
  });
});
