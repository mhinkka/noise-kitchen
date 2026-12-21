// The notes of the first movement of Mozart’s Eine kleine Nachtmusik, KV 525, in the notation of songKit.ts.
// From the edition by Mike Blackstock for the Mutopia Project (Mutopia-2018/08/04-2230, https://www.mutopiaproject.org), which is in the public domain.
// Changed: converted from MIDI, with more difference between loud and soft.
// Written by tools/midiToScore.ts.
import type { Score } from './songKit';

/** The first violins. */
export const VIOLIN_1: Score = {
  phrases: [
    '70% G5+B4+D4 0.5/ - D5 1/ G5 0.5/ - D5 G5 D5 G5 B5 1/ D6 - C6 0.5/ - A5 1/ C6 0.5/ - A5 C6 A5 F#5 A5 1/ D5 - 0.5/ G5+B4+D4 - 1.5/ G5 0.5/ B5 A5 G5 G5 F#5 1.5/ F#5 0.5/ A5 C6 F#5 A5 G5 1.5/ G5 0.5/ B5 A5 G5 G5 F#5 1.5/ F#5 0.5/ A5 C6 F#5',
    '70% 0.5/ G5 0.4375/ G5 0.0625/ G5 0.5/ F#5 0.25/ E5 F#5 0.5/ G5 0.4375/ G5 0.0625/ B5 0.5/ A5 0.25/ G5 A5 0.5/ B5 0.4375/ B5 0.0625/ D6 0.5/ C6 0.25/ B5 C6 1/ D6 - 60% 2/ D5 1.9375/ E5 0.0625/ D5 1/ C5 0.9375/ C5 0.0625/ C5 1/ B4 0.9375/ B4 0.0625/ B4 1/ A4 A4 0.5/ G4 F#4 E4 F#4 G4 - A4 - B4 1.5/ - 2/ D5 E5 0.5/ D5 C5 C5 C5 C5 B4 B4 B4',
    '60% 0.5/ B4 A4 A4 A4 G4 F#4 E4 F#4 95% 2.5/ G4+G3 60% 0.25/ G4 0.125/ F#4 G4 0.5/ A4 F#4 95% 2.5/ B4 60% 0.25/ B4 0.125/ A4 B4 0.5/ C5 A4 2/ D5 1/ E5 F#5 G5 A5 B5 C#6 1.5/ D6 0.5/ A5 0.75/ C#6 0.25/ A5 0.75/ C#6 0.25/ A5 1.5/ D6 0.5/ A5 0.75/ C#6 0.25/ A5 0.75/ C#6 0.25/ A5 0.5/ D6 1/ D6+F#5 D6+F#5 D6+F#5 D6 D6+E5 D6+E5 D6+E5 0.5/ D6+E5 | 31.5/ - 60% 0.5/ F#5 E5',
    '60% 0.5/ C#6+E5 A5 D6 A5 C#6 A5 D6 A5 C#6 A4 A4 A4 1/ A4 - 1.5/ A5 1:6/ G5 F#5 E5 0.5/ D5 - B5 - G5 - E5 - A5 1.5/ - F#5 1:6/ E5 D5 C#5 0.5/ B4 - G5 - 2/ F#5 1/ E5 1.5/ - 0.5/ A5 A5 A5 A5 A5 A5 A5',
    '60% 0.5/ A5 A5 A5 A5 A5 A5 B5 C#6 C#6 D6 - B5 B5 A5 - C#5 1/ D5 0.5/ - A5 D6 C#6 B5 A5 B5 A5 - A5 A5 A5 A5 A5 B5 A5 - A5 D6 C#6 B5 A5 B5 A5 - A5 A5 A5 A5 A5 B5 A5 1/ - 75% 1.5/ B5+B4 1:6/ A5 G5 F#5 1/ G5 - 1.5/ A5+A4 1:6/ G5 F#5 E5',
    '75% F#5 - 0.5/ B5 0.25/ C#6 D6 0.5/ C#6 B5 B5 A5 F#5 A5 A5 G5 F#5 E5 1/ D5 0.5/ - 60% A5 D6 C#6 B5 A5 B5 A5 - A5 A5 A5 A5 A5 B5 A5 - A5 D6 C#6 B5 A5 B5 A5 - A5 A5 A5 A5 A5 B5 A5 1/ - 75% 1.5/ B5+B4 1:6/ A5 G5 F#5 1/ G5 - 1.5/ A5+A4 1:6/ G5 F#5 E5',
    '75% F#5 - 0.5/ B5 0.25/ C#6 D6 0.5/ C#6 B5 B5 A5 F#5 A5 A5 G5 F#5 E5 D5 A4 B4 C#5 D5 D5 E5 0.25/ D5 E5 0.5/ F#5 C#5 D5 E5 F#5 F#5 G5 0.25/ F#5 G5 0.5/ A5 A5 A#5 0.25/ G#5 A#5 1/ B5 - 60% 1.5/ B4 0.5/ E5 D5 C#5 B4 A4 D5 - F#5 - D5 1.5/ - 75% 1/ D5+D4 0.5/ - A4 1/ D5 0.5/ - A4',
    '75% 0.5/ D5 A4 D5 F#5 1/ A5 - A5 0.5/ - F#5 1/ A5 0.5/ - F#5 A5 F#5 D#5 F#5 1/ B4 2.5/ - 60% 0.5/ G5 C6 B5 A5 G5 A5 G5 - G5 G5 G5 G5 G5 A5 G5 - G5 C6 B5 A5 G5 A5 G5 - G5 G5 G5 G5 G5 A5 G5 - G5 C6 B5 A5 G5',
    '60% 0.5/ A5 G#5 - G#5 G#5 G#5 G#5 G#5 B5 A5 - A5 C6 A#5 A5 G5 G5 F#5 - F#5 F#5 F#5 F#5 F#5 A5 G5 - D#5 G5 F5 D#5 D5 D5 C#5 - C#5 C#5 C#5 C#5 C#5 E5 D5 - 75% D4 E4 F#4 G4 A4 C5 A#4 - F#4 G4 A4 A#4 C#5 E5 D5 - 60% D5 E5 F#5 G5 A5',
    '60% A#5 B5 C6 C#6 6/ D6 1.5/ F#5 0.25/ E5 F#5 75% 1/ G5 0.5/ - D5 1/ G5 0.5/ - D5 G5 D5 G5 B5 1/ D6 - C6 0.5/ - A5 1/ C6 0.5/ - A5 C6 A5 F#5 A5 1/ D5 - 0.5/ G5 - 1.5/ G5 0.5/ B5 A5 G5',
    '75% 0.5/ G5 F#5 1.5/ F#5 0.5/ A5 C6 F#5 A5 G5 1.5/ G5 0.5/ B5 A5 G5 G5 F#5 1.5/ F#5 0.5/ A5 C6 F#5 G5 0.4375/ G5 0.0625/ G5 0.5/ F#5 0.25/ E5 F#5 0.5/ G5 0.4375/ G5 0.0625/ B5 0.5/ A5 0.25/ G5 A5 0.5/ B5 0.4375/ B5 0.0625/ D6 0.5/ C6 0.25/ B5 C6 1/ D6 - 60% 2/ D5 1.9375/ E5 0.0625/ D5 1/ C5 0.9375/ C5 0.0625/ C5 1/ B4 0.9375/ B4 0.0625/ B4 1/ A4 A4 0.5/ G4 F#4 E4 F#4',
    '60% 0.5/ G4 - A4 - B4 1.5/ - 2/ D5 E5 0.5/ D5 C5 C5 C5 C5 B4 B4 B4 B4 A4 A4 A4 G4 F#4 E4 F#4 95% 2.5/ G4 60% 0.25/ G4 0.125/ F#4 G4 0.5/ A4 F#4 95% 2.5/ B4 60% 0.25/ B4 0.125/ A4 B4 0.5/ C5 A4 2/ D5 1/ E5 F#5 G5 A5 B5 C#6 | 16/ - 95% 2/ G3',
    '60% 1.5/ D6 0.5/ A5 0.75/ C#6 0.25/ A5 0.75/ C#6 0.25/ A5 1.5/ D6 0.5/ A5 0.75/ C#6 0.25/ A5 0.75/ C#6 0.25/ A5 0.5/ D6 A5 C#6 A5 D6 A5 C#6 A5 D6 D4 D4 D4 1/ D4 - 1.5/ D5 1:6/ C5 B4 A4 0.5/ G4 - E5 - C5 - A4 - D5 1.5/ - B5 1:6/ A5 G5 F#5 0.5/ E5 - C6 - 2/ B5 1/ A5',
    '0.5/ - 60% D6 D6 D6 D6 D6 D6 D6 D6 D6 D6 D6 D6 C6 A5 F#5 F#5 G5 - E5 E5 D5 - F#4 1/ G4 0.5/ - D5 G5 F#5 E5 D5 E5 D5 - D5 D5 D5 D5 D5 E5 D5 - D5 G5 F#5 E5 D5 E5 D5 - D5 D5 D5 D5 D5 E5 D5 1/ - 75% 1.5/ E5+E4 1:6/ D5 C5 B4',
    '75% C5 - 1.5/ D5+D4 1:6/ C5 B4 A4 1/ B4 - 0.5/ E5 0.25/ F#5 G5 0.5/ F#5 E5 E5 D5 B4 D5 D5 C5 B4 A4 1/ G4 0.5/ - 60% D5 G5 F#5 E5 D5 E5 D5 - D5 D5 D5 D5 D5 E5 D5 - D5 G5 F#5 E5 D5 E5 D5 - D5 D5 D5 D5 D5 E5 D5 1/ - 75% 1.5/ E6 1:6/ D6 C6 B5',
    '75% C6 - 1.5/ D6+D5 1:6/ C6 B5 A5 1/ B5 - 0.5/ E5 0.25/ F#5 G5 0.5/ F#5 E5 D5 G5 B5 D6 D6 C6 B5 A5 G5 D4 E4 F#4 G4 G4 A4 0.25/ G4 A4 0.5/ B4 F#4 G4 A4 B4 B4 C5 0.25/ B4 C5 0.5/ D5 D5 D#5 0.25/ C#5 D#5 1/ E5 - 60% 1.5/ E4 0.5/ A4 G4 F#4 E4 D4 D5 C#5 C5 B4 D5 C#5 C5 B4',
    '60% 1.5/ E4 0.5/ A4 G4 F#4 E4 D4 D5 E5 F#5 G5 D5 E5 F#5 G5 1/ A5 - 75% D6+D5 - G5 0.5/ - D5 B4 G4 B4 D5 G5 D5 G5 B5 1/ D6 F#5 G5 0.5/ - D5 B4 G4 B4 D5 G5 D5 G5 B5 1/ D6 F#5 G5 - G5',
    '75% G5 0.75/ G4 0.25/ G4 1/ G4',
  ],
  order: [[0, 0], [8, 1], [16, 2], [25, 3], [32, 4], [40, 5], [48, 6], [56, 7], [64, 8], [72, 9], [80, 10], [88, 11], [96, 12], [104, 13], [112, 14], [120, 15], [128, 16], [136, 17]],
};

