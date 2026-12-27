// Example song: an industrial metal march in D minor, written for Noise Kitchen. It shows lyrics: each syllable has its place on the note of the deep voice
// line that sings it. The two guitars, the bass and the piano are written as patterns and then played a little unevenly, so that the guitars sound as two.
import { humanizeNotes, type Humanizing } from '../core/humanize';
import type { LyricLine } from '../core/lyrics';
import type { Clip, Note, Song } from '../core/song';
import type { Patch } from '../core/types';
import { withChanges, type M } from '../presetKit';
import { bars, example, extended, following, makeSong, melody, player, progression, sungLine } from './songKit';

const BPM = 124, BAR = 4;
/** Where the parts start, in bars, and what they are called. */
const PARTS = [['Intro', 0], ['Riff', 8], ['Verse', 16], ['Chorus', 32], ['Riff 2', 40], ['Verse 2', 44], ['Chorus 2', 60], ['Bridge', 68], ['Riff 3', 76], ['Chorus 3', 84], ['Outro', 100]] as const;
/** The last chord, and the end. */
const END = 104, OVER = 106;
const VERSES = [16, 44], CHORUSES = [32, 60, 84, 92], BRIDGE = 68, RIFFS = [[8, 16], [40, 44], [76, 84], [100, 104]] as const;

// The chords, as text for progression
const VERSE_CHORDS = '8/ Dm 4/ Bb C 8/ Dm 4/ Bb C', CHORUS_CHORDS = '4/ Dm Bb F C Dm Bb Gm A', BRIDGE_CHORDS = '4/ Dm Bb F C Gm Bb 8/ A', RIFF_CHORDS = '12/ Dm 2/ Bb C';
const KEY = { root: 2, scale: 'minor' } as const;

/** Notes that sound for some beats of the slot they have and then rest, as text for melody. */
const stab = (notes: string, sounds: number, slot: number, percent: number) => `${percent}% ${sounds}/ ${notes} ${Math.round((slot - sounds) * 1000) / 1000}/ -`;

/** The riff, four bars. chord: the notes an instrument plays on each root; low: the root it hammers between them; long: how much longer each note rings than on the guitars. */
function riff(chord: { D: string; F: string; G: string; Eb: string; Bb: string; C: string }, low: string, long = 0): Note[] {
  const gallop = [stab(low, 0.14 + long, 0.25, 78), stab(low, 0.14 + long, 0.25, 72), stab(low, 0.2 + long, 0.5, 81)].join(' ');
  const start = `${stab(chord.D, 0.75, 1, 94)} ${gallop} ${stab(chord.D, 0.4 + long, 0.5, 91)} ${stab(low, 0.14 + long, 0.25, 77)} ${stab(low, 0.14 + long, 0.25, 72)}`;
  const climb = `${stab(chord.F, 0.4 + long, 0.5, 92)} ${stab(chord.G, 0.4 + long, 0.5, 93)}`;
  return melody(`${start} ${climb} ${start} ${stab(chord.Eb, 0.9, 1, 94)} ${start} ${climb} ${stab(chord.Bb, 1.75, 2, 93)} ${stab(chord.C, 1.75, 2, 93)}`);
}
const GUITAR_RIFF = riff({ D: 'D2+A2+D3', F: 'F2+C3', G: 'G2+D3', Eb: 'D#2+A#2+D#3', Bb: 'A#1+F2+A#2', C: 'C2+G2+C3' }, 'D2');
const BASS_RIFF = riff({ D: 'D1', F: 'F1', G: 'G1', Eb: 'D#1', Bb: 'A#1', C: 'C2' }, 'D1', 0.06);

