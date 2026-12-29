// The rules of the recording editor, and that it cuts, trims and moves as the timeline does.
import { describe, expect, it } from 'vitest';
import { audioClip, type AudioClip } from '../../src/core/audioClips';
import { atSpeed, lengthText, paceNow, recordingsOn, recordingZooms, stillOpen, zoomToFit } from '../../src/core/recordingPieces';
import { changeInSlot, slotSong } from '../../src/core/slotSong';
import { gainOfLine, lineOfGain } from '../../src/core/takeLines';
import { makeClip, songFromPatch, putClip, type Clip, type Song } from '../../src/core/song';
import { resizeClip } from '../../src/core/timeline';
import { needsSound, waveColumns } from '../../src/core/waveColumns';

const base = songFromPatch({ modules: [], cables: [] }), id = base.tracks[0].id;
const first = audioClip(base, 4, { sample: 'smp-a', secs: 4 }), later = audioClip(base, 20, { sample: 'smp-b', secs: 2 }), notes = makeClip(0, 4);
const song: Song = { ...base, tracks: [{ ...base.tracks[0], clips: [later, notes, first] }] };

describe('what the recording editor shows', () => {
  it('is the recordings of the track, in order, without its notes', () => {
    expect(recordingsOn(song.tracks[0]).map(c => c.id)).toEqual([first.id, later.id]);
    expect(recordingsOn(undefined)).toEqual([]);
  });
  it('stays open on another recording of the track when the one opened is gone', () => {
    expect(stillOpen(song, { clip: later.id, track: id })).toBe(later.id);
    expect(stillOpen(song, { clip: 'gone', track: id })).toBe(first.id);
    // A clip of notes, or of the grid, has no others
    expect(stillOpen(song, { clip: 'gone' })).toBeNull();
    // Notes whose clip became one with another go on in that, but an ordinary clip that is gone closes
    const notes = { id: 'n', kind: 'notes' as const, start: 0, length: 8, notes: [] }, on = (c: object) => ({ ...song, tracks: [{ ...song.tracks[0], clips: [{ ...notes, ...c }] }] });
    expect(stillOpen(on({ takes: { id: 't', now: 0, others: [] } }), { clip: 'gone', track: id, at: 4 })).toBe('n');
    expect(stillOpen(on({}), { clip: 'gone', track: id, at: 4 })).toBeNull();
    expect(stillOpen({ ...song, tracks: [{ ...song.tracks[0], clips: [] }] }, { clip: first.id, track: id })).toBeNull();
  });
  it('opens so that the recording takes most of the width, and never makes a page too wide', () => {
    const zooms = recordingZooms(128);
    expect(zoomToFit(8, 1000, zooms)).toBeCloseTo(107.5);
    expect(zoomToFit(1e-3, 1000, zooms)).toBe(zooms[zooms.length - 1]);
    expect(zoomToFit(1e6, 1000, zooms)).toBe(zooms[0]);
    expect(Math.max(...recordingZooms(20_000)) * 20_000).toBeLessThanOrEqual(12e6);
    expect(recordingZooms(1e9)).toHaveLength(1);
  });
});

describe('the volume and speed of a piece', () => {
  it('puts the loudest at the top, and finds the volume of a place again', () => {
    expect([lineOfGain(4), lineOfGain(0)]).toEqual([0, 1]);
    expect(lineOfGain(1)).toBeCloseTo(0.293, 3);
    for (const g of [0.01, 0.5, 1, 2.5]) expect(gainOfLine(lineOfGain(g))).toBeCloseTo(g);
  });
  it('plays at half or double speed, from the same place and as much of the recording', () => {
    expect(paceNow(first, song)).toEqual({ pace: 'own', speed: 1 });
    const half = atSpeed(first, 'half', song), double = atSpeed(half, 'double', song);
    expect([half.start, half.length, paceNow(half, song).pace]).toEqual([first.start, first.length * 2, 'half']);
    expect([double.length, paceNow(double, song).pace]).toEqual([first.length / 2, 'double']);
    expect(paceNow({ ...first, audio: { ...first.audio!, bpm: 100 } }, { ...song, bpm: 120 })).toEqual({ pace: 'follow', speed: 1.2 });
  });
});

describe('a clip of the grid in the editor', () => {
  it('is trimmed in its place, with the same sound', () => {
    const take = audioClip(base, 0, { sample: 'smp-a', secs: 4 });
    const s: Song = { ...base, scenes: [{ id: 'sc1' }], tracks: [{ ...base.tracks[0], slots: { sc1: take } }] };
    const own = slotSong(s, take.id)!, trimmed = changeInSlot(s, take.id, x => putClip(x, own.tracks[0].id, resizeClip(take, 'start', 2)));
    const now = trimmed.tracks[0].slots!.sc1 as Clip;
    expect([now.start, now.length, (now as AudioClip).audio.at]).toEqual([0, take.length - 2, -2]);
  });
});

describe('the columns of a wave', () => {
  const each = 0.005, sound = { channels: [Float32Array.from({ length: 1000 }, (_, i) => (i === 500 ? 1 : i === 501 ? -0.5 : 0))], rate: 1000 };
  const bins = { values: Float32Array.from({ length: 400 }, (_, i) => (i === 201 ? 1 : i === 200 ? -0.5 : 0)), bins: 200, each };
  const at = (from: number, to: number, n: number) => Float64Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  it('come from the bins from afar, and from the sound itself near', () => {
    expect(needsSound(0.02, each)).toBe(false);
    expect([...waveColumns(at(0, 1, 10), bins, sound)].map((v, i) => (v ? i : -1)).filter(i => i >= 0)).toEqual([10, 11]);
    const near = waveColumns(at(0.498, 0.504, 6), bins, sound);
    expect(near[2 * 2 + 1]).toBe(1);
    expect(near[2 * 3]).toBeCloseTo(-0.5);
  });
  it('meet, so that single samples make one line', () => {
    const near = waveColumns(at(0.4995, 0.5025, 12), bins, sound);
    for (let i = 1; i < 12; i++) expect(near[2 * i] <= near[2 * i - 1] && near[2 * i + 1] >= near[2 * i - 2]).toBe(true);
  });
  it('are flat before the recording begins and after it ends', () => {
    expect([...waveColumns(at(-1, -0.5, 4), bins, sound)].every(v => v === 0)).toBe(true);
    expect([...waveColumns(at(2, 3, 4), bins, sound)].every(v => v === 0)).toBe(true);
  });
});

describe('the length of a piece', () => {
  it('is told in seconds of the song, with that of the sample where they differ', () => {
    const s: Song = { ...songFromPatch({ modules: [], cables: [] }), bpm: 120 }, whole = audioClip(s, 4, { sample: 'smp-a', secs: 6 }) as AudioClip;
    expect(lengthText(whole, s)).toBe('6.00 s');
    expect(lengthText({ ...whole, length: 5 }, s)).toBe('2.50 s (whole sample 6.00 s)');
    // From beat 6 on the song is half as fast
    expect(lengthText({ ...whole, length: 4 }, { ...s, tempos: [{ beat: 6, bpm: 60 }] })).toBe('3.00 s (whole sample 6.00 s)');
  });
});