/** The second violins. */
export const VIOLIN_2: Score = {
  phrases: [
    '75% G5+B4+D4 0.5/ - D5 1/ G5 0.5/ - D5 G5 D5 G5 B5 1/ D6 - C6 0.5/ - A5 1/ C6 0.5/ - A5 C6 A5 F#5 A5 1/ D5 - 0.25/ D4+B3 D4+B3 D4+B3 D4+B3 1/ D4+B3 2/ D4+B3 D4+C4 D4+C4 D4+B3 D4+B3 D4+C4 D4+C4',
    '75% D4+B3 0.5/ C5 C5 D5 D5 C5 0.25/ B4 A4 0.5/ G4 G4 F#4 F#4 1/ G4 - 65% 2/ B4 1.9375/ C5 0.0625/ B4 1/ A4 0.9375/ A4 0.0625/ A4 1/ G4 G4 E4 E4 C4 A3 0.5/ D4 - F#4 - G4 1.5/ - 2/ B4 C5 0.5/ B4 A4 A4 A4 A4 G4 G4 G4',
    '65% E4 0.5/ E4 E4 1/ C4 0.5/ C4 C4 95% 2.5/ B3 65% 0.25/ B3 0.125/ A3 B3 0.5/ C4 A3 95% 2.5/ G4 65% 0.25/ G4 0.125/ F#4 G4 0.5/ A4 F#4 2/ B4 C5 1/ B4 2/ D5 1/ G5 2/ F#5 G5 F#5 G5 0.5/ F#5+D5 1/ F#5+D5 F#5+D5 F#5+D5 0.5/ F#5 E5 1/ E5+D5 E5+D5 E5+D5 0.5/ E5+D5 | 31.5/ - 65% 1/ D5',
    '65% E5 F#5 E5 F#5 0.5/ E5+C#5 A4 A4 A4 1/ A4 - 1.5/ A4 1:6/ G4 F#4 E4 0.5/ D4 - B4 - G4 - E4 - A4 1.5/ - F#4 1:6/ E4 D4 C#4 0.5/ B3 - G4 - 2/ F#4 1/ E4 - 1.5/ A4 1:6/ G4 F#4 E4 0.5/ D4 - B4',
    '65% 0.5/ G4 - E4 - A4 - G4 - G4 F#4 - G5 G5 F#5 - G4 F#4 F#4 G4 G4 A4 A4 F#4 F#4 E4 E4 F#4 F#4 G4 G4 E4 E4 F#4 F#4 G4 G4 A4 A4 F#4 F#4 E4 E4 F#4 F#4 G4 G4 E4 E4 1/ F#4 - 75% 2/ F#5+B4 1/ E5 - 2/ E5+A4',
    '75% 0.5/ D5 F#5 G5 A5 G5 0.25/ A5 B5 0.5/ A5 G5 G5 F#5 D5 F#5 F#5 E5 D5 C#5 D5 65% F#4 G4 G4 A4 A4 F#4 F#4 E4 E4 F#4 F#4 G4 G4 E4 E4 F#4 F#4 G4 G4 A4 A4 F#4 F#4 E4 E4 F#4 F#4 G4 G4 E4 E4 1/ F#4 - 75% 2/ F#5+B4 1/ E5 - 2/ E5+A4',
    '75% 0.5/ D5 F#5 G5 A5 G5 0.25/ A5 B5 0.5/ A5 G5 G5 F#5 D5 F#5 F#5 E5 D5 C#5 D5 A4 B4 C#5 D5 D5 E5 0.25/ D5 E5 0.5/ F#5 C#5 D5 E5 F#5 F#5 G5 0.25/ F#5 G5 0.5/ A5 A5 A#5 0.25/ G#5 A#5 1/ B5 - 65% 4/ G4 0.5/ F#4 - A4 - F#4 1.5/ - 75% 1/ D5 0.5/ - A4 1/ D5 0.5/ - A4',
    '75% 0.5/ D5 A4 D5 F#5 1/ A5 - A5 0.5/ - F#5 1/ A5 0.5/ - F#5 A5 F#5 D#5 F#5 1/ B4 - 65% 0.5/ E4 E4 F4 F4 G4 G4 E4 E4 D4 D4 E4 E4 F4 F4 D4 D4 E4 E4 F4 F4 G4 G4 E4 E4 D4 D4 E4 E4 F4 F4 D4 D4 E4 E4 F4 F4 G4 G4 E4 E4',
    '65% 0.5/ D4 D4 E4 E4 F4 F4 D4 D4 C4 C4 D4 D4 E4 E4 C4 C4 C4 C4 D4 D4 D#4 D#4 C4 C4 A#3 A#3 A3 A3 A#3 A#3 A4 A4 A#4 A#4 A4 A4 A#4 A#4 A4 G4 1/ F#4 0.5/ - 75% D4 E4 F#4 G4 A4 C5 A#4 - F#4 G4 A4 A#4 C#5 E5 D5 - 65% D4 E4 F#4 G4 A4',
    '65% A#4 B4 C5 C#5 0.5/ D5 D5 D5 E5 C5 C5 C5 D5 B4 B4 B4 D5 D5 C5 B4 A4 75% 1/ G4 0.5/ - D5 1/ G5 0.5/ - D5 G5 D5 G5 B5 1/ D6 - C6 0.5/ - A5 1/ C6 0.5/ - A5 C6 A5 F#5 A5 1/ D5 - 2/ D4 D4',
    '75% 2/ D4+C4 D4+C4 D4+B3 D4+B3 D4+C4 D4+C4 1/ D4+B3 0.5/ C5 C5 D5 D5 C5 0.25/ B4 A4 0.5/ G4 G4 F#4 F#4 1/ G4 - 65% 2/ B4 1.9375/ C5 0.0625/ B4 1/ A4 0.9375/ A4 0.0625/ A4 1/ G4 G4 E4 E4 C4 A3',
    '65% 0.5/ D4 - F#4 - G4 1.5/ - 2/ B4 C5 0.5/ B4 A4 A4 A4 A4 G4 G4 G4 1/ E4 0.5/ E4 E4 1/ C4 0.5/ C4 C4 95% 2.5/ B3 65% 0.25/ B3 0.125/ A3 B3 0.5/ C4 A3 95% 2.5/ G4 65% 0.25/ G4 0.125/ F#4 G4 0.5/ A4 F#4 2/ B4 C5 1/ B4 2/ D5 1/ G5',
    '65% 2/ F#5 G5 F#5 G5 1/ F#5 G5 F#5 G5 0.5/ F#5 D4 D4 D4 1/ D4 - 1.5/ D4 1:6/ C4 B3 A3 0.5/ G3 - E4 - C4 - A3 - D4 1.5/ - B4 1:6/ A4 G4 F#4 0.5/ E4 - C5 - 2/ B4 1/ A4',
    '65% 1.5/ D5 1:6/ C5 B4 A4 0.5/ G4 - E5 - C5 - A4 - 1/ D5 0.5/ - C5 C5 B4 - C5 C5 B4 - C4 B3 B3 C4 C4 D4 D4 B3 B3 A3 A3 B3 B3 C4 C4 A3 A3 B3 B3 C4 C4 D4 D4 B3 B3 A3 A3 B3 B3 C4 C4 A3 A3 1/ B3 - 75% 2/ B4+E4',
    '75% A4 - 2/ A4+D4 0.5/ G4 B4 C5 D5 C5 0.25/ D5 E5 0.5/ D5 C5 C5 B4 G4 B4 B4 A4 G4 F#4 G4 65% B3 C4 C4 D4 D4 B3 B3 A3 A3 B3 B3 C4 C4 A3 A3 B3 B4 C5 C5 D5 D5 B4 B4 A4 A4 B4 B4 C5 C5 A4 A4 1/ B4 - 75% 2/ B5',
    '75% A5 - 2/ A5 0.5/ G5 B4 C5 D5 C5 0.25/ D5 E5 0.5/ D5 C5 B4 D5 G5 B5 B5 A5 G5 F#5 G5 D4 E4 F#4 G4 G4 A4 0.25/ G4 A4 0.5/ B4 F#4 G4 A4 B4 B4 C5 0.25/ B4 C5 0.5/ D5 D5 D#5 0.25/ C#5 D#5 1/ E5 - 65% 4/ C4 1/ B3',
    '65% 4/ C4 1/ B3 - B4 - E5 - 75% F#5+D5 - 2/ D4+B3 D4+B3 D4+B3 1/ D4+B3 D4+C4 2/ D4+B3 D4+B3 D4+B3 1/ D4+B3 D4+C4 D4+B3 - B4+D4',
    '75% G5+B4+D4 0.75/ G4+G3 0.25/ G4+G3 1/ G4+G3',
  ],
  order: [[0, 0], [8, 1], [16, 2], [25, 3], [32, 4], [40, 5], [48, 6], [56, 7], [64, 8], [72, 9], [80, 10], [88, 11], [96, 12], [104, 13], [112, 14], [120, 15], [128, 16], [136, 17]],
};

