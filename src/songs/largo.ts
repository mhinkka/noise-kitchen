// Example song: the hymn-like tune of the Largo in Dvořák's symphony From the New World (1893), shortened and arranged for a
// small orchestra. The arrangement was written for Noise Kitchen, not taken from an edition. It is written here in C, with
// notes twice as long as in the score, and moved to D flat, the key of the movement.
import type { Song } from '../core/song';
import { bars, makeSong, melody, moved, player, progression, swell } from './songKit';

/** Notes in the key of the movement. */
const flat = (text: string) => moved(melody(text), 1);

/** The first tune, eight bars. */
const TUNE = flat('1.5/ E4 0.5/ G4 2/ G4 1.5/ E4 0.5/ D4 2/ C4 1/ D4 E4 1.5/ G4 0.5/ E4 4/ D4 1.5/ E4 0.5/ G4 2/ G4 1.5/ E4 0.5/ D4 2/ C4 1/ D4 E4 1.5/ D4 0.5/ C4 4/ C4');
/** The tune between, eight bars. */
const MIDDLE = flat('1.5/ A4 0.5/ C5 2/ C5 1/ B4 G4 2/ A4 1/ A4 C5 B4 G4 4/ A4 1.5/ A4 0.5/ C5 2/ C5 1/ B4 G4 2/ A4 1/ A4 C5 B4 G4 4/ A4');
/** The first tune as it ends, climbing to the top. */
const CLIMB = flat('1.5/ E4 0.5/ G4 2/ G4 1.5/ E4 0.5/ D4 2/ C4 1/ D4 E4 1.5/ G4 0.5/ E4 4/ D4 1.5/ E4 0.5/ G4 2/ G4 1.5/ C5 0.5/ D5 2/ E5 1/ D5 C5 1.5/ D5 0.5/ A4 4/ C5');

const C = 'C3+G3+C4+E4', AM = 'A2+E3+C4+E4', G = 'G2+D3+G3+B3', F = 'F2+C3+A3+C4', EM = 'E2+B2+G3+B3', DM = 'D3+A3+D4+F4';
const TUNE_CHORDS = flat(`4/ ${C} ${AM} ${G} ${G} ${C} ${AM} 2/ ${G} ${G} 4/ ${C}`);
const MIDDLE_CHORDS = flat(`4/ ${F} 2/ ${EM} ${AM} ${AM} ${EM} 4/ ${AM} ${F} 2/ ${EM} ${AM} ${F} ${G} 4/ ${AM}`);
const CLIMB_CHORDS = flat(`4/ ${C} ${AM} ${G} ${G} ${C} ${AM} ${DM} ${C}`);
const TUNE_LOW = flat('4/ C2 A2 G2 G2 C2 A2 G2 C2'), MIDDLE_LOW = flat('4/ F2 2/ E2 A2 A2 E2 4/ A2 F2 2/ E2 A2 F2 G2 4/ A2'), CLIMB_LOW = flat('4/ C2 A2 G2 G2 C2 A2 2/ D2 G2 4/ C2');
/** Slow chords that wander far off and find the way home, four bars. */
const CHORALE = flat('2/ D#3+A#3+D#4+G4 A2+A3+C#4+E4 D#3+A#3+D#4+G4 C3+G3+C4+E4 G#2+G#3+C4+D#4 F2+G#3+C4+F4 4/ C3+G3+C4+E4');
const CHORALE_LOW = flat('2/ D#2 A1 D#2 C2 G#1 F1 4/ C2');
/** The names of all those chords, for the row over the tracks. */
const NAMES = { tune: '4/ C Am G G C Am G C', middle: '4/ F 2/ Em Am Am Em 4/ Am F 2/ Em Am F G 4/ Am', climb: '4/ C Am G G C Am 2/ Dm Dm/G 4/ C', chorale: '2/ Eb A Eb C Ab Fm 4/ C' };
/** A quiet line over the horn's tune, where that holds its notes. */
const OVER = flat('4/ - 2/ - 1/ G5 E5 4/ - 1/ - B4 D5 G5 4/ - 2/ - 1/ C5 E5 4/ - 1/ - G5 E5 C5');
const ROLL = flat('0.25/ 30% G2 G2 32% G2 G2 36% G2 G2 40% G2 G2 44% G2 G2 48% G2 G2 54% G2 G2 60% G2 G2');
const STROKES = flat('3/ C2 1/ G2 4/ -');

