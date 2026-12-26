// Example song: a slow ambient piece in A minor. A few long notes are written; the bells choose their own, so it is never
// the same twice. Their track holds a note for as long as they may play.
import type { Song } from '../core/song';
import { bars, example, hold, makeSong, melody, progression } from './songKit';

/** The chords that go round, two bars each, for the row over the tracks, which the bells follow, and as the pad plays them. */
const NAMES = progression('8/ Am9 Fmaj7 Cmaj7 G6');
const CHORDS = melody('8/ A3+C4+E4+B4 F3+A3+C4+E4 G3+C4+E4+B4 G3+B3+D4+E4');
const ROOTS = melody('8/ A2 F2 C3 G2');
const VOICE = melody('6/ E5 2/ D5 8/ C5 6/ B4 2/ C5 8/ D5');

/** The song, in bars: the pad and the bells come in first, then the low notes and the choir, and they leave one by one. */
export const ambient = (name: string): Song => makeSong(name, 60, [
  { name: 'Bells', instrument: example('Gated bells'), clips: [hold(2, 38)], vol: 0.9 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [bars(0, 40, CHORDS, 8)], vol: 0.4 },
  { name: 'Low notes', instrument: example('String pad'), clips: [bars(8, 40, ROOTS, 8)], vol: 0.9 },
  { name: 'Choir', instrument: example('Choir pad'), clips: [bars(16, 32, VOICE, 8)], vol: 1, pan: 0.15 },
], { vol: 0.6, sections: [['Intro', 0], ['Low notes', 8], ['Choir', 16], ['Outro', 32]], key: { root: 9, scale: 'minor' }, chords: Array<typeof NAMES>(5).fill(NAMES).flat() });