/** The violas. */
export const VIOLA: Score = {
  phrases: [
    '75% G4 0.5/ - D4 1/ G4 0.5/ - D4 G4 D4 G4 B4 1/ D5 - C5 0.5/ - A4 1/ C5 0.5/ - A4 C5 A4 F#4 A4 1/ D4 - 0.5/ G4 G4 G4 G4 G4 G4 G4 G4 A4 A4 A4 A4 A4 C5 F#4 A4 G4 G4 G4 G4 G4 G4 G4 G4 A4 A4 A4 A4 A4 C5 F#4 A4',
    '75% 2/ D4 D4 D4 1/ D4 5/ - 65% 2/ F#3 G3 1/ C4 C4 A3 F#3 0.5/ D3 - D4 - 1/ D4 5/ - 2/ F#4 G4',
    '65% C4 0.5/ C4 C4 1/ A3 0.5/ A3 A3 95% G3 G3 G3 G3 65% G3 G3 G3 G3 95% G3 G3 G3 G3 65% G3 G3 G3 G3 G3 G4 G4 G4 G4 G4 A4 A4 G4 G4 F#4 F#4 G4 G4 E4 E4 2/ A4 A4 A4 A4 0.5/ F#4 G4 A4 G4 F#4 G4 A4 F#4',
    '65% 0.5/ B4 A4 G4 A4 B4 A4 G#4 B4 A4 A4 A4 A4 A4 A4 A4 A4 A4 A3 A3 A3 1/ A3 4/ - 0.5/ F#4 - B3 - G4 - E4 - C#4 1.5/ - 1/ E4 0.5/ D4 - E4 - 2/ D4 1/ C#4 2/ - 1/ C#4 0.5/ D4 - F#4',
    '65% 0.5/ B3 - G3 - E3 - E4 - E4 D4 3/ - 0.5/ D4 D4 E4 E4 F#4 F#4 D4 D4 C#4 C#4 D4 D4 E4 E4 C#4 C#4 D4 D4 E4 E4 F#4 F#4 D4 D4 C#4 C#4 D4 D4 E4 E4 C#4 C#4 D4 75% D4 F#4 E4 D#4 B3 C#4 D#4 E4 G4 E4 D4 C#4 A3 B3 C#4',
    '75% 0.5/ D4 D5 D5 D5 D5 D5 D5 D5 D5 A4 A4 A4 A4 A4 A4 G4 F#4 65% D4 E4 E4 F#4 F#4 D4 D4 C#4 C#4 D4 D4 E4 E4 C#4 C#4 D4 D4 E4 E4 F#4 F#4 D4 D4 C#4 C#4 D4 D4 E4 E4 C#4 C#4 D4 75% D4 F#4 E4 D#4 B3 C#4 D#4 E4 G4 E4 D4 C#4 A3 B3 C#4',
    '75% 0.5/ D4 D5 D5 D5 D5 D5 D5 D5 D5 A4 A4 A4 A4 A4 A4 G4 F#4 A3 B3 C#4 D4 D4 E4 E4 F#4 C#4 D4 E4 F#4 F#4 G4 G4 A4 A4 A#4 A#4 1/ B4 - 65% 3/ E4 0.5/ D4 C#4 D4 - D4 - D4 1.5/ - 75% 1/ D4 0.5/ - A3 1/ D4 0.5/ - A3',
    '75% 0.5/ D4 A3 D4 F#4 1/ A4 - A4 0.5/ - F#4 1/ A4 0.5/ - F#4 A4 F#4 D#4 F#4 1/ B3 - 65% 0.5/ C4 C4 D4 D4 E4 E4 C4 C4 B3 B3 C4 C4 D4 D4 B3 B3 C4 C4 D4 D4 E4 E4 C4 C4 B3 B3 C4 C4 D4 D4 B3 B3 C4 C4 D4 D4 E4 E4 C4 C4',
    '65% 0.5/ B3 B3 C4 C4 D4 D4 B3 B3 A3 A3 B3 B3 C4 C4 A3 A3 A3 A3 A#3 A#3 C4 C4 A3 A3 G3 G3 F#3 F#3 G3 G3 F#4 F#4 G4 G4 F#4 F#4 G4 G3 F#3 G3 1/ A3 0.5/ - 75% D3 E3 F#3 G3 A3 C4 A#3 - F#3 G3 A3 A#3 C#4 E4 D4',
    '65% 0.5/ B4 B4 B4 C5 A4 A4 A4 B4 G4 G4 G4 B4 B4 A4 G4 D4 75% 1/ G4 0.5/ - D4 1/ G4 0.5/ - D4 G4 D4 G4 B4 1/ D5 - C5 0.5/ - A4 1/ C5 0.5/ - A4 C5 A4 F#4 A4 1/ D4 - 0.5/ G4 G4 G4 G4 G4 G4 G4 G4',
    '75% 0.5/ A4 A4 A4 A4 A4 C5 F#4 A4 G4 G4 G4 G4 G4 G4 G4 G4 A4 A4 A4 A4 A4 C5 F#4 A4 2/ D4 D4 D4 1/ D4 5/ - 65% 2/ F#3 G3 1/ C4 C4 A3 F#3',
    '65% 0.5/ D3 - D4 - 1/ D4 5/ - 2/ F#4 G4 1/ C4 0.5/ C4 C4 1/ A3 0.5/ A3 A3 95% G3 G3 G3 G3 65% G3 G3 G3 G3 95% G3 G3 G3 G3 65% G3 G3 G3 G3 G3 G4 G4 G4 G4 G4 A4 A4 G4 G4 F#4 F#4 G4 G4 E4 E4',
    '65% 2/ A4+D4 A4+E4 A4+D4 A4+E4 1/ A4+D4 A4+E4 A4+D4 A4+E4 0.5/ A4+D4 D3 D3 D3 1/ D3 4/ - 0.5/ B3 - E3 - C4 - A3 - F#3 1.5/ - 1/ A4 0.5/ G4 - A4 - 2/ G4 1/ F#4',
    '- 65% F#4 0.5/ G4 - B4 - E4 - C4 - 1/ A3 0.5/ - A4 A4 G4 3/ - 0.5/ G3 G3 A3 A3 B3 B3 G3 G3 F#3 F#3 G3 G3 A3 A3 F#3 F#3 G3 G3 A3 A3 B3 B3 G3 G3 F#3 F#3 G3 G3 A3 A3 F#3 F#3 75% G3 G4 B4 A4 G#4 E4 F#4 G#4',
    '75% 0.5/ A4 C5 A4 G4 F#4 D4 E4 F#4 G4 G4 G4 G4 G4 G4 G4 G4 G4 D4 D4 D4 D4 D4 D4 C4 B3 65% G3 A3 A3 B3 B3 G3 G3 F#3 F#3 G3 G3 A3 A3 F#3 F#3 G3 G4 A4 A4 B4 B4 G4 G4 F#4 F#4 G4 G4 A4 A4 F#4 F#4 75% G4 G4 B4 A4 G#4 E4 F#4 G#4',
    '75% 0.5/ A4 C5 A4 G4 F#4 D4 E4 F#4 G4 G4 G4 G4 G4 G4 G4 G4 G4 B4 D5 D5 D5 D5 D5 C5 B4 D4 E4 F#4 G4 G4 A4 A4 B4 F#3 G3 A3 B3 B3 C4 C4 D4 D4 D#4 D#4 1/ E4 - 65% 3/ A3 0.5/ G3 F#3 1/ G3',
    '65% 3/ A3 0.5/ G3 F#3 1/ G3 - G4 - E4 - 75% A4+D4 - 2/ G3 G3 G3 1/ G3 A3 2/ G3 G3 G3 1/ G3 A3 0.5/ G3 B3 D4 G4 B4 G4 D5 B4',
    '75% G4 0.75/ G3 0.25/ G3 1/ G3',
  ],
  order: [[0, 0], [8, 1], [16, 2], [24, 3], [32, 4], [40, 5], [48, 6], [56, 7], [64, 8], [73, 9], [80, 10], [88, 11], [96, 12], [104, 13], [112, 14], [120, 15], [128, 16], [136, 17]],
};