/** The song, in bars: chords 0–4, the tune 4–12, the middle 12–20, the tune 20–28, chords 28–32, the middle 32–40 and the tune 40–48 for all, chords to 52. */
export const largo = (name: string): Song => makeSong(name, 84, [
  { name: 'English horn', instrument: player('English horn'), clips: [bars(4, 12, swell(TUNE, 0.75)), bars(20, 28, swell(TUNE, 0.8, 0.65))], vol: 0.85, pan: 0.1 },
  { name: 'Clarinet', instrument: player('Clarinet'), clips: [bars(12, 20, swell(MIDDLE, 0.65)), bars(40, 48, swell(TUNE, 0.6))], vol: 0.68, pan: -0.15 },
  { name: 'Flute', instrument: player('Flute'), clips: [bars(20, 28, swell(OVER, 0.5)), bars(32, 40, swell(moved(MIDDLE, 12), 0.6))], vol: 0.68, pan: 0.25 },
  { name: 'Violins', instrument: player('Chorus strings'), hall: 0.2, clips: [bars(32, 40, swell(MIDDLE, 0.6, 0.85)), bars(40, 48, swell(CLIMB, 0.8, 1))], vol: 0.87, pan: -0.3 },
  { name: 'Strings', instrument: player('Poly PWM strings'), hall: 0.2, clips: [
    bars(4, 12, swell(TUNE_CHORDS, 0.5)), bars(12, 20, swell(MIDDLE_CHORDS, 0.5)), bars(20, 28, swell(TUNE_CHORDS, 0.5)),
    bars(32, 40, swell(MIDDLE_CHORDS, 0.55, 0.75)), bars(40, 48, swell(CLIMB_CHORDS, 0.75))], vol: 0.42, pan: 0.2 },
  { name: 'Horns and trombones', instrument: player('French horn'), clips: [
    bars(0, 4, swell(CHORALE, 0.6)), bars(28, 32, swell(CHORALE, 0.7)), bars(40, 48, swell(CLIMB_CHORDS, 0.55, 0.7)), bars(48, 52, swell(CHORALE, 0.65, 0.4))], vol: 0.54 },
  { name: 'Tuba', instrument: player('Tuba'), clips: [bars(0, 4, swell(CHORALE_LOW, 0.6)), bars(28, 32, swell(CHORALE_LOW, 0.7)), bars(48, 52, swell(CHORALE_LOW, 0.6, 0.4))], vol: 0.54 },
  { name: 'Contrabass', instrument: player('Contrabass'), clips: [
    bars(4, 12, swell(TUNE_LOW, 0.6)), bars(12, 20, swell(MIDDLE_LOW, 0.6)), bars(20, 28, swell(TUNE_LOW, 0.6)), bars(32, 40, swell(MIDDLE_LOW, 0.7)), bars(40, 48, swell(CLIMB_LOW, 0.85))], vol: 0.59 },
  { name: 'Timpani', instrument: player('Timpani'), clips: [bars(31, 32, ROLL), bars(39, 40, ROLL), bars(40, 48, swell(STROKES, 0.6), 2)], vol: 0.81 },
], { vol: 0.98, hall: 0.12, sections: [['Chorale', 0], ['Theme', 4], ['Second theme', 12], ['Theme', 20], ['Chorale', 28], ['Second theme', 32], ['Theme', 40], ['Chorale', 48]], key: { root: 1, scale: 'major' }, chords: progression([NAMES.chorale, NAMES.tune, NAMES.middle, NAMES.tune, NAMES.chorale, NAMES.middle, NAMES.climb, NAMES.chorale].join(' '), 1), tempos: [{ beat: 46 * 4, bpm: 74 }, { beat: 48 * 4, bpm: 66 }] });
