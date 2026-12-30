// Where recorded notes land in the song.
import { describe, expect, it } from 'vitest';
import { voicePatch } from '../fixtures';
import { quantizeBeat, recordedSnap, recordLane, recordNote } from '../../src/core/recording';
import { makeClip, putClip, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';

const note = (start: number, length = 0.5): Note => ({ pitch: 60, start, length, vel: 0.8 });

describe('quantizeBeat', () => {
  it('goes to the nearest line, and nowhere without a grid', () => {
    expect([quantizeBeat(0.9, 1), quantizeBeat(0.3, 0.5), quantizeBeat(0.3, 0)]).toEqual([1, 0.5, 0.3]);
  });
  it('takes a note just ahead of the end of the loop to its start', () => {
    const loop = { start: 4, end: 8 };
    expect([quantizeBeat(7.9, 1, loop), quantizeBeat(7.2, 1, loop), quantizeBeat(8.9, 1, loop)]).toEqual([4, 7, 9]);
  });
});

describe('recordedSnap', () => {
  it('is that of the drum editor while it is open and snaps, and else the setting for recording', () => {
    expect([recordedSnap('off', 'quarter'), recordedSnap('beat', 'quarter')]).toEqual(['quarter', 'quarter']);
    expect([recordedSnap('beat', 'off'), recordedSnap('beat'), recordedSnap('off')]).toEqual(['beat', 'beat', 'off']);
  });
});

describe('recordNote', () => {
  const base = songFromPatch(voicePatch()), id = base.tracks[0].id;
  const withClips = (...clips: Clip[]) => clips.reduce((s, c) => putClip(s, id, c), base);
  /** Records notes as one take, and tells each clip's place and the starts of its notes. */
  const record = (s: Song, ...notes: Note[]) => {
    const own: string[] = [];
    const out = notes.reduce((x, n, i) => { const next = recordNote(x, id, n, [...own], `new${i}`); own.push(`new${i}`); return next; }, s);
    return out.tracks[0].clips.map(c => [c.start, c.length, c.notes.map(n => n.start)]);
  };

  it('makes a clip of whole bars, and makes it longer as the take goes on', () => {
    expect(record(base, note(5))).toEqual([[4, 4, [1]]]);
    expect(record(base, note(5), note(6.5), note(13))).toEqual([[4, 12, [1, 2.5, 9]]]);
    expect(record(base, note(3, 2))).toEqual([[0, 8, [3]]]);
    expect(record(base, note(3, 1.0001))).toEqual([[0, 4, [3]]]);
  });

  it('adds to the clip that is there, without changing its length', () => {
    expect(record(withClips(makeClip(2, 3, [note(0)])), note(4, 4))).toEqual([[2, 3, [0, 2]]]);
  });

  it('adds to the round a repeating clip plays then', () => {
    expect(record(withClips({ ...makeClip(4, 8), loop: 2 }), note(9.5))).toEqual([[4, 8, [1.5]]]);
  });

  it('stays between the clips around it', () => {
    expect(record(withClips(makeClip(0, 5), makeClip(7, 1)), note(6, 3))).toEqual([[0, 5, []], [7, 1, []], [5, 2, [1]]]);
    // A clip in the way is not passed: the take goes on in it, and after it in a new clip
    expect(record(withClips(makeClip(4, 4)), note(1), note(5), note(9))).toEqual([[4, 4, [1]], [0, 4, [1]], [8, 4, [1]]]);
  });

  it('goes into the clip asked for, also under another, and else where it would', () => {
    const a = makeClip(0, 4), b = makeClip(0, 4), s = withClips(a, b);
    const at = (into?: string) => recordNote(s, id, note(1), [], 'x', into).tracks[0].clips.map(c => c.notes.length);
    expect([at(a.id), at(b.id), at(), at('gone')]).toEqual([[1, 0], [0, 1], [0, 1], [0, 1]]);
  });

  it('does nothing without its track', () => expect(recordNote(base, 'gone', note(0), [], 'x')).toBe(base));
});

describe('recordLane', () => {
  const base = songFromPatch(voicePatch()), id = base.tracks[0].id;
  const bends = (s: Song) => s.tracks[0].clips.map(c => [c.start, c.lanes?.bend ?? []]);

  it('makes the clip a note would go into, and the note joins it', () => {
    const s = recordLane(base, id, 'bend', 4.9, [[5, 1], [5.5, 2]], [], 'c1');
    expect(bends(s)).toEqual([[4, [[1, 1], [1.5, 2]]]]);
    const after = recordNote(s, id, note(5), ['c1'], 'c2');
    expect(after.tracks[0].clips.map(c => [c.id, c.notes.length])).toEqual([['c1', 1]]);
  });

  it('writes over what the lane held while the wheel moved, and keeps the rest', () => {
    const clip = { ...makeClip(0, 8, [note(0)]), lanes: { bend: [[1, 5], [2, 6], [3, 7], [6, 8]] as [number, number][] } };
    const s = recordLane(putClip(base, id, clip), id, 'bend', 1.5, [[2.5, 0], [4, 1]], [], 'x');
    expect(bends(s)).toEqual([[0, [[1, 5], [2.5, 0], [4, 1], [6, 8]]]]);
  });

  it('leaves recordings alone', () => {
    const audio: Clip = { id: 'a', kind: 'audio', start: 0, length: 8, notes: [], audio: { sample: 'smp-1', at: 0, secs: 8 } };
    const s = recordLane(putClip(base, id, audio), id, 'mod', 0.9, [[1, 0.5]], [], 'c1');
    expect(s.tracks[0].clips.map(c => [c.id, c.lanes?.mod])).toEqual([['a', undefined], ['c1', [[1, 0.5]]]]);
  });
});
