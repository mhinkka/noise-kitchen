// Example song: cheerful pop with a waltz in the middle, written for Noise Kitchen. It shows three things together: bars that change
// their length, a key that changes on the way, and linked clips, which play the same notes in both keys because they follow the chords.
import type { SongKey } from '../core/scales';
import { makeClip, type Clip, type Note, type Song } from '../core/song';
import { barStarts, detached, example, following, linked, makeSong, melody, swell } from './songKit';

/** The key of the song, in which all its notes are written, and the one it ends in, a whole tone higher. */
const D: SongKey = { root: 2, scale: 'major' }, E: SongKey = { root: 4, scale: 'major' };

/** The song, in bars: intro 0–4, verse to 12, chorus to 20, verse to 28, chorus to 36, the waltz to 52, one short bar, the chorus twice in E to 69, and an end to 73. */
const METERS = [[36, 3], [52, 2], [53, 4]] as const;
const at = barStarts(METERS);

const VERSE = 'D Bm G A D Bm Em A', CHORUS = 'G A F#m Bm G A D D';
/** Two bars to a chord, and B at the end, which leads to E. */
const WALTZ = '6/ Bm G D A Em G A B';
const CHORDS = `D Bm G A ${VERSE} ${CHORUS} ${VERSE} ${CHORUS} ${WALTZ} 2/ B7 4/ A B G#m C#m A B E E A B G#m C#m A B E E A B E E`;

const VERSE_TUNE = melody(`0.5/ - A4 D5 E5 1/ F#5 A5   1.5/ F#5 0.5/ E5 2/ D5   0.5/ - B4 D5 E5 1/ D5 B4   3/ C#5 1/ -
  0.5/ - A4 D5 E5 1/ F#5 A5   1.5/ B5 0.5/ A5 2/ F#5   0.5/ - G5 F#5 E5 1/ D5 B4   1.5/ E5 0.5/ D5 1/ C#5 -`);
const CHORUS_TUNE = melody(`1.5/ D5 0.5/ B4 1/ D5 G5   1.5/ E5 0.5/ C#5 1/ E5 A5   1.5/ A5 0.5/ G5 1/ F#5 C#5   3/ F#5 0.5/ E5 D5
  1.5/ D5 0.5/ B4 1/ D5 G5   1.5/ E5 0.5/ F#5 1/ G5 E5   1.5/ F#5 0.5/ E5 2/ F#5   3/ D5 1/ -`);
const WALTZ_TUNE = melody(`2/ F#5 1/ D5   2/ B4 1/ D5   2/ G5 1/ F#5   1/ E5 D5 B4   2/ A5 1/ F#5   1/ D5 E5 F#5   3/ E5   1/ C#5 D5 E5
  2/ G5 1/ E5   1/ B4 E5 G5   2/ B5 1/ A5   1/ G5 F#5 D5   2/ C#5 1/ E5   1/ A5 G5 E5   3/ F#5   2/ D#5 1/ F#5`);
/** Long high notes over the last choruses. */
const ABOVE = melody('4/ C#6 B5 B5 G#5 C#6 D#6 2/ E6 D#6 3/ E6 1/ -');
const END_TUNE = melody('1.5/ C#5 0.5/ E5 2/ A5   1.5/ B5 0.5/ A5 2/ F#5   4/ G#5   3/ E5 1/ -');

/** One bar each, over the chord of D: the song's chords make the rest of them. */
const BASS = detached(melody('1.5/ D2 0.5/ D2 1/ A2 0.5/ D2 F#2'), 0.85), BASS_3 = detached(melody('2/ D2 1/ A2'), 0.85);
const PICKING = swell(detached(melody('0.5/ D4 A4 F#4 A4 D5 A4 F#4 A4'), 0.9), 0.68);
const STRUMS = detached(melody('70% 1.5/ D4+F#4+A4 1/ 60% D4+F#4+A4 1.5/ 65% D4+F#4+A4'), 0.75), STRUMS_3 = detached(melody('55% 1/ - D4+F#4+A4 D4+F#4+A4'), 0.5);
const PAD = melody('4/ D3+F#3+A3+D4'), PAD_3 = melody('3/ D3+F#3+A3+D4');

