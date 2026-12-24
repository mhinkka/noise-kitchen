// Changes of the key within a song: putting, moving and removing them, and what follows them: notes, chords, clips, files and bars.
import { describe, expect, it } from 'vitest';
import { settled } from '../../src/core/chordFollow';
import { parseChord, type ChordChange } from '../../src/core/chords';
import { followClips } from '../../src/core/followClips';
import { frozenNeed, frozenPart } from '../../src/core/freeze';
import { midiExportTracks, midiOfSong } from '../../src/core/midiExport';
import { readMidiFile, type MidiFile } from '../../src/core/midiFile';
import { midiSong, songOfParts } from '../../src/core/midiImport';
import { writeMidiFile } from '../../src/core/midiWrite';
import { fitNotes, shiftNotesInKey } from '../../src/core/notes';
import { deleteBeats, insertBeats, rearranged } from '../../src/core/rearrange';
import { keyAt, keyName, keysWithin, type KeyChange, type SongKey } from '../../src/core/scales';
import { makeClip, putClip, sanitizeSong, songFromPatch, type Note, type Song } from '../../src/core/song';
import { keyEnd, likelySongKeys, moveKey, putKey, removeKey, setSongKey, transposeRange, transposeSong } from '../../src/core/songKey';
import { notePlaces, songNotesAt } from '../../src/core/songNotes';
import { trackNotes } from '../../src/core/songPlayback';
import { compactSong, expandSong } from '../../src/core/songShare';
import { voicePatch } from '../fixtures';

const C: SongKey = { root: 0, scale: 'major' }, D: SongKey = { root: 2, scale: 'major' }, Am: SongKey = { root: 9, scale: 'minor' };
const note = (pitch: number, start: number, length = 1): Note => ({ pitch, start, length, vel: 0.8 });
const chords = (...list: [number, string][]): ChordChange[] => list.map(([beat, name]) => ({ ...parseChord(name)!, beat }));
/** A song in C whose one clip of 16 beats plays a scale of C twice. */
const plain = (): Song => { const s = setSongKey(songFromPatch(voicePatch()), C); return putClip(s, s.tracks[0].id, makeClip(0, 16, [60, 62, 64, 65, 67, 69, 71, 72, 60, 62, 64, 65, 67, 69, 71, 72].map((p, i) => note(p, i)))); };
const names = (s: Song) => [`0:${s.key ? keyName(s.key) : '-'}`, ...(s.keys ?? []).map(k => `${k.beat}:${keyName(k)}`)];
const heard = (s: Song) => trackNotes(s, s.tracks[0]).map(n => n.pitch);

describe('changes of the key', () => {
  it('start on bar lines, last up to the next, and leave out what changes nothing', () => {
    const s = putKey(putKey(plain(), 9, D), 13, Am);
    expect(names(s)).toEqual(['0:C major', '8:D major', '12:A minor']);
    expect([0, 7.9, 8, 11, 12, 99].map(b => keyName(keyAt(s, b)!))).toEqual(['C major', 'C major', 'D major', 'D major', 'A minor', 'A minor']);
    expect([keyEnd(s, 0), keyEnd(s, 8), keyEnd(s, 12)]).toEqual([8, 12, Infinity]);
    expect(names(putKey(s, 8, C))).toEqual(['0:C major', '12:A minor']);
    expect(names(putKey(s, 2, D))).toEqual(['0:D major', '12:A minor']);
    expect(names(setSongKey(s))).toEqual(['0:-', '8:D major', '12:A minor']);
    expect(heard(s)).toEqual(heard(plain()));
  });
  it('are taken away and moved', () => {
    const s = putKey(putKey(plain(), 8, D), 12, Am);
    expect('keys' in removeKey(removeKey(s, 8), 12)).toBe(false);
    expect(removeKey(s, 4)).toBe(s);
    expect(names(moveKey(s, 8, 3.6))).toEqual(['0:C major', '4:D major', '12:A minor']);
    expect(names(moveKey(s, 8, 12.4))).toEqual(['0:C major', '12:D major']);
    expect(moveKey(s, 8, 0.3)).toBe(s);
  });
  it('divide a stretch', () => {
    const s = putKey(plain(), 8, D);
    expect(keysWithin(s, 4, 12).map(k => [k.from, k.to, k.key && keyName(k.key)])).toEqual([[4, 8, 'C major'], [8, 12, 'D major']]);
    expect(keysWithin(s, 8, 12)).toHaveLength(1);
  });
  it('come back from storage and links, without what is broken', () => {
    const s = putKey(plain(), 8, D);
    for (const back of [sanitizeSong(JSON.parse(JSON.stringify(s)))!, sanitizeSong(expandSong(JSON.parse(JSON.stringify(compactSong(s)))))!]) expect(names(back)).toEqual(names(s));
    const bad = [{ beat: 8, ...D }, { beat: 4, ...C }, { beat: -1, ...D }, { beat: 12, root: 12, scale: 'major' }, null, { ...D }] as KeyChange[];
    expect(names(sanitizeSong({ ...s, keys: bad })!)).toEqual(['0:C major', '8:D major']);
  });
  it('are guessed from the notes there', () => {
    const s = transposeSong(plain(), 2, 8);
    expect(names(s)).toEqual(['0:C major', '8:D major']);
    expect([keyName(likelySongKeys(s, 0, 8)[0]), keyName(likelySongKeys(s, 8)[0])]).toEqual(['C major', 'D major']);
  });
  it('count for a frozen track', () => {
    const s = plain();
    const key = (x: Song) => frozenNeed(frozenPart(x, x.tracks[0])!, 'v').key;
    expect(key(putKey(s, 8, D))).not.toBe(key(s));
  });
});

