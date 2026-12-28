// The part of the song that the piano roll and the recording editor play and record by themselves: the song's loop, where it reaches into their clip, or
// the whole clip. See decision 191.
import { playedBeats } from './notes';
import { MIN_LENGTH, placeLoop, type Clip, type Note, type Song } from './song';
import { barBeat } from './songTime';
import { snapDown, snapTo, stepEnd, type Grid } from './timeline';

/** A stretch of a clip, in beats from the clip's start. */
export interface BeatRange { from: number; to: number }

/**
 * A stretch of the song played apart from the song itself, in beats from the start of the song. All tracks sound as they are mixed.
 * loop: over and over, not once. at: the beat to begin at the first time, before `to`, if not at `from`.
 */
export interface Passage { from: number; to: number; loop?: boolean; at?: number }

/** A range of a clip as far as the song has beats there; undefined if nothing of it is in the part of the clip that plays. */
function inSong(clip: Clip, r: BeatRange): BeatRange | undefined {
  const from = Math.max(-clip.start, r.from), { to } = r;
  return to - from < MIN_LENGTH - 1e-6 || to <= 1e-6 || from >= playedBeats(clip) - 1e-6 ? undefined : { from, to };
}

/** A number of beats without the noise of adding and subtracting. */
const tidy = (beats: number) => +beats.toFixed(6);

/** The song's loop, on or off, as a range of a clip, which is what the editors show as chosen. It may reach out of the clip; undefined if it is all elsewhere. */
export const rangeIn = (s: Song, clip: Clip): BeatRange | undefined => (s.loop && inSong(clip, { from: tidy(s.loop.start - clip.start), to: tidy(s.loop.end - clip.start) }));

/** The song with its loop at these beats of a clip, on only if it was on; the song itself if it is there already. */
export const withRange = (s: Song, clip: Clip, { from, to }: BeatRange): Song => placeLoop(s, tidy(clip.start + from), tidy(clip.start + to));

/** The range from one beat of the clip to another, in either order, made wider to the lines of the song's grid, if there is one. */
export function rangeBetween(clip: Clip, a: number, b: number, grid: Grid): BeatRange | undefined {
  const low = clip.start + Math.min(a, b), high = clip.start + Math.max(a, b), from = snapDown(low, grid);
  // A line that the end lies on is the end; at least one step is chosen
  const to = grid ? Math.max(stepEnd(low, grid), stepEnd(Math.max(low, high - 1e-5), grid)) : high;
  return inSong(clip, { from: from - clip.start, to: to - clip.start });
}

/** Which end of a range a press at a beat takes hold of, if any: the nearer one, from `reach` beats outside it to as far inside, but always leaving the middle third free. */
export function endNear({ from, to }: BeatRange, beat: number, reach: number): 'start' | 'end' | undefined {
  const inside = Math.min(reach, (to - from) / 3);
  return beat >= from - reach && beat <= from + inside ? 'start' : beat >= to - inside && beat <= to + reach ? 'end' : undefined;
}

/** A range with one end dragged to a beat of the clip, past the other end too, and to the nearest line of the grid, if there is one. The other end stays as it is, on a line or not. */
export function rangeDragged(clip: Clip, fixed: number, to: number, grid: Grid): BeatRange | undefined {
  const at = grid ? snapTo(clip.start + to, grid) - clip.start : to;
  return inSong(clip, { from: Math.min(fixed, at), to: Math.max(fixed, at) });
}

/** A range moved by some beats as a whole: its start to the nearest line of the grid, if there is one, and no further out of what the clip plays than it is, as its notes go along. */
export function rangeMoved(clip: Clip, { from, to }: BeatRange, by: number, grid: Grid): BeatRange {
  const at = by && grid ? snapTo(clip.start + from + by, grid) - clip.start : from + by, length = to - from;
  const start = tidy(Math.max(Math.min(0, from), Math.min(at, Math.max(from, playedBeats(clip) - length))));
  return { from: start, to: tidy(start + length) };
}

/** The range that some notes take up, to the lines of the grid; undefined without notes. */
export const rangeOfNotes = (clip: Clip, notes: readonly Note[], grid: Grid): BeatRange | undefined =>
  (notes.length ? rangeBetween(clip, Math.min(...notes.map(n => n.start)), Math.max(...notes.map(n => n.start + n.length)), grid) : undefined);

/** A range of a clip in words, as "3 beats from 4.2". */
export function beatsAt(s: Song, clip: Clip, { from, to }: BeatRange): string {
  const length = +(to - from).toFixed(2);
  return `${length} ${length === 1 ? 'beat' : 'beats'} from ${barBeat(clip.start + from, s)}`;
}

/** The stretch of the song that a range of a clip is, or the whole clip, in its first round if it repeats. */
export const passageOf = (clip: Clip, range?: BeatRange): Passage =>
  ({ from: clip.start + (range?.from ?? 0), to: clip.start + (range?.to ?? playedBeats(clip)) });
