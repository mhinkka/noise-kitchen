// The rows of the piano roll: every pitch, or in the drum editor a row for each drum. Rows go from the highest pitch down.
import { gmDrumName } from './generalMidi';
import { clamp } from './params';
import { MAX_PITCH, pitchName } from './scales';
import type { Note } from './song';

/** The drums that always have a row: those nearly every beat is made of, and all others of the first octave of the computer keyboard. */
const COMMON = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 56];
/** The first and the last note of General MIDI's drum map. */
const FIRST = 35, LAST = 81;

/** Every drum of General MIDI's drum map, from the lowest note up. */
export const ALL_DRUMS: readonly number[] = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);

/** Whether a note plays a drum at all. */
export const isDrum = (pitch: number) => pitch >= FIRST && pitch <= LAST;
/** What a note plays on a drum kit, in words. */
export const drumName = (pitch: number) => gmDrumName(pitch) ?? `Note ${pitchName(pitch)}`;

/** Which pitches have rows, and where. */
export class RollRows {
  private readonly at: ReadonlyMap<number, number>;
  /** pitches: from the top row down, each lower than the one before. */
  private constructor(readonly pitches: readonly number[]) { this.at = new Map(pitches.map((p, i) => [p, i])); }

  /** A row for every pitch. */
  static readonly every = new RollRows(Array.from({ length: MAX_PITCH + 1 }, (_, i) => MAX_PITCH - i));

  /** A row for each of these pitches and no others. */
  static of(pitches: Iterable<number>): RollRows { return new RollRows([...new Set(pitches)].sort((a, b) => b - a)); }

  /** A row for each common drum and for all that are used. */
  static drums(used: Iterable<number>): RollRows { return RollRows.of([...COMMON, ...used]); }

  /** Whether a pitch has a row. One without must not be drawn: rowOf gives it that of another. */
  has(pitch: number): boolean { return this.at.has(pitch); }

  /** The row of a pitch, counted from the top; for one without a row, that of the next pitch below. */
  rowOf(pitch: number): number {
    const row = this.at.get(pitch) ?? this.pitches.findIndex(p => p < pitch);
    return row < 0 ? this.pitches.length - 1 : row;
  }

  /** The pitch of a row; the nearest row's outside them. */
  pitchAt(row: number): number { return this.pitches[clamp(Math.floor(row), 0, this.pitches.length - 1)]; }

  /** Where to scroll to after these rows took the place of others, so that the row at the top stays there. top: where it is scrolled to; row: how high a row is. */
  keepTop(was: RollRows, top: number, row: number): number {
    const first = was.pitchAt(top / row);
    return top + (this.rowOf(first) - was.rowOf(first)) * row;
  }

  /**
   * Where to scroll to for a pitch to be seen: no further than it takes, and nowhere if any of its row shows, or with `whole` all of it. room: how
   * much of the rows shows at once; beyond: how many rows more to show on its far side, where it has to scroll.
   */
  inSight(pitch: number, { top, room, row, whole, beyond = 0 }: { top: number; room: number; row: number; whole?: boolean; beyond?: number }): number {
    const at = this.rowOf(pitch) * row, end = at + row, more = beyond * row;
    if (whole ? at < top : end <= top) return Math.max(0, at - more);
    return (whole ? end > top + room : at >= top + room) ? end + more - room : top;
  }

  /** Notes moved up some rows together, as far as all of them stay on one. */
  moveUp<N extends Pick<Note, 'pitch'>>(notes: readonly N[], rows: number): N[] {
    if (!notes.length) return [];
    const from = notes.map(n => this.rowOf(n.pitch)), by = clamp(rows, Math.max(...from) - (this.pitches.length - 1), Math.min(...from));
    return notes.map((n, i) => (by ? { ...n, pitch: this.pitches[from[i] - by] } : n));
  }
}
