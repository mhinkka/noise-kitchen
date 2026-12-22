import { describe, expect, it } from 'vitest';
import { attachmentsText, checkAttached, pictureSize, readAttached, songToRead, tidyFileName, type Attached } from '../../../src/core/ai/attachments';
import { readMidiFile } from '../../../src/core/midiFile';
import { midiSong, type MidiSong } from '../../../src/core/midiImport';
import { midi, off, on, program, title, track } from '../../midiBytes';

const bytes = midi(track([0, title('Bass')], [0, program(0, 33)], [0, on(0, 40)], [48, off(0, 40)], [96, on(0, 43)], [192, off(0, 43)]), track([0, on(9, 36)], [24, off(9, 36)]));
const file = readMidiFile(bytes);
if ('error' in file) throw new Error(file.error);
const song = () => songToRead(midiSong(file) as MidiSong, 'Riff');
const midiFile = (): Attached => ({ kind: 'midi', name: 'riff.mid', tag: 'abc123', song: song() });
const long: Attached = { kind: 'text', name: 'words.txt', tag: 'd00d', text: 'x'.repeat(50_000) };

describe('files attached for the assistant', () => {
  it('tells of a MIDI file as of a song, with the sounds it asks for and the same ids each time', () => {
    const text = attachmentsText([midiFile()]);
    expect(text).toMatch(/^<attachment_abc123 name="riff\.mid" kind="MIDI file">\n\{/);
    expect(text).toMatch(/<\/attachment_abc123>$/);
    expect(text).toContain('Bass');
    expect(text).toMatch(/General MIDI 34/);
    expect(text).toContain('read_file');
    expect(song().tracks.map(t => [t.id, ...t.clips.map(c => c.id)])).toEqual([['track1', 'clip1-1'], ['track2', 'clip2-1']]);
  });

  it('gives a track’s clips and a clip’s notes, and says what is not there', () => {
    expect(readAttached(midiFile(), { track: 'Bass' })).toMatchObject({ file: 'riff.mid', content: { id: 'track1', clips: [{ id: 'clip1-1' }] } });
    expect(JSON.stringify(readAttached(midiFile(), { clip: 'clip1-1' }))).toMatch(/E2 at 0 for 0\.5.*G2 at 1 for 1/);
    expect(() => readAttached(midiFile(), { track: 'Flute' })).toThrow();
    expect(() => readAttached(midiFile(), { track: 'Bass', instrument: true })).toThrow(/no instruments/);
  });

  it('shares the room between the files, says where one was cut, and gives the rest piece by piece', () => {
    const two = attachmentsText([long, { ...long, name: 'b.txt', tag: 'beef' }]);
    expect(two.length).toBeLessThan(41_000);
    expect(two).toContain('read_file with from 20000');
    expect(attachmentsText([long], 5000).length).toBeLessThan(5300);
    expect(attachmentsText([])).toBe('');
    const piece = readAttached(long, { from: 45_000 }) as { text: string; goesOnFrom?: number };
    expect([piece.text.length, piece.goesOnFrom]).toEqual([5000, undefined]);
    expect(readAttached(long, {})).toMatchObject({ from: 0, goesOnFrom: 12_000, length: 50_000 });
  });

  it('is the same after being kept, and refuses what is broken', () => {
    const kept = checkAttached(JSON.parse(JSON.stringify(midiFile())))!;
    expect(attachmentsText([kept])).toBe(attachmentsText([midiFile()]));
    expect([null, {}, { ...long, tag: '><' }, { ...long, text: 3 }, { name: 'a', tag: 'ab', kind: 'song' }].map(checkAttached)).toEqual([null, null, null, null, null]);
  });

  it('says which of the pictures sent beside it each is, and that a tool cannot show it again', () => {
    const picture: Attached = { kind: 'picture', name: 'a.png', tag: 'aa', type: 'image/webp', data: 'AAAA' }, pdf: Attached = { kind: 'pdf', name: 'b.pdf', tag: 'bb', data: 'AAAA' };
    const said = attachmentsText([picture, pdf, { ...picture, name: 'c.png' }, long]);
    expect(said).toMatch(/a\.png" kind="Picture">\n\(Picture 1 of[^]*b\.pdf" kind="PDF file">\n\(A document[^]*c\.png" kind="Picture">\n\(Picture 2 of/);
    // They take none of the room of the texts
    expect(said).toContain('from 40000');
    expect(() => readAttached(picture, {})).toThrow(/attach it again/);
    expect([picture, pdf].map(checkAttached)).toEqual([picture, pdf]);
    expect([{ ...picture, type: 'image/tiff' }, { ...pdf, data: '<b>' }, { ...pdf, data: '' }].map(checkAttached)).toEqual([null, null, null]);
  });

  it('makes a picture smaller but never larger, in its own proportions', () => {
    expect(pictureSize(800, 600)).toEqual({ width: 800, height: 600 });
    const { width, height } = pictureSize(4000, 3000);
    expect(width * height).toBeLessThanOrEqual(1_200_000);
    expect(width / height).toBeCloseTo(4 / 3, 2);
    expect(pictureSize(20_000, 5)).toEqual({ width: 1568, height: 1 });
  });

  it('keeps a name from ending its tag', () => {
    expect(tidyFileName('a"><b>\n.txt')).toBe('a b .txt');
    expect(tidyFileName('""')).toBe('File');
  });
});
