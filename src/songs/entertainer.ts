// Example song: Scott Joplin's ragtime The Entertainer, on two tracks, one for each hand of the pianist.
import type { Song } from '../core/song';
import { LEFT, RIGHT } from './entertainerNotes';
import { example, makeSong, scoreClips } from './songKit';

/** Beats to a bar: the piece is in 2/4. */
const BAR = 2;

/** The song: its four strains A to D, played as A A B B A C C D D. */
export const entertainer = (name: string): Song => makeSong(name, 76, [
  { name: 'Right hand', instrument: example('Honky-tonk piano'), clips: scoreClips(RIGHT, BAR), vol: 0.4, pan: 0.15 },
  { name: 'Left hand', instrument: example('Honky-tonk piano'), clips: scoreClips(LEFT, BAR), vol: 0.32, pan: -0.15 },
], { beatsPerBar: BAR, vol: 1.12, sections: [['Intro', 0], ['A', 4], ['B', 36], ['A', 68], ['C', 84], ['Bridge', 116], ['D', 120]], key: { root: 0, scale: 'major' } });
