// Example song: a relaxed tune in A minor whose bass, plucks and pad hold one bar of notes each. Their clips follow the chords of
// the song, which make the whole piece of those three bars; only the drums and the tune are written out.
import type { Song } from '../core/song';
import { bars, detached, example, following, makeSong, melody, swell } from './songKit';

/** The chord that the three repeated bars are written over. */
const OVER = 'Am7';
const BASS = detached(melody('0.75/ A2 0.25/ A2 0.5/ - E3 A3 0.25/ - A2 0.5/ G2 A2'), 0.85);
const PLUCKS = swell(detached(melody('0.5/ A4 E5 0.25/ C5 E5 0.5/ G5 E5 0.25/ C5 D5 0.5/ E5 C5'), 0.7), 0.7, 0.55);
const PAD = melody('4/ A3+C4+E4+G4');

const VERSE = 'Am7 Fmaj7 C G', CHORUS = 'F G Em7 Am7 F G C E7', BRIDGE = 'Dm7 Dm7 Am7 Am7 Dm7 Dm7 E7 E7';
const CHORDS = [VERSE, VERSE, VERSE, VERSE, VERSE, CHORUS, VERSE, VERSE, BRIDGE, CHORUS, CHORUS, 'Fmaj7 G Am7 Am7'].join(' ');

const VERSE_TUNE = melody(`1/ - 0.5/ E5 G5 1/ A5 0.5/ G5 E5   1.5/ C5 0.5/ D5 2/ E5   1/ - 0.5/ E5 D5 1/ C5 0.5/ D5 E5   3/ D5 1/ -
  1/ - 0.5/ E5 G5 1/ A5 0.5/ B5 G5   1.5/ A5 0.5/ G5 2/ E5   1/ - 0.5/ G5 E5 1/ D5 0.5/ C5 E5   3/ D5 1/ -`);
const CHORUS_TUNE = melody(`1.5/ A5 0.5/ G5 1/ F5 A5   1.5/ B5 0.5/ A5 2/ G5   1.5/ G5 0.5/ A5 1/ B5 G5   3/ A5 0.5/ G5 E5
  1.5/ F5 0.5/ G5 1/ A5 C6   1.5/ B5 0.5/ A5 2/ G5   2/ E5 G5   3/ G#5 1/ -`);
const END_TUNE = melody('2/ A5 C6 1.5/ B5 0.5/ A5 2/ G5 4/ A5');

/** Kick C2, snare D2, closed hat F#2, open hat A#2. */
const HATS = '0.5/ 50% F#2 30% F#2 50% F#2 30% F#2 50% F#2 30% F#2 50% F#2 40% A#2';
const BEAT = melody(`90% C2 80% D2 0.5/ - 85% C2 1/ 80% D2 | ${HATS}`);
const FILL = melody('0.5/ 85% C2 D2 0.25/ 60% D2 70% D2 0.5/ 80% D2 0.25/ 80% A2 A2 F2 F2 0.5/ 85% C2 D2');

/** The song, in bars: intro 0–4, verse to 20, chorus to 28, verse to 36, bridge to 44, chorus to 60, and an end to 64. */
export const oneBar = (name: string): Song => makeSong(name, 104, [
  { name: 'Drums', instrument: example('GM drum kit'), clips: [bars(4, 19, BEAT, 1), bars(19, 20, FILL), bars(20, 36, BEAT, 1), bars(43, 44, FILL), bars(44, 62, BEAT, 1)], vol: 0.85 },
  { name: 'Bass', instrument: example('Fat bass'), clips: [following(bars(4, 63, BASS, 1), 'shape', OVER)], vol: 0.26 },
  { name: 'Plucks', instrument: example('Macro pluck'), clips: [following(bars(0, 62, PLUCKS, 1), 'shape', OVER)], vol: 0.24, pan: 0.3 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [following(bars(0, 64, PAD, 1), 'near', OVER)], vol: 0.25, pan: -0.2 },
  { name: 'Tune', instrument: example('Square lead'), clips: [
    bars(12, 20, VERSE_TUNE), bars(20, 28, CHORUS_TUNE), bars(28, 36, VERSE_TUNE), bars(44, 60, CHORUS_TUNE, 8), bars(60, 64, END_TUNE)], vol: 0.6, pan: 0.05 },
], { sections: [['Intro', 0], ['Verse', 4], ['Chorus', 20], ['Verse', 28], ['Bridge', 36], ['Chorus', 44], ['Outro', 60]], key: { root: 9, scale: 'minor' }, chords: CHORDS });
