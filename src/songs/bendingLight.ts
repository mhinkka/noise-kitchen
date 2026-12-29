// Example song: an electronic piece in B minor, written for Noise Kitchen around the wavetable oscillator WAVE. All its pitched sounds are WAVEs, and lines along the
// song move them through their tables: that is what makes the pad open and the plucks brighten.
import type { Song } from '../core/song';
import { bars, detached, example, makeSong, melody, swell } from './songKit';

/** The chords, a bar each: the bass note in two octaves, the notes of the pad, and those the plucks go over. */
const CHORDS = {
  Bm7: { low: 'B1', high: 'B2', pad: 'D3+F#3+A3+B3', up: ['B3', 'D4', 'F#4', 'A4'] },
  Gmaj7: { low: 'G1', high: 'G2', pad: 'D3+F#3+G3+B3', up: ['B3', 'D4', 'F#4', 'G4'] },
  D: { low: 'D2', high: 'D3', pad: 'D3+F#3+A3+D4', up: ['A3', 'D4', 'F#4', 'A4'] },
  A: { low: 'A1', high: 'A2', pad: 'C#3+E3+A3+C#4', up: ['A3', 'C#4', 'E4', 'A4'] },
  Em7: { low: 'E2', high: 'E3', pad: 'D3+E3+G3+B3', up: ['B3', 'D4', 'E4', 'G4'] },
  'F#m7': { low: 'F#1', high: 'F#2', pad: 'C#3+E3+F#3+A3', up: ['A3', 'C#4', 'E4', 'F#4'] },
  G: { low: 'G1', high: 'G2', pad: 'D3+G3+B3+D4', up: ['B3', 'D4', 'G4', 'B4'] },
  Bm: { low: 'B1', high: 'B2', pad: 'D3+F#3+B3+D4', up: ['B3', 'D4', 'F#4', 'B4'] },
};
type Name = keyof typeof CHORDS;
type Chord = typeof CHORDS[Name];
const ROUND: readonly Name[] = ['Bm7', 'Gmaj7', 'D', 'A', 'Bm7', 'Gmaj7', 'Em7', 'F#m7'], LIFT: readonly Name[] = ['G', 'A', 'Bm', 'D', 'G', 'A', 'F#m7', 'Bm'];
/** Before each chorus: the last chords of the round, held longer. */
const RISE: readonly Name[] = ['Em7', 'Em7', 'F#m7', 'F#m7'], END: readonly Name[] = ['Bm7', 'Gmaj7', 'D', 'A', 'Bm'];
/** Bars written for each chord of a round. */
const over = (round: readonly Name[], bar: (c: Chord) => string) => melody(round.map(n => bar(CHORDS[n])).join(' '));

const pad = (round: readonly Name[]) => over(round, c => `4/ ${c.pad}`);
const walk = (round: readonly Name[]) => detached(over(round, ({ low, high }) => `1.5/ ${low} 1/ ${low} 0.5/ - ${high} ${low}`), 0.85);
const drive = (round: readonly Name[]) => detached(over(round, ({ low, high }) => `0.5/ ${low} ${low} ${high} ${low} ${low} ${low} ${high} ${low}`), 0.8);
const plucks = (round: readonly Name[]) => detached(over(round, ({ up: [a, b, c, d] }) => `0.25/ ${Array(2).fill(`70% ${a} 45% ${c} ${d} ${c} 60% ${b} 45% ${d} ${c} ${b}`).join(' ')}`), 0.8);
/** Few notes, high up, in the gaps of the tune. */
const BELLS = melody(`3/ - 0.5/ F#5 A5   2/ B5 -   3/ - 0.5/ E5 F#5   2/ A5 -   3/ - 0.5/ F#5 A5   2/ D6 1/ B5 -   3/ - 0.5/ D6 B5   2/ A5 1/ F#5 -`);
const TALK = melody(`1.5/ F#4 0.5/ E4 1/ D4 B3   3/ D4 1/ -   1.5/ F#4 0.5/ G4 1/ A4 F#4   3/ E4 1/ -
  1.5/ F#4 0.5/ A4 1/ B4 A4   2/ F#4 1/ D4 -   1.5/ G4 0.5/ F#4 1/ E4 D4   3/ C#4 1/ -`);
const HOOK = melody(`0.5/ D5 D5 - B4 1/ D5 0.5/ E5 D5   1.5/ C#5 0.5/ A4 1/ E5 C#5   0.5/ D5 D5 - B4 1/ D5 0.5/ E5 F#5   2/ F#5 1/ D5 A4
  0.5/ G5 G5 - D5 1/ G5 0.5/ F#5 E5   1.5/ E5 0.5/ C#5 1/ E5 A5   1.5/ F#5 0.5/ E5 1/ C#5 A4   3/ B4 1/ -`);

