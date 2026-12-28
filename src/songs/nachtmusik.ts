// Example song: the first movement of Mozart's Eine kleine Nachtmusik, for the five parts of a string orchestra.
import type { Song } from '../core/song';
import { CELLO, VIOLA, VIOLIN_1, VIOLIN_2 } from './nachtmusikNotes';
import { makeSong, moved, player, scoreClips } from './songKit';

/** The song, in the parts of its sonata form: from bar 76 on the opening comes again. The double basses read the cellos' notes and sound an octave below them. */
export const nachtmusik = (name: string): Song => makeSong(name, 132, [
  { name: 'Violins 1', instrument: player('Chorus strings'), hall: 0.17, clips: scoreClips(VIOLIN_1, 4), vol: 0.73, pan: -0.45 },
  { name: 'Violins 2', instrument: player('Chorus strings'), hall: 0.17, clips: scoreClips(VIOLIN_2, 4), vol: 0.42, pan: -0.15 },
  { name: 'Violas', instrument: player('Viola'), clips: scoreClips(VIOLA, 4), vol: 0.43, pan: 0.2 },
  { name: 'Cellos', instrument: player('Synth cello'), clips: scoreClips(CELLO, 4), vol: 0.5, pan: 0.4 },
  { name: 'Double basses', instrument: player('Contrabass'), clips: scoreClips(CELLO, 4, n => moved(n, -12)), vol: 0.39, pan: 0.5 },
], { vol: 1.22, hall: 0.1, sections: [['Exposition', 0], ['Development', 55], ['Recapitulation', 75], ['Coda', 126]], key: { root: 7, scale: 'major' } });
