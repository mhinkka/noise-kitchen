// Example song: a house track in C minor, arranged with clips: an intro, a groove, a break and a drop. It mixes written
// notes with sequencers. A sequencer follows the song by itself, and here it is heard only while its track holds a
// note, so a clip switches it on and off.
import type { Line } from '../core/automation';
import type { Song } from '../core/song';
import { bars, example, hold, makeSong, melody } from './songKit';

/** The four chords that go round, a bar each, in C minor: their names, for the row over the tracks, which the acid line follows, and their notes. */
const NAMES = 'Cm7 Abmaj7 Fm7 Gm7 ';
const CHORDS = ['C4+D#4+G4+A#4', 'C4+D#4+G4+G#4', 'C4+D#4+F4+G#4', 'A#3+D4+F4+G4'];
const BASS = ['C2', 'G#1', 'F2', 'G1'];

const KICK = melody('0.25/ C4 0.75/ - 0.25/ C4 0.75/ - 0.25/ C4 0.75/ - 0.25/ C4');
const BASSLINE = melody(BASS.map(n => `0.5/ - 0.25/ ${n} ${n} 0.5/ - ${n} 0.5/ - 0.25/ ${n} ${n} 0.5/ - ${n}`).join(' '));
const STABS = melody(CHORDS.map(c => `0.25/ ${c} 0.5/ - 0.25/ ${c} 0.5/ - 0.25/ ${c} 0.75/ - 0.25/ ${c} 1.25/ -`).join(' '));
/** The same chords, an octave lower. */
const PADS = melody(CHORDS.map(c => `4/ ${c.replace(/\d/g, octave => String(+octave - 1))}`).join(' '));
const TUNE = melody('1.5/ G5 0.5/ A#5 2/ C6 1.5/ G5 0.5/ D#5 2/ G#5 1.5/ F5 0.5/ G5 2/ G#5 1.5/ G5 0.5/ F5 2/ D5');

/**
 * The filter of the acid line opens through each of its parts, in hertz by bar, and closes at the end. It starts very low, as the
 * envelope opens it by several octaves at every note; over 1 kHz it would only lose its resonant edge.
 */
const ACID_OPENS: Line = [[16, 45], [24, 600], [40, 70], [48, 1000], [50, 1000], [54, 45]];
/** That of the pad opens through the break, and is back at its usual place with the drop. */
const PAD_OPENS: Line = [[24, 300], [32, 7000], [32, 2600]];

/** What pumps with the kick: the pad most, as it holds its notes, and slowest; the bass and the stabs, which play between the kicks, only a little. */
const PUMP = { bass: { under: 'Kick', depth: 5, release: 0.15 }, stabs: { under: 'Kick', depth: 4, release: 0.15 }, pad: { under: 'Kick', depth: 9, release: 0.25 } };

/** The song, in bars: intro 0–8, groove 8–24, break 24–32, drop 32–48, and an outro to 56. */
export const house = (name: string): Song => makeSong(name, 124, [
  { name: 'Kick', instrument: example('Kick drum'), clips: [bars(0, 24, KICK, 1), bars(32, 56, KICK, 1)], vol: 0.85 },
  { name: 'Tops', instrument: example('Gated tops'), clips: [hold(4, 24), hold(30, 52)], vol: 1.3 },
  { name: 'Bass', instrument: example('Fat bass'), clips: [bars(8, 24, BASSLINE, 4), bars(32, 52, BASSLINE, 4)], vol: 0.75, duck: PUMP.bass },
  { name: 'Stabs', instrument: example('House stabs'), clips: [bars(8, 24, STABS, 4), bars(32, 48, STABS, 4)], vol: 0.72, pan: -0.2, duck: PUMP.stabs },
  { name: 'Acid', instrument: example('Gated acid'), clips: [hold(16, 24), hold(40, 54)], vol: 0.6, pan: 0.25, lines: { 'vcf.cutoff': ACID_OPENS } },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [bars(24, 32, PADS, 4), bars(32, 48, PADS, 4)], vol: 0.3, duck: PUMP.pad, lines: { 'vcf.cutoff': PAD_OPENS } },
  { name: 'Bell', instrument: example('Electric bell'), clips: [bars(24, 32, TUNE, 4), bars(40, 48, TUNE, 4)], vol: 0.55, pan: 0.2 },
], { sections: [['Intro', 0], ['Groove', 8], ['Break', 24], ['Drop', 32], ['Outro', 48]], key: { root: 0, scale: 'minor' }, chords: NAMES.repeat(14), swing: { unit: 1 / 4, share: 0.54 } });
