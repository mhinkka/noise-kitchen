// Plays the notes that matching an instrument to a recording asks for (core/soundMatch.ts): each rendered by itself, several at a time, and boiled down to what is
// compared in a worker. See decision 162.
import { matched, songOfNote, type Match, type MatchStart, type MatchTask, type MatchWork, type TryNote } from '../core/soundMatch';
import type { Patch } from '../core/types';
import { renderAtOnce } from './offline';
import { soundAnalysis, type Heard } from './soundAnalysis';

/** How many notes are rendered at a time. Firefox gives each a thread of its own; Chrome runs the sound code of all on one, so that there more gain nothing. */
const TOGETHER = 6;
/** The ticks of the module clock while a note is rendered, in seconds: twice as far apart as in the live sound, which changes nothing in what is heard and makes Firefox several times faster. */
const STEP = 0.05;

/** What to match. sound: what to come near to; tries: about how many notes to play at most; only: which knobs may be turned. */
export interface MatchAsked { sound: Heard; pitch: number; starts: readonly MatchStart[]; tries: number; only?: MatchTask['only'] }

/** Turns the knobs of an instrument, or of the best of several, until a note on it comes near to a sound. secs: how long to search at most; null if that is silent, or none of them can play it. */
export async function matchSound({ sound, ...asked }: MatchAsked, sampleRate: number, { secs, ...more }: Pick<MatchWork, 'progress' | 'stopped' | 'rnd'> & { secs?: number }): Promise<Match | null> {
  const began = performance.now(), to = await soundAnalysis.printOf(sound);
  if (!to) return null;
  return matched({ to, ...asked }, {
    ...more, together: TOGETHER, ...(secs ? { spent: () => (performance.now() - began) / 1000 / secs } : {}),
    play: async (instrument, note) => soundAnalysis.printOf(await noteSound(instrument, note, sampleRate)),
  });
}

/** The sound of a note on an instrument, as the search plays it. */
export async function noteSound(instrument: Patch, note: TryNote, sampleRate: number): Promise<Heard> {
  const song = songOfNote(instrument, note);
  return renderAtOnce({ song, start: 0, to: song.tracks[0].clips[0].length, tail: 0 }, { sampleRate, step: STEP });
}
