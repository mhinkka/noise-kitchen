// The time of an echo that keeps to the song's tempo. See decision 198.

/** The longest echo that DELAY has room for, in seconds. */
export const MOST_ECHO = 2.5;

/** An echo's time moved to the nearest whole number of sixteenth notes, in seconds, so that it falls on the steps of a sequence. One far shorter than a sixteenth, which thickens a sound rather than repeats it, stays as it is. */
export function fittedEcho(time: number, bpm: number): number {
  const step = 60 / bpm / 4, steps = Math.round(time / step);
  return steps < 1 || steps * step > MOST_ECHO ? time : steps * step;
}
