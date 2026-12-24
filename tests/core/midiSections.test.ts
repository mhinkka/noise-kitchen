// The sections of a song as the markers of a MIDI file.
import { describe, expect, it } from 'vitest';
import type { MidiFile, MidiText } from '../../src/core/midiFile';
import { sectionsOfFile } from '../../src/core/midiSections';

const marker = (beat: number, text: string): MidiText => ({ tick: beat * 100, kind: 'marker', text });
const file = (...texts: MidiText[]): MidiFile => ({ ticksPerBeat: 100, damaged: false, tracks: [{ events: [], end: 0 }, { texts, events: [], end: 0 }] });
const read = (...texts: MidiText[]) => { const { sections, rest } = sectionsOfFile(file(...texts), tick => tick / 100, { beatsPerBar: 4 }, 32); return { sections: sections.map(x => `${x.name} ${x.length}`), left: rest.tracks[1].texts!.map(t => t.text) }; };

describe('sectionsOfFile', () => {
  it('makes sections of the markers, numbers names that repeat, and begins with an Intro', () => {
    expect(read(marker(8, 'Verse'), marker(16, 'Chorus'), marker(24, 'Verse'))).toEqual({ sections: ['Intro 8', 'Verse 8', 'Chorus 8', 'Verse 2 8'], left: [] });
  });
  it('leaves markers off the bar lines, past the end, or second in their bar in the description', () => {
    expect(read(marker(0, 'A'), marker(0, 'fast'), marker(8.02, 'B'), marker(13, 'solo?'), marker(40, 'late'))).toEqual({ sections: ['A 8', 'B 24'], left: ['fast', 'solo?', 'late'] });
  });
  it('takes neither one mark on the whole nor the loop marks of games for sections', () => {
    expect(read(marker(0, 'My song'))).toEqual({ sections: [], left: ['My song'] });
    expect(read(marker(0, 'loopStart'), marker(16, 'loopEnd'))).toEqual({ sections: [], left: ['loopStart', 'loopEnd'] });
  });
  it('takes only the markers for sections, not other words', () => {
    expect(read({ ...marker(8, 'la'), kind: 'text' }, marker(16, 'B'))).toEqual({ sections: ['Intro 16', 'B 16'], left: ['la'] });
  });
});
