// Example song: Bach's Prelude in C from the first book of The Well-Tempered Clavier. One track, in which nearly
// every bar is five notes played in the same pattern, so the bars are written as their five notes.
// The notes are from the Mutopia Project's edition by Tobias Erbsland (Mutopia-2011/09/12-5,
// https://www.mutopiaproject.org), which is in the public domain. The last chord leaves out one C of five notes,
// as the instrument has four voices.
import type { Note, Song } from '../core/song';
import { bars, example, makeSong, melody } from './songKit';

/** The five notes of each bar, from the lowest, four bars to a line. */
const CHORDS = [
  'C4 E4 G4 C5 E5', 'C4 D4 A4 D5 F5', 'B3 D4 G4 D5 F5', 'C4 E4 G4 C5 E5',
  'C4 E4 A4 E5 A5', 'C4 D4 F#4 A4 D5', 'B3 D4 G4 D5 G5', 'B3 C4 E4 G4 C5',
  'A3 C4 E4 G4 C5', 'D3 A3 D4 F#4 C5', 'G3 B3 D4 G4 B4', 'G3 A#3 E4 G4 C#5',
  'F3 A3 D4 A4 D5', 'F3 G#3 D4 F4 B4', 'E3 G3 C4 G4 C5', 'E3 F3 A3 C4 F4',
  'D3 F3 A3 C4 F4', 'G2 D3 G3 B3 F4', 'C3 E3 G3 C4 E4', 'C3 G3 A#3 C4 E4',
  'F2 F3 A3 C4 E4', 'F#2 C3 A3 C4 D#4', 'G#2 F3 B3 C4 D4', 'G2 F3 G3 B3 D4',
  'G2 E3 G3 C4 E4', 'G2 D3 G3 C4 F4', 'G2 D3 G3 B3 F4', 'G2 D#3 A3 C4 F#4',
  'G2 E3 G3 C4 G4', 'G2 D3 G3 C4 F4', 'G2 D3 G3 B3 F4', 'C2 C3 G3 A#3 E4',
];

/** The names of the chords, a bar each. In bar 23 the C is on its way from one chord to the next, and in the last three the bass stays on C. */
const NAMES = `C Dm7/C G7/B C Am/C D7/C G/B Cmaj7/B Am7 D7 G C#dim7/G Dm/F Bdim7/F C/E Fmaj7/E
  Dm7 G7 C C7 Fmaj7 F#dim7 G#dim7 G7 C/G Gsus4 G7 F#dim7/G C/G Gsus4 G7 C7 F/C G7/C C`;

/** Half a bar: the two lowest notes are held, and the other three go round twice in sixteenths. */
function half(chord: string, at: number): Note[] {
  const [bass, tenor, ...upper] = melody(chord).map(n => n.pitch);
  const note = (pitch: number, start: number, length: number): Note => ({ pitch, start: at + start, length, vel: 0.8 });
  return [note(bass, 0, 2), note(tenor, 0.25, 1.75), ...[...upper, ...upper].map((p, i) => note(p, 0.5 + i / 4, 0.25))];
}

/** A bar near the end that breaks the pattern: its two held notes, and the running ones after them. */
const closing = (bass: string, tenor: string, run: string): Note[] => [
  ...melody(`4/ ${bass}`), ...melody(`0.25/ - 3.75/ ${tenor}`), ...melody(`0.25/ - - ${run}`),
];

/** The song: a clip for every four bars, and one for the end. Its sections go by the harmony. */
export const prelude = (name: string): Song => makeSong(name, 66, [{
  name: 'Keys', instrument: example('Lute keys'), vol: 0.7,
  clips: [
    ...Array.from({ length: CHORDS.length / 4 }, (_, i) =>
      bars(4 * i, 4 * i + 4, CHORDS.slice(4 * i, 4 * i + 4).flatMap((c, k) => [...half(c, 4 * k), ...half(c, 4 * k + 2)]))),
    bars(32, 35, [
      ...closing('C2', 'C3', 'F3 A3 C4 F4 C4 A3 C4 A3 F3 A3 F3 D3 F3 D3'),
      ...closing('C2', 'B2', 'G4 B4 D5 F5 D5 B4 D5 B4 G4 B4 D4 F4 E4 D4').map(n => ({ ...n, start: n.start + 4 })),
      ...melody('4/ C2+E4+G4+C5').map(n => ({ ...n, start: n.start + 8 })),
    ]),
  ],
}], { vol: 0.67, sections: [['Opening', 0], ['To G', 4], ['Back to C', 11], ['Darker', 19], ['Over a low G', 23], ['Ending', 31]], key: { root: 0, scale: 'major' }, chords: NAMES });
