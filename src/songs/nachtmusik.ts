// Example song: the first movement of Mozart's Eine kleine Nachtmusik, for the five parts of a string orchestra.
import type { Song } from '../core/song';
import { CELLO, VIOLA, VIOLIN_1, VIOLIN_2 } from './nachtmusikNotes';
import { example, makeSong, moved, scoreClips } from './songKit';

/** The song. The double basses read the cellos' notes and sound an octave below them. */
export const nachtmusik = (name: string): Song => makeSong(name, 132, [
  { name: 'Violins 1', instrument: example('Chorus strings'), clips: scoreClips(VIOLIN_1, 4), vol: 0.6, pan: -0.45 },
  { name: 'Violins 2', instrument: example('Chorus strings'), clips: scoreClips(VIOLIN_2, 4), vol: 0.45, pan: -0.15 },
  { name: 'Violas', instrument: example('Viola'), clips: scoreClips(VIOLA, 4), vol: 0.5, pan: 0.2 },
  { name: 'Cellos', instrument: example('Synth cello'), clips: scoreClips(CELLO, 4), vol: 0.5, pan: 0.4 },
  { name: 'Double basses', instrument: example('Contrabass'), clips: scoreClips(CELLO, 4, n => moved(n, -12)), vol: 0.45, pan: 0.5 },
]);
