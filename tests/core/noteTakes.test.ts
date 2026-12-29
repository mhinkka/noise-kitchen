// Takes of clips of notes: laying them over each other, choosing, picking and combining parts, and what keeps them whole on the way.
import { describe, expect, it } from 'vitest';
import { keepLinks, tidyLinks } from '../../src/core/clipLinks';
import { splitClips } from '../../src/core/clipCut';
import { overlapWays } from '../../src/core/clipOverlap';
import { frozenPart } from '../../src/core/freeze';
import { noteTakesIn, withNewTake } from '../../src/core/noteTakes';
import { putClip, sanitizeSong, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { transposeSong } from '../../src/core/songKey';
import { notesStarting } from '../../src/core/songPlayback';
import { compactSong } from '../../src/core/songShare';
import { takeCount, takeNow, withChoice, withoutChoice, withoutOthers } from '../../src/core/takeChoices';
import { copyRowPart, fitsRow, pasteInRow, pickRow, withoutRowPart } from '../../src/core/takeParts';
import { canStack, droppingTakes, pickTake, putTake, removePlaying, stackTakes } from '../../src/core/takePicking';
import { runOf, takeRowsOf, takesShown, withTakesShown } from '../../src/core/takeRows';
import { duplicateClips, placedClips } from '../../src/core/timeline';
import { writtenOut } from '../../src/core/writtenOut';
import { voicePatch } from '../fixtures';

const empty: Song = { ...songFromPatch(voicePatch()), bpm: 60 };
const id = empty.tracks[0].id;
/** A clip with a short note on every beat, of a pitch of its own for each take, counted on from its first beat. */
const clip = (name: string, pitch: number, start: number, length: number, more: Partial<Clip> = {}): Clip =>
  ({ id: name, kind: 'notes', start, length, notes: Array.from({ length }, (_, i): Note => ({ pitch: pitch + start + i, start: i, length: 0.5, vel: 0.8 })), ...more });
const clipsOf = (s: Song) => [...s.tracks[0].clips].sort((a, b) => a.start - b.start);
const lay = (...clips: Clip[]) => clips.reduce((s, c) => putTake(s, id, [c]), empty);
/** The pitches of notes that start from a beat up to another. */
const played = (clips: readonly Clip[], from = 0, to = 8) => notesStarting(clips, from, to).map(n => [n.start, n.pitch, +(n.end - n.start).toFixed(3)] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const pitches = (s: Song) => played(s.tracks[0].clips).map(n => n[1]).join(' ');
const rows = (s: Song) => takeRowsOf(s.tracks[0]).map(r => played(r.map(({ clip: c, k }) => withChoice(c, k))).map(n => n[1]).join(' '));
const shape = (s: Song) => clipsOf(s).map(c => [c.start, c.length, takeNow(c), takeCount(c)]);

const two = lay(clip('a', 20, 0, 8), clip('b', 40, 2, 4));
const three = lay(clip('a', 20, 0, 8), clip('b', 40, 0, 8), clip('c', 60, 0, 8));

describe('takes of notes', () => {
  it('come of clips laid over each other, of which the one on top plays', () => {
    expect(shape(two)).toEqual([[0, 2, 0, 1], [2, 4, 1, 2], [6, 2, 0, 1]]);
    expect(pitches(two)).toBe('20 21 42 43 44 45 26 27');
    expect(rows(two)).toEqual(['20 21 22 23 24 25 26 27', '42 43 44 45']);
    expect(pitches(removePlaying(two, [clipsOf(two)[1].id]))).toBe('20 21 22 23 24 25 26 27');
    expect(shape(removePlaying(two, [clipsOf(two)[1].id]))).toEqual([[0, 8, 0, 1]]);
    expect(overlapWays(putClip(putClip(empty, id, clip('a', 20, 0, 8)), id, clip('b', 40, 2, 4)), ['b'])).toMatchObject({ takes: true, merge: true, keep: true });
  });

  it('are not made of a recording and notes', () => {
    const rec: Clip = { id: 'r', kind: 'audio', start: 0, length: 8, notes: [], audio: { sample: 'smp-r', at: 0, secs: 8 } }, s = putClip(putClip(empty, id, rec), id, clip('b', 40, 2, 4));
    expect(canStack(s, ['b'])).toBe(false);
    expect(stackTakes(s, ['b'])).toBe(s);
  });

  it('come of repeating clips round by round', () => {
    const s = lay({ ...clip('a', 20, 0, 2), length: 8, loop: 2 }, clip('b', 40, 3, 2));
    expect(pitches(s)).toBe('20 21 20 43 44 21 20 21');
    expect(rows(s)[0]).toBe('20 21 20 21 20 21 20 21');
  });

  it('are made by hand, chosen and deleted', () => {
    const c = withNewTake(withNewTake(clip('a', 20, 0, 2, { loop: 1 }), false), true);
    expect([takeNow(c), takeCount(c), c.notes, c.loop]).toEqual([2, 3, [], 1]);
    expect(withChoice(c, 0).notes).toEqual(clip('a', 20, 0, 2).notes);
    expect(withChoice(withChoice(c, 0), 2)).toEqual(c);
    expect([withoutChoice(c, 2)!, withoutChoice(c, 0)!].map(x => [takeNow(x), takeCount(x), x.notes.length])).toEqual([[1, 2, 2], [1, 2, 0]]);
    expect(takeCount(withoutOthers(c))).toBe(1);
    expect(withoutChoice(withoutOthers(c), 0)).toBeUndefined();
  });

  it('are picked in a part, and one clip again when the pick is taken back', () => {
    const s = pickTake(three, id, 0, { from: 2, to: 4 });
    expect(shape(s)).toEqual([[0, 2, 2, 3], [2, 2, 0, 3], [4, 4, 2, 3]]);
    expect(pitches(s)).toBe('60 61 22 23 64 65 66 67');
    const back = pickTake(s, id, 2, { from: 0, to: 8 });
    expect(shape(back)).toEqual([[0, 8, 2, 3]]);
    expect(noteTakesIn(clipsOf(back)[0])).toEqual(noteTakesIn(clipsOf(three)[0]));
  });

  it('are whole again with notes held and lanes over the cuts', () => {
    const held: Clip = { ...clip('a', 20, 0, 8), notes: [{ pitch: 50, start: 0, length: 6, vel: 1 }, { pitch: 51, start: 1.5, length: 1, vel: 1 }], lanes: { bend: [[1, 2], [5, 0]] } };
    const s = lay(held, clip('b', 40, 0, 8)), before = pickTake(s, id, 0, { from: 0, to: 8 });
    const back = pickTake(pickTake(pickTake(s, id, 0, { from: 0, to: 2 }), id, 0, { from: 4, to: 8 }), id, 0, { from: 0, to: 8 });
    expect(noteTakesIn(clipsOf(back)[0])).toEqual(noteTakesIn(clipsOf(before)[0]));
    // A note cut by hand ends where the next piece has nothing of it
    const cut = pickTake(s, id, 0, { from: 0, to: 2 }), [first, rest] = clipsOf(cut), edited = putClip(cut, id, { ...withChoice(rest, 0), notes: [] });
    expect(played(clipsOf(pickTake(pickTake(edited, id, 1, { from: 0, to: 8 }), id, 0, { from: 0, to: 8 })))).toEqual([[0, 50, 2], [1.5, 51, 0.5]]);
    expect(first.id).toBe('b');
  });
});

describe('a part of one take of notes', () => {
  const MIDDLE = { from: 2, to: 6 };
  it('is deleted between its sides, while the others stay in their rows', () => {
    const s = withoutRowPart(three, id, 1, MIDDLE);
    expect(rows(s)).toEqual(['20 21 22 23 24 25 26 27', '40 41 46 47', '60 61 62 63 64 65 66 67']);
    expect(pitches(withoutRowPart(three, id, 2, MIDDLE))).toBe('60 61 42 43 44 45 66 67');
    expect(pitches(pickRow(s, id, 1, { from: 0, to: 8 }))).toBe('40 41 62 63 64 65 46 47');
  });

  it('is pasted into the same take or another, and becomes a part of that', () => {
    const copied = copyRowPart(three, id, 0, { from: 0, to: 2 })!;
    expect([fitsRow(three.tracks[0], 1, copied), fitsRow(three.tracks[0], 1, { kind: 'clips', rows: [[{ ...clip('r', 1, 0, 1), kind: 'audio' }]] })]).toEqual([true, false]);
    for (const [row, want] of [[0, '20 21 22 23 20 21 26 27'], [1, '40 41 42 43 20 21 46 47'], [2, '60 61 62 63 20 21 66 67']] as const) {
      const s = pasteInRow(three, id, row, 4, copied);
      expect(rows(s)).toEqual(rows(three).map((r, i) => (i === row ? want : r)));
      expect(shape(pickRow(s, id, row, { from: 0, to: 8 }))).toEqual([[0, 8, row, 3]]);
    }
  });

  it('is a clip of its own, which hangs together with those beside it, but not with other clips there', () => {
    const s = putClip(pickRow(three, id, 0, MIDDLE), id, clip('next', 80, 8, 4)), all = clipsOf(s);
    expect(all.map(c => runOf(s.tracks[0], c.id).map(x => x.start))).toEqual([[0, 2, 6], [0, 2, 6], [0, 2, 6], [8]]);
  });

  it('goes back where it was cut', () => {
    const s = pasteInRow(withoutRowPart(three, id, 2, MIDDLE), id, 2, 2, copyRowPart(three, id, 2, MIDDLE)!);
    expect([rows(s), shape(s), pitches(s)]).toEqual([rows(three), shape(three), pitches(three)]);
  });
});

describe('what keeps takes of notes', () => {
  const [c] = clipsOf(three);
  it('storage does, and a share link carries only what plays', () => {
    expect(sanitizeSong(JSON.parse(JSON.stringify(three)))!.tracks[0].clips).toEqual(three.tracks[0].clips);
    const odd = sanitizeSong({ ...three, tracks: [{ ...three.tracks[0], clips: [{ ...c, takes: { id: 'x', now: 9, others: [{ id: 'x', notes: [] }, { id: 'y' }, null] } }] }] })!.tracks[0].clips[0];
    expect(odd.takes).toEqual({ id: 'x', now: 1, others: [{ id: 'y', notes: [] }] });
    expect('takes' in compactSong(three).tracks[0].clips[0]).toBe(false);
    expect(frozenPart(three, three.tracks[0])!.song.tracks[0].clips[0].takes).toBeUndefined();
  });

  it('moving a song to another key moves them all', () => {
    expect(rows(transposeSong(three, 2))).toEqual(rows(three).map(r => r.split(' ').map(p => +p + 2).join(' ')));
  });

  it('splitting and writing out keep every take', () => {
    const [a, b] = clipsOf(splitClips(three, [c.id], 4).song);
    expect([a, b].map(takeCount)).toEqual([3, 3]);
    expect(played([withChoice(a, 0), withChoice(b, 0)])).toEqual(played([withChoice(c, 0)]));
    const loop = withNewTake({ ...clip('l', 20, 0, 2), length: 8, loop: 2 }, false), s = putClip(empty, id, loop);
    expect(played([withChoice(writtenOut(s, loop).clip, 0)])).toEqual(played([withChoice(loop, 0)]));
  });

  it('linked clips share them, but not what one is laid over', () => {
    const s = putClip(putClip(empty, id, clip('a', 20, 0, 2, { link: 'l' })), id, { ...clip('a', 20, 0, 2), id: 'b', start: 4, link: 'l' });
    const both = keepLinks(s, putClip(s, id, withNewTake(clipsOf(s)[0], true)));
    expect(both.tracks[0].clips.map(takeCount)).toEqual([2, 2]);
    expect(tidyLinks(both)).toEqual(both);
    const over = keepLinks(s, putTake(s, id, [clip('x', 60, 0, 2)]));
    expect(over.tracks[0].clips.filter(x => x.start === 4).map(takeCount)).toEqual([1]);
  });

  it('a copy is not taken for a part of what it was made from', () => {
    const [copy] = duplicateClips(placedClips(three, [c.id])), s = putClip(three, id, copy.clip);
    expect(shape(pickTake(pickTake(s, id, 0, { from: 7, to: 9 }), id, 2, { from: 0, to: 16 }))).toEqual([[0, 8, 2, 3], [8, 8, 2, 3]]);
    const others = droppingTakes(three, [c.id], withoutOthers);
    expect(shape(others)).toEqual([[0, 8, 0, 1]]);
  });
});

describe('Showing the rows of the takes', () => {
  const at = (s: Song) => [takesShown(s.tracks[0], 'under'), takesShown(s.tracks[0], 'editor')];

  it('is kept in the song for each place, and not at all as it is to begin with', () => {
    expect(at(empty)).toEqual([false, true]);
    const under = withTakesShown(empty, id, 'under', true), both = withTakesShown(under, id, 'editor', false);
    expect(at(under)).toEqual([true, true]);
    expect(at(both)).toEqual([true, false]);
    expect(at(sanitizeSong(JSON.parse(JSON.stringify(both)))!)).toEqual([true, false]);
    expect(withTakesShown(withTakesShown(both, id, 'under', false), id, 'editor', true)).toEqual(empty);
    // Shown already, it changes nothing, so there is no step to undo
    expect(withTakesShown(under, id, 'under', true)).toBe(under);
  });

  it('changes nothing of what a frozen track plays', () => {
    const s = lay(clip('a', 60, 0, 4));
    expect(frozenPart(withTakesShown(s, id, 'under', true), withTakesShown(s, id, 'under', true).tracks[0])).toEqual(frozenPart(s, s.tracks[0]));
  });
});
