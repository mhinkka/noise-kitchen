// Clips that follow the chords: how notes move from one chord to another, what is heard, and what stays written.
import { describe, expect, it } from 'vitest';
import { recordNote } from '../../src/core/recording';
import { chordsUnder, followNotes, heardPitches, sanitizeFollow, settled, shiftFollow } from '../../src/core/chordFollow';
import { clipOfChords, putChord, removeChord } from '../../src/core/chordTrack';
import { parseChord, sanitizeChords, type Chord, type ChordChange } from '../../src/core/chords';
import { mergeOverlaps } from '../../src/core/clipOverlap';
import { canFollow, followClips } from '../../src/core/followClips';
import { midiOfSong } from '../../src/core/midiExport';
import { replaceNotes } from '../../src/core/notes';
import { makeModule } from '../../src/core/patch';
import type { SongKey } from '../../src/core/scales';
import { makeClip, putClip, sanitizeSong, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { transposeSong } from '../../src/core/songKey';
import { heardClip, notesStarting, trackNotes } from '../../src/core/songPlayback';
import { compactSong, expandSong } from '../../src/core/songShare';
import { resizeClip } from '../../src/core/timeline';
import { EXAMPLE_SONGS } from '../../src/songs';
import { voicePatch } from '../fixtures';

const C: SongKey = { root: 0, scale: 'major' };
const chord = (name: string): Chord => parseChord(name)!;
const at = (...list: [number, string][]): ChordChange[] => list.map(([beat, name]) => ({ ...chord(name), beat }));
const note = (pitch: number, start: number, length = 1): Note => ({ pitch, start, length, vel: 0.8 });
const move = (from: string, to: string, way: 'shape' | 'near', pitches: number[], key?: SongKey) => followNotes(pitches, chord(from), chord(to), way, key);

/** A song in C with chords and one clip on its one track. */
const songOf = (chords: ChordChange[], clip: Clip): Song => {
  const s: Song = { ...songFromPatch(voicePatch()), key: C, chords };
  return putClip(s, s.tracks[0].id, clip);
};
const clipOf = (s: Song) => s.tracks[0].clips[0];
const heard = (s: Song) => trackNotes(s, s.tracks[0]).map(n => n.pitch);
const follow = (s: Song, way: 'shape' | 'near' | null = 'shape') => followClips(s, [clipOf(s).id], way);

describe('moving notes from chord to chord', () => {
  it('keeps the shape: roots, thirds and fifths stay what they are, by the shorter way', () => {
    expect(move('C', 'F', 'shape', [36, 60, 64, 67], C)).toEqual([41, 65, 69, 72]);
    expect(move('C', 'Am', 'shape', [48, 52, 55], C)).toEqual([45, 48, 52]);
    expect(move('C', 'Cm', 'shape', [60, 64, 67], C)).toEqual([60, 63, 67]);
    expect(move('Bb', 'C', 'shape', [58], C)).toEqual([60]);
  });
  it('keeps other notes the same steps of the key away, or semitones without a key', () => {
    expect(move('C', 'Dm', 'shape', [60, 62, 64], C)).toEqual([62, 64, 65]);
    expect(move('C', 'D', 'shape', [60, 62])).toEqual([62, 64]);
  });
  it('gives a note the new chord lacks its nearest one', () => {
    const [seventh] = move('G7', 'C', 'shape', [65], C);
    expect([0, 4, 7]).toContain(seventh % 12);
  });
  it('moves as little as possible, without two notes meeting', () => {
    expect(move('C', 'F', 'near', [60, 64, 67], C)).toEqual([60, 65, 69]);
    expect(move('C', 'Am', 'near', [60, 64, 67], C)).toEqual([60, 64, 69]);
    for (const to of ['Dm', 'E', 'Fm', 'G7', 'Bdim', 'Ab', 'F#']) expect(new Set(move('C', to, 'near', [48, 60, 64, 67], C)).size).toBe(4);
  });
  it('leaves notes where the chord is the same or missing, and stays within MIDI', () => {
    expect(move('C', 'C', 'near', [61, 64], C)).toEqual([61, 64]);
    expect(followNotes([61], undefined, chord('F'), 'shape', C)).toEqual([61]);
    expect(followNotes([61], chord('C'), undefined, 'near', C)).toEqual([61]);
    for (const way of ['shape', 'near'] as const) for (const to of ['F', 'F#', 'G']) {
      for (const p of move('C', to, way, [0, 1, 126, 127], C)) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(127); }
    }
  });
});

