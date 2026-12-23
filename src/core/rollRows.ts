// The rows of the piano roll: every pitch, or in the drum view a row for each drum. Rows go from the highest pitch down.
import { gmDrumName } from './generalMidi';
import { clamp } from './params';
import { MAX_PITCH, pitchName } from './scales';
import type { Note } from './song';

/** The drums that always have a row, as nearly every beat is made of them. */
const COMMON = [36, 37, 38, 39, 41, 42, 44, 45, 46, 48, 49, 50, 51, 56];
/** The first and the last note of General MIDI's drum map. */
const FIRST = 35, LAST = 81;

/** What a note plays on a drum kit, in words. */
export const drumName = (pitch: number) => gmDrumName(pitch) ?? `Note ${pitchName(pitch)}`;

/** Which pitches have rows, and where. */
export class RollRows {
  private readonly at: ReadonlyMap<number, number>;
  /** pitches: from the top row down, each lower than the one before. */
  private constructor(readonly pitches: readonly number[]) { this.at = new Map(pitches.map((p, i) => [p, i])); }

  /** A row for every pitch. */
  static readonly every = new RollRows(Array.from({ length: MAX_PITCH + 1 }, (_, i) => MAX_PITCH - i));

  /** A row for each common drum and for all that are used, or for every drum there is. */
  static drums(used: Iterable<number>, all = false): RollRows {
    const map = all ? Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i) : COMMON;
    return new RollRows([...new Set([...map, ...used])].sort((a, b) => b - a));
  }

  /** The row of a pitch, counted from the top; for one without a row, that of the next pitch below. */
  rowOf(pitch: number): number {
    const row = this.at.get(pitch) ?? this.pitches.findIndex(p => p < pitch);
    return row < 0 ? this.pitches.length - 1 : row;
  }

  /** The pitch of a row; the nearest row's outside them. */
  pitchAt(row: number): number { return this.pitches[clamp(Math.floor(row), 0, this.pitches.length - 1)]; }

  /** Notes moved up some rows together, as far as all of them stay on one. */
  moveUp<N extends Pick<Note, 'pitch'>>(notes: readonly N[], rows: number): N[] {
    if (!notes.length) return [];
    const from = notes.map(n => this.rowOf(n.pitch)), by = clamp(rows, Math.max(...from) - (this.pitches.length - 1), Math.min(...from));
    return notes.map((n, i) => (by ? { ...n, pitch: this.pitches[from[i] - by] } : n));
  }
}