/** The root, fifth and octave of the guitars' chords. */
const POWER = { D: ['D2', 'A2', 'D3'], Bb: ['A#1', 'F2', 'A#2'], F: ['F2', 'C3', 'F3'], C: ['C2', 'G2', 'C3'], G: ['G2', 'D3', 'G3'], A: ['A1', 'E2', 'A2'] };
type Root = keyof typeof POWER;
const VERSE_ROOTS: readonly Root[] = ['D', 'D', 'Bb', 'C', 'D', 'D', 'Bb', 'C'], CHORUS_ROOTS: readonly Root[] = ['D', 'Bb', 'F', 'C', 'D', 'Bb', 'G', 'A'];
/** A bar of the verse: the fifth, and then the muted root. */
const palmed = ([root, fifth]: readonly string[]) => [stab(`${root}+${fifth}`, 0.4, 0.5, 92), stab(root, 0.2, 0.5, 74), stab(root, 0.2, 0.5, 80), stab(root, 0.2, 0.5, 74), stab(root, 0.2, 0.5, 82),
  stab(root, 0.14, 0.25, 78), stab(root, 0.14, 0.25, 70), stab(root, 0.2, 0.5, 81), stab(root, 0.2, 0.5, 76)].join(' ');
/** A bar of the chorus: chords that ring. */
const ringing = ([root, fifth, octave]: readonly string[]) => {
  const two = `${root}+${fifth}`, three = `${two}+${octave}`;
  return [stab(three, 1.4, 1.5, 93), stab(two, 0.4, 0.5, 86), stab(three, 0.9, 1, 91), stab(two, 0.4, 0.5, 87), stab(two, 0.4, 0.5, 88)].join(' ');
};
const GUITAR_VERSE = melody(VERSE_ROOTS.map(r => palmed(POWER[r])).join(' ')), GUITAR_CHORUS = melody(CHORUS_ROOTS.map(r => ringing(POWER[r])).join(' '));

const BASS_ROOT: Record<Root, string> = { D: 'D1', Bb: 'A#1', F: 'F1', C: 'C2', G: 'G1', A: 'A1' };
/** Eighth notes of the bass, a bar for each root. */
const driving = (roots: readonly Root[]) => roots.map(r => [94, 78, 85, 78, 91, 78, 85, 82].map((vel, i) => stab(BASS_ROOT[r], i % 4 ? 0.35 : 0.4, 0.5, vel)).join(' ')).join(' ');
/** A verse and its chorus. */
const BASS_SONG = melody([VERSE_ROOTS, VERSE_ROOTS, CHORUS_ROOTS].map(driving).join(' '));

/** A bar of the piano's right hand: a chord that goes up and down. */
const broken = ([a, b, c, d]: readonly string[]) => `0.5/ - 52% ${a} 64% ${b} 69% ${c} 71% ${d} 60% ${c} ${b} 54% ${a}`;
const PIANO_BARS: readonly (readonly [low: string, up: readonly string[]])[] = [['D3', ['A3', 'D4', 'F4', 'A4']], ['A#2', ['F3', 'A#3', 'D4', 'F4']], ['F3', ['C4', 'F4', 'A4', 'C5']], ['C3', ['G3', 'C4', 'E4', 'G4']],
  ['G3', ['D4', 'G4', 'A#4', 'D5']], ['A#2', ['F3', 'A#3', 'D4', 'F4']], ['A2', ['E3', 'A3', 'C#4', 'E4']], ['A2', ['E3', 'A3', 'C#4', 'E4']]];
const PIANO = melody(`${PIANO_BARS.map(([, up]) => broken(up)).join(' ')} | ${PIANO_BARS.map(([low]) => stab(low, 3.8, 4, 76)).join(' ')}`);

