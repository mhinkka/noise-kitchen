// Hits in the drum editor of the piano roll: a cell of the grid holds a hit or not, and a drag puts one into each cell it passes. A hit is a note like
// any other; one played off the grid belongs to the cell it starts in.
import type { Note } from './song';

/** The longest a new hit is, in beats: a drum rings as long as it does, however long its note. */
const LONGEST = 0.25;
const HAIR = 1e-6;

/** How long a new hit is on a grid. */
export const hitLength = (grid: number) => Math.min(grid || LONGEST, LONGEST);

/** The hits of a drum that start in the cell from a beat on. */
export const hitsIn = (notes: readonly Note[], pitch: number, start: number, cell: number) =>
  notes.filter(n => n.pitch === pitch && n.start > start - HAIR && n.start < start + cell - HAIR);

/** The hits painted so far, and one more in the cell of a drum, unless a hit is there already or it lies outside what is played (from 0 to `end`). */
export function paintHit(notes: readonly Note[], painted: readonly Note[], hit: Note, cell: number, end: number): readonly Note[] {
  const taken = hit.start < -HAIR || hit.start >= end - HAIR || hitsIn(notes, hit.pitch, hit.start, cell).length || hitsIn(painted, hit.pitch, hit.start, cell).length;
  return taken ? painted : [...painted, hit];
}
