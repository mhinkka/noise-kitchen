// The assistant's operations that split clips and fade recordings, and what it reads of the fades.
import { describe, expect, it } from 'vitest';
import { editSong, type EditWorld } from '../../../src/core/ai/operations';
import { describeClip } from '../../../src/core/ai/songReader';
import { makeClip, putClip, songFromPatch, type Clip } from '../../../src/core/song';
import { voicePatch } from '../../fixtures';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: [], cablePalette: [] };
const empty = songFromPatch(voicePatch()), id = empty.tracks[0].id;
const rec: Clip = { ...makeClip(4, 8), id: 'clip-rec', kind: 'audio', audio: { sample: 'smp-a', at: 0, secs: 10 } };
const song = putClip(putClip(empty, id, rec), id, { ...makeClip(16, 4), id: 'clip-notes' });

describe('the assistant’s clip operations', () => {
  it('split a clip and tell the id of the new part', () => {
    const r = editSong(song, [{ op: 'splitClip', clip: 'clip-rec', bar: 3 }], world), clips = r.song.tracks[0].clips;
    expect(clips.map(c => [c.start, c.length]).sort((a, b) => a[0] - b[0])).toEqual([[4, 4], [8, 4], [16, 4]]);
    expect(Object.values(r.made)).toEqual([clips.find(c => c.start === 8)!.id]);
    expect(r.changes[0]).toMatchObject({ clip: 'clip-rec', track: id });
    expect(() => editSong(song, [{ op: 'splitClip', clip: 'clip-rec', bar: 5 }], world)).toThrow(/from bar 2 to 4/);
  });

  it('pick takes for some bars, stack recordings, and let go of the takes that do not play', () => {
    const two = putClip(song, id, { ...rec, id: 'clip-new', audio: { sample: 'smp-b', at: 0, secs: 8 } });
    const stacked = editSong(two, [{ op: 'stackTakes', clip: 'clip-new' }], world), read = (c: Clip) => describeClip(c, stacked.song, 1);
    const [one] = stacked.song.tracks[0].clips.filter(c => c.kind === 'audio');
    expect(stacked.changes[0].text).toMatch(/^Stacked recordings on “.*” as takes$/);
    expect(read(one)).toMatchObject({ takes: 'plays take 2 of 2', takeList: ['take 1: smp-a', 'take 2: smp-b'] });
    const name = stacked.song.tracks[0].id, picked = editSong(stacked.song, [{ op: 'pickTake', track: name, take: 1, fromBar: 2, toBar: 3 }], world);
    expect(picked.song.tracks[0].clips.filter(c => c.audio).map(c => [c.start, c.length, c.audio!.sample])).toEqual([[4, 4, 'smp-a'], [8, 4, 'smp-b']]);
    expect(picked.changes[0].text).toMatch(/^Picked take 1 on “.*” from bar 2 to 3$/);
    const all = editSong(picked.song, [{ op: 'pickTake', track: name, take: 1 }], world).song, kept = editSong(all, [{ op: 'keepTake', clip: 'clip-new' }], world).song;
    expect(kept.tracks[0].clips.filter(c => c.audio).map(c => [c.length, c.audio!.sample, 'spares' in c.audio!])).toEqual([[8, 'smp-a', false]]);
    const fails = (s: typeof song, op: object, why: RegExp) => expect(() => editSong(s, [op], world)).toThrow(why);
    fails(all, { op: 'pickTake', track: name, take: 1 }, /plays there already/);
    fails(all, { op: 'pickTake', track: name, take: 3 }, /at most 2 takes/);
    fails(all, { op: 'pickTake', track: name, take: 1, fromBar: 3, toBar: 3 }, /must be after/);
    fails(song, { op: 'pickTake', track: name, take: 1 }, /no takes to choose from/);
    fails(song, { op: 'stackTakes', clip: 'clip-rec' }, /lies over no other/);
    fails(song, { op: 'keepTake', clip: 'clip-rec' }, /keeps no other/);
    fails(song, { op: 'stackTakes', clip: 'clip-notes' }, /holds notes/);
  });

  it('fade a recording, which is then read with its fades, and no clip of notes', () => {
    const r = editSong(song, [{ op: 'setFades', clip: 'clip-rec', in: 0.5, out: 2 }, { op: 'setFades', clip: 'clip-rec', in: 0 }], world);
    const clip = r.song.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(clip.audio).toEqual({ sample: 'smp-a', at: 0, secs: 10, fadeOut: 2 });
    expect(describeClip(clip, r.song)).toMatchObject({ fadesOut: '2 seconds' });
    expect(() => editSong(song, [{ op: 'setFades', clip: 'clip-notes', in: 1 }], world)).toThrow(/holds notes/);
    expect(() => editSong(song, [{ op: 'setFades', clip: 'clip-rec' }], world)).toThrow(/needs/);
  });

  it('fit a recording to the tempo, as guessed or told, and back', () => {
    const at = (ops: object[]) => editSong({ ...song, bpm: 90 }, ops, world).song;
    const clip = (s: typeof song) => s.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    const told = clip(at([{ op: 'fitTempo', clip: 'clip-rec', beats: 6 }])); // the clip holds 8 beats at 90: 5⅓ seconds
    expect(told.audio!.bpm).toBeCloseTo(67.5);
    expect(told.length).toBeCloseTo(6);
    expect(describeClip(told, { ...song, bpm: 90 })).toMatchObject({ fittedToTempo: 'played at 67.5 bpm' });
    expect(clip(at([{ op: 'fitTempo', clip: 'clip-rec' }])).length).toBeCloseTo(8);
    expect(clip(at([{ op: 'fitTempo', clip: 'clip-rec', beats: 6 }, { op: 'fitTempo', clip: 'clip-rec', own: true }]))).toEqual(rec);
    expect(() => at([{ op: 'fitTempo', clip: 'clip-rec', beats: 40 }])).toThrow(/half to double/);
    expect(() => at([{ op: 'fitTempo', clip: 'clip-notes' }])).toThrow(/no recording/);
  });
});