/** An example instrument without its oscilloscope, as ten tracks at once are much work. solo: it plays one voice, for a part with a single line. */
const light = (name: string, solo = false): Patch => {
  const p = solo ? player(name, { solo }) : example(name);
  return { ...p, modules: p.modules.map(m => (m.type === 'scope' ? { ...m, bypass: true } : m)) };
};
/** How unevenly each player plays. */
const LEFT: Humanizing = { ms: 7, vel: 0.12 }, RIGHT: Humanizing = { ms: 11, vel: 0.12 }, BASSIST: Humanizing = { ms: 4, vel: 0.06 }, PIANIST: Humanizing = { ms: 8, vel: 0.1 };
/** A number to a thousandth, of a beat less than half a millisecond. */
const fine = (x: number) => Math.round(x * 1000) / 1000;
/** A start that is a little ahead of a bar line, put on it, so that cutting the song into bars leaves no crumbs of notes. */
const notAhead = (start: number) => { const line = Math.ceil(start / BAR) * BAR; return line - start < 0.05 ? line : start; };
/** A clip played by a person, never twice the same: the seed is the place, and the player's own. */
function byHand(from: number, to: number, notes: readonly Note[], how: Humanizing, player: number): Clip {
  const end = (to - from) * BAR;
  return bars(from, to, humanizeNotes(notes.filter(n => n.start < end - 1e-6), how, from * 100 + player, { bpm: BPM, end }).map(({ start, length, ...n }) => ({ ...n, start: fine(notAhead(start)), length: fine(Math.min(length, end - notAhead(start))), vel: fine(n.vel) })));
}
/** The same notes again and again, for so many bars. */
const again = (notes: readonly Note[], every: number, times: number) => Array.from({ length: times }, (_, i) => notes.map(n => ({ ...n, start: n.start + i * every * BAR }))).flat();

const guitarClips = (how: Humanizing, player: number): Clip[] => [
  ...RIFFS.map(([from, to]) => byHand(from, to, again(GUITAR_RIFF, 4, 2), how, player)),
  ...[24, 44, 52].map(from => following(byHand(from, from + 8, GUITAR_VERSE, how, player), 'shape', VERSE_CHORDS, KEY)),
  ...CHORUSES.map(from => following(byHand(from, from + 8, GUITAR_CHORUS, how, player), 'shape', CHORUS_CHORDS, KEY)),
  byHand(END, OVER, melody('95% 6/ D2+A2+D3'), how, player),
];

/** What makes the guitars rough: noise in the drive and under the string, and a tone that is a little different at every stroke. */
const GRIT: M[] = [['gritnoise', 'noise', { level: 0.8 }], ['gritrandom', 'sh'], ['gritvca', 'vca', { level: 0.14 }]];
const GRIT_WIRES = 'keys.gate>gritrandom.trig1 gritnoise.white>gritrandom.in2 gritrandom.out1>string.timbre gritrandom.out2>cab.cutoff gritnoise.pink>gritvca.in env.env>gritvca.cv gritvca.out>sum.i2 gritnoise.pink>fold.cv';
/** The distortion guitar, harder and brighter. Each of the two has a sound of its own. */
const guitar = (own: { timbre: number; fold: number; bias: number; drive: number; cutoff: number; cabDrive: number; release: number }): Patch => extended(withChanges(light('Distortion guitar'), {
  keys: { v8: 1 }, string: { timbre: own.timbre, tcv: 0.3 }, fold: { fold: own.fold, bias: own.bias, drive: own.drive, cvamt: 0.15 }, cab: { cutoff: own.cutoff, drive: own.cabDrive, cv: 0.07 },
  volume: { level: 0.42 }, env: { r: own.release }, plate: { wet: 0.07 },
}), GRIT, GRIT_WIRES);

