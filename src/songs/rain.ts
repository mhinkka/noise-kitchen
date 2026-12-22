// Example song: a mellow piece in D major whose melody and bells are chance: TURING and LFOs go through QUANT, which takes its notes
// from the chords of the song. Bass and pad are one bar each, and follow the same chords.
import type { Song } from '../core/song';
import { bars, detached, example, following, hold, makeSong, melody } from './songKit';

/** The chord that the bass and the pad are written over. */
const OVER = 'Dmaj7';
const BASS = detached(melody('1.5/ D2 0.5/ D2 1/ A2 0.5/ - F#2'), 0.9);
const PAD = melody('4/ D3+A3+C#4+F#4');

const HOME = 'Dmaj7 Bm7 Gmaj7 A', AWAY = 'Em7 F#m7 Gmaj7 A7';
const CHORDS = [HOME, HOME, HOME, HOME, AWAY, AWAY, HOME, HOME, HOME, AWAY, AWAY, 'Dmaj7 Bm7 Gmaj7 Dmaj7'].join(' ');

/** A soft beat: kick C2, side stick C#2, closed hat F#2. */
const BEAT = melody('70% 1.5/ C2 1/ C2 1.5/ - | 1/ - 55% C#2 1/ - C#2 | 0.5/ 35% F#2 20% F#2 35% F#2 20% F#2 35% F#2 20% F#2 35% F#2 25% F#2');

/** The song, in bars: pad and bells 0–4, the melody to 8, everything to 24, a rest for the melody to 28, everything to 40, and it thins out to 48. */
export const rain = (name: string): Song => makeSong(name, 84, [
  { name: 'Drums', instrument: example('GM drum kit'), clips: [bars(8, 24, BEAT, 1), bars(28, 40, BEAT, 1)], vol: 0.95 },
  { name: 'Bass', instrument: example('Fat bass'), clips: [following(bars(8, 44, BASS, 1), 'shape', OVER)], vol: 0.24 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [following(bars(0, 48, PAD, 1), 'near', OVER)], vol: 0.24, pan: -0.15 },
  { name: 'Melody', instrument: example('Wandering melody'), clips: [hold(4, 24), hold(28, 46)], vol: 1.1, pan: 0.1 },
  { name: 'Bells', instrument: example('Gated bells'), clips: [hold(0, 8), hold(20, 47)], vol: 0.32, pan: 0.25 },
], { sections: [['Intro', 0], ['Verse', 8], ['Chorus', 16], ['Break', 24], ['Verse', 28], ['Chorus', 36], ['Outro', 44]], key: { root: 2, scale: 'major' }, chords: CHORDS });
