// Example song: synth-pop in the manner of the early 1980s, written for Noise Kitchen. Every part is written notes: a drum
// machine, a bass that jumps by octaves, a lead that sings the hook, and a voice for the verses.
import type { Song } from '../core/song';
import { bars, detached, example, makeSong, melody, swell } from './songKit';

/** The hook, eight bars over the verse's chords. */
const HOOK = melody(`0.5/ B4 E5 F#5 1/ G5 0.5/ F#5 E5 D5   1.5/ D5 0.5/ B4 1/ G4 B4   0.5/ A4 D5 E5 1/ F#5 0.5/ E5 D5 A4   1.5/ C#5 0.5/ D5 2/ E5
  0.5/ B4 E5 F#5 1/ G5 0.5/ F#5 E5 D5   1/ D5 G5 1.5/ B5 0.5/ A5   1/ F#5 E5 1.5/ D5 0.5/ E5   3/ E5 1/ -`);
const VERSE = melody(`1/ - 0.5/ E4 F#4 1.5/ G4 0.5/ F#4   2/ D4 1/ - 0.5/ B3 D4   1.5/ F#4 0.5/ E4 2/ D4   3/ E4 1/ -
  1/ - 0.5/ E4 F#4 1/ G4 A4   1.5/ B4 0.5/ A4 2/ G4   1.5/ A4 0.5/ F#4 2/ D4   3/ E4 1/ -`);
const CHORUS = melody(`1.5/ E5 0.5/ D5 1/ E5 G5   1.5/ F#5 0.5/ E5 2/ D5   1.5/ B4 0.5/ D5 1/ E5 F#5   3/ F#5 0.5/ E5 D5
  1.5/ E5 0.5/ D5 1/ E5 G5   1.5/ A5 0.5/ G5 2/ F#5   4/ G5   2/ E5 2/ -`);

/** A chord: its name, its bass note in two octaves, its notes for the pad, and those the arpeggio climbs. */
interface Chord { name: string; low: string; high: string; pad: string; up: string }
const chord = (name: string, low: string, high: string, pad: string, up: string): Chord => ({ name, low, high, pad, up });
const EM = chord('Em', 'E2', 'E3', 'E3+G3+B3+E4', 'E4 G4 B4 E5'), G = chord('G', 'G2', 'G3', 'D3+G3+B3+D4', 'D4 G4 B4 D5'), D = chord('D', 'D2', 'D3', 'D3+F#3+A3+D4', 'D4 F#4 A4 D5');
const A = chord('A', 'A2', 'A3', 'E3+A3+C#4+E4', 'E4 A4 C#5 E5'), C = chord('C', 'C2', 'C3', 'E3+G3+C4+E4', 'E4 G4 C5 E5'), BM = chord('Bm', 'B2', 'B3', 'D3+F#3+B3+D4', 'D4 F#4 B4 D5');
const ROUND = [EM, G, D, A], LIFT = [C, D, EM, BM, C, D, EM, EM];

/** The chords from start to end, a bar each (see the song's parts below). */
const NAMES = [...Array<typeof ROUND>(8).fill(ROUND), LIFT, ...Array<typeof ROUND>(5).fill(ROUND), LIFT, LIFT, ROUND, ROUND].flat().map(c => c.name).join(' ');

const bass = (cs: readonly Chord[]) => detached(melody('0.5/ ' + cs.map(c => `${c.low} ${c.low} ${c.high} ${c.low} ${c.low} ${c.high} ${c.low} ${c.high}`).join(' ')), 0.8);
const pad = (cs: readonly Chord[]) => melody('4/ ' + cs.map(c => c.pad).join(' '));
/** Sixteenths that climb the chord and turn back. */
const arp = (cs: readonly Chord[]) => detached(melody('0.25/ ' + cs.map(({ up }) => { const [a, b, c, d] = up.split(' '); return Array(2).fill(`${a} ${b} ${c} ${d} ${c} ${b} ${a} ${b}`).join(' '); }).join(' ')), 0.7);

/** Kick C2, snare D2, clap D#2, closed hat F#2, open hat A#2. */
const HATS = '0.5/ 55% F#2 35% F#2 55% F#2 35% F#2 55% F#2 35% F#2 55% F#2 50% A#2';
const BEAT = melody(`90% C2 85% D2 90% 0.5/ C2 C2 1/ 85% D2 | ${HATS}`);
const BIG = melody(`90% C2 85% D2+D#2 90% 0.5/ C2 C2 1/ 85% D2+D#2 | ${HATS}`);
const FILL = melody('0.5/ 80% C2 D2 0.25/ D2 D2 0.5/ D2 85% A#2 0.25/ 85% C3 C3 A2 A2 F2 F2');

/** The song, in bars: intro 0–8, hook to 16, verse to 32, chorus to 40, hook to 48, verse to 56, a break to 60, chorus to 76, and the hook to 84. */
export const neonHarbour = (name: string): Song => makeSong(name, 132, [
  { name: 'Drums', instrument: example('GM drum kit'), clips: [
    bars(0, 31, BEAT, 1), bars(31, 32, FILL), bars(32, 40, BIG, 1), bars(40, 56, BEAT, 1), bars(59, 60, FILL), bars(60, 84, BIG, 1)], vol: 0.78 },
  { name: 'Bass', instrument: example('Fat bass'), clips: [
    bars(4, 32, bass(ROUND), 4), bars(32, 40, bass(LIFT)), bars(40, 56, bass(ROUND), 4), bars(60, 76, bass(LIFT), 8), bars(76, 84, bass(ROUND), 4)], vol: 0.24 },
  { name: 'Lead', instrument: example('Square lead'), clips: [
    bars(8, 16, HOOK), bars(32, 40, swell(CHORUS, 0.8)), bars(40, 48, HOOK), bars(60, 76, swell(CHORUS, 0.8), 8), bars(76, 84, HOOK)], vol: 0.74, pan: 0.05 },
  { name: 'Voice', instrument: example('Synth voice'), clips: [bars(16, 32, VERSE, 8), bars(48, 56, VERSE), bars(68, 76, swell(CHORUS, 0.6))], vol: 0.57, pan: -0.1 },
  { name: 'Arpeggio', instrument: example('Macro pluck'), clips: [
    bars(0, 4, swell(arp(ROUND), 0.3, 0.7)), bars(4, 16, swell(arp(ROUND), 0.7), 4), bars(24, 32, swell(arp(ROUND), 0.55), 4), bars(40, 48, swell(arp(ROUND), 0.7), 4),
    bars(56, 60, swell(arp(ROUND), 0.7)), bars(76, 84, swell(arp(ROUND), 0.7), 4)], vol: 0.24, pan: 0.35 },
  { name: 'Strings', instrument: example('Poly PWM strings'), clips: [
    bars(8, 32, pad(ROUND), 4), bars(32, 40, pad(LIFT)), bars(40, 60, pad(ROUND), 4), bars(60, 76, pad(LIFT), 8), bars(76, 84, pad(ROUND), 4)], vol: 0.23, pan: -0.25 },
], { vol: 0.92, sections: [['Intro', 0], ['Hook', 8], ['Verse', 16], ['Chorus', 32], ['Hook', 40], ['Verse', 48], ['Break', 56], ['Chorus', 60], ['Hook', 76]], key: { root: 4, scale: 'minor' }, chords: NAMES });