// The drums, on the keys of the GM kit: C2 the bass drum, D2 the snare, F#2 the hi-hat, A#2 the open one, C#3 a crash, A3 another, and toms
const PULSE = melody('0.5/ 90% C2 60% F#2 90% C2 60% F#2 90% C2 60% F#2 90% C2 60% F#2').map(n => ({ ...n, length: 0.2 }));
const FILL = melody('0.2/ 95% C2 0.8/ - 0.2/ 95% C2 1.8/ - 0.2/ 95% C2 | 2/ - 0.25/ 80% D2 70% D2 85% D2 88% D3 92% B2 86% B2 96% G2 92% G2').map(n => ({ ...n, length: 0.2 }));
const RIFF_BEAT = melody(`0.5/ 100% C2 - - 85% C2 98% C2 0.25/ 82% C2 80% C2 0.5/ - 88% C2 100% C2 - - 85% C2 98% C2 0.25/ 82% C2 80% C2 1/ - 0.5/ 100% C2 - - 85% C2 98% C2 0.25/ 82% C2 80% C2 0.5/ - 88% C2 2/ 100% C2 C2
  | 98% - D2 - D2 - D2 - D2 - D2 - D2 - D2 - 0.5/ D2 85% D2 | 0.5/ 90% C#3 11.5/ - 0.5/ 85% C#3 1.5/ - 0.5/ 85% A3 | - 65% A#2 68% A#2 65% A#2 70% A#2 65% A#2 68% A#2 65% A#2 70% A#2 65% A#2 68% A#2 65% A#2`);
const VERSE_BEAT = melody('2/ 98% C2 0.5/ 96% C2 82% C2 | 94% - D2 - D2 | 0.5/ 72% F#2 52% F#2 70% F#2 52% F#2 72% F#2 52% F#2 70% F#2 55% F#2');
const CHORUS_BEAT = melody(`0.5/ 100% C2 82% C2 - - 98% C2 84% C2 - - 100% C2 - - 84% C2 98% C2 84% C2 - 88% C2 | 100% - D2 - D2 - D2 - D2 | 0.5/ 88% C#3 | - 70% A#2 72% A#2 70% A#2 74% A#2 70% A#2 72% A#2 70% A#2`);
/** Notes as drums play them: each hit is short, but for the open hi-hat and the crashes. */
const RINGS: Record<number, number> = { 46: 0.4, 49: 0.5, 57: 0.5 };
const hits = (notes: readonly Note[]) => notes.map(n => ({ ...n, length: RINGS[n.pitch] ?? 0.2 }));
/** A part of the drums whose last bar is a fill. */
const beat = (from: number, to: number, notes: readonly Note[], every: number): Clip[] => [bars(from, to - 1, hits(notes), every), bars(to - 1, to, FILL)];
const ROLL = melody('0.5/ 40% D2 45% D2 52% D2 58% D2 0.25/ 65% D2 70% D2 76% D2 82% D2 88% D2 92% D2 96% D2 100% D2').map(n => ({ ...n, length: 0.2 }));

const SEQUENCE = melody('0.25/ 95% D4 65% D4 80% F4 65% D4 90% A4 65% D4 80% F4 70% E4 92% D4 65% D4 80% F4 65% D4 92% A#4 80% A4 F4 70% E4').map(n => ({ ...n, length: 0.2 }));
const SEQUENCE_CHORUS = melody('0.5/ 90% D4 75% F4 80% A4 70% F4 88% D5 72% A4 80% F4 72% A4').map(n => ({ ...n, length: 0.4 }));

// The voice. Its rhythms are also those of the words below
const VOICE_VERSE = melody(`0.5/ 80% - D3 D3 D3 1/ 92% F3 80% E3 2/ 90% D3 2.5/ -  0.5/ 80% D3 D3 F3 1/ 92% G3 80% F3 E3 1.8/ 90% C3 1.7/ -
  0.5/ 80% F3 F3 F3 1/ 94% A3 80% G3 2/ 90% F3 2.5/ -  0.5/ 80% D3 D3 F3 1/ 95% A#3 80% A3 G3 2.2/ 92% E3`);
/** The tune of the chorus, moved by some semitones for the strings. */
const chorusTune = (d: number) => melody(`1.5/ 80% D3 0.5/ F3 2/ 90% A3 1/ 80% A#3 A3 2/ F3 1.5/ 88% A3 0.5/ 80% G3 1/ F3 C3 E3 F3 2/ 88% G3
  1.5/ 90% A3 0.5/ 80% A3 2/ 98% D4 1/ 92% D4 80% C4 2/ A#3 1.5/ 90% A#3 0.5/ 80% A3 1/ G3 A#3 2/ 92% A3 1/ 80% E3 C#3`).map(n => ({ ...n, pitch: n.pitch + d, length: n.length - 0.05 }));
