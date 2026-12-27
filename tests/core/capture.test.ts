// Capture: which of what was played is the take, and where it goes in the song.
import { describe, expect, it } from 'vitest';
import { captured, lastTake, roomFor, type PlayedMove, type PlayedNote } from '../../src/core/capture';
import { makeClip, setTempo, songFromPatch, type Song } from '../../src/core/song';
import { addScene, putSlot } from '../../src/core/launchGrid';
import { voicePatch } from '../fixtures';

/** A song at 60 bpm, so a beat is a second. */
const song = (more: Partial<Song> = {}): Song => ({ ...setTempo(songFromPatch(voicePatch()), 60), ...more });
const id = song().tracks[0].id;
const withClip = (s: Song, start: number, length: number): Song => ({ ...s, tracks: s.tracks.map(t => ({ ...t, id: s.tracks[0].id, clips: [makeClip(start, length, [])] })) });
/** A note at a beat, to the metronome alone unless told otherwise. */
const note = (s: Song, at: number, more: Partial<PlayedNote> = {}): PlayedNote => {
  const secs = more.secs ?? 0.5;
  return { trackId: s.tracks[0].id, pitch: 60, vel: 0.7, time: 100 + at, at, run: 'metronome 1', bar: 4, secs, end: at + secs, ...more };
};
const places = (s?: Song) => s?.tracks[0].clips.map(c => `${c.start}+${c.length}: ${c.notes.map(n => `${n.pitch}@${+n.start.toFixed(2)}+${+n.length.toFixed(2)}`).join(' ')}`);
const free = { grid: 0, from: 0 };

describe('the take', () => {
  const s = song();
  it('goes back to a silence of two bars, which a held note is not', () => {
    const pitches = (notes: PlayedNote[]) => lastTake(s, notes).map(n => n.at);
    expect(pitches([note(s, 0), note(s, 1), note(s, 10), note(s, 14)])).toEqual([10, 14]);
    expect(pitches([note(s, 0, { secs: 9 }), note(s, 10)])).toEqual([0, 10]);
  });
  it('goes back no further than the last start or stop', () => {
    expect(lastTake(s, [note(s, 0), note(s, 1, { run: 'metronome 2' })])).toHaveLength(1);
  });
  it('is the last round of a loop, wherever in it the playing ended', () => {
    const loop = { start: 0, end: 4 }, at = (time: number) => note(s, time % 4, { time, run: 'song 1', bar: undefined, loop, end: time % 4 + 0.5 });
    expect(lastTake(s, [0, 1, 2, 3, 4, 5].map(at)).map(n => n.time)).toEqual([2, 3, 4, 5]);
  });
});

describe('captured', () => {
  it('writes what was played to the metronome in whole bars, from the bar of its first note', () => {
    const s = song(), out = captured(s, { notes: [note(s, 9), note(s, 13.5)], moves: [] }, free)!;
    expect(places(out.song)).toEqual(['0+8: 60@1+0.5 60@5.5+0.5']);
    expect(out).toMatchObject({ notes: 2, from: 1, to: 6, inGrid: false });
  });
  it('takes a first note a little early for a bar as on it', () => {
    const s = song();
    expect(places(captured(s, { notes: [note(s, 3.95)], moves: [] }, free)?.song)).toEqual(['0+4: 60@0+0.5']);
    expect(places(captured(s, { notes: [note(s, 3.6)], moves: [] }, { ...free, grid: 1 })?.song)).toEqual(['0+4: 60@0+0.5']);
  });
  it('goes to the first bar after the playhead where the track is empty, and leaves the clips there alone', () => {
    const s = withClip(song(), 4, 4), out = captured(s, { notes: [note(s, 0), note(s, 5)], moves: [] }, { ...free, from: 2 });
    expect(roomFor(s, [s.tracks[0].id], 0, 4)).toBe(0);
    expect(places(out?.song)).toEqual(['4+4: ', '8+8: 60@0+0.5 60@5+0.5']);
  });
  it('writes what was played along with the song where it was heard, straight if the song swings', () => {
    const s = song({ swing: { unit: 0.5, share: 2 / 3 } }), along = { run: 'song 1', bar: undefined };
    expect(places(captured(s, { notes: [note(s, 8 + 2 / 3, { ...along, secs: 1 / 3 })], moves: [] }, free)?.song)).toEqual(['8+4: 60@0.5+0.5']);
  });
  it('writes the wheels along, from where they were as the take began', () => {
    const s = song(), move = (at: number, value: number): PlayedMove => { const { pitch: _p, vel: _v, secs: _s, end: _e, ...rest } = note(s, at); return { ...rest, kind: 'bend', value }; };
    const out = captured(s, { notes: [note(s, 4), note(s, 6)], moves: [move(1, 1), move(5, 2), move(20, 0)] }, free)!;
    expect(out.song.tracks[0].clips[0].lanes?.bend).toEqual([[0, 1], [1, 2]]);
    expect(captured(s, { notes: [note(s, 4)], moves: [move(1, 0)] }, free)!.song.tracks[0].clips[0].lanes).toBeUndefined();
  });
  it('goes into the clip of the grid that the track played', () => {
    const base = song(), clip = makeClip(0, 4, []), s = putSlot(addScene(base, 'One', undefined, 'sc'), base.tracks[0].id, 'sc', clip);
    const slot = { trackId: s.tracks[0].id, clipId: clip.id, from: 0 }, out = captured(s, { notes: [note(s, 9, { run: 'song 1', bar: undefined, slot })], moves: [] }, free)!;
    expect(out.inGrid).toBe(true);
    expect(out.song.tracks[0].clips).toEqual([]);
    expect(out.song.tracks[0].slots?.sc.notes[0]).toMatchObject({ pitch: 60, start: 1 });
  });
  it('is nothing without notes, or for a track that is gone', () => {
    const s = song();
    expect(captured(s, { notes: [], moves: [] }, free)).toBeUndefined();
    expect(captured(s, { notes: [note(s, 0, { trackId: `${id}-gone` })], moves: [] }, free)).toBeUndefined();
  });
});
