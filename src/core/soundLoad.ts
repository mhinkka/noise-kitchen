// How much of the computer the sound takes now. A browser does not tell, so it is worked out: the rack is timed once with every voice sounding
// and once with all of them at rest, and what it takes now lies between the two, by how many voices are awake. See decision 66.

/** What a rack takes, as shares of real time: with every voice sounding, and with every voice that can rest resting. */
export interface LoadRange { most: number; least: number }

/** What it takes while a share of the voices that can rest is awake, 0 to 1. */
export function loadNow({ most, least }: LoadRange, awake: number): number {
  const low = Math.min(least, most); // two timings, so the lesser one can come out a little higher
  return low + (most - low) * awake;
}
