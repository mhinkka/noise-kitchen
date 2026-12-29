// The loudness of a recording while it is made, for drawing it: the lowest and highest value of every short bin, worked out as the sound comes in.

/** How many bins a second of recording has. */
export const BINS_PER_SECOND = 200;

/** Grows with the sound added to it. */
export class LivePeaks {
  private values = new Float32Array(2 * BINS_PER_SECOND * 8);
  private frames = 0;
  private readonly per: number;

  constructor(rate: number) { this.per = Math.max(1, Math.round(rate / BINS_PER_SECOND)); }

  /** How many bins there are, the last one maybe not full yet. */
  get bins() { return Math.ceil(this.frames / this.per); }

  /** Adds sound at the end. */
  add(data: Float32Array) {
    const needs = 2 * Math.ceil((this.frames + data.length) / this.per);
    if (needs > this.values.length) { const more = new Float32Array(needs * 2); more.set(this.values); this.values = more; }
    for (const v of data) {
      const at = 2 * Math.floor(this.frames++ / this.per);
      if (v < this.values[at]) this.values[at] = v; else if (v > this.values[at + 1]) this.values[at + 1] = v;
    }
  }

  /** The bins from one on: for bin i its lowest value at 2i and its highest at 2i+1. */
  from(first: number) { return this.values.subarray(2 * Math.min(first, this.bins), 2 * this.bins); }
}
