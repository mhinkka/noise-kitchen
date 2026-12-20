// Example song: Pachelbel's Canon in D. Its bass repeats two bars throughout, and its three violins play one
// melody, each starting two bars after the last, so the song is one looped clip and the same clips on three tracks.
import type { Song } from '../core/song';
import { CANON_MELODY } from './canonNotes';
import { bars, example, makeSong, melody } from './songKit';

/** Whom the notes are from, as their licence asks. It is in the song's instruments too, so that it goes along when the song is shared. */
export const CANON_CREDIT = 'Notes from *Canon per 3 Violini e Basso*, edited by Michael Fischer v. Mollard for the Mutopia Project, CC BY 4.0, converted from MIDI with the last note held longer.';

/** The bar that the closing chord fills. */
const END = 56;

const violin = () => example('Chorus strings', {
  name: 'Canon violin', desc: `Chorus strings with a quicker attack, to keep up with the fast notes.\n\n${CANON_CREDIT}`,
  changes: { env: { a: 0.05, d: 0.4, s: 0.75, r: 0.3 }, vcf: { cutoff: 2100 }, plate: { wet: 0.3 } },
});
const cello = () => example('Chorus strings', {
  name: 'Canon cello', desc: `Chorus strings, darker, for the bass that repeats throughout.\n\n${CANON_CREDIT}`,
  changes: { env: { a: 0.06, d: 0.6, s: 0.7, r: 0.4 }, vcf: { cutoff: 750 }, plate: { wet: 0.2 } },
});

/** A violin's clips when it enters at a bar; last: its note in the closing chord. */
const voice = (enters: number, last: string) => [
  ...CANON_MELODY.slice(0, (END - enters) / 2).map((text, i) => bars(enters + 2 * i, enters + 2 * i + 2, melody(text))),
  bars(END, END + 1, melody(`4/ ${last}`)),
];

/** The song. */
export const canon = (name: string): Song => makeSong(name, 60, [
  { name: 'Violin 1', instrument: violin(), clips: voice(2, 'A4'), vol: 0.5, pan: -0.5 },
  { name: 'Violin 2', instrument: violin(), clips: voice(4, 'F#5'), vol: 0.5 },
  { name: 'Violin 3', instrument: violin(), clips: voice(6, 'D5'), vol: 0.5, pan: 0.5 },
  { name: 'Cello', instrument: cello(), clips: [bars(0, END, melody('D3 A2 B2 F#2 G2 D2 G2 A2'), 2), bars(END, END + 1, melody('4/ D3'))], vol: 0.85 },
]);
