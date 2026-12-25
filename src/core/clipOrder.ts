// Changing the order of clips that follow each other on a track without gaps, by dropping one on another, and closing the gaps between clips. The recording editor does it as the piece is
// dragged, and the timeline offers it where clips were dropped on others (ui/tracks/overlapDialog.tsx). See decision 126.
import { isAudioClip } from './audioClips';
import type { Clip, Song } from './song';
import type { PlacedClip } from './timeline';

/** Slack for pieces that touch, in beats. */
const TOUCH = 1e-6;
const endOf = (c: Clip) => c.start + c.length;
/** The pieces that follow each other without a gap or an overlap, one of which is this one, in order. */
export function runOf<C extends Clip>(pieces: readonly C[], id: string): C[] {
  const runs: C[][] = [];
  for (const c of pieces) {
    const run = runs[runs.length - 1], last = run?.[run.length - 1];
    if (last && Math.abs(endOf(last) - c.start) < TOUCH) run.push(c); else runs.push([c]);
  }
  return runs.find(r => r.some(c => c.id === id)) ?? [];
}

/** Puts some pieces of a run right before another of it, or at its end for null. The others close up, so that the run stays where it is. Returns the pieces that moved. */
export function putBefore<C extends Clip>(run: readonly C[], ids: readonly string[], before: string | null): C[] {
  const from = before === null ? run.length : run.findIndex(c => c.id === before), moves = (c: C) => ids.includes(c.id);
  const order = [...run.slice(0, from).filter(c => !moves(c)), ...run.filter(moves), ...run.slice(from).filter(c => !moves(c))];
  let at = run[0]?.start ?? 0;
  return order.map(c => { const start = at; at += c.length; return { ...c, start }; }).filter(c => Math.abs(c.start - run.find(x => x.id === c.id)!.start) >= TOUCH);
}

/**
 * Clips of one track moved earlier so that no gaps are left from the first of those named to the last: those that move. The first stays, and so does what
 * comes after the last. Clips in between that are not named move along, as a gap would stay beside them, and clips that overlap go on doing so.
 */
export function gapsClosed<C extends Clip>(clips: readonly C[], ids: readonly string[]): C[] {
  const sorted = [...clips].sort((a, b) => a.start - b.start), named = sorted.filter(c => ids.includes(c.id));
  if (named.length < 2) return [];
  const row = sorted.slice(sorted.indexOf(named[0]), sorted.indexOf(named[named.length - 1]) + 1), moved: C[] = [];
  let end = endOf(row[0]), by = 0;
  for (const c of row.slice(1)) {
    if (c.start - end > TOUCH) by += c.start - end;
    end = Math.max(end, endOf(c));
    if (by) moved.push({ ...c, start: c.start - by });
  }
  return moved;
}

/** What closing the gaps between some clips of a song moves, on each track by itself. Between recordings only recordings move along, as clips of notes may lie anywhere under them. */
export function gapsClosedIn(s: Song, ids: readonly string[]): PlacedClip[] {
  return s.tracks.flatMap(t => {
    const recordings = t.clips.every(c => !ids.includes(c.id) || isAudioClip(c));
    return gapsClosed(recordings ? t.clips.filter(isAudioClip) : t.clips, ids).map(clip => ({ trackId: t.id, clip }));
  });
}

/** Pieces dragged over others of their run: where all that move end up, and where those dragged are meanwhile, under the pointer. */
export interface Reordered<C extends Clip = Clip> { settled: C[]; lifted: C[] }

/**
 * What becomes of pieces dragged by so many beats over others of their run, with the pointer at a beat. ids: those dragged; held: the one taken
 * hold of. They go past the piece the pointer is over: after it when dragged later, before it when dragged earlier. Past either end of the run they
 * go there for as long as they would still lie over it, or the pointer is within `near` beats. Returns undefined where this is a move like any
 * other: over the pieces dragged themselves, a gap, or pieces that do not touch them.
 */
export function droppedOnto<C extends Clip>(pieces: readonly C[], ids: readonly string[], held: string, beat: number, by: number, near: number): Reordered<C> | undefined {
  const run = runOf(pieces, held), at = run.findIndex(c => c.id === held), moved = run.filter(c => ids.includes(c.id)), rest = run.filter(c => !ids.includes(c.id));
  if (at < 0 || !rest.length || moved.length !== ids.length) return undefined;
  const put = (before: string | null): Reordered<C> => {
    const settled = putBefore(run, ids, before), now = (c: C) => settled.find(m => m.id === c.id) ?? c;
    // All of them together, where the one held is under the pointer
    const off = Math.max(-now(moved[0]).start, run[at].start + by - now(run[at]).start);
    return { settled, lifted: moved.map(c => ({ ...now(c), start: now(c).start + off })) };
  };
  const i = run.findIndex(c => beat >= c.start && beat < endOf(c));
  if (i >= 0) return ids.includes(run[i].id) ? undefined : put((i > at ? run[i + 1]?.id : run[i].id) ?? null);
  if (pieces.some(c => beat >= c.start && beat < endOf(c))) return undefined;
  const first = run[0], last = run[run.length - 1];
  if (beat < first.start) {
    return endOf(moved[moved.length - 1]) + by > rest[0].start + TOUCH || (beat > first.start - near && first !== moved[0]) ? put(first.id) : undefined;
  }
  return moved[0].start + by < endOf(rest[rest.length - 1]) - TOUCH || (beat < endOf(last) + near && last !== moved[moved.length - 1]) ? put(null) : undefined;
}

/**
 * The clips in another order, after some were dropped by so many beats on others of their run: those that move, or undefined if no order is changed.
 * Here a clip that was only pushed over its neighbour, with the pointer still over itself, changes places with it too: its front edge says how far it goes.
 */
export function swappedOnto<C extends Clip>(clips: readonly C[], ids: readonly string[], held: string, beat: number, by: number): C[] | undefined {
  const sorted = [...clips].sort((a, b) => a.start - b.start), moved = sorted.filter(c => ids.includes(c.id));
  if (!moved.length || !by) return undefined;
  const edge = by > 0 ? endOf(moved[moved.length - 1]) + by - TOUCH : moved[0].start + by;
  return [beat, edge].map(at => droppedOnto(sorted, ids, held, at, by, 0)?.settled).find(s => s?.length);
}
