// Rebuilding a recording as tracks: what is made of what was heard, and what is left out.
import { describe, expect, it } from 'vitest';
import type { WayHeard } from '../../src/core/analysis/musicHeard';
import { membersOf } from '../../src/core/groups';
import { makeModule } from '../../src/core/patch';
import { barsInRecording, chordsStruck, REBUILT, rebuilt, withSampleTrack, type RebuildHeard, type RebuiltPart } from '../../src/core/rebuilt';
import { makeClip, putClip, sanitizeSong, songFromPatch, trackName, type Song } from '../../src/core/song';
import type { Patch } from '../../src/core/types';

const keys: Patch = { name: 'Keys', modules: [makeModule('keys', 'k')], cables: [] }, instruments = Object.fromEntries(REBUILT.map(p => [p, keys])) as Record<RebuiltPart, Patch>;
/** Eight bars at 120, from 0.1 s on: C for two, then A minor, and so on. */
const at = Array.from({ length: 33 }, (_, i) => 0.1 + i * 0.5);
const way: WayHeard = { beat: { bpm: 120, at, perBar: 4, first: 0, drift: 0, score: 1 }, harmony: { chords: [0, 8, 16, 24].map((beat, i) => ({ root: i % 2 ? 9 : 0, kind: i % 2 ? 'min' : 'maj', at: at[beat], beat, sure: 1 })), keys: [], sure: true } };
const note = (beat: number, pitch: number) => ({ at: at[beat], secs: 0.4, pitch, vel: 0.8 }), sure = { there: true, sure: true, about: '' };
const heard: RebuildHeard = {
  way, rhythm: [0, 2], form: [{ beat: 0, like: 0 }, { beat: 16, like: 1 }, { beat: 24, like: 0 }],
  drums: { notes: [note(0, 36), note(4, 36)], drums: true }, bass: { notes: [note(0, 36), note(8, 33)] }, lead: { notes: [] }, found: { drums: sure, bass: sure, chords: sure, lead: { there: false, sure: false, about: '' } },
};
const empty = songFromPatch({ modules: [], cables: [] }), { song, clipId } = withSampleTrack(empty, { sample: 'smp-a', secs: 16.5 }, 'Tune', []);
const make = (s: Song = song, more: object = {}, h = heard) => rebuilt(s, clipId, h, { parts: REBUILT, sections: true, instruments, palette: ['#111111', '#222222'], ...more })!;

describe('rebuilding a recording as tracks', () => {
  it('makes a track of each part there is, in a group under the recording, which is muted then', () => {
    const { song: s, group, made } = make();
    expect(s.tracks.map(trackName)).toEqual(['Tune', 'Rebuilt', 'Drums', 'Bass', 'Chords']);
    expect(membersOf(s, group!).map(t => t.id)).toEqual(made.map(m => m.track));
    expect(s.tracks[0].mute).toBe(true);
    expect(s.bpm).toBe(120);
    expect(sanitizeSong(s)!.tracks.map(t => t.group)).toEqual(s.tracks.map(t => t.group));
    const beats = (i: number) => { const [c] = s.tracks[i].clips; return c.notes.map(n => c.start + n.start); };
    expect(beats(2).map(b => b % 4)).toEqual([0, 0]);
    expect(beats(3)[1] - beats(3)[0]).toBe(8);
  });
  it('writes only the parts asked for, and no chord row without the chords', () => {
    const { song: s } = make(song, { parts: ['bass'], sections: false });
    expect(s.tracks.map(trackName)).toEqual(['Tune', 'Rebuilt', 'Bass']);
    expect(s).not.toHaveProperty('chords');
    expect(s).not.toHaveProperty('sections');
    expect(make(song, { parts: [] }).group).toBeUndefined();
  });
  it('strikes the chords of the row in the rhythm heard, and follows the row', () => {
    const { song: s } = make(), [c] = s.tracks[4].clips, struck = [...new Set(c.notes.map(n => n.start))];
    expect(struck).toEqual(Array.from({ length: 17 }, (_, i) => i * 2)); // the recording goes on a little after the last bar
    expect(c.follow?.way).toBe('shape');
    expect([...new Set(chordsStruck(s, 0, 40, [])!.notes.map(n => n.start))]).toEqual([0, 8, 16, 24]);
  });
  it('names the same letter where the music comes back, and leaves sections there are', () => {
    expect(make().song.sections).toEqual([{ name: 'Part A', length: 16 }, { name: 'Part B', length: 8 }, { name: 'Part A 2', length: expect.any(Number) }]);
    const own = [{ name: 'Verse', length: 8 }];
    expect(make({ ...song, sections: own }).song.sections).toEqual(own);
  });
  it('leaves the recording heard where its track plays more, and keeps to the group it is in', () => {
    const more = putClip(song, song.tracks[0].id, makeClip(200, 4, [{ pitch: 60, start: 0, length: 1, vel: 1 }]));
    expect(make(more).muted).toBe(false);
    const grouped: Song = { ...song, tracks: [{ ...songFromPatch(keys).tracks[0], id: 'g', isGroup: true }, { ...song.tracks[0], group: 'g' }] }, done = make(grouped);
    expect(done.group).toBe('g');
    expect(done.song.tracks.filter(t => t.isGroup)).toHaveLength(1);
    expect(membersOf(done.song, 'g').map(trackName)).toEqual(['Tune', 'Drums', 'Bass', 'Chords']);
  });
  it('puts a stored sample after what the song has', () => {
    const full = putClip(songFromPatch(keys), songFromPatch(keys).tracks[0].id, makeClip(0, 7, [])), s = { ...full, tracks: [{ ...full.tracks[0], clips: [makeClip(0, 7, [])] }] };
    const put = withSampleTrack(s, { sample: 'smp-a', secs: 4 }, 'Tune', ['#111111']);
    expect(put.song.tracks[1].clips[0]).toMatchObject({ id: put.clipId, start: 8 });
    expect(song.tracks).toHaveLength(1);
  });
  it('tells where bars lie in the recording', () => {
    const told = barsInRecording(make().song, clipId, 4).map(t => t.match(/at ([\d.]+) s/)![1]).map(Number);
    expect(told.length).toBeGreaterThanOrEqual(2);
    expect(told[1] - told[0]).toBeCloseTo(8, 1);
  });
});
