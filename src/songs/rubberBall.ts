// Example song: a cheerful electronic instrumental that hops along on short notes, written for Noise Kitchen. A plucked synth
// has the tune, and a xylophone fills its gaps. Near the end everything moves up a whole tone.
import type { Song } from '../core/song';
import { bars, detached, example, makeSong, melody, moved, progression, swell } from './songKit';

/** The tune, eight bars of short notes. */
const TUNE = detached(melody(`0.5/ G4 B4 D5 - E5 D5 B4 -   G4 B4 E5 - D5 B4 G4 -   E4 G4 C5 - D5 C5 G4 -   F#4 A4 D5 - 1/ A4 -
  0.5/ G4 B4 D5 - E5 D5 B4 -   G4 B4 E5 - D5 B4 G4 -   C5 - C5 B4 A4 - F#4 A4   G4 D4 G4 - 2/ -`), 0.5);
/** What the xylophone answers, in the tune's gaps. */
const ANSWER = detached(melody(`0.5/ - - - G5 - - - G5   - - - G5 - - - E5   - - - E5 - - - E5   - - - F#5 - F#5 E5 D5
  - - - G5 - - - G5   - - - G5 - - - E5   - G5 - - - F#5 - -   - - - G5 D5 B4 G4 -`), 0.6);
/** The long notes of the part between. */
const SONG = melody(`1.5/ E5 0.5/ F#5 1/ G5 E5   1.5/ D5 0.5/ B4 2/ F#4   1.5/ E5 0.5/ D5 1/ C5 E5   3/ D5 1/ -
  1.5/ C5 0.5/ D5 1/ E5 C5   1.5/ B4 0.5/ D5 2/ E5   1/ F#5 E5 D5 A4   3/ D5 1/ -`);

/** Chords for a bar: the two bass notes, and the chord between them. */
const CHORDS = { G: ['G2', 'D2', 'G3+B3+D4'], EM: ['E2', 'B2', 'G3+B3+E4'], C: ['C2', 'G2', 'G3+C4+E4'], D: ['D2', 'A2', 'F#3+A3+D4'], BM: ['B2', 'F#2', 'F#3+B3+D4'], AM: ['A2', 'E2', 'A3+C4+E4'] };
type Name = keyof typeof CHORDS;
const TUNE_ROUND: readonly Name[] = ['G', 'EM', 'C', 'D', 'G', 'EM', 'D', 'G'], SONG_ROUND: readonly Name[] = ['EM', 'BM', 'C', 'G', 'AM', 'EM', 'D', 'D'];
/** The names of the chords, a bar each. */
const names = (round: readonly Name[]) => round.map(n => (n.length > 1 ? `${n[0]}m` : n)).join(' ');
const low = (round: readonly Name[]) => detached(melody('1/ ' + round.map(n => `${CHORDS[n][0]} - ${CHORDS[n][1]} -`).join(' ')), 0.7);
const between = (round: readonly Name[]) => detached(melody('1/ ' + round.map(n => `- ${CHORDS[n][2]} - ${CHORDS[n][2]}`).join(' ')), 0.35);

/** Kick C2, side stick C#2, clap D#2, closed hat F#2, on the kit. */
const HOP = melody('80% C2 60% C#2 80% C2 60% C#2 | 0.5/ - 50% F#2 - 50% F#2 - 50% F#2 - 0.25/ 50% F#2 35% F#2');
const CLAPS = melody('80% C2 80% D#2 80% C2 0.5/ 80% D#2 60% D#2 | 0.5/ - 50% F#2 - 50% F#2 - 50% F#2 - 50% F#2');
/** How far the end is moved up. */
const UP = 2;

/** The song, in bars: intro 0–4, the tune twice to 20, the part between to 28, the tune to 36, a break to 40, the tune twice, higher, to 56, and a last hop. */
export const rubberBall = (name: string): Song => makeSong(name, 140, [
  { name: 'Pluck', instrument: example('Macro pluck'), clips: [
    bars(4, 20, TUNE, 8), bars(28, 36, TUNE), bars(40, 56, moved(TUNE, UP), 8), bars(56, 58, moved(detached(melody('0.5/ G4 B4 D5 G5'), 0.5), UP))], vol: 0.38 },
  { name: 'Xylophone', instrument: example('Xylophone'), clips: [bars(12, 20, swell(ANSWER, 0.6)), bars(28, 36, swell(ANSWER, 0.7)), bars(48, 56, moved(swell(ANSWER, 0.8), UP))], vol: 0.68, pan: 0.35 },
  { name: 'Lead', instrument: example('Square lead'), clips: [bars(20, 28, swell(SONG, 0.75))], vol: 0.81, pan: -0.1 },
  { name: 'Chords', instrument: example('Vibraphone'), clips: [
    bars(12, 20, swell(between(TUNE_ROUND), 0.55)), bars(20, 28, swell(between(SONG_ROUND), 0.55)), bars(28, 36, swell(between(TUNE_ROUND), 0.55)), bars(40, 56, moved(swell(between(TUNE_ROUND), 0.6), UP), 8)], vol: 0.41, pan: -0.3 },
  { name: 'Bass', instrument: example('Fat bass'), clips: [
    bars(0, 4, low(['G', 'G', 'G', 'G'])), bars(4, 20, low(TUNE_ROUND), 8), bars(20, 28, low(SONG_ROUND)), bars(28, 36, low(TUNE_ROUND)), bars(36, 40, low(['G', 'G', 'D', 'D'])),
    bars(40, 56, moved(low(TUNE_ROUND), UP), 8), bars(56, 58, moved(melody('1/ G2 0.5/ - G2'), UP))], vol: 0.36 },
  { name: 'Drums', instrument: example('GM drum kit'), clips: [bars(0, 20, HOP, 1), bars(20, 28, CLAPS, 1), bars(28, 36, HOP, 1), bars(36, 56, CLAPS, 1)], vol: 0.77 },
], { sections: [['Intro', 0], ['Tune', 4], ['Middle', 20], ['Tune', 28], ['Break', 36], ['Tune', 40], ['Outro', 56]], key: { root: 7, scale: 'major' }, chords: [
  ...progression([names(['G', 'G', 'G', 'G']), names(TUNE_ROUND), names(TUNE_ROUND), names(SONG_ROUND), names(TUNE_ROUND), names(['G', 'G', 'D', 'D'])].join(' ')),
  ...progression([names(TUNE_ROUND), names(TUNE_ROUND), names(['G', 'G'])].join(' '), UP)] });
