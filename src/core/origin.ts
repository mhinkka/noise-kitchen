// What a song or an instrument says of where it comes from: the example it is, or that it is the user's own. Its name does not tell, as a user may
// have one of the same name. Which examples there are is asked of songs/index.ts (isExample) and presets/index.ts (isBuiltin). See decision 186.
import { allClips } from './slots';
import type { Song } from './song';

/** The name of the example it was opened from, or false for the user's own. Undefined in what older versions kept: ui/library.ts and ui/songLibrary.ts tell those apart. */
export type Origin = string | false;

/** The longest name of an example, in characters. */
const MAX_NAME = 60;

/** An origin read back; undefined if there is none that can be used. */
export const tidyOrigin = (x: unknown): Origin | undefined => (x === false ? false : typeof x === 'string' && x.trim() ? x.slice(0, MAX_NAME) : undefined);

/** Whether two names are the same but for case and the space around them. */
export const isSameName = (a: string | undefined, b: string | undefined) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

/** How far apart two numbers may be to count as the same: a share link writes beats short. */
const NEAR = 1e-3;

/** Whether two songs hold the same notes in the same places, whatever else differs. */
export function sameNotes(a: Song, b: Song): boolean {
  const numbers = (s: Song) => s.tracks.map(t => allClips(t).flatMap(c => [c.start, c.length, c.loop ?? 0, c.notes.length, ...c.notes.flatMap(n => [n.pitch, n.start, n.length])]));
  const x = numbers(a), y = numbers(b);
  return x.length === y.length && x.every((t, i) => t.length === y[i].length && t.every((n, k) => Math.abs(n - y[i][k]) < NEAR));
}