/** Kick C2, snare D2, clap D#2, closed hat F#2, open hat A#2, crash C#3. */
const SOFT = melody(`2/ 85% C2 75% D2 | 1.5/ - 0.5/ 60% C2 2/ - | 0.5/ ${'45% F#2 30% F#2 '.repeat(4)}`);
const FULL = melody(`95% C2 C2 C2 C2 | - 88% D2+D#2 - D2+D#2 | 0.5/ - 55% A#2 - A#2 - A#2 - A#2 | 0.25/ ${'45% F#2 25% F#2 - - '.repeat(4)}`);
const ROLL = [...melody('85% C2 C2 C2 C2 C2 C2 C2 C2 C2 C2 C2 C2'), ...swell(melody(`1/ ${'D2 '.repeat(8)} 0.5/ ${'D2 '.repeat(8)} 0.25/ ${'D2 '.repeat(12)}`), 0.25, 0.9)];
const CRASH = melody('4/ 80% C#3');

/** The song, in bars: intro 0–8, verse to 24, rise to 28, chorus to 44, break to 52, rise to 56, chorus to 72, and an end of five bars. */
export const bendingLight = (name: string): Song => makeSong(name, 108, [
  { name: 'Drums', instrument: example('GM drum kit'), clips: [
    bars(8, 24, SOFT, 1), bars(24, 28, ROLL), bars(28, 44, FULL, 1), bars(52, 56, ROLL), bars(56, 72, FULL, 1), bars(72, 73, CRASH)], vol: 0.74 },
  { name: 'Bass', instrument: example('Snarling bass'), clips: [
    bars(8, 24, walk(ROUND), 8), bars(28, 44, drive(LIFT), 8), bars(56, 72, drive(LIFT), 8), bars(72, 77, over(END, c => `4/ ${c.low}`))], vol: 0.8, duck: { under: 'Drums', depth: 4 },
    lines: { 'wave.pos': [[0, 0.04], [24, 0.08], [28, 0.16], [44, 0.22], [56, 0.16], [72, 0.3], [73, 0.02]] } },
  { name: 'Pad', instrument: example('Rising tide'), clips: [
    bars(0, 24, pad(ROUND), 8), bars(24, 28, pad(RISE)), bars(28, 44, pad(LIFT), 8), bars(44, 52, pad(ROUND)), bars(52, 56, pad(RISE)), bars(56, 72, pad(LIFT), 8), bars(72, 77, pad(END))], vol: 0.25, duck: { under: 'Drums', depth: 6 },
    lines: { 'wave.pos': [[0, 0], [8, 0.35], [24, 0.4], [28, 1], [44, 0.75], [45, 0.05], [52, 0.35], [56, 1], [72, 0.9], [77, 0]] } },
  { name: 'Plucks', instrument: example('Bright plucks'), clips: [
    bars(4, 8, swell(plucks(ROUND.slice(0, 4)), 0.25, 0.6)), bars(16, 24, plucks(ROUND)), bars(24, 28, swell(plucks(RISE), 0.4, 0.8)), bars(28, 44, plucks(LIFT), 8), bars(52, 56, swell(plucks(RISE), 0.3, 0.8)),
    bars(56, 72, plucks(LIFT), 8), bars(72, 76, swell(plucks(END.slice(0, 4)), 0.6, 0.2))], vol: 0.32, pan: 0.2,
    lines: { 'wave.pos': [[0, 0.05], [16, 0.12], [24, 0.12], [28, 0.4], [44, 0.3], [52, 0.05], [56, 0.45], [72, 0.4], [76, 0.02]] } },
  { name: 'Bells', instrument: example('Glass bells'), clips: [bars(0, 8, swell(BELLS, 0.6)), bars(16, 24, swell(BELLS, 0.5)), bars(44, 52, swell(BELLS, 0.7))], vol: 0.4, pan: -0.3 },
  { name: 'Voice', instrument: example('Talking lead'), clips: [bars(8, 24, TALK, 8), bars(44, 52, swell(TALK, 0.7))], vol: 0.39, pan: -0.05 },
  { name: 'Lead', instrument: example('Tearing lead'), clips: [bars(28, 44, HOOK, 8), bars(56, 72, HOOK, 8)], vol: 0.51,
    lines: { 'wave.warp': [[28, 0], [44, 0.12], [56, 0.05], [72, 0.25]] } },
], { vol: 0.95, sections: [['Intro', 0], ['Verse', 8], ['Rise', 24], ['Chorus', 28], ['Break', 44], ['Rise', 52], ['Chorus', 56], ['Outro', 72]], key: { root: 11, scale: 'minor' },
  chords: [ROUND, ROUND, ROUND, RISE, LIFT, LIFT, ROUND, RISE, LIFT, LIFT, END].flat().join(' ') });