describe('moving a part of the song', () => {
  it('splits clips at its ends, and moves notes, chords and key there only', () => {
    const s = { ...plain(), chords: chords([0, 'C'], [12, 'F']) }, up = transposeSong(s, 2, 8, 12);
    expect(heard(up)).toEqual([60, 62, 64, 65, 67, 69, 71, 72, 62, 64, 66, 67, 67, 69, 71, 72]);
    expect(up.tracks[0].clips.map(c => [c.start, c.length])).toEqual([[0, 8], [8, 4], [12, 4]]);
    expect(names(up)).toEqual(['0:C major', '8:D major', '12:C major']);
    expect(up.chords!.map(c => [c.beat, c.root])).toEqual([[0, 0], [8, 2], [12, 5]]);
  });
  it('goes no further than its own notes allow', () => {
    const s = plain(), t = s.tracks[0].id, high = putClip(s, t, makeClip(16, 4, [note(126, 0)]));
    expect(transposeRange(high).up).toBe(1);
    expect(transposeRange(high, 0, 16).up).toBe(12);
  });
  it('moves the whole song with all its keys', () => {
    expect(names(transposeSong(putKey(plain(), 8, D), 1))).toEqual(['0:C♯ major', '8:E♭ major'].map(n => n.replace('C♯', names(transposeSong(plain(), 1))[0].slice(2, 4))));
  });
});

describe('what goes by the key', () => {
  it('is that of each place', () => {
    const s = putKey(plain(), 8, D), over = (beat: number) => keyAt(s, beat);
    expect(fitNotes([note(61, 0), note(65, 9)], over).map(n => n.pitch)).toEqual([60, 64]);
    expect(shiftNotesInKey([note(64, 0), note(64, 8)], 0, 1, over).map(n => n.pitch)).toEqual([65, 66]);
  });
  it('gives QUANT its notes, and when they change', () => {
    const s = putKey(plain(), 8, D);
    expect(songNotesAt(s, 4, 'key')).toContain(5);
    expect(songNotesAt(s, 8, 'chords')).toContain(6);
    const span = { from: 4, to: 12, time: 1, bpm: 60, jump: false } as unknown as Parameters<typeof notePlaces>[0][number];
    expect(notePlaces([span], { ...s, chords: chords([8, 'D'], [10, 'A']) }).map(p => p.beat)).toEqual([4, 8, 10]);
  });
  it('lets a clip that follows play in the key of its chord', () => {
    const base = { ...putKey(plain(), 8, D), chords: chords([0, 'C'], [8, 'D']) }, t = base.tracks[0], round = { ...makeClip(0, 16, [note(60, 0), note(62, 1), note(64, 2), note(65, 3)]), loop: 8 };
    const s = followClips({ ...base, tracks: [{ ...t, clips: [round] }] }, [round.id], 'shape');
    expect(heard(s)).toEqual([60, 62, 64, 65, 62, 64, 66, 67]);
    // Written down where it is heard in another key, it is still heard the same
    const clip = settled({ ...s.tracks[0].clips[0], start: 8, length: 8 }, s);
    expect(clip.follow!.key).toEqual(D);
    expect(clip.notes.map(n => n.pitch)).toEqual([62, 64, 66, 67]);
  });
});

describe('bars moved about', () => {
  const s = putKey(plain(), 8, D);
  it('take their keys along', () => {
    expect(names(insertBeats(s, 4, 4))).toEqual(['0:C major', '12:D major']);
    expect(names(deleteBeats(s, 0, 8))).toEqual(['0:D major']);
    expect(names(rearranged(s, [{ from: 8, to: 16 }, { from: 0, to: 8 }]))).toEqual(['0:D major', '8:C major']);
    expect(names(rearranged(s, [{ from: 0, to: 16 }, { from: 0, to: Infinity }]))).toEqual(['0:C major', '8:D major', '16:C major', '24:D major']);
  });
});

describe('MIDI files', () => {
  const again = (s: Song) => {
    const file = midiOfSong(s, midiExportTracks(s).map(t => ({ ...t, track: s.tracks[0], gm: 1 }) as never)).file, read = readMidiFile(writeMidiFile(file)) as MidiFile, m = midiSong(read);
    if ('error' in m) throw new Error(m.error);
    return { read, song: songOfParts(m, 'x', []) };
  };
  it('hold every key', () => {
    const { read, song } = again(putKey(putKey(plain(), 8, D), 12, Am));
    expect(read.keys).toHaveLength(3);
    expect(names(song)).toEqual(['0:C major', '8:D major', '12:A minor']);
    expect(names(again({ ...setSongKey(putKey(plain(), 8, D)) }).song)).toEqual(['0:-', '8:D major']);
  });
});