/** Kick C2, side stick C#2, snare D2, clap D#2, toms F2 and A2, closed hat F#2, open hat A#2, crash C#3. */
const HATS = '0.5/ 50% F#2 30% F#2 50% F#2 30% F#2 50% F#2 30% F#2 50% F#2 45% A#2';
const LIGHT = melody(`85% C2 60% C#2 0.5/ 85% C2 70% C2 1/ 60% C#2 | ${HATS}`);
const BEAT = melody(`90% C2 85% D2+D#2 0.5/ 90% C2 75% C2 1/ 85% D2+D#2 | ${HATS}`);
const BRUSH = melody('80% C2 45% C#2 45% C#2 | 0.5/ 45% F#2 - 40% F#2 25% F#2 40% F#2 -');
const FILL = melody('0.25/ 70% D2 60% D2 80% D2 D2 85% A2 A2 90% F2 F2');

/** A clip over some bars. every: repeats its first so many beats. */
const over = (from: number, to: number, notes: Note[], every?: number): Clip => {
  const clip = makeClip(at(from), at(to) - at(from), notes);
  return every ? { ...clip, loop: every } : clip;
};
/** Clips that hold one bar and follow the chords. */
const bar = (from: number, to: number, notes: Note[], way: 'shape' | 'near' = 'shape', beats = 4) => following(over(from, to, notes, beats), way, 'D', D);

/** Where the parts that come again start. */
const VERSES = [at(4), at(20)], CHORUSES = [at(12), at(28), at(53), at(61)], LAST = [at(53), at(61)];

/** Waltz in the middle. */
export const waltz = (name: string): Song => makeSong(name, 116, [
  { name: 'Drums', instrument: example('GM drum kit'), clips: [
    ...linked(over(4, 12, LIGHT, 4), VERSES), ...linked(over(12, 20, BEAT, 4), CHORUSES), over(36, 52, BRUSH, 3), over(52, 53, FILL), over(69, 72, LIGHT, 4)], vol: 0.68 },
  { name: 'Bass', instrument: example('Finger bass'), clips: [
    ...linked(bar(4, 12, BASS), VERSES), ...linked(bar(12, 20, BASS), CHORUSES), bar(36, 52, BASS_3, 'shape', 3), bar(69, 72, BASS)], vol: 0.43 },
  { name: 'Keys', instrument: example('Electric grand piano'), clips: [
    bar(0, 4, PICKING), ...linked(bar(4, 12, PICKING), VERSES), ...linked(bar(12, 20, STRUMS), CHORUSES), bar(36, 52, STRUMS_3, 'shape', 3), bar(69, 72, PICKING)], vol: 0.27, pan: 0.25 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [
    bar(0, 4, PAD, 'near'), ...linked(bar(12, 20, PAD, 'near'), CHORUSES), bar(36, 52, PAD_3, 'near', 3), bar(69, 73, PAD, 'near')], vol: 0.17, pan: -0.25 },
  { name: 'Whistle', instrument: example('Whistle'), clips: [
    ...linked(over(4, 12, VERSE_TUNE), VERSES), ...linked(over(53, 61, swell(ABOVE, 0.45)), LAST)], vol: 0.63, pan: -0.1 },
  { name: 'Brass', instrument: example('Synth brass'), clips: [
    ...linked(following(over(12, 20, CHORUS_TUNE), 'shape', CHORUS, D), CHORUSES), over(69, 73, END_TUNE)], vol: 0.65, pan: 0.05 },
  { name: 'Accordion', instrument: example('Accordion'), clips: [over(36, 52, WALTZ_TUNE)], vol: 0.6, pan: 0.1 },
], { meters: METERS, key: D, keys: [[53, E]], chords: CHORDS,
  sections: [['Intro', 0], ['Verse', 4], ['Chorus', 12], ['Verse', 20], ['Chorus', 28], ['Waltz', 36], ['Chorus', 53], ['Chorus', 61], ['Outro', 69]] });
