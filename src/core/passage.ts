// The part of a clip that the piano roll plays and records by itself: the beats chosen on its ruler, or the whole clip.
import { playedBeats } from './notes';
import { MIN_LENGTH, type Clip, type Note, type Song } from './song';
import { barBeat } from './songTime';
import { snapDown, snapTo, stepEnd, type Grid } from './timeline';

/** A stretch of a clip, in beats from the clip's start. */
export interface BeatRange { from: number; to: number }

/**
 * A stretch of the song played apart from the song itself, in beats from the start of the song. All tracks sound as they are mixed.
 * loop: over and over, not once. at: the beat to begin at the first time, before `to`, if not at `from`.
 */
export interface Passage { from: number; to: number; loop?: boolean; at?: number }

/** What is left of a range inside the part of the clip that plays; undefined if that is nothing. */
export function fitRange(r: BeatRange | undefined, clip: Clip): BeatRange | undefined {
  if (!r) return undefined;
  const from = Math.max(0, r.from), to = Math.min(playedBeats(clip), r.to);
  return to - from < MIN_LENGTH - 1e-6 ? undefined : { from, to };
}

/** The beats chosen in a clip, as far as the clip still has them; undefined for the whole clip. */
export const rangeIn = (s: Song, clip: Clip): BeatRange | undefined => (s.chosen?.clip === clip.id ? fitRange({ from: s.chosen.from, to: s.chosen.to }, clip) : undefined);

/** The song with these beats of a clip chosen in place of any others, or without them the whole clip; the song itself if that is so already. */
export function withRange(s: Song, clip: Clip, range?: BeatRange): Song {
  const now = rangeIn(s, clip);
  if (now?.from === range?.from && now?.to === range?.to) return s;
  const { chosen: _gone, ...rest } = s;
  return range ? { ...rest, chosen: { clip: clip.id, ...range } } : rest;
}

/** The range from one beat of the clip to another, in either order, made wider to the lines of the song's grid, if there is one. */
export function rangeBetween(clip: Clip, a: number, b: number, grid: Grid): BeatRange | undefined {
  const low = clip.start + Math.min(a, b), high = clip.start + Math.max(a, b), from = snapDown(low, grid);
  // A line that the end lies on is the end; at least one step is chosen
  const to = grid ? Math.max(stepEnd(low, grid), stepEnd(Math.max(low, high - 1e-5), grid)) : high;
  return fitRange({ from: from - clip.start, to: to - clip.start }, clip);
}

/** Which end of a range a press at a beat takes hold of, if any: the nearer one, from `reach` beats outside it to as far inside, but always leaving the middle third free. */
export function endNear({ from, to }: BeatRange, beat: number, reach: number): 'start' | 'end' | undefined {
  const inside = Math.min(reach, (to - from) / 3);
  return beat >= from - reach && beat <= from + inside ? 'start' : beat >= to - inside && beat <= to + reach ? 'end' : undefined;
}

/** A range with one end dragged to a beat of the clip, past the other end too, and to the nearest line of the grid, if there is one. The other end stays as it is, on a line or not. */
export function rangeDragged(clip: Clip, fixed: number, to: number, grid: Grid): BeatRange | undefined {
  const at = grid ? snapTo(clip.start + to, grid) - clip.start : to;
  return fitRange({ from: Math.min(fixed, at), to: Math.max(fixed, at) }, clip);
}

/** A range moved by some beats as a whole: its start to the nearest line of the grid, if there is one, and never out of what the clip plays. */
export function rangeMoved(clip: Clip, { from, to }: BeatRange, by: number, grid: Grid): BeatRange {
  const at = by && grid ? snapTo(clip.start + from + by, grid) - clip.start : from + by, length = to - from;
  const start = +Math.max(0, Math.min(at, playedBeats(clip) - length)).toFixed(6);
  return { from: start, to: +(start + length).toFixed(6) };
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
