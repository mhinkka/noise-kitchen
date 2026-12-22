// Example song: Scott Joplin's ragtime The Entertainer, on two tracks, one for each hand of the pianist.
import type { Song } from '../core/song';
import { LEFT, RIGHT } from './entertainerNotes';
import { example, makeSong, scoreClips } from './songKit';

/** Beats to a bar: the piece is in 2/4. */
const BAR = 2;

/** The song. */
export const entertainer = (name: string): Song => makeSong(name, 76, [
  { name: 'Right hand', instrument: example('Honky-tonk piano'), clips: scoreClips(RIGHT, BAR), vol: 0.4, pan: 0.15 },
  { name: 'Left hand', instrument: example('Honky-tonk piano'), clips: scoreClips(LEFT, BAR), vol: 0.32, pan: -0.15 },
], { beatsPerBar: BAR, key: { root: 0, scale: 'major' } });
