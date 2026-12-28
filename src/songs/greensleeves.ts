// Example song: the English tune Greensleeves, from the 1500s, as four verses for a small band of old instruments. The tune
// and its words, printed in 1584, belong to nobody; the accompaniment, the second part and the variation were written for Noise Kitchen, not taken from an edition.
import type { Note, Song } from '../core/song';
import type { LyricLine } from '../core/lyrics';
import { bars, makeSong, melody, player, progression, sungLine, swell } from './songKit';

/** Beats to a bar: the piece is in 6/8, which is three quarter notes. */
const BAR = 3;
/** The bars of a verse with its refrain, eight each, and where the four of them start and end. */
const VERSE = 16, STARTS = [4, 20, 36, 52], END = STARTS[3] + VERSE;

/** The tune. The last note of the verse leads into the next one. */
const TUNE = melody(`
  1/ C5 0.5/ D5 0.75/ E5 0.25/ F#5 0.5/ E5    1/ D5 0.5/ B4 0.75/ G4 0.25/ A4 0.5/ B4
  1/ C5 0.5/ A4 0.75/ A4 0.25/ G#4 0.5/ A4    1/ B4 0.5/ G#4 1/ E4 0.5/ A4
  1/ C5 0.5/ D5 0.75/ E5 0.25/ F#5 0.5/ E5    1/ D5 0.5/ B4 0.75/ G4 0.25/ A4 0.5/ B4
  0.75/ C5 0.25/ B4 0.5/ A4 0.75/ G#4 0.25/ F#4 0.5/ G#4    1.5/ A4 1.5/ A4
  1.5/ G5 0.75/ G5 0.25/ F#5 0.5/ E5    1/ D5 0.5/ B4 0.75/ G4 0.25/ A4 0.5/ B4
  1/ C5 0.5/ A4 0.75/ A4 0.25/ G#4 0.5/ A4    1/ B4 0.5/ G#4 1.5/ E4
  1.5/ G5 0.75/ G5 0.25/ F#5 0.5/ E5    1/ D5 0.5/ B4 0.75/ G4 0.25/ A4 0.5/ B4
  0.75/ C5 0.25/ B4 0.5/ A4 0.75/ G#4 0.25/ F#4 0.5/ G#4    1.5/ A4 1/ A4 0.5/ A4`);

/** A second part under the tune, for the last verse. */
const SECOND = melody(`
  1/ A4 0.5/ B4 0.75/ C5 0.25/ D5 0.5/ C5    1/ B4 0.5/ G4 0.75/ D4 0.25/ F#4 0.5/ G4
  1/ A4 0.5/ E4 1.5/ E4    1/ G#4 0.5/ E4 1.5/ B3
  1/ A4 0.5/ B4 0.75/ C5 0.25/ D5 0.5/ C5    1/ B4 0.5/ G4 0.75/ D4 0.25/ F#4 0.5/ G4
  0.75/ A4 0.25/ G#4 0.5/ E4 0.75/ E4 0.25/ D#4 0.5/ E4    3/ C4
  1.5/ E5 0.75/ E5 0.25/ D5 0.5/ C5    1/ B4 0.5/ G4 0.75/ D4 0.25/ F#4 0.5/ G4
  1/ A4 0.5/ F4 1.5/ F4    1/ G#4 0.5/ E4 1.5/ B3
  1.5/ E5 0.75/ E5 0.25/ D5 0.5/ C5    1/ B4 0.5/ G4 0.75/ D4 0.25/ F#4 0.5/ G4
  0.75/ A4 0.25/ G#4 0.5/ E4 0.75/ E4 0.25/ D#4 0.5/ E4    2.5/ C4 0.5/ -`);

