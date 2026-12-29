// Joining selected clips of notes into one that plays the same.
import { describe, expect, it } from 'vitest';
import { splitClips } from '../../src/core/clipCut';
import { joinNotes, type NotesJoined } from '../../src/core/joinNotes';
import { withNewTake } from '../../src/core/noteTakes';
import { putClip, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { harmonyOf, notesStarting } from '../../src/core/songPlayback';
import { takeCount } from '../../src/core/takeChoices';
import { pickTake } from '../../src/core/takePicking';
import { voicePatch } from '../fixtures';

const note = (pitch: number, start: number, length = 1, vel = 0.5): Note => ({ pitch, start, length, vel });
const clip = (id: string, start: number, length: number, notes: Note[] = [], more: Partial<Clip> = {}): Clip => ({ id, kind: 'notes', start, length, notes, ...more });
const empty = songFromPatch(voicePatch()), id = empty.tracks[0].id;
const song = (...clips: Clip[]): Song => clips.reduce((x, c) => putClip(x, id, c), empty);
const clipsOf = (s: Song) => s.tracks[0].clips;
const heard = (s: Song) => notesStarting(clipsOf(s), 0, 99, harmonyOf(s, s.tracks[0])).map(n => [n.start, n.pitch, +(n.end - n.start).toFixed(4)].join(' ')).sort();
const join = (s: Song, ...ids: string[]) => { const made = joinNotes(s, ids); if (typeof made === 'string') throw Error(made); return made as NotesJoined; };

describe('joining clips of notes', () => {
  it('makes one clip that plays the same, with a rest for a gap and repeats written out', () => {
    const s = song(clip('b', 8, 4, [note(64, 1), note(65, 9)]), clip('a', 0, 6, [note(60, 0), note(62, 1, 3)], { loop: 2 }), clip('far', 20, 4, [note(70, 0)]));
    const { song: one, ids, lost } = join(s, 'a', 'b');
    expect([ids, lost]).toEqual([['a'], false]);
    expect(clipsOf(one).map(c => [c.id, c.start, c.length, c.loop]).sort()).toEqual([['a', 0, 12, undefined], ['far', 20, 4, undefined]]);
    expect(heard(one)).toEqual(heard(s));
  });

  it('makes a note that was split one again', () => {
    const s = song(clip('a', 2, 8, [note(60, 1, 6), note(62, 5)])), { song: cut, after } = splitClips(s, ['a'], 6);
    expect(clipsOf(cut)).toHaveLength(2);
    expect(heard(join(cut, 'a', ...after).song)).toEqual(heard(s));
  });

  it('takes clips that overlap too, and those that follow the chords', () => {
    const s = { ...song(clip('a', 0, 4, [note(60, 0)], { follow: { way: 'near', over: [{ beat: 0, root: 0, kind: 'maj' }] } as Clip['follow'] }), clip('b', 3, 4, [note(64, 0), note(67, 2)]), clip('c', 7, 2, [note(72, 0)])), chords: [{ beat: 0, root: 5, kind: 'maj' }] } as Song;
    const { song: one } = join(s, 'a', 'b', 'c');
    expect(clipsOf(one)).toHaveLength(1);
    expect(heard(one)).toEqual(heard(s));
  });

  it('keeps the takes of parts of one, and says when others are lost', () => {
    const s = song(withNewTake(clip('a', 0, 8, [note(60, 1), note(61, 6)]), true)), parts = pickTake(s, id, () => 0, { from: 4, to: 8 });
    const two = splitClips(s, ['a'], 4), whole = join(two.song, 'a', ...two.after);
    expect([clipsOf(whole.song).map(takeCount), whole.lost]).toEqual([[2], false]);
    const mixed = join(parts, ...clipsOf(parts).map(c => c.id));
    expect([clipsOf(mixed.song).map(takeCount), mixed.lost, heard(mixed.song)]).toEqual([[1], true, heard(parts)]);
  });

  it('refuses where another clip lies between, and where there is only one', () => {
    const s = song(clip('a', 0, 2), clip('x', 3, 2), clip('b', 6, 2));
    expect(joinNotes(s, ['a', 'b'])).toMatch(/lies between/);
    expect(joinNotes(s, ['a'])).toMatch(/Select two/);
    expect(clipsOf(join(s, 'a', 'x', 'b').song)).toHaveLength(1);
  });

  it('leaves clips linked to them as they are', () => {
    const s = song(clip('a', 0, 2, [note(60, 0)], { link: 'l' }), clip('b', 2, 2, [note(62, 0)]), clip('c', 9, 2, [note(60, 0)], { link: 'l' }));
    const { song: one } = join(s, 'a', 'b');
    expect(clipsOf(one).find(c => c.id === 'a')!.link).toBeUndefined();
    expect(clipsOf(one).find(c => c.id === 'c')).toBe(clipsOf(s).find(c => c.id === 'c'));
  });
});