describe('a clip that follows', () => {
  const arp = [note(48, 0), note(52, 1), note(55, 2), note(60, 3)];
  const start = songOf(at([0, 'C'], [4, 'F']), makeClip(0, 4, arp));

  it('changes nothing when switched on, moves with a chord, and comes back exactly', () => {
    const on = follow(start), changed = putChord(on, 0, chord('Am'));
    expect(heard(on)).toEqual([48, 52, 55, 60]);
    expect(heard(changed)).toEqual([45, 48, 52, 57]);
    expect(clipOf(changed).notes).toEqual(arp);
    expect(heard(putChord(changed, 0, chord('C')))).toEqual([48, 52, 55, 60]);
  });
  it('moves the later rounds of a repeating clip', () => {
    const s = songOf(at([0, 'C'], [4, 'F']), { ...makeClip(0, 8, arp), loop: 4 });
    expect(heard(follow(s))).toEqual([48, 52, 55, 60, 53, 57, 60, 65]);
  });
  it('plays without `follow` what is written', () => expect(heard(start)).toEqual([48, 52, 55, 60]));
  it('gives a note played just ahead of a chord to that chord', () => {
    const s = follow(songOf(at([0, 'C'], [2, 'F']), makeClip(0, 4, [note(65, 1.95)])));
    expect(heard({ ...s, chords: at([0, 'C'], [2, 'G']) })).toEqual([67]);
  });
  it('plays notes that meet once, for as long as the longer', () => {
    const clip: Clip = { ...makeClip(0, 4, [note(70, 0, 1), note(67, 0, 3)]), follow: { way: 'shape', over: at([0, 'C7']) } };
    const all = trackNotes(songOf(at([0, 'C']), clip), songOf(at([0, 'C']), clip).tracks[0]);
    expect(all.map(n => n.pitch)).toHaveLength(new Set(all.map(n => n.pitch)).size);
  });
  it('settles once: what is heard becomes what is written, over the chords there now', () => {
    const on = follow(start), changed = { ...on, chords: at([0, 'Am']) }, c = heardClip(changed, clipOf(changed));
    expect(c.notes.map(n => n.pitch)).toEqual([45, 48, 52, 57]);
    expect(c.follow!.over).toEqual(at([0, 'Am']));
    expect(heardClip(changed, clipOf(changed))).toBe(c);
    expect(settled(c, changed)).toBe(c);
    expect(heardClip(on, clipOf(on))).toBe(clipOf(on));
  });
  it('is settled by the first edit, which changes only the note edited', () => {
    const on = follow(start), changed = { ...on, chords: at([0, 'Am']) }, notes = heardClip(changed, clipOf(changed)).notes;
    const edited = replaceNotes(changed, clipOf(changed).id, [notes[1]], [{ ...notes[1], pitch: 50 }]);
    expect(heard(edited)).toEqual([45, 50, 52, 57]);
    expect(clipOf(edited).follow!.over).toEqual(at([0, 'Am']));
  });
  it('is settled by recording, also in a later round', () => {
    const s = follow(songOf(at([0, 'C'], [4, 'F']), { ...makeClip(0, 8, arp), loop: 4 }));
    const t = recordNote(s, s.tracks[0].id, note(69, 4.5, 0.25), [], 'x');
    expect(trackNotes(t, t.tracks[0]).filter(n => n.start % 4 === 0.5).map(n => n.pitch)).toEqual([64, 69]);
  });
  it('remembers its chords where one is taken away', () => {
    const on = follow(start), gone = removeChord(on, 0);
    expect(heard(gone)).toEqual([48, 52, 55, 60]);
    expect(chordsUnder(clipOf(gone), gone.chords)).toEqual(at([0, 'C']));
  });
  it('keeps what is heard when switched off, writing the rounds out if they differ', () => {
    const s = follow(songOf(at([0, 'C'], [4, 'F']), { ...makeClip(0, 8, arp), loop: 4 })), off = follow(s, null);
    expect(clipOf(off).follow).toBeUndefined();
    expect(heard(off)).toEqual(heard(s));
    const same = follow(follow(songOf(at([0, 'C']), { ...makeClip(0, 8, arp), loop: 4 })), null);
    expect(clipOf(same).loop).toBe(4);
  });
  it('changes its way over the same chords', () => {
    const s = { ...follow(start), chords: at([0, 'F']) };
    expect(heard(follow(s, 'near'))).not.toEqual(heard(s));
    expect(clipOf(follow(s, 'near')).notes).toEqual(arp);
  });
  it('is not for drums, nor for a clip without chords', () => {
    const kit: Song = { ...start, tracks: [{ ...start.tracks[0], instrument: { modules: [makeModule('kit', 'k')], cables: [] } }] };
    expect(canFollow(kit, kit.tracks[0], clipOf(kit))).toBe(false);
    expect(clipOf(follow(kit)).follow).toBeUndefined();
    const bare = { ...start, chords: undefined };
    expect(canFollow(bare, bare.tracks[0], clipOf(bare))).toBe(false);
    expect(canFollow(start, start.tracks[0], clipOf(start))).toBe(true);
  });
  it('leaves the notes of a drum track alone even if its clip says it follows', () => {
    const s = { ...follow(start), chords: at([0, 'F']) }, kit = { ...s, tracks: [{ ...s.tracks[0], instrument: { modules: [makeModule('kit', 'k')], cables: [] } }] };
    expect(heard(kit)).toEqual([48, 52, 55, 60]);
  });
});