/** The tune in running notes, as players of the time varied it: its own notes are where the beats are. */
const VARIATION = melody(`
  0.25/ C5 B4 C5 D5 E5 D5 E5 F#5 G5 F#5 E5 C5    D5 C5 D5 E5 D5 B4 G4 F#4 G4 A4 B4 G4
  C5 B4 C5 D5 C5 B4 A4 B4 A4 G#4 A4 C5    B4 A4 G#4 A4 B4 G#4 E4 F#4 G#4 A4 B4 G#4
  C5 B4 C5 D5 E5 D5 E5 F#5 G5 F#5 E5 C5    D5 C5 D5 E5 D5 B4 G4 F#4 G4 A4 B4 G4
  C5 D5 C5 B4 A4 B4 G#4 A4 G#4 F#4 E4 G#4    A4 E4 A4 B4 C5 B4 1.5/ A4
  0.25/ G5 F#5 G5 E5 G5 F#5 G5 A5 G5 F#5 E5 C5    D5 E5 D5 C5 B4 D5 G4 F#4 G4 A4 B4 G4
  C5 D5 C5 B4 A4 C5 A4 G#4 A4 B4 A4 C5    B4 C5 B4 A4 G#4 B4 E4 F#4 G#4 A4 B4 D5
  G5 E5 G5 A5 G5 F#5 G5 F#5 E5 F#5 G5 E5    D5 E5 D5 C5 B4 D5 G4 F#4 G4 A4 B4 G4
  C5 B4 A4 C5 B4 A4 G#4 A4 G#4 F#4 E4 G#4    1.5/ A4 1/ A4 0.5/ A4`);

/** The lute's bars, by the name of the chord. AE changes halfway. */
const BROKEN = {
  A: 'A2 E3 A3 C4 A3 E3', G: 'G2 D3 G3 B3 G3 D3', C: 'C3 G3 C4 E4 C4 G3', F: 'F2 C3 F3 A3 F3 C3', E: 'E2 B2 E3 G#3 E3 B2', AE: 'A2 E3 A3 E2 B2 G#3',
};
type Chord = keyof typeof BROKEN;
/** The chords of a verse and refrain, a bar each. */
const CHORDS: readonly Chord[] = ['A', 'G', 'A', 'E', 'A', 'G', 'AE', 'A', 'C', 'G', 'F', 'E', 'C', 'G', 'AE', 'A'];
/** The names of the chords for the row over the tracks, a bar each but for AE. */
const names = (chords: readonly Chord[]) => chords.map(c => (c === 'AE' ? '1.5/ Am E 3/' : c === 'A' ? 'Am' : c)).join(' ');
/** The bass's bars. */
const LOW: Record<Chord, string> = { A: '3/ A2', G: '3/ G2', C: '3/ C3', F: '3/ F2', E: '3/ E2', AE: '1.5/ A2 E2' };

const LUTE = melody('0.5/ ' + CHORDS.map(c => BROKEN[c]).join(' '));
const BASS = melody(CHORDS.map(c => LOW[c]).join(' '));
/** Two bars of a low drum and a tambourine, F2 and F#3 on the kit. */
const DRUMS = melody('1/ 75% F2 0.5/ 30% F#3 1/ 55% F#3 0.5/ 35% F#3 1/ 65% F2 0.5/ 30% F#3 0.5/ 55% F#3 30% F#3 40% F#3');

/** The upbeat to the first verse. */
const UPBEAT = melody('2.5/ - 0.5/ A4');
/** The last verse does not lead into another. */
const closing = (notes: readonly Note[]) => notes.filter(n => n.start < VERSE * BAR - 1);

const verse = (n: number, notes: readonly Note[]) => bars(STARTS[n], STARTS[n] + VERSE, notes, undefined, BAR);
/** The chord at the end, which every instrument holds in its own place. */
const last = (chord: string) => bars(END, END + 2, melody(`5/ ${chord}`), undefined, BAR);

