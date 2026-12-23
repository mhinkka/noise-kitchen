// Step input: writing notes one after another without playing in time. A place in the clip waits; what is played goes there as long as a step, and the
// place moves on. Pure rules; ui/roll/useStepInput.ts listens to what is played.
import { playedBeats } from './notes';
import type { Clip, Note } from './song';

/** How long a step is while notes snap to nothing, in beats. */
const FREE_STEP = 0.25;
/** Slack for comparing beats. */
const HAIR = 1e-6;
/** Drops the noise of adding. Finer than HAIR, so that a third of a beat added many times over stays on its lines. */
const tidy = (beat: number) => Math.round(beat * 1e9) / 1e9;

/** How long a step is, in beats: as the grid. */
export const stepLength = (grid: number) => grid || FREE_STEP;

/** Whether there is room for a step at a place: past what the clip plays there is none. */
export const hasRoom = (c: Clip, at: number) => at < playedBeats(c) - HAIR;

/** What writing something changes: the notes taken out, those put in, and the place after it. */
export interface StepChange { out: Note[]; into: Note[]; at: number }

/**
 * Keys written at a place, over `steps` steps. The same pitches already starting there are replaced, so that going over a passage again does not
 * double it; other notes stay. The last note ends with the clip.
 */
export function writeStep(c: Clip, at: number, keys: ReadonlyMap<number, number>, step: number, steps = 1): StepChange {
  if (!hasRoom(c, at)) return { out: [], into: [], at };
  const next = tidy(at + step * steps), end = Math.min(next, playedBeats(c));
  const out = c.notes.filter(n => keys.has(n.pitch) && n.start > at - HAIR && n.start < end - HAIR);
  return { out, into: [...keys].map(([pitch, vel]) => ({ pitch, start: at, length: tidy(end - at), vel })), at: end };
}

/** A step back, which takes out what starts there. */
export function stepBack(c: Clip, at: number, step: number): StepChange {
  const to = Math.max(0, tidy(at - step));
  return { out: c.notes.filter(n => n.start > to - HAIR && n.start < at - HAIR), into: [], at: to };
}

/** A step on or back without writing, within what the clip plays. */
export const stepOn = (c: Clip, at: number, step: number) => Math.min(playedBeats(c), Math.max(0, tidy(at + step)));
