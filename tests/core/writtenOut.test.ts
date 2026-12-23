// Repeating clips written out: they play the same as before, and humanizing then changes every round by itself.
import { describe, expect, it } from 'vitest';
import { humanized, humanTargets, putTargets } from '../../src/core/humanize';
import { laneEvents } from '../../src/core/lanes';
import { makeClip, putClip, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { trackNotes } from '../../src/core/songPlayback';
import { writtenOut } from '../../src/core/writtenOut';
import { voicePatch } from '../fixtures';

const note = (start: number, pitch = 60, length = 0.5): Note => ({ pitch, start, length, vel: 0.7 });
const base = songFromPatch(voicePatch()), id = base.tracks[0].id;
/** Two rounds and a half of four beats, from beat 4, with a note never heard and one that rings into the next round. */
const looped: Clip = { ...makeClip(4, 10, [note(0), note(1.5, 64), note(3, 67, 4), note(5)]), id: 'clip-a', loop: 4, lanes: { bend: [[1, 2], [2, 0]], mod: [[3, 0.5]] } };
const song = putClip(base, id, looped);
const out = (s: Song) => putClip(s, id, writtenOut(s, s.tracks[0].clips[0]).clip);
const played = (s: Song) => trackNotes(s, s.tracks[0]).map(n => ({ ...n, end: +n.end.toFixed(5) })).sort((a, b) => a.start - b.start || a.pitch - b.pitch);

describe('a repeating clip written out', () => {
  it('plays the same notes and lanes, and repeats all of them when made longer', () => {
    const s = out(song), { rounds, clip } = writtenOut(song, looped);
    expect([rounds, clip.id, clip.loop, clip.notes.length]).toEqual([3, 'clip-a', 10, 8]);
    expect(played(s)).toEqual(played(song));
    for (const kind of ['bend', 'mod'] as const) {
      const heard = (x: Song) => laneEvents(x.tracks[0].clips, kind, 0, 99).filter((e, i, all) => e.value !== (all[i - 1]?.value ?? 0));
      expect(heard(s)).toEqual(heard(song));
    }
  });

  it('keeps the chords it follows, also when they change later', () => {
    const chord = (beat: number, root: number, kind: 'maj' | 'min' = 'maj') => ({ beat, root, kind });
    const followed: Song = { ...putClip(base, id, { ...looped, lanes: undefined, follow: { way: 'shape', over: [{ beat: 0, root: 0, kind: 'maj' }] } }), chords: [chord(4, 0), chord(8, 5), chord(12, 9, 'min')] };
    const s = out(followed);
    expect(new Set(played(followed).filter(n => n.start % 4 === 0).map(n => n.pitch)).size).toBe(3);
    expect(played(s)).toEqual(played(followed));
    const later = { chords: [chord(4, 0), chord(8, 7), chord(12, 9, 'min')] };
    // The same notes of the new chords; which octave is nearest depends on the chord they are written over
    const names = (x: Song) => played(x).map(n => [n.pitch % 12, n.start, n.end]);
    expect(names({ ...s, ...later })).toEqual(names({ ...followed, ...later }));
  });

  it('is left as it is when it plays once, or would become too many notes', () => {
    const once = { ...looped, id: 'clip-b', length: 4 }, many = { ...looped, id: 'clip-c', length: 40_000 };
    const s = putClip(putClip(base, id, once), id, many);
    for (const c of s.tracks[0].clips) expect(writtenOut(s, c)).toEqual({ clip: c, origin: new Map() });
  });
});

describe('humanizing a repeating clip', () => {
  it('varies every round by itself, and only the notes chosen', () => {
    const s = putClip(base, id, { ...looped, length: 16, lanes: undefined }), chosen = s.tracks[0].clips[0].notes[1];
    const targets = humanTargets(s, ['clip-a'], [chosen]), now = putTargets(s, targets, humanized(targets, { ms: 30, vel: 0.2 }, 3)).tracks[0].clips[0].notes;
    expect(targets[0]).toMatchObject({ rounds: 4 });
    expect(targets[0].notes.map(n => [n.pitch, n.start])).toEqual([[64, 1.5], [64, 5.5], [64, 9.5], [64, 13.5]]);
    expect(new Set(now.filter(n => n.pitch === 64).map(n => (n.start % 4).toFixed(5))).size).toBe(4);
    expect(now.filter(n => n.pitch !== 64).every(n => n.vel === 0.7 && Number.isInteger(n.start))).toBe(true);
  });
});
