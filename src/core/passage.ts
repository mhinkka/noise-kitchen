// The part of a clip that the piano roll plays and records by itself: the beats chosen on its ruler, or the whole clip.
import { playedBeats } from './notes';
import { MIN_LENGTH, type Clip, type Note } from './song';
import { snapDown, stepEnd, type Grid } from './timeline';

/** A stretch of a clip, in beats from the clip's start. */
export interface BeatRange { from: number; to: number }

/**
 * A stretch of the song played apart from the song itself, in beats from the start of the song.
 * only: the one track to be heard; every track is, as they are mixed, without it. loop: over and over, not once.
 */
export interface Passage { from: number; to: number; only?: string; loop?: boolean }

/** What is left of a range inside the part of the clip that plays; undefined if that is nothing. */
export function fitRange(r: BeatRange | undefined, clip: Clip): BeatRange | undefined {
  if (!r) return undefined;
  const from = Math.max(0, r.from), to = Math.min(playedBeats(clip), r.to);
  return to - from < MIN_LENGTH - 1e-6 ? undefined : { from, to };
}

/** The range from one beat of the clip to another, in either order, made wider to the lines of the song's grid, if there is one. */
export function rangeBetween(clip: Clip, a: number, b: number, grid: Grid): BeatRange | undefined {
  const low = clip.start + Math.min(a, b), high = clip.start + Math.max(a, b), from = snapDown(low, grid);
  // A line that the end lies on is the end; at least one step is chosen
  const to = grid ? Math.max(stepEnd(low, grid), stepEnd(Math.max(low, high - 1e-5), grid)) : high;
  return fitRange({ from: from - clip.start, to: to - clip.start }, clip);
}

/** The range that some notes take up, to the lines of the grid; undefined without notes. */
export const rangeOfNotes = (clip: Clip, notes: readonly Note[], grid: Grid): BeatRange | undefined =>
  (notes.length ? rangeBetween(clip, Math.min(...notes.map(n => n.start)), Math.max(...notes.map(n => n.start + n.length)), grid) : undefined);

/** The stretch of the song that a range of a clip is, or the whole clip, in its first round if it repeats. */
export const passageOf = (clip: Clip, range?: BeatRange, only?: string): Passage =>
  ({ from: clip.start + (range?.from ?? 0), to: clip.start + (range?.to ?? playedBeats(clip)), only });
