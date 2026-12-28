// Example song: the second movement of Beethoven's Symphony No. 7 for the whole orchestra, twelve tracks in the order of
// the score. The winds sit to the back and the strings in front, as their places on a stage.
import type { Song } from '../core/song';
import * as S from './allegrettoNotes';
import { makeSong, player, scoreClips, topLine, type Score } from './songKit';

/** Beats to a bar: the piece is in 2/4. */
const BAR = 2;
const clips = (score: Score) => scoreClips(score, BAR);
/** The upper line of a part, for an instrument with one voice. */
const line = (score: Score) => scoreClips(score, BAR, topLine);

/** The song. Some instruments play only the upper line where their part has two, as all of the notes would be too much to play live. */
export const allegretto = (name: string): Song => makeSong(name, 72, [
  { name: 'Flutes', instrument: player('Flute'), clips: line(S.FLUTES), vol: 0.76, pan: -0.1 },
  { name: 'Oboes', instrument: player('Oboe', { solo: true }), clips: line(S.OBOES), vol: 0.44, pan: 0.1 },
  { name: 'Clarinets', instrument: player('Clarinet', { solo: true }), clips: line(S.CLARINETS), vol: 0.34, pan: -0.15 },
  { name: 'Bassoons', instrument: player('Bassoon'), clips: clips(S.BASSOONS), vol: 0.3, pan: 0.15 },
  { name: 'Horns', instrument: player('French horn', { solo: true }), clips: line(S.HORNS), vol: 0.3, pan: -0.35 },
  { name: 'Trumpets', instrument: player('Trumpet', { solo: true }), clips: line(S.TRUMPETS), vol: 0.26, pan: 0.3 },
  { name: 'Timpani', instrument: player('Timpani', { solo: true }), clips: clips(S.TIMPANI), vol: 0.34, pan: 0.2 },
  { name: 'Violins 1', instrument: player('Chorus strings'), hall: 0.2, clips: clips(S.VIOLIN_1), vol: 0.52, pan: -0.5 },
  { name: 'Violins 2', instrument: player('Chorus strings'), clips: clips(S.VIOLIN_2), vol: 0.44, pan: -0.2 },
  { name: 'Violas', instrument: player('Viola'), clips: clips(S.VIOLA), vol: 0.38, pan: 0.2 },
  { name: 'Cellos', instrument: player('Synth cello'), clips: line(S.CELLO), vol: 0.36, pan: 0.4 },
  { name: 'Double basses', instrument: player('Contrabass', { solo: true }), clips: clips(S.BASS), vol: 0.36, pan: 0.5 },
], { beatsPerBar: BAR, vol: 1.1, hall: 0.12, sections: [['Theme', 0], ['Middle', 101], ['Theme', 149], ['Fugue', 183], ['Theme', 213], ['Middle', 224], ['Ending', 246]], key: { root: 9, scale: 'minor' } });
