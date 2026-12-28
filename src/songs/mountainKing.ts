// Example song: Grieg's In the Hall of the Mountain King, arranged for an orchestra. One tune of four bars is played
// eighteen times, by ever more instruments, louder and faster, so the tune is written once and moved about.
// The notes are after the piano score in the Mutopia Project (Mutopia-2013/12/07-1888, https://www.mutopiaproject.org), which is
// in the public domain; which instruments play them, and the tempo of the end, are Noise Kitchen's.
import type { Note, Song, TempoChange } from '../core/song';
import { bars, detached, makeSong, melody, moved, player, swell } from './songKit';

/** The tune in B minor, at its lowest; its last time, which ends on the keynote; and in F sharp, with its later form in major. */
const TUNE = melody('0.5/ B1 C#2 D2 E2 F#2 D2 1/ F#2 0.5/ F2 C#2 1/ F2 0.5/ E2 C2 1/ E2 0.5/ B1 C#2 D2 E2 F#2 D2 F#2 B2 A2 F#2 D2 F#2 2/ A2');
const TUNE_END = melody('0.5/ B1 C#2 D2 E2 F#2 D2 1/ F#2 0.5/ F2 C#2 1/ F2 0.5/ E2 C2 1/ E2 0.5/ B1 C#2 D2 E2 F#2 D2 F#2 B2 F#2 D2 F#2 B2 2/ B2');
const inFSharp = (third: string) => melody(`0.5/ F#2 G#2 A#2 B2 C#3 A#2 1/ C#3 0.5/ ${third}3 A#2 1/ ${third}3 0.5/ C#3 A#2 1/ C#3 0.5/ F#2 G#2 A#2 B2 C#3 A#2 1/ C#3 0.5/ ${third}3 A#2 1/ ${third}3 2/ C#3`);
const HIGH = inFSharp('D'), HIGH_MAJOR = inFSharp('D#');
/** The run between the last chords, two bars. */
const RUN = melody('0.5/ B4 C#5 D5 E5 F#5 D5 F#5 B5 A#5 F#5 A#5 C#6 2/ B5');

/** Plucked basses that walk under the tune: tonic and fifth, two bars in D at the end of the phrase. */
const WALK = melody('1/ B1 F#2 B1 F#2 B1 F#2 B1 F#2 B1 F#2 B1 F#2 D2 A2 D2 A2');
const WALK_HIGH = melody('1/ F#2 C#3 F#2 C#3 D2 A#2 F#2 C#3 F#2 C#3 F#2 C#3 D2 A#2 F#2 C#3');
const WALK_ON = melody('1/ B1 F#2 B1 F#2 B1 F#2 B1 F#2 B1 B2 A2 G2 F#2 E2 C#2 B1');
/** The same in triplets, as the music starts to hurry. */
const turn = (a: string, b: string, c: string, top: string) => `${a} ${b} ${c} ${top} ${b} ${c} `;
const TRIPLETS = melody(`1:3/ ${turn('B1', 'F2', 'F#2', 'D3').repeat(2)}${turn('B1', 'F2', 'F#2', 'C#3')}${turn('B1', 'F2', 'F#2', 'C3')}${turn('B1', 'F2', 'F#2', 'D3').repeat(2)}${turn('D2', 'G#2', 'A2', 'F#3').repeat(2)}`);
const TRIPLETS_END = [...TRIPLETS.filter(n => n.start < 9), ...melody('9/ - 1/ B2 A2 G2 F#2 E2 D2 C#2')];

/** Chords off the beat, in B minor and in F sharp. */
const CHORDS = melody('1/ - F#4+D4 - F#4+D4 - F4+C#4 - E4+C4 - F#4+D4 - F#4+D4 - A4+F#4 - A4+F#4');
const chordsHigh = (third: string) => melody(`1/ - F#4+C#4+A#3 - F#4+C#4+A#3 - F#4+${third}4+A#3 - F#4+C#4+A#3 - F#4+C#4+A#3 - F#4+C#4+A#3 - F#4+${third}4+A#3 - F#4+C#4+A#3`);
const CHORDS_HIGH = chordsHigh('D'), CHORDS_MAJOR = chordsHigh('D#');

