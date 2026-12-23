// Painting velocities under the piano roll: a drag along the strip sets how hard the notes it passes are played, in a line from where it was to where
// it is. Pure rules; ui/roll/velocityStrip.tsx draws the bars.
import type { LaneEvent } from './lanes';
import { MIN_VELOCITY } from './notes';
import { clamp } from './params';
import type { Note } from './song';

/** New velocities, by the note each is for. */
export type VelocityStroke = ReadonlyMap<Note, number>;

/** The notes that start nearest a beat, all of them where several start together, or none within `reach`. */
export function startingNear(notes: readonly Note[], beat: number, reach: number): Note[] {
  const away = (n: Note) => Math.abs(n.start - beat), least = Math.min(...notes.map(away));
  return least <= reach ? notes.filter(n => away(n) <= least + 1e-6) : [];
}

/**
 * A stroke gone on from one place to another: the notes that start between get velocities along the line, and those nearest where it is now get the
 * one there, so that a bar follows a pointer that only goes up and down beside it. reach: how near that is, in beats.
 */
export function paintVelocity(stroke: VelocityStroke, notes: readonly Note[], from: LaneEvent, to: LaneEvent, reach: number): VelocityStroke {
  const next = new Map(stroke), low = Math.min(from.beat, to.beat), high = Math.max(from.beat, to.beat);
  const round = (v: number) => clamp(Math.round(v * 100) / 100, MIN_VELOCITY, 1);
  for (const n of notes) {
    if (n.start < low || n.start > high || low === high) continue;
    next.set(n, round(from.value + (to.value - from.value) * (n.start - from.beat) / (to.beat - from.beat)));
  }
  for (const n of startingNear(notes, to.beat, reach)) next.set(n, round(to.value));
  return next;
}
