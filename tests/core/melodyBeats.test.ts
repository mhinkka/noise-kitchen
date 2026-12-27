// Putting a melody on the beats as its singer keeps them, and over the recording it comes from; and the assistant's operation that writes it.
import { describe, expect, it } from 'vitest';
import type { MelodyNote } from '../../src/core/analysis/melody';
import { audioClip } from '../../src/core/audioClips';
import { withBpm } from '../../src/core/audioTime';
import { editSong, type EditWorld } from '../../src/core/ai/operations';
import { clipOverRecording, melodyNotes, melodyTempo } from '../../src/core/melodyBeats';
import { withHeardTrack } from '../../src/core/heardTrack';
import { putClip, songFromPatch, type Song } from '../../src/core/song';

/** Pitches with their lengths in beats. */
const TUNE: [number, number][] = [[60, 1], [60, 0.5], [62, 0.5], [64, 1], [60, 1], [67, 0.75], [65, 0.25], [64, 0.5], [62, 0.5], [60, 2], [64, 1], [64, 0.5], [65, 0.5], [67, 1], [65, 1], [62, 1], [60, 2]];
/** Sung at a tempo that drifts by some share, each note a little early or late. */
function sung(tune: readonly [number, number][], bpm: number, drift = 0, loose = 0): MelodyNote[] {
  let at = 0.3, seed = 5;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  return tune.map(([pitch, beats], i) => {
    const secs = (beats * 60) / bpm * (1 + drift * Math.sin((i / tune.length) * 6)), n = { at: at + chance() * loose, secs: secs * 0.9, pitch, sung: pitch, vel: 0.8, sure: true };
    at += secs;
    return n;
  });
}
const placed = (tune: readonly [number, number][]) => { let at = 0; return tune.map(([pitch, beats]) => { const p = [pitch, at]; at += beats; return p; }); };

describe('the beats of a melody', () => {
  it('are found though the singer drifts and is loose, from slow to fast', () => {
    for (const bpm of [70, 96, 114, 150]) for (const [drift, loose] of [[0, 0], [0.08, 0.02]]) {
      expect(melodyNotes(sung(TUNE, bpm, drift, loose), { bpm, grid: 0.25 }).map(n => [n.pitch, n.start]), `${bpm} bpm, drift ${drift}`).toEqual(placed(TUNE));
    }
  });
  it('give the tempo, or half or double of it', () => {
    for (const bpm of [70, 84, 96, 114, 128, 150]) {
      const ratio = melodyTempo(sung(TUNE, bpm, 0.03, 0.01)) / bpm;
      expect(Math.min(...[0.5, 1, 2].map(x => Math.abs(ratio / x - 1))), `${bpm} bpm`).toBeLessThan(0.04);
    }
  });
  it('start later in the first beat for an upbeat, and may be thirds', () => {
    const upbeat: [number, number][] = [[55, 0.5], ...TUNE];
    expect(melodyNotes(sung(upbeat, 100), { bpm: 100, grid: 0.25 })[0].start).toBe(0.5);
    const third = 1 / 3, notes = melodyNotes(sung([[60, 1], [62, third], [64, third], [65, third], [67, 1], [65, 2 * third], [64, third], [60, 1]], 100), { bpm: 100, grid: third });
    expect(notes[2].start).toBeCloseTo(4 / 3, 5);
    expect(notes[7].start).toBeCloseTo(4, 5);
  });
  it('close small breaths, never overlap, and leave the timing alone without a grid', () => {
    const notes = melodyNotes(sung(TUNE, 96), { bpm: 96, grid: 0.25 });
    expect(notes[0].length).toBe(1);
    notes.slice(1).forEach((n, i) => expect(notes[i].start + notes[i].length).toBeLessThanOrEqual(n.start + 1e-6));
    expect(melodyNotes([{ at: 1, secs: 0.3, pitch: 60, sung: 60, vel: 1, sure: true }, { at: 1.31, secs: 0.3, pitch: 62, sung: 62, vel: 1, sure: true }], { bpm: 60, grid: 0, up: -12 }))
      .toEqual([{ pitch: 48, start: 0, length: 0.3, vel: 1 }, { pitch: 50, start: 0.31, length: 0.3, vel: 1 }]);
  });
});

const melody = { notes: sung([[60, 1], [62, 1], [64, 1], [65, 1], [67, 2]], 120), tuning: 0, slides: 0, heard: 4 };

