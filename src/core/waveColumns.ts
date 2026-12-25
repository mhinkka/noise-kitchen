// The highest and lowest values of a recording in each column of a picture of it. From afar they come from the bins kept for drawing clips
// (ui/tracks/takePeaks.ts); near, where a column is shorter than a bin, from the sound itself, only for the stretch asked for. Pure rules.

/** A recording as short bins: for bin i, its lowest value at 2i and its highest at 2i+1. each: how long a bin is, in seconds. */
export interface Bins { values: Float32Array; bins: number; each: number }
/** The sound itself. */
export interface Sound { channels: readonly Float32Array[]; rate: number }

/** Up to how many bins to a column the sound itself is read: with fewer, the edges of the bins would show. */
const BINS_PER_COLUMN = 2;
/** Whether columns this long need the sound itself, in seconds. */
export const needsSound = (secs: number, each: number) => secs < each * BINS_PER_COLUMN;

/**
 * The lowest and highest value of every column, as pairs, 0 where there is no sound. times: where each column begins, in seconds into the
 * recording, and after them where the last ends. Near enough to tell the samples apart, a column reaches to the next sample, so that the wave
 * is one line.
 */
export function waveColumns(times: Float64Array, bins: Bins, sound?: Sound): Float32Array {
  const n = times.length - 1, out = new Float32Array(2 * Math.max(0, n)), near = sound && n > 0 && needsSound((times[n] - times[0]) / n, bins.each);
  const each = near ? 1 / sound.rate : bins.each, count = near ? sound.channels[0]?.length ?? 0 : bins.bins;
  for (let i = 0; i < n; i++) {
    const from = Math.max(0, Math.floor(times[i] / each)), to = Math.min(count, Math.max(from + 1, Math.ceil(times[i + 1] / each)) + (near ? 1 : 0));
    if (times[i + 1] <= 0 || to <= from) continue;
    let lo = Infinity, hi = -Infinity;
    for (let k = from; k < to; k++) {
      let a: number, b: number;
      if (near) {
        a = 0;
        for (const c of sound.channels) a += c[k];
        b = a /= sound.channels.length;
      } else { a = bins.values[2 * k]; b = bins.values[2 * k + 1]; }
      if (a < lo) lo = a;
      if (b > hi) hi = b;
    }
    out[2 * i] = lo;
    out[2 * i + 1] = hi;
  }
  return out;
}
