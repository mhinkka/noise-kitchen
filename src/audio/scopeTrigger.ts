// Where in the sound it holds SCOPE begins its picture: at a point where a steady tone stands still, or at the newest sound, which rolls by.

/** Windows at least this long, in seconds, show slow things, which the eye follows as they pass. */
const ROLLS = 0.2;
/** Rising zero crossings at most this far apart, in seconds, are taken for a tone in such a window. */
const TONE = 0.04;

/** The last rising zero crossing of x at or before i and after `from`, or −1. */
function crossing(x: Float32Array, i: number, from: number): number {
  for (; i > from; i--) if (x[i - 1] < 0 && x[i] >= 0) return i;
  return -1;
}

/**
 * The first sample to show of x, newest last, in a window of n samples. A short window starts at the last rising zero crossing it can, so that
 * a wave stands still. A long one does so only for a tone: a slower signal, such as steps, an LFO or an envelope, would hold the
 * picture still until its next crossing and then jump there, so it rolls by instead, with the newest sound at the right edge.
 */
export function pictureStart(x: Float32Array, n: number, sampleRate: number): number {
  const newest = Math.max(0, x.length - n - 1);
  if (n < ROLLS * sampleRate) { const at = crossing(x, newest, 0); return at < 0 ? newest : at; }
  const near = TONE * sampleRate, last = crossing(x, newest, Math.max(0, newest - near));
  return last >= 0 && crossing(x, last - 1, Math.max(0, last - near)) >= 0 ? last : newest;
}
