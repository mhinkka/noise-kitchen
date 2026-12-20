// Example song: Bach's Prelude in C from the first book of The Well-Tempered Clavier. One track, in which nearly
// every bar is five notes played in the same pattern, so the bars are written as their five notes.
// The notes are from the Mutopia Project's edition by Tobias Erbsland (Mutopia-2011/09/12-5,
// https://www.mutopiaproject.org), which is in the public domain. The last chord leaves out one C of five notes,
// as the instrument has four voices.
import type { Note, Song } from '../core/song';
import { build } from '../presetKit';
import { KEYS, OUT, SCOPE } from '../presets/parts';
import { bars, instrument, makeSong, melody } from './songKit';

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

const keys = () => instrument('Prelude keys', 'Keys & plucks',
  'A plucked keyboard with four voices on poly cables, somewhere between a harpsichord and a lute.\n\n' +
  '**Try:**\n- turn **Cutoff** up for a brighter sound\n- turn **D** on ADSR for shorter or longer notes',
  build(
    [KEYS, ['vco', 'vco', { pw: 0.25 }], ['vcf', 'vcf', { cutoff: 700, res: 0.15, cv: 0.45 }], ['env', 'adsr', { a: 0.002, d: 1.6, s: 0.08, r: 0.45 }],
      ['vca', 'vca', { level: 0.6 }], ['chorus', 'chorus', { mix: 0.25 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6, decay: 0.55 }], OUT, SCOPE],
    `keys.pv>vco.voct keys.pg>env.gate vco.tri>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
     vca.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vca.out>scope.ch2`));

/** The song: a clip for every four bars, and one for the end. */
export const prelude = (name: string): Song => makeSong(name, 66, [{
  name: 'Keys', instrument: keys(), vol: 0.7,
  clips: [
    ...Array.from({ length: CHORDS.length / 4 }, (_, i) =>
      bars(4 * i, 4 * i + 4, CHORDS.slice(4 * i, 4 * i + 4).flatMap((c, k) => [...half(c, 4 * k), ...half(c, 4 * k + 2)]))),
    bars(32, 35, [
      ...closing('C2', 'C3', 'F3 A3 C4 F4 C4 A3 C4 A3 F3 A3 F3 D3 F3 D3'),
      ...closing('C2', 'B2', 'G4 B4 D5 F5 D5 B4 D5 B4 G4 B4 D4 F4 E4 D4').map(n => ({ ...n, start: n.start + 4 })),
      ...melody('4/ C2+E4+G4+C5').map(n => ({ ...n, start: n.start + 8 })),
    ]),
  ],
}]);