describe('notes over their recording', () => {
  const s: Song = { ...songFromPatch({ modules: [], cables: [] }), bpm: 60 };
  it('lie where they are heard, also in a clip that is trimmed, or fitted to the tempo', () => {
    const c = audioClip(s, 8, { sample: 'smp-1', secs: 4 }), at = (x = c) => clipOverRecording(x, melody, s)?.notes.map(n => n.start);
    expect(at()).toEqual([0.3, 0.8, 1.3, 1.8, 2.3]);
    expect(at({ ...c, start: 9, length: 1, audio: { ...c.audio!, at: -1 } })).toEqual([0.3, 0.8]);
    expect(at(withBpm(c, 120, s))).toEqual([0.6, 1.6, 2.6, 3.6, 4.6]);
    expect(clipOverRecording({ ...c, length: 0.2 }, melody, s)).toBeUndefined();
  });
  it('go exactly on the sixteenths of a song made to fit the recording, and drums stay the drums they are', () => {
    const c = audioClip(s, 8, { sample: 'smp-1', secs: 4 }), note = (at: number) => ({ at, secs: 0.24, pitch: 36, vel: 1 }), low = { ...c, audio: { ...c.audio!, semis: 5 } };
    const written = (times: number[], drums = true) => clipOverRecording(low, { notes: times.map(note), drums }, s)!.notes;
    expect(written([0.01, 0.51, 1.24, 2.02]).map(n => n.start)).toEqual([0, 0.5, 1.25, 2]);
    expect(written([0.01, 0.51, 1.24, 1.66, 2.02]).map(n => n.start)).toEqual([0, 0.5, 1.25, 1.66, 2]);
    expect(written([0.1, 0.6, 1.1]).map(n => n.start)).toEqual([0.1, 0.6, 1.1]);
    expect(written([0]).concat(written([0], false)).map(n => n.pitch)).toEqual([36, 41]);
  });
  it('go on a new track right below it', () => {
    const c = audioClip(s, 0, { sample: 'smp-1', secs: 4 }), two = { ...s, tracks: [...putClip(s, s.tracks[0].id, c).tracks, { ...s.tracks[0], id: 'other' }] };
    const made = withHeardTrack(two, c.id, melody, 'Melody of Hum', { modules: [], cables: [] }, ['#111111'])!;
    expect(made.song.tracks.map(t => t.id)).toEqual([s.tracks[0].id, made.track, 'other']);
    expect(made.song.tracks[1]).toMatchObject({ name: 'Melody of Hum', clips: [{ id: made.clip, start: 0 }] });
    expect(withHeardTrack(s, 'gone', melody, '', { modules: [], cables: [] }, [])).toBeUndefined();
  });
});

describe('addMelody', () => {
  const s = songFromPatch({ modules: [], cables: [] }), id = s.tracks[0].id;
  const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: k => (k === 'Hum' || k === 'Kick' ? { id: k, name: k } : undefined), melody: k => (k === 'Hum' ? melody : undefined), trackPalette: [], cablePalette: [] };
  const run = (o: object) => editSong(s, [{ op: 'addMelody', track: id, sample: 'Hum', bar: 1, ...o }], world);
  it('writes whole bars with the melody from a bar, or from inside one', () => {
    const r = run({ bar: 2, bpm: 120 }), [clip] = r.song.tracks[0].clips;
    expect(clip).toMatchObject({ start: 4, length: 8 });
    expect(clip.notes.map(n => [n.pitch, n.start])).toEqual([[60, 0], [62, 1], [64, 2], [65, 3], [67, 4]]);
    expect(Object.values(r.made)).toEqual([clip.id]);
    expect(run({ bar: 1.5, bpm: 120, transpose: 12 }).song.tracks[0].clips[0].notes[0]).toMatchObject({ pitch: 72, start: 2 });
  });
  it('takes a part of it, and says what is wrong', () => {
    expect(run({ bpm: 120, from: 1.2, to: 2 }).song.tracks[0].clips[0].notes.map(n => n.pitch)).toEqual([64, 65]);
    expect(() => run({ sample: 'Kick' })).toThrow('analyze_sound');
    expect(() => run({ sample: 'None' })).toThrow('no sample');
    expect(() => run({ from: 50 })).toThrow('No note');
    expect(() => run({ snap: 0.01 })).toThrow('snap');
    expect(() => run({ transpose: 0.5 })).toThrow('semitones');
  });
});