/** The falling basses of the wild part, half a bar to a group. */
const FALL = melody(`0.5/ ${'B2 A2 G2 F#2 '.repeat(6)}${'D3 C#3 B2 A2 '.repeat(2)}`);
const FALL_END = melody(`0.5/ ${'B2 A2 G2 F#2 '.repeat(8)}`);
const FALL_HIGH = melody('0.5/ F#3 E3 D3 C#3 F#3 E3 D3 C#3 D3 C#3 D3 E3 F#3 E3 D3 C#3 F#3 E3 D3 C#3 F#3 E3 D3 C#3 D3 C#3 D3 E3 F#3 E3 D3 C#3');
const FALL_MAJOR = melody('0.5/ F#3 F3 D#3 C#3 F#3 F3 D#3 C#3 D#3 C#3 D#3 F3 F#3 F3 D#3 C#3 F#3 F3 D#3 C#3 F#3 F3 D#3 C#3 D#3 C#3 D#3 F3 F#3 F3 D#3 C#3');

/** The end, from bar 73: where the crashing chords fall, in beats, the low notes that lead to them, and the last chord of all. */
const CRASHES = [1, 5, 17, 21, 33, 37, 41, 42, 43, 44, 45, 46, 47];
const THUDS = [0, 4, 16, 20, 32, 36, 40], RUNS = [8, 24], LAST = 57, ROLL = 50;
/** The end for one instrument: a chord at each crash, more notes, and its part of the last chord. */
function ending(crash: string, last: string, more: Note[] = []) {
  const at = (chord: string, start: number, length: number, vel: number): Note[] => melody(chord).map(n => ({ ...n, start, length, vel }));
  return bars(73, 88, [...CRASHES.flatMap(b => at(crash, b, 0.45, 0.8)), ...more, ...at(last, LAST, 1.5, 0.95)]);
}
const later = (notes: readonly Note[], beats: number) => notes.map(n => ({ ...n, start: n.start + beats, vel: 0.95 }));
const RUN_BASS = [...THUDS.flatMap(at => later(melody('0.9/ B2'), at)), ...RUNS.flatMap(at => later(melody('2/ G2 F#2 F#2 B2'), at))];
const RUN_CHORDS = RUNS.flatMap(at => later(melody('1/ - B3+D4+G4 - B3+D4+F#4 - A#3+C#4+F#4 - B3+D4+F#4'), at));

/** Where the wild part's six phrases start, and which form each has. */
const WILD = [[49, 'b'], [53, 'b'], [57, 'f'], [61, 'major'], [65, 'b'], [69, 'end']] as const;
type Form = typeof WILD[number][1];
/** A clip for each of the wild part's phrases, from the notes for its form. */
const wild = (notes: Record<Form, readonly Note[]>, vel = 0.95, share = 0.6) => WILD.map(([bar, form]) => bars(bar, bar + 4, detached(swell(notes[form], vel), share)));
const wildTune = (up: number) => wild({ b: moved(TUNE, up), f: moved(HIGH, up), major: moved(HIGH_MAJOR, up), end: moved(TUNE_END, up) });
const wildBass = (up: number) => wild({ b: moved(FALL, up), f: moved(FALL_HIGH, up), major: moved(FALL_MAJOR, up), end: moved(FALL_END, up) }, 0.9, 0.75);
const wildChords = (up: number) => wild({ b: moved(CHORDS, up), f: moved(CHORDS_HIGH, up), major: moved(CHORDS_MAJOR, up), end: moved(CHORDS, up) }, 0.9);

/** The tune, or what goes with it, for the four bars from a bar on, from one loudness to another. */
const phrase = (bar: number, notes: readonly Note[], from: number, to = from, share = 0.6) => bars(bar, bar + 4, detached(swell(notes, from, to), share));

