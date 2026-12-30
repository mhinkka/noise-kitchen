// Plays one note of an instrument by itself, and gives its sound.
import { songOfNote, type TryNote } from '../core/soundMatch';
import type { Patch } from '../core/types';
import type { Sound } from '../core/sound';
import { renderAlone } from './offline';

/** The ticks of the module clock while a note is rendered, in seconds: twice as far apart as in the live sound, which changes nothing in what is heard and makes Firefox several times faster. */
export const NOTE_STEP = 0.05;

/** The sound of a note, before any limiter. */
export async function noteSound(instrument: Patch, note: TryNote, sampleRate: number): Promise<Sound> {
  const song = songOfNote(instrument, note);
  return renderAlone({ song, start: 0, to: song.tracks[0].clips[0].length, tail: 0 }, { sampleRate, step: NOTE_STEP });
}
