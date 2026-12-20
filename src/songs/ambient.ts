// Example song: a slow ambient piece in A minor. A few long notes are written; the bells choose their own, so it is never
// the same twice. Their track holds a note for as long as they may play.
import type { Song } from '../core/song';
import { bars, example, hold, makeSong, melody } from './songKit';

/** The chords that go round, two bars each: Am9, Fmaj7, Cmaj7 and G6. */
const CHORDS = melody('8/ A4+C5+E5+B5 F4+A4+C5+E5 G4+C5+E5+B5 G4+B4+D5+E5');
const ROOTS = melody('8/ A2 F2 C3 G2');
const VOICE = melody('6/ E5 2/ D5 8/ C5 6/ B4 2/ C5 8/ D5');

/** The song, in bars: the pad and the bells come in first, then the low notes and the choir, and they leave one by one. */
export const ambient = (name: string): Song => makeSong(name, 60, [
  { name: 'Bells', instrument: example('Gated bells'), clips: [hold(2, 38)], vol: 0.9 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [bars(0, 40, CHORDS, 8)], vol: 0.4 },
  { name: 'Low notes', instrument: example('String pad'), clips: [bars(8, 40, ROOTS, 8)], vol: 0.6 },
  { name: 'Choir', instrument: example('Choir pad'), clips: [bars(16, 32, VOICE, 8)], vol: 1.6, pan: 0.15 },
]);
