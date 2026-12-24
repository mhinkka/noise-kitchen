// The chords of a song in a MIDI file, which has no events for them: each is a text with its name, as many programs write them.
import { parseChord, plainChordName, type ChordChange } from './chords';
import type { MidiFile, MidiText } from './midiFile';
import { keyAt } from './scales';
import type { Song } from './song';

/** The names of a song's chords as texts. tickOf: where a beat is in the file. */
export const chordTexts = (s: Song, tickOf: (beat: number) => number): MidiText[] =>
  (s.chords ?? []).map(c => ({ tick: tickOf(c.beat), kind: 'text', text: plainChordName(c, keyAt(s, c.beat)) }));

/**
 * The chords a file names, and the file without those texts. Words may look like chords ("A"), so a track's texts are only taken for
 * them if there are several and all are, but for those at the very start, where programs write other things.
 */
export function chordsOfFile(file: MidiFile, beatOf: (tick: number) => number): { chords: ChordChange[]; rest: MidiFile } {
  for (const track of file.tracks) {
    const texts = (track.texts ?? []).filter(t => t.kind === 'text'), found = texts.flatMap(t => { const chord = parseChord(t.text); return chord ? [{ t, chord }] : []; });
    if (found.length < 2 || texts.some(t => t.tick && !found.some(f => f.t === t))) continue;
    const taken = new Set(found.map(f => f.t));
    return {
      chords: found.map(({ t, chord }) => ({ ...chord, beat: beatOf(t.tick) })),
      rest: { ...file, tracks: file.tracks.map(x => (x === track ? { ...x, texts: x.texts!.filter(t => !taken.has(t)) } : x)) },
    };
  }
  return { chords: [], rest: file };
}