const VOICE_BRIDGE = melody('3/ 70% F3 1/ 65% E3 4/ 70% D3 3/ 74% A3 1/ 68% G3 2/ 70% G3 68% E3 3/ 78% A#3 1/ 72% A3 2/ 74% F3 72% D3 4/ 78% E3 2.6/ 80% C#3').map(n => ({ ...n, length: n.length - 0.1 }));

/** When the syllables of the four lines of a verse are sung, then those of the chorus and the bridge, in beats from its start. */
const VERSE_BEATS = [[0.5, 1, 1.5, 2, 3, 4], [8.5, 9, 9.5, 10, 11, 12, 13], [16.5, 17, 17.5, 18, 19, 20], [24.5, 25, 25.5, 26, 27, 28, 29]];
const CHORUS_BEATS = [[0, 1.5, 2, 4, 5, 6], [8, 9.5, 10, 11, 12, 13, 14], [16, 17.5, 18, 20, 21, 22], [24, 25.5, 26, 27, 28, 30, 31]];
const BRIDGE_BEATS = [[0, 3, 4], [8, 11, 12, 14], [16, 19, 20, 22], [24, 28]];
/** Lines of words from a bar, after a space. */
const sung = (bar: number, beats: readonly (readonly number[])[], words: readonly string[]): LyricLine[] => [{ text: '' }, ...words.map((w, i) => sungLine(bar * BAR, beats[i], w))];
/** Where nothing is sung for a while. */
const silence = (bar: number): LyricLine => ({ text: '', beat: bar * BAR });
/** The words in one language, four lines each. last: the chorus at the end. */
interface Words { verses: readonly (readonly string[])[]; chorus: readonly string[]; bridge: readonly string[]; last: readonly string[] }
/** The words of the whole song on its melody. */
const onTheTune = ({ verses: [one, two, three, four], chorus, bridge, last }: Words): LyricLine[] => [
  ...sung(16, VERSE_BEATS, one).slice(1), ...sung(24, VERSE_BEATS, two), ...sung(32, CHORUS_BEATS, chorus), silence(40),
  ...sung(44, VERSE_BEATS, three), ...sung(52, VERSE_BEATS, four), ...sung(60, CHORUS_BEATS, chorus), ...sung(BRIDGE, BRIDGE_BEATS, bridge), silence(76),
  ...sung(84, CHORUS_BEATS, chorus), ...sung(92, CHORUS_BEATS, last), silence(100),
  // A rest is space enough before the next verse
].filter((l, i, all) => l.text || l.beat !== undefined || all[i - 1]?.text);
const ENGLISH: Words = {
  verses: [
    ['They cast me in the night', 'From ore and old bro|ken chains.', 'The flames laughed, high and bright,', 'And no one shared in my pains.'],
    ['The ham|mer gave the tone,', 'The an|vil gave me my name.', 'I am the fi|re’s son,', 'A thou|sand sparks, and I came.'],
    ['You lay your hand on me', 'To find a trem|or in|side.', 'The cold is com|ing too,', 'And in your heart it would hide.'],
    ['I rust each time you weep,', 'I glow when no|thing is said.', 'I was a hu|man once,', 'And now I’m i|ron in|stead.'],
  ],
  chorus: ['I|ron heart, i|ron heart,', 'Beat in time and bear the pain!', 'I|ron heart, i|ron heart,', 'Em|bers glow in frost and rain!'],
  bridge: ['Do you hear?', 'Un|der i|ron,', 'Soft and stead|y,', 'Al|ways.'],
  last: ['I|ron heart, i|ron heart,', 'Break in two and feel the pain!', 'I|ron heart, i|ron heart,', 'Beat once more, and rise a|gain!'],
};
/** The words it was first written with. */
const GERMAN: Words = {
  verses: [
    ['Man goss mich in der Nacht', 'aus Erz und al|ten Ket|ten.', 'Das Feu|er hat ge|lacht,', 'und kei|ner wollt mich ret|ten.'],
    ['Der Ham|mer gab den Ton,', 'der Am|boss gab den Na|men.', 'Ich bin des Feu|ers Sohn,', 'wo tau|send Fun|ken ka|men.'],
    ['Du legst die Hand auf mich', 'und suchst nach ei|nem Be|ben.', 'Die Käl|te sucht auch dich', 'und will in dir nun le|ben.'],
    ['Ich ros|te, wenn du weinst,', 'ich glü|he, wenn wir schwei|gen.', 'Ein Mensch war ich der|einst,', 'ich kann es nicht mehr zei|gen.'],
  ],
  chorus: ['Ei|sen|herz, Ei|sen|herz,', 'schlag im Takt und trag den Schmerz!', 'Ei|sen|herz, Ei|sen|herz,', 'Glut im Win|ter, Frost im März.'],
  bridge: ['Hörst du mich?', 'Un|term Ei|sen', 'schlägt es lei|se,', 'im|mer.'],
  last: ['Ei|sen|herz, Ei|sen|herz,', 'brich ent|zwei und fühl den Schmerz!', 'Ei|sen|herz, Ei|sen|herz,', 'schlag noch ein|mal him|mel|wärts!'],
};