/** The cellos, which the double basses play an octave lower. */
export const CELLO: Score = {
  phrases: [
    '75% G3 0.5/ - D3 1/ G3 0.5/ - D3 G3 D3 G3 B3 1/ D4 - C4 0.5/ - A3 1/ C4 0.5/ - A3 C4 A3 F#3 A3 1/ D3 - 0.5/ G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3',
    '75% 0.5/ G3 G3 A3 A3 B3 B3 F#3 F#3 G3 G3 A3 A3 1/ B3 5/ - 65% 2/ D3 E3 1/ C3 C3 D3 D3 0.5/ B2 - D3 - 1/ G3 5/ - 2/ D3 E3',
    '65% C3 C3 D3 D3 95% 0.5/ G3 G3 G3 G3 65% G3 G3 G3 G3 95% G3 G3 G3 G3 65% G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 F#3 F#3 G3 G3 E3 E3 4/ D3 D3 0.5/ D3 E3 F#3 E3 D3 E3 F#3 D3',
    '65% 0.5/ G3 A3 B3 A3 G3 A3 B3 G#3 A3 A3 A3 A3 A3 A3 A3 A3 A3 A2 A2 A2 1/ A2 4/ - 0.5/ D#3 - E3 - D3 - C#3 - A2 1.5/ - 1/ A#2 0.5/ B2 - G2 - 1/ A2 1.5/ A3 0.5/ G#3 G3 E3 D3 - E3 - F#3 - D#3',
    '65% 0.5/ E3 - D3 - C#3 - A2 - B2 - G3 - A3 - A2 - 1/ D3 3/ - 1/ A2 3/ - 1/ D3 3/ - 1/ A2 3.5/ - 75% 0.5/ D3 F#3 E3 D#3 B2 C#3 D#3 E3 G3 E3 D3 C#3 A2 B2 C#3',
    '75% 0.5/ D3 D3 E3 F#3 G3 G3 G3 G3 A3 A3 A3 A3 A2 A2 A2 A2 1/ D3 3/ - 65% 1/ A2 3/ - 1/ D3 3/ - 1/ A2 3.5/ - 75% 0.5/ D3 F#3 E3 D#3 B2 C#3 D#3 E3 G3 E3 D3 C#3 A2 B2 C#3',
    '75% 0.5/ D3 D3 E3 F#3 G3 G3 G3 G3 A3 A3 A3 A3 A2 A2 A2 A2 D3 A2 B2 C#3 D3 D3 E3 E3 F#3 C#3 D3 E3 F#3 F#3 G3 G3 A3 A3 A#3 A#3 1/ B3 - 65% 2/ G3 A3 0.5/ D3 - D3 - D3 1.5/ - 75% 1/ D3 0.5/ - A2 1/ D3 0.5/ - A2',
    '75% 0.5/ D3 A2 D3 F#3 1/ A3 - A3 0.5/ - F#3 1/ A3 0.5/ - F#3 A3 F#3 D#3 F#3 1/ B2 - 65% C3 3/ - 1/ G2 3/ - 1/ C3 3/ - 1/ G2 3/ - 1/ C3',
    '65% E3 3/ - 1/ A2 3/ - 1/ D3 3/ - 8/ D#3 1/ D3 0.5/ - 75% D3 E3 F#3 G3 A3 C4 A#3 - F#3 G3 A3 A#3 C#4 E4 D4',
    '65% 4/ D3 75% 1/ G3 0.5/ - D3 1/ G3 0.5/ - D3 G3 D3 G3 B3 1/ D4 - C4 0.5/ - A3 1/ C4 0.5/ - A3 C4 A3 F#3 A3 1/ D3 - 0.5/ G3 G3 G3 G3 G3 G3 G3 G3',
    '75% 0.5/ G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 A3 A3 B3 B3 F#3 F#3 G3 G3 A3 A3 1/ B3 5/ - 65% 2/ D3 E3 1/ C3 C3 D3 D3',
    '65% 0.5/ B2 - D3 - 1/ G3 5/ - 2/ D3 E3 1/ C3 C3 D3 D3 95% 0.5/ G3 G3 G3 G3 65% G3 G3 G3 G3 95% G3 G3 G3 G3 65% G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 G3 F#3 F#3 G3 G3 E3 E3',
    '65% 4/ D3 D3 0.5/ D3 D3 D3 D3 D3 D3 D3 D3 D3 D3 D3 D3 1/ D3 4/ - 0.5/ G#3 - A3 - G3 - F#3 - D3 1.5/ - 1/ D#3 0.5/ E3 - C3 - 1/ D3 1.5/ D4 0.5/ C#4 C4 A3',
    '65% 0.5/ G3 - A3 - B3 - G#3 - A3 - G3 - F#3 - D3 - E3 - C3 - D3 - D3 - 1/ G2 3/ - 1/ D3 3/ - 1/ G2 3/ - 1/ D3 3.5/ - 75% 0.5/ G3 B3 A3 G#3 E3 F#3 G#3',
    '75% 0.5/ A3 C4 A3 G3 F#3 D3 E3 F#3 G3 G3 A3 B3 C4 C4 C4 C4 D4 D4 D4 D4 D3 D3 D3 D3 1/ G3 3/ - 65% 1/ D3 3/ - 1/ G3 3/ - 1/ D3 3.5/ - 75% 0.5/ G3 B3 A3 G#3 E3 F#3 G#3',
    '75% 0.5/ A3 C4 A3 G3 F#3 D3 E3 F#3 G3 G3 A3 B3 C4 C4 C4 C4 D4 D4 D4 D4 D3 D3 D3 D3 G3 D3 E3 F#3 G3 G3 A3 A3 B3 F#3 G3 A3 B3 B3 C4 C4 D4 D4 D#4 D#4 1/ E4 - 65% 2/ C3 D3 1/ G2',
    '65% 2/ C3 D3 1/ G2 3/ - 1/ C3 - 75% D3 - 0.5/ G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 G2 B2 D3 G3 B3 G3 D4 B3',
    '75% G3 0.75/ G2 0.25/ G2 1/ G2',
  ],
  order: [[0, 0], [8, 1], [16, 2], [24, 3], [32, 4], [40, 5], [48, 6], [56, 7], [64, 8], [74, 9], [80, 10], [88, 11], [96, 12], [104, 13], [112, 14], [120, 15], [128, 16], [136, 17]],
};
