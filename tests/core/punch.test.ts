// Punch-in recording: which part is recorded, where the song starts for it, and what of the track gives way.
import { describe, expect, it } from 'vitest';
import { leadInFrom, notesOut, punchRange, takesOut } from '../../src/core/punch';
import { makeClip, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { trackNotes } from '../../src/core/songPlayback';

const note = (pitch: number, start: number, length = 1): Note => ({ pitch, start, length, vel: 0.8 });
const song = (clips: Clip[], more: Partial<Song> = {}): Song => {
  const s = songFromPatch({ modules: [], cables: [] });
  return { ...s, ...more, tracks: [{ ...s.tracks[0], clips }] };
};
const heard = (s: Song) => trackNotes(s, s.tracks[0]).map(n => `${n.pitch}@${n.start}-${n.end}`).sort();
const out = (s: Song, from: number, to: number) => notesOut(s, s.tracks[0].id, { from, to });

describe('punch-in recording', () => {
  it('records the part marked for the loop, also while the loop is off', () => {
    expect(punchRange(song([], { loop: { start: 8, end: 12, off: true } }))).toEqual({ from: 8, to: 12 });
    expect(punchRange(song([]))).toBeUndefined();
  });

  it('starts two bars before the bar the part begins in, or with the song', () => {
    const s = song([]), at = (from: number, x = s) => leadInFrom(x, { from, to: from + 4 });
    expect([at(16), at(17.5), at(4), at(0)]).toEqual([8, 8, 0, 0]);
    expect(at(10, { ...s, meters: [{ beat: 8, beatsPerBar: 2 }] })).toBe(4); // a bar of 4 and one of 2
  });

  it('takes out the notes that start in the part, and ends those that sound into it', () => {
    const s = song([makeClip(4, 8, [note(60, 0, 3), note(62, 2), note(64, 3.9), note(65, 4)]), makeClip(20, 4, [note(70, 0)])]);
    expect(heard(out(s, 6, 8))).toEqual(['60@4-6', '65@8-9', '70@20-21']);
    expect(out(s, 6, 8).tracks[0].clips[1]).toBe(s.tracks[0].clips[1]);
    expect(out(s, 13, 16)).toBe(s); // nothing there to take out
  });

  it('leaves the other rounds of a repeating clip as they were', () => {
    const s = song([{ ...makeClip(0, 12, [note(60, 0), note(62, 2)]), loop: 4 }]);
    expect(heard(out(s, 4, 8))).toEqual(['60@0-1', '60@8-9', '62@10-11', '62@2-3']);
  });

  it('silences a recording in the part only, and lets it go on where it would be after it', () => {
    const take: Clip = { ...makeClip(0, 16, []), kind: 'audio', audio: { sample: 'x', secs: 8, at: 0 } };
    const s = song([take, makeClip(0, 16, [note(60, 5)])], { bpm: 120 }), [a, b, c] = takesOut(s, s.tracks[0].id, { from: 4, to: 8 }).tracks[0].clips;
    expect([[a.start, a.length], [b.start, b.length]]).toEqual([[0, 4], [8, 8]]);
    expect([a.audio!.at, b.start + b.audio!.at]).toEqual([0, 0]);
    expect(c).toBe(s.tracks[0].clips[1]);
  });
});