/** When the eight syllables of a line are sung: one before the first bar, and then on the beats of 6/8 and before them. */
const LINE = [-0.5, 0, 1, 1.5, 2.5, 3, 4, 4.5];
/** The same for lines that begin on the beat, and for those of the refrain, whose first syllables are long. */
const ON_BEAT = LINE.slice(1), REFRAIN = [0, 1.5, 2.5, 3, 4, 4.5], REFRAIN_FULL = [0, 1.5, 2.25, 2.5, 3, 4, 4.5], REFRAIN_LAST = [-0.5, 0, 0.75, 1, 1.5, 2.5, 3, 4.5];
/** The words of the verses as printed in 1584, each line with when it is sung. */
const VERSES: readonly (readonly (readonly [beats: readonly number[], words: string])[])[] = [
  [[LINE, 'A|las, my love, you do me wrong,'], [LINE, 'To cast me off dis|cour|teous|ly,'], [LINE, 'For I have lov|ed you so long,'], [LINE, 'De|light|ing in your com|pa|ny.']],
  [[LINE, 'I have been rea|dy at your hand,'], [LINE, 'To grant what|ev|er you would crave,'], [LINE, 'I have both wa|gèd life and land,'], [LINE, 'Your love and good|will for to have.']],
  [[LINE, 'I bought thee ker|chers to thy head,'], [LINE, 'That were wrought fine and gal|lant|ly,'], [LINE, 'I kept thee both at board and bed,'], [LINE, 'Which cost my purse well fa|voured|ly.']],
  [[ON_BEAT, 'Green|sleeves, now fare|well! a|dieu!'], [ON_BEAT, 'God I pray to pros|per thee,'], [LINE, 'For I am still thy lo|ver true,'], [[-0.5, 0, 1, 1.5, 2.5, 3, 4.5], 'Come once a|gain and love me.']],
];
const REFRAIN_WORDS: (typeof VERSES)[number] = [[REFRAIN, 'Green|sleeves was all my joy,'], [REFRAIN, 'Green|sleeves was my de|light,'], [REFRAIN_FULL, 'Green|sleeves was my heart of gold,'], [REFRAIN_LAST, 'And who but my La|dy Green|sleeves.']];
/** The lyrics: each line is two bars, and the refrain follows on the verse. The chord at the end has no words. */
const LYRICS: LyricLine[] = [
  ...STARTS.flatMap((start, n) => [VERSES[n], REFRAIN_WORDS].flatMap((part, i): LyricLine[] => [
    ...(n || i ? [{ text: '' }] : []), ...part.map(([beats, words], k) => sungLine((start + i * VERSE / 2 + k * 2) * BAR, beats, words))])),
  { text: '', beat: END * BAR },
];

/** The song, in bars: the lute alone 0–4, four verses of 16, slowing down in the last, and a chord held to 70. */
export const greensleeves = (name: string): Song => makeSong(name, 96, [
  { name: 'Recorder', instrument: player('Recorder'), clips: [bars(3, 4, UPBEAT, undefined, BAR), verse(0, TUNE), verse(3, closing(TUNE)), last('A4')], vol: 0.6, pan: 0.1 },
  { name: 'Fiddle', instrument: player('Fiddle'), clips: [verse(1, swell(TUNE, 0.7)), verse(3, swell(closing(SECOND), 0.6)), last('E4')], vol: 0.5, pan: -0.3 },
  { name: 'Dulcimer', instrument: player('Dulcimer'), clips: [verse(2, VARIATION), last('C5')], vol: 0.5, pan: 0.3 },
  { name: 'Lute', instrument: player('Lute keys'), clips: [
    bars(0, 4, swell(melody(`0.5/ ${BROKEN.A} ${BROKEN.G} ${BROKEN.AE} ${BROKEN.A}`), 0.6), undefined, BAR),
    ...STARTS.map((_, n) => verse(n, swell(LUTE, 0.65))), last('A2+E3+A3+C4')], vol: 0.4, pan: -0.1 },
  { name: 'Cello', instrument: player('Synth cello'), clips: [...[1, 2, 3].map(n => verse(n, swell(BASS, 0.7))), last('A2')], vol: 0.5 },
  { name: 'Drum and tambourine', instrument: player('GM drum kit'), clips: [bars(STARTS[2], STARTS[2] + VERSE, DRUMS, 2, BAR), bars(STARTS[3], END - 1, DRUMS, 2, BAR)], vol: 0.5 },
], { vol: 1.05, hall: 0.15, lyrics: LYRICS, sections: [['Intro', 0], ...STARTS.flatMap(at => [['Verse', at], ['Refrain', at + VERSE / 2]] as const), ['Outro', END]], key: { root: 9, scale: 'dorian' }, chords: progression([names(['A', 'G', 'AE', 'A']), ...STARTS.map(() => names(CHORDS)), 'Am Am'].join(' '), 0, BAR), beatsPerBar: BAR, tempos: [{ beat: (END - 2) * BAR, bpm: 84 }, { beat: (END - 1) * BAR, bpm: 70 }] });
