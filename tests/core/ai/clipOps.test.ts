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