describe('changing a clip that follows', () => {
  const arp = [note(48, 0), note(52, 1), note(53, 2), note(57, 3)];
  const chords = at([0, 'C'], [2, 'F']);

  it('hears the same after its start is cut, and made longer again', () => {
    const s = follow(songOf(chords, makeClip(0, 4, arp))), now = { ...s, chords: at([0, 'G'], [2, 'Am']) };
    const cut = putClip(now, now.tracks[0].id, resizeClip(clipOf(now), 'start', 1));
    expect(heard(cut)).toEqual(heard(now).slice(1));
    expect(heard(putClip(cut, cut.tracks[0].id, resizeClip(clipOf(cut), 'start', 0)))).toEqual(heard(now));
  });
  it('hears the same after the start of a repeating clip is cut', () => {
    const s = follow(songOf(chords, { ...makeClip(0, 8, arp), loop: 4 })), now = { ...s, chords: at([0, 'G'], [2, 'Am'], [4, 'C'], [6, 'F']) };
    for (const by of [1, 2, 3, 5]) expect(heard(putClip(now, now.tracks[0].id, resizeClip(clipOf(now), 'start', by)))).toEqual(heard(now).slice(by));
  });
  it('turns the chords of a round with its notes', () => {
    expect(shiftFollow({ way: 'near', over: chords }, 1, 4).over).toEqual(at([0, 'C'], [1, 'F'], [3, 'C']));
    expect(shiftFollow({ way: 'near', over: chords }, 1).over.map(c => c.beat)).toEqual([-1, 1]);
  });
  it('merges into one that follows and sounds the same', () => {
    const one = follow(songOf(at([0, 'C']), makeClip(0, 4, arp))), now = { ...one, chords: at([0, 'F']) };
    const both = putClip(now, now.tracks[0].id, { ...makeClip(2, 4, [note(72, 2)]), id: 'top' }), merged = mergeOverlaps(both, ['top']);
    expect(merged.tracks[0].clips).toHaveLength(1);
    expect(heard(merged)).toEqual(heard(both));
    expect(clipOf(merged).follow!.way).toBe('shape');
  });
  it('transposes with the song', () => {
    const s = follow(songOf(at([0, 'C'], [4, 'F']), { ...makeClip(0, 8, arp), loop: 4 })), up = transposeSong(s, 2);
    expect(heard(up)).toEqual(heard(s).map(p => p + 2));
  });
});

describe('keeping and saving', () => {
  const s = { ...follow(songOf(at([0, 'C'], [4, 'F']), { ...makeClip(0, 8, [note(48, 0), note(52, 1)]), loop: 4 }), 'near'), chords: at([0, 'G'], [4, 'Am']) };

  it('is kept by the song’s gate and by links', () => {
    expect(clipOf(sanitizeSong(JSON.parse(JSON.stringify(s)))!).follow).toEqual(clipOf(s).follow);
    const linked = clipOf(expandSong(JSON.parse(JSON.stringify(compactSong(s))))!);
    expect(linked.follow).toEqual(clipOf(s).follow);
    expect(sanitizeFollow({ way: 'odd', over: [] })).toBeUndefined();
    expect(sanitizeFollow(undefined)).toBeUndefined();
    expect(sanitizeFollow({ way: 'near', over: 5 })).toEqual({ way: 'near', over: [] });
    expect(sanitizeChords(at([-2, 'C'], [1, 'F']), true)).toHaveLength(2);
    expect(sanitizeChords(at([-2, 'C'], [1, 'F']))).toHaveLength(1);
  });
  it('writes the notes heard into a MIDI file', () => {
    const notes = (x: Song) => midiOfSong(x, [{ track: x.tracks[0], gm: 0 }]).file.tracks;
    expect(notes(s)).toEqual(notes(follow(s, null)));
    expect(notes(s)).not.toEqual(notes({ ...s, chords: at([0, 'C'], [4, 'F']) }));
  });
  it('writes the chords as a clip that follows them', () => {
    const made = clipOfChords(s)!;
    expect(made.follow).toBeDefined();
    const t = songOf(s.chords!, made), before = heard(t);
    expect(heard({ ...t, chords: at([0, 'C'], [4, 'Am']) })).not.toEqual(before);
    expect(heard(t)).toEqual(made.notes.map(n => n.pitch));
  });
  it('changes nothing in the example songs whose clips do not follow', () => {
    for (const song of EXAMPLE_SONGS.map(e => e.make())) for (const t of song.tracks.filter(x => !x.clips.some(c => c.follow))) expect(trackNotes(song, t)).toEqual(notesStarting(t.clips, 0, Infinity));
  });
  it('works each round out once', () => {
    const c = clipOf(s);
    expect(heardPitches(c, 4, s)).toBe(heardPitches(c, 4, s));
    expect(heardPitches(c, 4, { ...s, chords: at([0, 'C']) })).not.toBe(heardPitches(c, 4, s));
  });
});
