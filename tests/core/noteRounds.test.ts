// Recording notes as new takes: a take for each round of a loop that has notes, over the clips that were there or inside the one that is open.
import { describe, expect, it } from 'vitest';
import { captured, type PlayedNote } from '../../src/core/capture';
import { NoteRounds, withoutNotes, type SongChange } from '../../src/core/noteRounds';
import { noteTakesIn } from '../../src/core/noteTakes';
import { putClip, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { notesStarting } from '../../src/core/songPlayback';
import { takeCount, takeNow, withChoice } from '../../src/core/takeChoices';
import { voicePatch } from '../fixtures';

const base: Song = { ...songFromPatch(voicePatch()), bpm: 60, beatsPerBar: 4 }, id = base.tracks[0].id;
const note = (pitch: number, start: number): Note => ({ pitch, start, length: 0.5, vel: 0.8 });
const old: Clip = { id: 'old', kind: 'notes', start: 0, length: 8, notes: Array.from({ length: 8 }, (_, i) => note(20 + i, i)) };
const song: Song = { ...putClip(base, id, old), loop: { start: 0, end: 4 } };
const all = (s: Song, ...changes: (SongChange | undefined)[]) => changes.reduce<Song>((x, fn) => fn?.(x) ?? x, s);
const clipsOf = (s: Song) => [...s.tracks[0].clips].sort((a, b) => a.start - b.start);
const shape = (s: Song) => clipsOf(s).map(c => [c.start, c.length, takeNow(c), takeCount(c)]);
const pitches = (clips: readonly Clip[], from = 0, to = 8) => notesStarting(clips, from, to).sort((a, b) => a.start - b.start).map(n => n.pitch).join(' ');
const takes = (c: Clip) => noteTakesIn(c).map((_, k) => pitches([withChoice(c, k)], c.start, c.start + c.length));

describe('notes recorded as new takes', () => {
  it('make one for each round with notes, over the whole loop, and play the last whole one', () => {
    const r = new NoteRounds(id), at = [r.note(note(60, 1), 0), r.note(note(61, 2), 0), r.note(note(62, 0), 2), r.note(note(63, 3), 3)], s = all(song, ...at, r.finish(3));
    expect(shape(s)).toEqual([[0, 4, 2, 4], [4, 4, 0, 1]]);
    expect(takes(clipsOf(s)[0])).toEqual(['20 21 22 23', '60 61', '62', '63']);
    expect(pitches(clipsOf(s))).toBe('62 24 25 26 27');
  });

  it('keep the rounds apart while they are made, a late note of the round before too', () => {
    const r = new NoteRounds(id), s = all(song, r.note(note(60, 0), 0), r.note(note(62, 0), 1), r.note(note(61, 3), 0));
    expect(clipsOf(s).map(c => pitches([c])).sort()).toEqual(['20 21 22 23 24 25 26 27', '60 61', '62']);
    expect(pitches(withoutNotes(s, id).tracks[0].clips)).toBe('');
    expect(takes(clipsOf(all(s, r.finish(2)))[0])).toEqual(['20 21 22 23', '60 61', '62']);
  });

  it('of one round lie where they were played, and a stretch punched in is covered whole', () => {
    const one = new NoteRounds(id), s = all(song, one.note(note(60, 5), 0), one.finish(0));
    expect(shape(s)).toEqual([[0, 4, 0, 1], [4, 4, 1, 2]]);
    const punch = new NoteRounds(id, { from: 2, to: 6 }), p = all(song, punch.note(note(60, 5), 0), punch.finish(0));
    expect(shape(p)).toEqual([[0, 2, 0, 1], [2, 4, 1, 2], [6, 2, 0, 1]]);
    expect(pitches(clipsOf(p))).toBe('20 21 60 26 27');
  });

  it('go inside the clip that is open, as copies with new notes in the stretch', () => {
    const r = new NoteRounds(id, { from: 2, to: 4 }, old), s = all(song, r.note(note(60, 2), 0), r.note(note(61, 3), 1), r.note(note(62, 3), 0), r.finish(1));
    expect(shape(s)).toEqual([[0, 8, 1, 3]]);
    expect(takes(clipsOf(s)[0])).toEqual(['20 21 22 23 24 25 26 27', '20 21 60 62 24 25 26 27', '20 21 61 24 25 26 27']);
    // One that repeats goes on repeating
    const loop: Clip = { ...old, loop: 4, notes: old.notes.slice(0, 4) }, l = new NoteRounds(id, { from: 0, to: 4 }, loop), t = all(putClip(base, id, loop), l.note(note(60, 1), 0), l.finish(0));
    expect([clipsOf(t)[0].loop, takes(clipsOf(t)[0])]).toEqual([4, ['20 21 22 23 20 21 22 23', '60 60']]);
  });

  it('take the wheel along, which without a note goes to the notes there', () => {
    const moves = { kind: 'bend' as const, from: 0, points: [[0.5, 1], [1.5, 0]] as [number, number][] };
    const r = new NoteRounds(id);
    expect(r.lane(moves, 0)).toBeUndefined();
    const s = all(song, r.note(note(60, 1), 0), r.finish(0)), [c] = clipsOf(s);
    expect([c.lanes?.bend?.length, withChoice(c, 0).lanes]).toEqual([2, undefined]);
    const alone = new NoteRounds(id);
    alone.lane(moves, 0);
    expect(shape(all(song, alone.finish(0)))).toEqual([[0, 8, 0, 1]]);
    expect(clipsOf(all(song, alone.finish(0)))[0].lanes?.bend).toHaveLength(2);
    expect(new NoteRounds(id).finish(0)).toBeUndefined();
  });

  it('are made of what is captured, too', () => {
    const played: PlayedNote = { trackId: id, time: 5, at: 5, run: 'a', pitch: 60, vel: 0.8, secs: 0.5, end: 5.5 };
    const out = (takes: boolean) => captured(song, { notes: [played], moves: [] }, { grid: 0, from: 0, takes })!.song;
    expect([pitches(clipsOf(out(false))), pitches(clipsOf(out(true)))]).toEqual(['20 21 22 23 24 25 60 26 27', '20 21 22 23 60']);
    expect(shape(out(true))).toEqual([[0, 4, 0, 1], [4, 4, 1, 2]]);
  });
});
