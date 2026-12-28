// Example song: Pachelbel's Canon in D. Its bass repeats two bars throughout, and its three violins play one
// melody, each starting two bars after the last, so the song is one looped clip and the same clips on three tracks.
import type { Song } from '../core/song';
import { CANON_MELODY } from './canonNotes';
import { bars, makeSong, melody, player, progression } from './songKit';

/** Whom the notes are from, as their licence asks. It is in the song's instruments too, so that it goes along when the song is shared. */
export const CANON_CREDIT = 'Notes from *Canon per 3 Violini e Basso*, edited by Michael Fischer v. Mollard for the Mutopia Project, CC BY 4.0, converted from MIDI with the last note held longer.';

/** The bar that the closing chord fills. */
const END = 56;

/** A violin's clips when it enters at a bar; last: its note in the closing chord. */
const voice = (enters: number, last: string) => [
  ...CANON_MELODY.slice(0, (END - enters) / 2).map((text, i) => bars(enters + 2 * i, enters + 2 * i + 2, melody(text))),
  bars(END, END + 1, melody(`4/ ${last}`)),
];

/** The chords over the cello's eight notes, one to a beat. */
const ROUND = progression('1/ D A Bm F#m G D G A');

/** The song. Its sections are where the violins get faster and slower. */
export const canon = (name: string): Song => makeSong(name, 60, [
  { name: 'Violin 1', instrument: player('Synth violin', { credit: CANON_CREDIT }), clips: voice(2, 'A4'), vol: 0.51, pan: -0.5 },
  { name: 'Violin 2', instrument: player('Synth violin', { credit: CANON_CREDIT }), clips: voice(4, 'F#5'), vol: 0.61 },
  { name: 'Violin 3', instrument: player('Synth violin', { credit: CANON_CREDIT }), clips: voice(6, 'D5'), vol: 0.51, pan: 0.5 },
  { name: 'Cello', instrument: player('Synth cello', { credit: CANON_CREDIT }), clips: [bars(0, END, melody('D3 A2 B2 F#2 G2 D2 G2 A2'), 2), bars(END, END + 1, melody('4/ D3'))], vol: 0.9 },
], { vol: 0.8, hall: 0.14, sections: [['Intro', 0], ['Entries', 2], ['Lively', 10], ['Fastest', 18], ['Calm', 24], ['Lively', 30], ['Ending', 40]], key: { root: 2, scale: 'major' }, chords: [...Array<typeof ROUND>(END / 2).fill(ROUND).flat(), ...progression('D')] });
