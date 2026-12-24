// The key of a song: which notes belong to it, their names, moving along it, finding it, and moving the whole song to another.
import { describe, expect, it } from 'vitest';
import { fitNotes, shiftNotesInKey } from '../../src/core/notes';
import { parseKey, inKey, keyName, keyOfSignature, likelyKeys, moveInKey, nearestInKey, pitchName, sanitizeKey, SCALE_IDS, signatureOf, stepsBetween, type SongKey } from '../../src/core/scales';
import { addTrack, makeClip, putClip, sanitizeSong, songFromPatch, type Note, type Song } from '../../src/core/song';
import { likelySongKeys, setSongKey, transposeRange, transposeSong } from '../../src/core/songKey';
import { compactSong, expandSong } from '../../src/core/songShare';
import { notesStarting, playsDrums } from '../../src/core/songPlayback';
import { PRESETS } from '../../src/presets';
import { EXAMPLE_SONGS } from '../../src/songs';
import { voicePatch } from '../fixtures';

const C: SongKey = { root: 0, scale: 'major' }, F: SongKey = { root: 5, scale: 'major' }, Am: SongKey = { root: 9, scale: 'minor' };
const note = (pitch: number, start = 0): Note => ({ pitch, start, length: 1, vel: 0.8 });
const kit = () => PRESETS.find(p => p.name === 'GM drum kit')!.patch;
/** A song of one track with these pitches, one to a beat, and a drum track with one kick. */
const songOf = (...pitches: number[]): Song => {
  const s = addTrack(songFromPatch(voicePatch()), kit());
  return putClip(putClip(s, s.tracks[0].id, makeClip(0, 8, pitches.map((p, i) => note(p, i)))), s.tracks[1].id, makeClip(0, 8, [note(36)]));
};
const pitches = (s: Song, track = 0) => s.tracks[track].clips[0].notes.map(n => n.pitch);

describe('names', () => {
  it('are written with the sharps or flats of the key', () => {
    expect(pitchName(70, F)).toBe('B♭4');
    expect(pitchName(70)).toBe('A♯4');
    expect(keyName({ root: 10, scale: 'major' })).toBe('B♭ major');
    expect(keyName({ root: 1, scale: 'minor' })).toBe('C♯ minor');
    expect(pitchName(66, { root: 7, scale: 'harmonic' })).toBe('F♯4');
    expect(pitchName(63, { root: 7, scale: 'harmonic' })).toBe('E♭4');
  });
  it('come and go through the signature of a MIDI file', () => {
    for (let root = 0; root < 12; root++) for (const scale of ['major', 'minor'] as const) expect(keyOfSignature(signatureOf({ root, scale }))).toEqual({ root, scale });
    expect(signatureOf({ root: 2, scale: 'dorian' })).toEqual({ sharps: 0, minor: true });
    expect(keyOfSignature({ sharps: -7, minor: false })).toEqual({ root: 11, scale: 'major' });
  });
});

describe('notes of a key', () => {
  it('are found, and the nearest to one outside it, the lower first', () => {
    expect([60, 61, 62].map(p => inKey(C, p))).toEqual([true, false, true]);
    expect([61, 60, 127, 0].map(p => nearestInKey(C, p))).toEqual([60, 60, 127, 0]);
    expect(nearestInKey({ root: 1, scale: 'major' }, 127)).toBe(126);
  });
  it('move along it, over octaves, and back again', () => {
    expect([0, 1, 2, 7, -1].map(n => moveInKey(C, 60, n))).toEqual([60, 62, 64, 72, 59]);
    expect(moveInKey(C, 61, 1)).toBe(63); // a sharpened C becomes a sharpened D
    for (const scale of SCALE_IDS) for (let p = 24; p < 100; p++) {
      const key = { root: 9, scale }, up = moveInKey(key, p, 3);
      if (inKey(key, p)) { expect(inKey(key, up)).toBe(true); expect(stepsBetween(key, p, up)).toBe(3); expect(moveInKey(key, up, -3)).toBe(p); }
    }
  });
  it('keep a chord in the key when moved, and stop at the highest pitch together', () => {
    expect(shiftNotesInKey([note(60), note(64), note(67)], 0, 1, () => C).map(n => n.pitch)).toEqual([62, 65, 69]);
    expect(shiftNotesInKey([note(124), note(120)], 0, 5, () => C).map(n => n.pitch)).toEqual([127, 124]);
    expect(fitNotes([note(61), note(64)], () => C).map(n => n.pitch)).toEqual([60, 64]);
  });
});

describe('the likeliest key', () => {
  it('is found from the notes', () => {
    expect(likelyKeys([])).toEqual([]);
    expect(likelyKeys([60, 62, 64, 65, 67, 69, 71, 72, 67, 64, 60].map(p => note(p)))[0]).toEqual(C);
    expect(likelyKeys([57, 60, 64, 69, 59, 62, 65, 56, 57].map(p => note(p)))[0]).toEqual(Am);
  });
  it('is that of well-known pieces, drums left out', () => {
    const of = (name: string) => likelySongKeys(EXAMPLE_SONGS.find(s => s.name.includes(name))!.make()).map(keyName);
    expect(of('Canon in D')[0]).toBe('D major');
    expect(of('Prelude in C')).toContain('C major');
  });
});

describe('a song with a key', () => {
  it('keeps it in storage and links, and drops a broken one', () => {
    const s = setSongKey(songOf(60), F);
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.key).toEqual(F);
    expect(expandSong(compactSong(s))!.key).toEqual(F);
    for (const bad of [null, { root: 12, scale: 'major' }, { root: 0.5, scale: 'major' }, { root: 0, scale: 'toString' }]) expect(sanitizeKey(bad)).toBeUndefined();
    expect('key' in setSongKey(s)).toBe(false);
  });
  it('plays the same notes as without', () => {
    const s = songOf(60, 61);
    expect(notesStarting(setSongKey(s, F).tracks[0].clips, 0, 8)).toEqual(notesStarting(s.tracks[0].clips, 0, 8));
  });
  it('is transposed with its key, but not its drums', () => {
    const s = transposeSong(setSongKey(songOf(57, 60, 64), Am), 3);
    expect(pitches(s)).toEqual([60, 63, 67]);
    expect(pitches(s, 1)).toEqual([36]);
    expect(keyName(s.key!)).toBe('C minor');
    expect(transposeSong(s, 0)).toBe(s);
  });
  it('moves no further than its notes can, all together, and an octave at most', () => {
    const s = songOf(3, 60, 120);
    expect(transposeRange(s)).toEqual({ down: -3, up: 7 });
    expect(pitches(transposeSong(s, 12))).toEqual([10, 67, 127]);
    expect(transposeRange(songOf(60))).toEqual({ down: -12, up: 12 });
  });
  it('knows a drum kit by its program or its KIT', () => {
    const { gm: _gm, ...bare } = kit();
    expect([kit(), bare, voicePatch()].map(playsDrums)).toEqual([true, true, false]);
  });
});

describe('names of keys', () => {
  it('are read back as they are written, with # and b too', () => {
    for (const scale of SCALE_IDS) for (let root = 0; root < 12; root++) expect(parseKey(keyName({ root, scale }))).toEqual({ root, scale });
    expect(parseKey('eb Minor')).toEqual({ root: 3, scale: 'minor' });
    expect(parseKey('A')).toBeUndefined();
    expect(parseKey('A phrygian')).toBeUndefined();
  });
});
