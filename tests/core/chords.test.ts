// Chords: their names and notes, those of a key, and placing them along a song.
import { describe, expect, it } from 'vitest';
import { chordAt, CHORD_KINDS, chordName, chordPitches, chordRowText, chordsOfKey, makeChord, parseChord, plainChordName, progressionIn, PROGRESSIONS, sanitizeChords, transposeChord } from '../../src/core/chords';
import { canPlayChords, chordPlace, chordSpans, chordTrackOf, clipOfChords, putChord, putChords, removeChord, shiftChord } from '../../src/core/chordTrack';
import { inKey, SCALE_IDS, type SongKey } from '../../src/core/scales';
import { addTrack, makeClip, putClip, sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { setSongKey, transposeSong } from '../../src/core/songKey';
import { compactSong, expandSong } from '../../src/core/songShare';
import { notesStarting, playsSeveral } from '../../src/core/songPlayback';
import { timelineBeats } from '../../src/core/timeline';
import { PRESETS } from '../../src/presets';
import { voicePatch } from '../fixtures';

const C: SongKey = { root: 0, scale: 'major' }, F: SongKey = { root: 5, scale: 'major' }, Am: SongKey = { root: 9, scale: 'minor' };
const Amin = makeChord(9, 'min'), Fmaj = makeChord(5, 'maj'), Gmaj = makeChord(7, 'maj'), none = makeChord(0, 'none');
const song = (): Song => songFromPatch(voicePatch());
const kit = () => PRESETS.find(p => p.name === 'GM drum kit')!.patch;
/** The chords of a song as text: beat and name. */
const of = (s: Song) => (s.chords ?? []).map(c => `${c.beat}:${chordName(c)}`);

describe('chords', () => {
  it('have names, written as the key is, which are read back', () => {
    expect([chordName(makeChord(10, 'm7'), F), chordName(makeChord(10, 'm7')), chordName(makeChord(0, 'maj', 4)), plainChordName(makeChord(10, 'm7b5'), F)]).toEqual(['B♭m7', 'A♯m7', 'C/E', 'Bbm7b5']);
    for (const kind of CHORD_KINDS) for (let root = 0; root < 12; root++) for (const key of [C, F]) {
      const c = makeChord(root, kind, (root + 7) % 12);
      expect(parseChord(chordName(c, key))).toEqual(c);
      expect(parseChord(plainChordName(c, key))).toEqual(c);
    }
    expect(parseChord(chordName(none))).toEqual(none);
    expect(['Verse', 'Am la', 'H', '', 'a', 'Day'].map(parseChord)).toEqual(Array(6).fill(undefined));
  });
  it('have no bass where it is the root', () => { expect(makeChord(0, 'maj', 0)).toEqual({ root: 0, kind: 'maj' }); });
  it('are played with their bass below, the rest in one octave, and every note of them there', () => {
    expect(chordPitches(makeChord(0, 'maj'))).toEqual([48, 55, 60, 64]);
    expect(chordPitches(makeChord(0, 'maj', 4))).toEqual([52, 55, 60, 64]);
    expect(chordPitches(makeChord(0, '7'))).toEqual([48, 55, 58, 64]);
    expect(chordPitches(none)).toEqual([]);
    for (const kind of CHORD_KINDS) for (let root = 0; root < 12; root++) {
      const p = chordPitches(makeChord(root, kind));
      expect(p[0] % 12).toBe(root);
      expect(p).toEqual([...new Set(p)].sort((a, b) => a - b));
      expect(p).toHaveLength(4);
      expect(p[p.length - 1]).toBeLessThan(67);
    }
  });
  it('move by semitones with their bass', () => { expect(transposeChord(makeChord(11, 'min', 2), 3)).toEqual(makeChord(2, 'min', 5)); });
});

describe('the chords of a key', () => {
  it('are the seven triads of its notes', () => {
    expect(chordsOfKey(C).map(c => chordName(c))).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(chordsOfKey(Am).map(c => chordName(c))).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
    expect(chordsOfKey({ root: 9, scale: 'harmonic' }).map(c => chordName(c))).toEqual(['Am', 'Bdim', 'Caug', 'Dm', 'E', 'F', 'G♯dim']);
    expect(chordsOfKey({ root: 9, scale: 'blues' })).toEqual(chordsOfKey(Am));
  });
  it('have no note outside it, in every scale of seven notes', () => {
    for (const scale of SCALE_IDS) if (!/penta|blues/.test(scale)) for (let root = 0; root < 12; root++) for (const c of chordsOfKey({ root, scale })) for (const p of chordPitches(c)) expect(inKey({ root, scale }, p)).toBe(true);
  });
  it('make progressions, each a row that can be read', () => {
    expect(new Set(PROGRESSIONS.map(p => p.id)).size).toBe(PROGRESSIONS.length);
    const row = (id: string, key: SongKey) => chordRowText(progressionIn(PROGRESSIONS.find(p => p.id === id)!, key), key);
    expect(row('dark', Am)).toBe('Am – F – C – G');
    expect(row('blues', C)).toBe('C7 ×4 – F7 ×2 – C7 ×2 – G7 – F7 – C7 – G7');
  });
});

describe('the chords of a song', () => {
  it('are put in order, replaced, moved and removed', () => {
    const s = putChord(putChord(song(), 8, Fmaj), 0, Amin);
    expect(of(s)).toEqual(['0:Am', '8:F']);
    expect(of(putChord(s, 8, Gmaj))).toEqual(['0:Am', '8:G']);
    expect(of(shiftChord(s, 8, 4))).toEqual(['0:Am', '4:F']);
    expect(of(shiftChord(s, 8, 0))).toEqual(['0:F']);
    expect(shiftChord(s, 3, 4)).toBe(s);
    expect(removeChord(s, 5)).toBe(s);
    expect(removeChord(removeChord(s, 0), 8)).not.toHaveProperty('chords');
    expect('bass' in putChord(putChord(song(), 0, makeChord(0, 'maj', 4)), 0, Fmaj).chords![0]).toBe(false);
  });
  it('last until the next, and the last one to the end of the song or its bar', () => {
    const s = putChord(putChord(song(), 2, Amin), 5, Fmaj);
    expect([1, 2, 4.9, 5, 99].map(b => chordAt(s.chords, b)?.root)).toEqual([undefined, 9, 9, 5, 5]);
    expect(chordSpans(s).map(c => [c.beat, c.end])).toEqual([[2, 5], [5, 8]]);
    expect(chordSpans(putClip(s, s.tracks[0].id, makeClip(0, 15))).map(c => c.end)).toEqual([5, 16]);
  });
  it('are found by a press on their first bar, while one further on means a new chord', () => {
    const s = putChord(putChord(song(), 2, Amin), 16, Fmaj);
    expect([0, 1.5, 3, 5, 13, 17].map(b => chordPlace(s, b))).toEqual([0, 0, 2, 4, 12, 16]);
  });
  it('can come as a row, once or to the end of the song, in place of those there', () => {
    const s = putChord(putChord(putClip(song(), '', makeClip(0, 1)), 4, Gmaj), 20, Gmaj), long = putClip(s, s.tracks[0].id, makeClip(0, 22));
    expect(of(putChords(s, 0, [Amin, Fmaj]))).toEqual(['0:Am', '4:F', '20:G']);
    expect(of(putChords(long, 4, [Amin, Fmaj], true))).toEqual(['4:Am', '8:F', '12:Am', '16:F', '20:Am']);
    expect(of(putChords(s, 0, [Amin, Fmaj, Amin], true))).toEqual(['0:Am', '4:F', '8:Am', '20:G']);
  });
  it('become a clip of held notes, silent where there is no chord', () => {
    const s = putChord(putChord(putChord(song(), 4, Amin), 8, none), 10, Fmaj), c = clipOfChords(s)!;
    expect([c.start, c.length]).toEqual([4, 8]);
    expect(c.notes.filter(n => n.start === 0).map(n => [n.pitch, n.length])).toEqual(chordPitches(Amin).map(p => [p, 4]));
    expect([...new Set(c.notes.map(n => n.start))]).toEqual([0, 6]);
    expect(clipOfChords(song())).toBeUndefined();
    expect(clipOfChords(putChord(song(), 0, none))).toBeUndefined();
  });
  it('prefer a track that sounds several notes at once', () => {
    const poly = PRESETS.find(p => p.name === 'Poly PWM strings')!.patch, bass = PRESETS.find(p => p.name === 'Fat bass')!.patch;
    const s = addTrack(addTrack(songFromPatch(kit()), bass), poly);
    expect(s.tracks.map(t => playsSeveral(t.instrument))).toEqual([false, false, true]);
    expect(chordTrackOf(s, s.tracks[1].id)?.id).toBe(s.tracks[2].id);
  });
  it('are heard on the track shown, or the first that is not one of drums', () => {
    const s = addTrack(addTrack(songFromPatch(kit()), voicePatch()), voicePatch());
    expect(s.tracks.map(canPlayChords)).toEqual([false, true, true]);
    expect([0, 1, 2].map(i => chordTrackOf(s, s.tracks[i].id)?.id)).toEqual([1, 1, 2].map(i => s.tracks[i].id));
    expect(chordTrackOf(songFromPatch(kit()), '')).toBeUndefined();
  });
  it('are kept in storage and links, without the broken', () => {
    const s = putChord(putChord(song(), 0, makeChord(0, 'maj9', 4)), 4, none);
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.chords).toEqual(s.chords);
    expect(expandSong(compactSong(s))!.chords).toEqual(s.chords);
    const bad = [null, 3, { beat: -1, root: 0, kind: 'maj' }, { beat: 0, root: 12, kind: 'maj' }, { beat: 0, root: 1, kind: 'toString' }, { beat: 8, root: 1, kind: 'min', bass: 'x' }, { beat: 4, root: 0, kind: 'maj' }, { beat: 4, root: 2, kind: 'maj' }];
    expect(sanitizeChords(bad)).toEqual([{ beat: 4, root: 2, kind: 'maj' }, { beat: 8, root: 1, kind: 'min' }]);
    expect(sanitizeSong({ ...song(), chords: 'no' })).not.toHaveProperty('chords');
  });
  it('move with the song, and never change what its clips play', () => {
    const plain = putClip(song(), '', makeClip(0, 1)), s = putChord(setSongKey(putClip(plain, plain.tracks[0].id, makeClip(0, 4, [{ pitch: 60, start: 0, length: 1, vel: 1 }])), Am), 0, Amin);
    expect(of(transposeSong(s, 3))).toEqual(['0:Cm']);
    expect(notesStarting(s.tracks[0].clips, 0, 4).map(n => n.pitch)).toEqual([60]);
  });
  it('make the timeline long enough to reach them', () => { expect(timelineBeats(putChord(song(), 400, Amin))).toBeGreaterThan(400); });
});
