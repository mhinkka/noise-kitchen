// Lyrics in MIDI files: lyric events and karaoke texts, however they end their lines, and that what is saved comes back.
import { describe, expect, it } from 'vitest';
import { midiExportTracks, midiOfSong } from '../../src/core/midiExport';
import { readMidiFile, type MidiFile } from '../../src/core/midiFile';
import { midiSong, type MidiSong } from '../../src/core/midiImport';
import { writeMidiFile } from '../../src/core/midiWrite';
import type { LyricLine } from '../../src/core/lyrics';
import { makeClip, putClip, songFromPatch } from '../../src/core/song';
import { voicePatch } from '../fixtures';
import { meta, midi, off, on, title, track } from '../midiBytes';

const bytes = (s: string) => [...new TextEncoder().encode(s)];
const lyric = (s: string) => meta(5, ...bytes(s)), text = (s: string) => meta(1, ...bytes(s));
const made = (f: MidiFile) => midiSong(f) as MidiSong;
const notes = track([0, on(0, 60)], [96 * 16, off(0, 60)]);
/** The song of a file whose first track has these events, each a beat after the last. */
const opened = (kind: (s: string) => number[], ...all: string[]) => made(readMidiFile(midi(track(...all.map((s, i): [number, number[]] => [i * 96, kind(s)])), notes)) as MidiFile);
const said = (all: readonly LyricLine[] = []) => all.map(l => `${l.beat ?? '-'} ${l.text}`.trimEnd());

describe('the lyrics of a MIDI file', () => {
  it('are its lyric events, a line ending at either kind of break', () => {
    const s = opened(lyric, 'Hel', 'lo ', 'you\r', 'And ', 'me\n', '\r', 'Bye');
    expect(s.lyrics).toEqual([
      { text: 'Hello you', beat: 0, words: [[0, 0], [3, 1], [6, 2]] }, { text: 'And me', beat: 3, words: [[0, 0], [4, 1]] }, { text: '', beat: 5 }, { text: 'Bye', beat: 6 }]);
    expect(said(opened(lyric, 'One', '\rTwo', '\r\nThree').lyrics)).toEqual(['0 One', '1 Two', '2 Three']);
  });
  it('are the texts of a karaoke file, without its marks', () => {
    const s = opened(text, '@KMIDI KARAOKE FILE', '@TMy song', '\\Hel', 'lo', '/You ', 'there', '\\Bye');
    expect(said(s.lyrics)).toEqual(['2 Hello', '4 You there', '-', '6 Bye']);
    expect(s.about ?? '').not.toContain('Hel');
  });
  it('are taken once from a file that has both', () => {
    const f = readMidiFile(midi(track([0, lyric('La ')], [96, lyric('la')]), track([0, text('/La ')], [96, text('/la')]), notes)) as MidiFile;
    expect(said(made(f).lyrics)).toEqual(['0 La la']);
  });
  it('get spaces where a notation program left them out, and lines at pauses where it ended none', () => {
    const f = readMidiFile(midi(track([0, lyric('Glo-')], [48, lyric('ry')], [96, lyric('be')], [96 * 5, lyric('A-')], [96 * 5.5, lyric('men')]), notes)) as MidiFile;
    expect(said(made(f).lyrics)).toEqual(['0 Glory be', '5 Amen']);
  });
  it('are not made of remarks', () => {
    expect(opened(text, 'Written in 1999', 'By nobody').lyrics).toBeUndefined();
    expect((made(readMidiFile(midi(track([0, title('x')]), notes)) as MidiFile)).lyrics).toBeUndefined();
  });
  it('come back from a file the app saved', () => {
    const base = songFromPatch(voicePatch()), lyrics: LyricLine[] = [
      { text: 'Ääni on', beat: 1, words: [[0, 0], [5, 1]] }, { text: '' }, { text: 'Second line', beat: 5 }, { text: '', beat: 8 }, { text: 'Last', beat: 12 }];
    const s = { ...putClip(base, base.tracks[0].id, makeClip(0, 16, [{ pitch: 60, start: 0, length: 16, vel: 0.8 }])), lyrics };
    const file = midiOfSong(s, midiExportTracks(s).map(t => ({ ...t, track: s.tracks[0], gm: 1 }) as never)).file;
    expect(made(readMidiFile(writeMidiFile(file)) as MidiFile).lyrics).toEqual(lyrics);
  });
});