/** Bar by bar faster from bar 57 until the crashes. */
const HURRY: TempoChange[] = [{ beat: 49 * 4, bpm: 156 }, ...Array.from({ length: 16 }, (_, i) => ({ beat: (57 + i) * 4, bpm: 159 + 3 * i }))];

const PLUCKED = 0.9, KIT = { drum: 'C2', cymbals: 'C#3' };

/** The song. The oboe, clarinet and bassoon rest in the wild part, where nobody would hear them. */
export const mountainKing = (name: string): Song => makeSong(name, 132, [
  { name: 'Piccolo', instrument: player('Piccolo', { solo: true }), vol: 0.48, pan: -0.1, clips: [
    phrase(45, moved(TUNE_END, 48), 0.6, 0.8), ...wildTune(48), ending('B5', 'B5', later(moved(RUN, 12), RUNS[1]))] },
  { name: 'Oboe', instrument: player('Oboe'), vol: 0.4, pan: 0.1, clips: [
    phrase(25, CHORDS, 0.35), phrase(29, CHORDS, 0.4), phrase(33, moved(HIGH, 24), 0.45, 0.55), phrase(37, moved(HIGH, 36), 0.55, 0.65),
    phrase(41, moved(TUNE, 36), 0.65, 0.75), phrase(45, moved(TUNE_END, 36), 0.75, 0.9), ending('D5+G#5', 'F#5+B5')] },
  { name: 'Clarinet', instrument: player('Clarinet'), vol: 0.4, pan: -0.2, clips: [
    phrase(33, CHORDS_HIGH, 0.4, 0.5), phrase(37, moved(HIGH, 24), 0.55, 0.65), phrase(41, moved(TUNE, 24), 0.65, 0.75), phrase(45, moved(TUNE_END, 24), 0.75, 0.9),
    ending('B4+F4', 'B4+D5')] },
  { name: 'Bassoon', instrument: player('Bassoon'), vol: 0.44, pan: 0.2, clips: [
    phrase(1, TUNE, 0.4), phrase(9, HIGH, 0.4), phrase(17, TUNE, 0.45), phrase(33, WALK_HIGH, 0.4, 0.5), phrase(37, WALK_HIGH, 0.5, 0.6),
    ending('B2', 'B2', RUN_BASS)] },
  { name: 'Horns', instrument: player('French horn'), vol: 0.3, hall: 0.2, pan: -0.35, clips: [
    bars(0, 1, melody('50% 3.5/ F#3+F#4')), phrase(41, melody('60% 4/ F#3+F#4 F#3+F#4 F#3+F#4 A3+F#4'), 0.5, 0.7, 0.95), phrase(45, melody('4/ F#3+F#4 F#3+F#4 F#3+F#4 F#3+F#4'), 0.7, 0.9, 0.95),
    ...wild({ b: melody('2/ B3 B3 B3 B3 B3 B3 A3+D4 A3+D4'), f: melody('2/ F#3+C#4 F#3+C#4 F#3+D4 F#3+C#4 F#3+C#4 F#3+C#4 F#3+D4 F#3+C#4'), major: melody('2/ F#3+C#4 F#3+C#4 F#3+D#4 F#3+C#4 F#3+C#4 F#3+C#4 F#3+D#4 F#3+C#4'), end: melody('2/ B3 B3 B3 B3 B3 B3 B3 B3') }, 0.95, 0.9),
    ending('F3+B3', 'F#3+B3', RUN_CHORDS)] },
  { name: 'Trumpets', instrument: player('Trumpet', { solo: true }), vol: 0.44, pan: 0.3, clips: [...wildTune(24), ending('D5', 'D5')] },
  { name: 'Trombones', instrument: player('Trombone'), vol: 0.34, pan: 0.4, clips: [...wildChords(-12), ending('D3+F3+B3', 'B2+F#3+D4', RUN_CHORDS.map(n => ({ ...n, pitch: n.pitch - 12 })))] },
  { name: 'Tuba', instrument: player('Tuba', { solo: true }), vol: 0.28, pan: 0.4, clips: [...wildBass(-12), ending('B1', 'B1', moved(RUN_BASS, -12))] },
  { name: 'Timpani', instrument: player('Timpani', { solo: true }), vol: 0.36, pan: 0.15, clips: [
    ...wild({ b: melody('2/ B2 B2 B2 B2 B2 B2 A2 A2'), f: melody('2/ F#2 F#2 F#2 F#2 F#2 F#2 F#2 F#2'), major: melody('2/ F#2 F#2 F#2 F#2 F#2 F#2 F#2 F#2'), end: melody('2/ B2 B2 B2 B2 B2 B2 B2 B2') }, 0.8),
    ending('B2', 'B2', [...THUDS.flatMap(at => later(melody('0.9/ B2'), at)), ...swell(melody(`0.125/ ${'B2 '.repeat(48)}`), 0.2, 1).map(n => ({ ...n, start: n.start + ROLL }))])] },
  { name: 'Bass drum and cymbals', instrument: player('GM drum kit'), vol: 0.88, clips: [
    bars(49, 73, melody(`60% 1/ ${KIT.drum} ${KIT.cymbals} ${KIT.drum} ${KIT.cymbals}`), 1), ending(`${KIT.drum}+${KIT.cymbals}`, `${KIT.drum}+${KIT.cymbals}`)] },
  { name: 'Violins, plucked', instrument: player('Pizzicato strings'), vol: 0.52, hall: 0.2, pan: -0.4, clips: [
    phrase(5, moved(TUNE, 12), 0.45, 0.45, PLUCKED), phrase(13, moved(HIGH, 12), 0.45, 0.45, PLUCKED), phrase(21, moved(TUNE, 12), 0.5, 0.5, PLUCKED),
    phrase(25, moved(TUNE, 24), 0.55, 0.55, PLUCKED), phrase(29, moved(TUNE, 36), 0.6, 0.6, PLUCKED), phrase(33, CHORDS_HIGH, 0.5, 0.6, PLUCKED), phrase(37, CHORDS_HIGH, 0.6, 0.7, PLUCKED)] },
  { name: 'Violins, bowed', instrument: player('Chorus strings'), vol: 0.64, hall: 0.2, pan: -0.45, clips: [
    phrase(41, moved(TUNE, 24), 0.55, 0.75), phrase(45, moved(TUNE_END, 36), 0.75, 0.95), ...wildTune(36), ending('B4+D5+G#5', 'B4+F#5+B5', RUNS.flatMap((at, i) => later(moved(RUN, 12 * i), at)))] },
  { name: 'Cellos', instrument: player('Synth cello'), vol: 0.32, pan: 0.35, clips: [...wildBass(0), ending('B2', 'B2', RUN_BASS)] },
  { name: 'Basses, plucked', instrument: player('Pizzicato strings'), vol: 0.48, hall: 0.2, pan: 0.45, clips: [
    phrase(1, WALK, 0.55, 0.55, PLUCKED), phrase(5, WALK, 0.55, 0.55, PLUCKED), phrase(9, WALK_HIGH, 0.55, 0.55, PLUCKED), phrase(13, WALK_HIGH, 0.55, 0.55, PLUCKED), phrase(17, WALK, 0.55, 0.55, PLUCKED), phrase(21, WALK_ON, 0.6, 0.6, PLUCKED),
    phrase(25, WALK, 0.6, 0.6, PLUCKED), phrase(29, WALK, 0.6, 0.6, PLUCKED), phrase(33, WALK_HIGH, 0.6, 0.65, PLUCKED), phrase(37, WALK_HIGH, 0.65, 0.75, PLUCKED), phrase(41, TRIPLETS, 0.6, 0.7, PLUCKED), phrase(45, TRIPLETS_END, 0.7, 0.85, PLUCKED)] },
], { tempos: HURRY, vol: 1.12, hall: 0.13, sections: [['Intro', 0], ['Creeping', 1], ['Growing', 25], ['Wild', 49], ['Ending', 73]], key: { root: 11, scale: 'minor' } });
