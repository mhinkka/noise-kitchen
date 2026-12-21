// The description a song gets from the words in a MIDI file.
import { describe, expect, it } from 'vitest';
import { aboutMidi } from '../../src/core/midiAbout';
import { MAX_DESC } from '../../src/core/instrumentInfo';
import { readMidiFile, type MidiFile } from '../../src/core/midiFile';
import { midiSong, songOfParts, type MidiSong } from '../../src/core/midiImport';
import { meta, midi, off, on, title, track } from '../midiBytes';
import { voicePatch } from '../fixtures';

const text = (type: number, s: string) => meta(type, ...new TextEncoder().encode(s));
const read = (...tracks: number[][]) => readMidiFile(midi(...tracks)) as MidiFile;
const tune = (...before: [number, number[]][]) => track(...before, [96, on(0, 60)], [192, off(0, 60)]);

describe('aboutMidi', () => {
  it('tells the title, the copyright, the key, the notes and the names that no track shows', () => {
    const file = read(track([0, title('Autumn')], [0, text(2, '© 1999 A. Composer')], [0, text(1, 'Sequenced by hand')], [0, text(1, 'at https://a.test/my_page')], [0, meta(0x59, 0xfe, 1)], [96, text(6, 'Verse')], [192, text(6, 'Chorus')]),
      tune([0, title('Flute')], [0, text(4, 'Pan flute')]), track([0, title('Thanks to all')]));
    expect(aboutMidi(file, ['Flute'])).toBe('**Title:** Autumn\n\n**Copyright:** © 1999 A. Composer\n\n**Key:** G minor\n\n'
      + '**Notes:**\n- Sequenced by hand\n- at https://a.test/my_page\n\n**Track texts:**\n- Pan flute\n- Thanks to all\n\n**Sections:** Verse, Chorus');
  });

  it('shows signs as they are, and says each thing once', () => {
    const file = read(tune([0, title('*Best* of_all')], [0, text(1, '# 1 <b>')], [0, text(1, '1. first')], [0, text(1, '*BEST* of_all')]));
    expect(aboutMidi(file, [])).toBe('**Title:** \\*Best\\* of\\_all\n\n**Notes:**\n- \\# 1 \\<b\\>\n- 1\\. first');
  });

  it('takes the title and remarks of a karaoke file, but not its lyrics', () => {
    const file = read(tune([0, text(1, '@KMIDI KARAOKE FILE')], [0, text(1, '@TMy Song')], [0, text(1, '@IMade in 1998')], [0, text(1, '\\Hel')]), track([120, text(1, 'lo')], [130, text(5, 'la')]));
    expect(aboutMidi(file, [])).toBe('**Title:** My Song\n\n**Notes:**\n- Made in 1998');
  });

  it('is nothing for a file without words, and fits in a description', () => {
    expect(aboutMidi(read(tune()), [])).toBeUndefined();
    const long = aboutMidi(read(tune(...Array.from({ length: 90 }, (_, i): [number, number[]] => [0, text(1, `remark number ${i} ${'x'.repeat(30)}`)]))), [])!;
    expect(long.length).toBeLessThanOrEqual(MAX_DESC);
    expect(long.endsWith(' …')).toBe(true);
  });

  it('describes the new song made of the file', () => {
    const m = midiSong(read(tune([0, text(2, '(c) Me')]))) as MidiSong;
    const s = songOfParts(m, 'x', m.parts.map(part => ({ part, instrument: voicePatch() })));
    expect(s.desc).toBe('**Copyright:** (c) Me');
  });
});
