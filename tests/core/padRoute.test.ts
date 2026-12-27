import { describe, expect, it } from 'vitest';
import { padTrack } from '../../src/core/padRoute';
import { makeModule } from '../../src/core/patch';
import { sanitizeSong, type Song } from '../../src/core/song';
import type { ModType } from '../../src/core/types';

/** A song with a track for each list of modules, called t0, t1 and so on. */
const song = (...tracks: ModType[][]): Song => {
  const s = sanitizeSong({ bpm: 120, beatsPerBar: 4, tracks: tracks.map((types, i) => ({ id: `t${i}`, instrument: { modules: types.map(t => makeModule(t)), cables: [] } })) })!;
  return { ...s, tracks: s.tracks.map((t, i) => ({ ...t, id: `t${i}` })) };
};

describe('the track the pads play', () => {
  it('is the first with a drum kit, or the one on show if it has one', () => {
    const s = song(['keys'], ['kit'], ['kit']);
    expect([padTrack(s, 't0'), padTrack(s, 't2')]).toEqual(['t1', 't2']);
  });
  it('may be drums without a KIT, as the sounds cut out of a recording are', () => {
    const s = song(['keys'], ['keys']), tracks = s.tracks.map((t, i) => (i ? { ...t, instrument: { ...t.instrument, gm: 'drums' as const } } : t));
    expect(padTrack({ ...s, tracks }, 't0')).toBe('t1');
  });
  it('is none without a drum kit, or when its track is off', () => {
    expect(padTrack(song(['keys'], ['keys']), 't0')).toBeUndefined();
    const s = song(['keys'], ['kit']);
    expect(padTrack({ ...s, tracks: s.tracks.map(t => ({ ...t, off: t.id === 't1' })) }, 't0')).toBeUndefined();
  });
  it('is not one in a group that is off', () => {
    const s = song(['return'], ['kit'], ['kit']), tracks = s.tracks.map((t, i) => (i === 0 ? { ...t, isGroup: true as const, off: true } : i === 1 ? { ...t, group: 't0' } : t));
    expect(padTrack({ ...s, tracks }, 't1')).toBe('t2');
  });
  it('is none when the instrument on show listens to the pads itself', () => {
    const s = song(['midicv'], ['kit']);
    expect(padTrack(s, 't0')).toBe('t1');
    s.tracks[0].instrument.modules[0].params.ch = 10;
    expect(padTrack(s, 't0')).toBeUndefined();
  });
});
