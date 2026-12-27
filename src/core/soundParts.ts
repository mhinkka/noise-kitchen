// The notes of a recording one by one, for choosing the one an instrument is matched to: each from its attack to the next. See decision 162.
import type { Hit } from './onsets';

/** A stretch of a recording, in seconds. */
export interface SoundPart { from: number; to: number }

/** A little is taken before an attack, and none of the next one; the longest and the shortest stretch taken for a note. */
const BEFORE = 0.01, LONGEST = 3, SHORTEST = 0.08;

/** The notes of a recording: the whole of it where it has one attack at most and is short. */
export function partsOf(hits: readonly Pick<Hit, 'at'>[], secs: number): SoundPart[] {
  const parts = hits.map(({ at }, i) => ({ from: Math.max(0, at - BEFORE), to: Math.min(secs, at + LONGEST, i + 1 < hits.length ? hits[i + 1].at - BEFORE : secs) })).filter(p => p.to - p.from >= SHORTEST);
  return hits.length > 1 && parts.length ? parts : [parts[0] && secs > LONGEST ? parts[0] : { from: 0, to: Math.min(secs, LONGEST) }];
}

/** The note to begin with: the longest of the first ones, as it tells most of how a sound goes on. */
export const firstPart = (parts: readonly SoundPart[]): SoundPart => parts.slice(0, 12).reduce((a, b) => (b.to - b.from > (a.to - a.from) * 1.2 ? b : a));

/** The note after a stretch, or before it; undefined at the end. */
export const partBeside = (parts: readonly SoundPart[], { from }: SoundPart, step: 1 | -1): SoundPart | undefined => (step > 0 ? parts.find(p => p.from > from + 0.005) : parts.filter(p => p.from < from - 0.005).at(-1));