const CHOIR = melody('3.8/ 80% D4+F4+A4 0.2/ - 3.8/ D4+F4+A#4 0.2/ - 3.8/ C4+F4+A4 0.2/ - 3.8/ C4+E4+G4 0.2/ - 3.8/ 88% D4+F4+A4 0.2/ - 3.8/ D4+F4+A#4 0.2/ - 3.8/ 90% D4+G4+A#4 0.2/ - 3.8/ 94% C#4+E4+A4');

/** The song, in bars: see PARTS. */
export const eisenherz = (name: string): Song => makeSong(name, BPM, [
  { name: 'Drums', hall: 0.06, instrument: extended(light('GM drum kit'), [['punch', 'comp', { thresh: -14, ratio: 3, att: 0.012, rel: 0.12, makeup: 4 }]], 'kit.l>punch.l kit.r>punch.r punch.outl>out.l punch.outr>out.r'),
    clips: [
      bars(4, 7, PULSE, 1), bars(7, 8, FILL), ...RIFFS.flatMap(([from, to]) => beat(from, to, RIFF_BEAT, 4)), ...VERSES.flatMap(from => beat(from, from + 16, VERSE_BEAT, 1)),
      ...CHORUSES.flatMap(from => beat(from, from + 8, CHORUS_BEAT, 2)), bars(75, 76, ROLL), bars(END, OVER, melody('0.2/ 100% C2 | 0.2/ 95% D2 | 2/ 100% C#3 | 2/ 95% A3')),
    ] },
  { name: 'Bass', vol: 0.36, duck: { under: 'Drums', depth: 4, release: 0.12 },
    instrument: extended(light('Picked bass', true), [['grit', 'fold', { fold: 0.4, bias: 0.15, drive: 0.65 }], ['cab', 'vcf', { cutoff: 3000, res: 0.05 }]], 'vel.out>grit.in grit.out>cab.in cab.lpf>out.l'),
    clips: [
      ...RIFFS.map(([from, to]) => byHand(from, to, again(BASS_RIFF, 4, 2), BASSIST, 3)),
      ...VERSES.map(from => following(byHand(from, from + 24, BASS_SONG, BASSIST, 3), 'shape', `${VERSE_CHORDS} ${VERSE_CHORDS} ${CHORUS_CHORDS}`, KEY)),
      following(byHand(84, 100, again(BASS_SONG.filter(n => n.start >= 64).map(n => ({ ...n, start: n.start - 64 })), 8, 2), BASSIST, 3), 'shape', `${CHORUS_CHORDS} ${CHORUS_CHORDS}`, KEY),
      byHand(END, OVER, melody('100% 6/ D1'), BASSIST, 3),
    ] },
  { name: 'Guitar left', vol: 0.27, pan: -0.75, instrument: guitar({ timbre: 0.6, fold: 0.15, bias: 0.12, drive: 0.9, cutoff: 5000, cabDrive: 0.2, release: 0.8 }), clips: guitarClips(LEFT, 1) },
  { name: 'Guitar right', vol: 0.29, pan: 0.75, instrument: guitar({ timbre: 0.7, fold: 0.2, bias: 0.08, drive: 0.86, cutoff: 4400, cabDrive: 0.25, release: 0.6 }), clips: guitarClips(RIGHT, 2) },
  { name: 'Synth sequence', vol: 0.42, instrument: light('Bright plucks'), lines: { 'wave.pos': [[0, 0.02], [8, 0.35], [16, 0.2], [76, 0.1], [84, 0.4]] },
    clips: [...[[0, 16], [40, 60], [76, 84], [100, 104]].map(([from, to]) => bars(from, to, SEQUENCE, 1)), ...CHORUSES.map(from => following(bars(from, from + 8, SEQUENCE_CHORUS, 1), 'near', 'Dm', KEY))] },
  { name: 'Deep voice line', vol: 1.05, hall: 0.15, instrument: withChanges(light('Charang lead', true), { env: { a: 0.02, s: 0.8 }, dly: { mix: 0.1 } }),
    clips: [...VERSES.map(from => bars(from, from + 16, VOICE_VERSE, 8)), ...CHORUSES.map(from => bars(from, from + 8, chorusTune(0))), bars(BRIDGE, 76, VOICE_BRIDGE)] },
  { name: 'Choir', vol: 0.4, hall: 0.35, instrument: withChanges(light('Choir pad'), { env: { a: 0.12, r: 0.6 }, dly: { mix: 0.12 } }),
    clips: [...CHORUSES.map(from => bars(from, from + 8, CHOIR)), bars(72, 76, melody('3.8/ 60% D4+G4+A#4 0.2/ - 3.8/ 68% D4+F4+A#4 0.2/ - 7/ 80% C#4+E4+A4')), bars(END, OVER, melody('6/ 90% D3+A3+D4'))] },
  { name: 'Strings', vol: 0.85, instrument: withChanges(light('Chorus strings'), { env: { a: 0.08, r: 0.5 } }),
    clips: [bars(0, 8, melody('16/ 55% D3 65% D3 | 16/ - 8/ 60% A3 4/ 70% A#3 3.8/ 80% C#4')), ...CHORUSES.map(from => bars(from, from + 8, chorusTune(12)))] },
  { name: 'Piano', vol: 0.75, hall: 0.35, instrument: light('Bright acoustic piano'), clips: [following(byHand(BRIDGE, 76, PIANO, PIANIST, 4), 'shape', BRIDGE_CHORDS, KEY)] },
], {
  hall: 0, vol: 0.46, lyrics: { English: onTheTune(ENGLISH), German: onTheTune(GERMAN) }, sections: PARTS, key: KEY,
  chords: progression(['32/ Dm', RIFF_CHORDS, RIFF_CHORDS, VERSE_CHORDS, VERSE_CHORDS, CHORUS_CHORDS, RIFF_CHORDS, VERSE_CHORDS, VERSE_CHORDS, CHORUS_CHORDS, BRIDGE_CHORDS, RIFF_CHORDS, RIFF_CHORDS, CHORUS_CHORDS, CHORUS_CHORDS, RIFF_CHORDS, '8/ Dm'].join(' ')),
});
