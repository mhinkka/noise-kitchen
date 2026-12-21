// Example song: a house track in C minor, arranged with clips: an intro, a groove, a break and a drop. It mixes written
// notes with sequencers. A sequencer follows the song by itself, and here it is heard only while its track holds a
// note, so a clip switches it on and off.
import type { Song } from '../core/song';
import { bars, example, hold, makeSong, melody } from './songKit';

/** The four chords that go round, a bar each, in C minor: Cm7, A♭maj7, Fm7 and Gm7. */
const CHORDS = ['C4+D#4+G4+A#4', 'C4+D#4+G4+G#4', 'C4+D#4+F4+G#4', 'A#3+D4+F4+G4'];
const BASS = ['C2', 'G#1', 'F2', 'G1'];

const KICK = melody('0.25/ C4 0.75/ - 0.25/ C4 0.75/ - 0.25/ C4 0.75/ - 0.25/ C4');
const BASSLINE = melody(BASS.map(n => `0.5/ - 0.25/ ${n} ${n} 0.5/ - ${n} 0.5/ - 0.25/ ${n} ${n} 0.5/ - ${n}`).join(' '));
const STABS = melody(CHORDS.map(c => `0.25/ ${c} 0.5/ - 0.25/ ${c} 0.5/ - 0.25/ ${c} 0.75/ - 0.25/ ${c} 1.25/ -`).join(' '));
/** The same chords, an octave lower. */
const PADS = melody(CHORDS.map(c => `4/ ${c.replace(/\d/g, octave => String(+octave - 1))}`).join(' '));
const TUNE = melody('1.5/ G5 0.5/ A#5 2/ C6 1.5/ G5 0.5/ D#5 2/ G#5 1.5/ F5 0.5/ G5 2/ G#5 1.5/ G5 0.5/ F5 2/ D5');

/** The song, in bars: intro 0–8, groove 8–24, break 24–32, drop 32–48, and an outro to 56. */
export const house = (name: string): Song => makeSong(name, 124, [
  { name: 'Kick', instrument: example('Kick drum'), clips: [bars(0, 24, KICK, 1), bars(32, 56, KICK, 1)], vol: 0.85 },
  { name: 'Tops', instrument: example('Gated tops'), clips: [hold(4, 24), hold(30, 52)], vol: 1.3 },
  { name: 'Bass', instrument: example('Fat bass'), clips: [bars(8, 24, BASSLINE, 4), bars(32, 52, BASSLINE, 4)], vol: 0.65 },
  { name: 'Stabs', instrument: example('House stabs'), clips: [bars(8, 24, STABS, 4), bars(32, 48, STABS, 4)], vol: 0.6, pan: -0.2 },
  { name: 'Acid', instrument: example('Gated acid'), clips: [hold(16, 24), hold(40, 54)], vol: 0.6, pan: 0.25 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [bars(24, 32, PADS, 4), bars(32, 48, PADS, 4)], vol: 0.3 },
  { name: 'Bell', instrument: example('Electric bell'), clips: [bars(24, 32, TUNE, 4), bars(40, 48, TUNE, 4)], vol: 0.55, pan: 0.2 },
]);
